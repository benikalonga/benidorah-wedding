// Server-only bulk SMS and WhatsApp, through the official africastalking package.

import AfricasTalking from 'africastalking';
import common from 'africastalking/lib/common';

const SMS_TIMEOUT_MS = 60_000;
const WHATSAPP_TIMEOUT_MS = 20_000;
const WHATSAPP_CONCURRENCY = 5;

export interface BulkSendResult {
  sent: string[];
  failed: { phone: string; reason: string }[];
}

/** Message is safe to show to the admin. */
export class BulkSendError extends Error {}

export function isAfricasTalkingConfigured(): boolean {
  return !!(process.env.AFRICASTALKING_USERNAME && process.env.AFRICASTALKING_API_KEY);
}

function isValidNumber(phone: string): boolean {
  try {
    return common.phoneUtil.isValidNumber(phone);
  } catch {
    return false;
  }
}

/** The package never times out by itself. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** `phones` must already be unique and in international format. */
export async function sendBulkSms(phones: string[], message: string): Promise<BulkSendResult> {
  const username = process.env.AFRICASTALKING_USERNAME;
  const apiKey = process.env.AFRICASTALKING_API_KEY;
  if (!username || !apiKey) throw new BulkSendError("Africa's Talking is not set up on the server yet.");

  // The package refuses the whole batch over one invalid number, so leave those out.
  const valid = phones.filter(isValidNumber);
  const result: BulkSendResult = {
    sent: [],
    failed: phones.filter((p) => !valid.includes(p)).map((phone) => ({ phone, reason: 'Invalid phone number' })),
  };
  if (!valid.length) throw new BulkSendError('None of these phone numbers is valid.');

  let data;
  try {
    const response = await withTimeout(
      AfricasTalking({ username, apiKey }).SMS.send({
        to: valid,
        message,
        enqueue: true,
        // Only a sender ID registered on the account works; without one, theirs is used.
        ...(process.env.AFRICASTALKING_SENDER_ID && { senderId: process.env.AFRICASTALKING_SENDER_ID }),
      }),
      SMS_TIMEOUT_MS,
    );
    data = response?.SMSMessageData;
  } catch (err) {
    // Never log the error itself: it carries the request headers, API key included.
    const res = (err as { response?: { status: number; data: unknown } } | undefined)?.response;
    if (!res) {
      console.error('[sms] no usable answer from Africa\'s Talking', (err as { code?: string } | undefined)?.code ?? '');
      // The request may still have gone through, so never suggest a blind retry.
      throw new BulkSendError(
        "No answer from Africa's Talking. Some messages may have gone out: check your Africa's Talking dashboard before trying again.",
      );
    }
    const text = (typeof res.data === 'string' ? res.data : JSON.stringify(res.data) ?? '').slice(0, 200);
    console.error('[sms] Africa\'s Talking error', res.status, text);
    if (res.status === 401) throw new BulkSendError("Africa's Talking rejected the username or API key.");
    throw new BulkSendError(`Africa's Talking refused the request (${res.status}): ${text}`);
  }

  if (!data) {
    throw new BulkSendError("Unexpected answer from Africa's Talking. Check your dashboard before trying again.");
  }
  // Account-level problems (e.g. "InvalidSenderId") come back as a success with no recipients.
  if (!data.Recipients?.length) {
    throw new BulkSendError(`Africa's Talking sent nothing: ${data.Message || 'no reason given'}`);
  }

  const answered = new Set<string>();
  for (const r of data.Recipients) {
    answered.add(r.number);
    // 100 processed, 101 sent, 102 queued; everything above is a failure.
    const ok = r.statusCode ? r.statusCode <= 102 : r.status === 'Success';
    if (ok) result.sent.push(r.number);
    else result.failed.push({ phone: r.number, reason: r.status });
  }
  for (const phone of valid) {
    if (!answered.has(phone)) result.failed.push({ phone, reason: 'No status returned' });
  }
  return result;
}

/**
 * WhatsApp has no bulk endpoint, so this is one request per phone, a few at
 * a time. `from` is the WhatsApp number registered on the account.
 *
 * WhatsApp itself only delivers free text to people who wrote to that
 * number in the last 24 hours; anyone else needs an approved template.
 */
export async function sendBulkWhatsApp(from: string, phones: string[], message: string): Promise<BulkSendResult> {
  const username = process.env.AFRICASTALKING_USERNAME;
  const apiKey = process.env.AFRICASTALKING_API_KEY;
  if (!username || !apiKey) throw new BulkSendError("Africa's Talking is not set up on the server yet.");

  const client = AfricasTalking({ username, apiKey }).WHATSAPP;
  const result: BulkSendResult = { sent: [], failed: [] };
  const queue = phones.filter((phone) => {
    if (isValidNumber(phone)) return true;
    result.failed.push({ phone, reason: 'Invalid phone number' });
    return false;
  });
  if (!queue.length) throw new BulkSendError('None of these phone numbers is valid.');

  // Set when carrying on is pointless: wrong key, or the service stopped answering.
  let stopped: string | null = null;

  async function sendOne(phone: string) {
    try {
      const res = await withTimeout(client.sendMessage({ waNumber: from, phoneNumber: phone, body: { message } }), WHATSAPP_TIMEOUT_MS);
      if (res?.messageId && !/fail|reject|error/i.test(res.status ?? '')) result.sent.push(phone);
      else result.failed.push({ phone, reason: res?.status || 'Unexpected answer, check your dashboard' });
    } catch (err) {
      // The package rejects with the API's own answer, or with an Error when
      // there was none. That Error carries the API key, so it is never logged.
      if (err instanceof Error) {
        console.error("[whatsapp] no usable answer from Africa's Talking", (err as { code?: string }).code ?? '');
        stopped = "Africa's Talking stopped answering";
        result.failed.push({ phone, reason: 'No answer, may have been sent: check your dashboard' });
        return;
      }
      const reason = describeApiError(err);
      console.error("[whatsapp] Africa's Talking error", reason);
      if (/authentication/i.test(reason)) stopped = "Africa's Talking rejected the username or API key";
      result.failed.push({ phone, reason });
    }
  }

  async function worker() {
    for (let phone = queue.shift(); phone; phone = queue.shift()) {
      if (stopped) result.failed.push({ phone, reason: `Not tried: ${stopped}` });
      else await sendOne(phone);
    }
  }

  // The first one alone, so a wrong key fails once instead of five times.
  await sendOne(queue.shift()!);
  if (stopped && /rejected/.test(stopped)) throw new BulkSendError(`${stopped}.`);
  await Promise.all(Array.from({ length: WHATSAPP_CONCURRENCY }, worker));
  return result;
}

function describeApiError(data: unknown): string {
  if (typeof data === 'string') return data.slice(0, 200);
  const { description, errorMessage, message, error } = (data ?? {}) as Record<string, unknown>;
  const text = [description, errorMessage, message, error].find((v) => typeof v === 'string' && v);
  return String(text ?? JSON.stringify(data)).slice(0, 200);
}
