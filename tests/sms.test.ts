import { createRequire } from 'module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultWeddingSms, fitsOneSms, normalizeSmsPhone, plainPunctuation, smsLength } from '@/lib/sms';
import { sendBulkSms, sendBulkWhatsApp } from '@/lib/africasTalking';
import { defaultWeddingWhatsApp, WHATSAPP_MAX_LENGTH } from '@/lib/whatsappBulk';
import { bulkSmsSchema, bulkWhatsAppSchema } from '@/lib/validation';

describe('SMS phone numbers', () => {
  it('cleans formatting into international format', () => {
    expect(normalizeSmsPhone('+27 82 123-4567')).toBe('+27821234567');
    expect(normalizeSmsPhone('0027821234567')).toBe('+27821234567');
    expect(normalizeSmsPhone('+270821234567')).toBe('+27821234567');
    expect(normalizeSmsPhone('+243812345678')).toBe('+243812345678');
  });

  it('rejects incomplete numbers', () => {
    expect(normalizeSmsPhone('+27')).toBeNull();
    expect(normalizeSmsPhone('0821234567')).toBeNull();
    expect(normalizeSmsPhone('')).toBeNull();
  });
});

describe('SMS length', () => {
  it('allows 160 characters, or 70 with non-GSM text', () => {
    expect(fitsOneSms('a'.repeat(160))).toBe(true);
    expect(fitsOneSms('a'.repeat(161))).toBe(false);
    expect(fitsOneSms('ê'.repeat(70))).toBe(true);
    expect(fitsOneSms('ê'.repeat(71))).toBe(false);
    expect(smsLength('€')).toEqual({ used: 2, limit: 160 });
  });

  it('turns phone-keyboard punctuation into plain characters', () => {
    expect(plainPunctuation('We can\u2019t \u201Cwait\u201D \u2014 soon\u2026')).toBe('We can\'t "wait" - soon...');
  });

  it('default text has the date, time, address and link, in one SMS', () => {
    const text = defaultWeddingSms();
    for (const part of ['23 Dec 2026', '14:00', 'Suitability Gardens', '236 1st Rd', 'http']) expect(text).toContain(part);
    expect(smsLength(text).limit).toBe(160);
    expect(fitsOneSms(text)).toBe(true);
  });
});

describe('Bulk SMS request', () => {
  it('needs a message and recipients', () => {
    expect(bulkSmsSchema.safeParse({ message: 'Hi', allAttending: true }).success).toBe(true);
    expect(bulkSmsSchema.safeParse({ message: 'Hi', allAttending: false, guestIds: [] }).success).toBe(false);
    expect(bulkSmsSchema.safeParse({ message: '  ', allAttending: true }).success).toBe(false);
    expect(bulkSmsSchema.safeParse({ message: 'a'.repeat(161), allAttending: true }).success).toBe(false);
  });
});

