// Server-only client for Africa's Talking bulk SMS. A single form POST, so
// it's called directly rather than through their SDK.

const REQUEST_TIMEOUT_MS = 60_000;

export interface SmsResult {
  sent: string[];
  failed: { phone: string; reason: string }[];
}

/** Message is safe to show to the admin. */
export class SmsError extends Error {}

interface ApiRecipient {
  number: string;
  status: string;
  statusCode?: number;
}

export function isSmsConfigured(): boolean {
  return !!(process.env.AFRICASTALKING_USERNAME && process.env.AFRICASTALKING_API_KEY);
}

/** `phones` must already be unique and in international format. */
export async function sendBulkSms(phones: string[], message: string): Promise<SmsResult> {
  const username = process.env.AFRICASTALKING_USERNAME;
  const apiKey = process.env.AFRICASTALKING_API_KEY;
  if (!username || !apiKey) throw new SmsError("Africa's Talking is not set up on the server yet.");

  const host = username === 'sandbox' ? 'api.sandbox.africastalking.com' : 'api.africastalking.com';
  const body = new URLSearchParams({ username, to: phones.join(','), message, bulkSMSMode: '1', enqueue: '1' });
  // Only a sender ID registered on the account works; without one, theirs is used.
  if (process.env.AFRICASTALKING_SENDER_ID) body.set('from', process.env.AFRICASTALKING_SENDER_ID);

  let res: Response;
  let text: string;
  try {
    res = await fetch(`https://${host}/version1/messaging`, {
      method: 'POST',
      headers: { apikey: apiKey, Accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    text = await res.text();
  } catch {
    // The request may still have gone through, so never suggest a blind retry.
    throw new SmsError(
      "No answer from Africa's Talking. Some messages may have gone out: check your Africa's Talking dashboard before trying again.",
    );
  }

  if (!res.ok) {
    console.error('[sms] Africa\'s Talking error', res.status, text.slice(0, 300));
    if (res.status === 401) throw new SmsError("Africa's Talking rejected the username or API key.");
    throw new SmsError(`Africa's Talking refused the request (${res.status}): ${text.slice(0, 200)}`);
  }

  let data: { Message?: string; Recipients?: ApiRecipient[] } | undefined;
  try {
    data = JSON.parse(text).SMSMessageData;
  } catch {
    data = undefined;
  }
  if (!data) {
    throw new SmsError("Unexpected answer from Africa's Talking. Check your dashboard before trying again.");
  }
  // Account-level problems (e.g. "InvalidSenderId") come back as a success with no recipients.
  if (!data.Recipients?.length) {
    throw new SmsError(`Africa's Talking sent nothing: ${data.Message || 'no reason given'}`);
  }

  const result: SmsResult = { sent: [], failed: [] };
  const answered = new Set<string>();
  for (const r of data.Recipients) {
    answered.add(r.number);
    // 100 processed, 101 sent, 102 queued; everything above is a failure.
    const ok = r.statusCode ? r.statusCode <= 102 : r.status === 'Success';
    if (ok) result.sent.push(r.number);
    else result.failed.push({ phone: r.number, reason: r.status });
  }
  for (const phone of phones) {
    if (!answered.has(phone)) result.failed.push({ phone, reason: 'No status returned' });
  }
  return result;
}