// Runs the real africastalking package with only its HTTP layer replaced, so nothing is ever sent.
describe("Africa's Talking client", () => {
  const axios = createRequire(createRequire(import.meta.url).resolve('africastalking'))('axios');
  const realAdapter = axios.defaults.adapter;
  const http = vi.fn();
  const answer = (status: number, data: unknown) =>
    http.mockImplementation(async (config) => {
      const response = { status, data, headers: {}, config };
      if (status >= 300) throw Object.assign(new Error(`HTTP ${status}`), { response });
      return response;
    });

  beforeEach(() => {
    axios.defaults.adapter = http;
    vi.stubEnv('AFRICASTALKING_USERNAME', 'wedding');
    vi.stubEnv('AFRICASTALKING_API_KEY', 'test-key');
    vi.stubEnv('AFRICASTALKING_SENDER_ID', '');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    axios.defaults.adapter = realAdapter;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    http.mockReset();
  });

  it('sends one request and splits accepted from failed numbers', async () => {
    answer(201, {
      SMSMessageData: {
        Message: 'Sent to 1/2',
        Recipients: [
          { number: '+27821111111', status: 'Success', statusCode: 101 },
          { number: '+27822222222', status: 'UserInBlacklist', statusCode: 406 },
        ],
      },
    });
    const result = await sendBulkSms(['+27821111111', '+27822222222', '+27823333333', '+999123456789'], 'Hello & welcome');
    expect(result.sent).toEqual(['+27821111111']);
    expect(result.failed).toEqual([
      { phone: '+999123456789', reason: 'Invalid phone number' },
      { phone: '+27822222222', reason: 'UserInBlacklist' },
      { phone: '+27823333333', reason: 'No status returned' },
    ]);

    expect(http).toHaveBeenCalledTimes(1);
    const config = http.mock.calls[0][0];
    const body = new URLSearchParams(config.data);
    expect(config.url).toBe('https://api.africastalking.com/version1/messaging');
    expect(config.headers.apikey).toBe('test-key');
    expect(body.get('to')).toBe('+27821111111,+27822222222,+27823333333');
    expect(body.get('message')).toBe('Hello & welcome');
    expect(body.has('from')).toBe(false);
  });

  it('passes the sender ID when there is one', async () => {
    vi.stubEnv('AFRICASTALKING_SENDER_ID', 'BENIDORAH');
    answer(201, { SMSMessageData: { Recipients: [{ number: '+27821111111', status: 'Success', statusCode: 101 }] } });
    await sendBulkSms(['+27821111111'], 'Hi');
    expect(new URLSearchParams(http.mock.calls[0][0].data).get('from')).toBe('BENIDORAH');
  });

  it('explains account errors, warns against a blind retry and never logs the key', async () => {
    answer(201, { SMSMessageData: { Message: 'InvalidSenderId', Recipients: [] } });
    await expect(sendBulkSms(['+27821111111'], 'Hi')).rejects.toThrow('InvalidSenderId');
    answer(401, 'The supplied authentication is invalid');
    await expect(sendBulkSms(['+27821111111'], 'Hi')).rejects.toThrow('username or API key');
    http.mockRejectedValue(new Error('socket hang up'));
    await expect(sendBulkSms(['+27821111111'], 'Hi')).rejects.toThrow('dashboard before trying again');
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('test-key');
  });

  it('sends one WhatsApp request per phone and reports each result', async () => {
    http.mockImplementation(async (config) => {
      const { phoneNumber } = JSON.parse(config.data);
      if (phoneNumber === '+27822222222') {
        throw Object.assign(new Error('HTTP 400'), { response: { status: 400, data: { description: 'Outside 24 hour window' } } });
      }
      return { status: 200, data: { messageId: 'ATXid_1', phoneNumber, status: 'SENT' }, headers: {}, config };
    });
    const result = await sendBulkWhatsApp('+27820000000', ['+27821111111', '+27822222222', '+27823333333'], 'Hello');
    expect(result.sent).toEqual(['+27821111111', '+27823333333']);
    expect(result.failed).toEqual([{ phone: '+27822222222', reason: 'Outside 24 hour window' }]);

    const config = http.mock.calls[0][0];
    expect(config.url).toBe('https://chat.africastalking.com/whatsapp/message/send');
    expect(JSON.parse(config.data)).toEqual({
      username: 'wedding',
      waNumber: '+27820000000',
      phoneNumber: '+27821111111',
      body: { message: 'Hello' },
    });
  });

  it('stops after one WhatsApp request when the key is wrong, and when nobody answers', async () => {
    const phones = ['+27821111111', '+27822222222', '+27823333333'];
    answer(401, 'The supplied authentication is invalid');
    await expect(sendBulkWhatsApp('+27820000000', phones, 'Hi')).rejects.toThrow('username or API key');
    expect(http).toHaveBeenCalledTimes(1);

    http.mockReset();
    http.mockRejectedValue(new Error('socket hang up'));
    const result = await sendBulkWhatsApp('+27820000000', phones, 'Hi');
    expect(http).toHaveBeenCalledTimes(1);
    expect(result.failed.map((f) => f.reason.split(/[,:]/)[0])).toEqual(['No answer', 'Not tried', 'Not tried']);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('test-key');
  });
});

describe('Bulk WhatsApp text', () => {
  it('has the full details and fits the limit', () => {
    const text = defaultWeddingWhatsApp();
    for (const part of ['23 December 2026', '14:00', '18:00', 'Suitability Gardens', 'De Deur', 'google.com/maps', 'Dress code', 'http']) {
      expect(text).toContain(part);
    }
    expect(bulkWhatsAppSchema.safeParse({ message: text, allAttending: true }).success).toBe(true);
    expect(bulkWhatsAppSchema.safeParse({ message: 'a'.repeat(WHATSAPP_MAX_LENGTH + 1), allAttending: true }).success).toBe(false);
  });
});
