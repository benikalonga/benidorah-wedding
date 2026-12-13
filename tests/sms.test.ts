import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultWeddingSms, fitsOneSms, normalizeSmsPhone, plainPunctuation, smsLength } from '@/lib/sms';
import { sendBulkSms } from '@/lib/africasTalking';
import { bulkSmsSchema } from '@/lib/validation';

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

describe("Africa's Talking client", () => {
  const fetchMock = vi.fn();
  const answer = (status: number, body: unknown) =>
    fetchMock.mockResolvedValue(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('AFRICASTALKING_USERNAME', 'wedding');
    vi.stubEnv('AFRICASTALKING_API_KEY', 'test-key');
    vi.stubEnv('AFRICASTALKING_SENDER_ID', '');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fetchMock.mockReset();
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
    const result = await sendBulkSms(['+27821111111', '+27822222222', '+27823333333'], 'Hello & welcome');
    expect(result.sent).toEqual(['+27821111111']);
    expect(result.failed).toEqual([
      { phone: '+27822222222', reason: 'UserInBlacklist' },
      { phone: '+27823333333', reason: 'No status returned' },
    ]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.africastalking.com/version1/messaging');
    expect(init.headers.apikey).toBe('test-key');
    expect(init.body.get('to')).toBe('+27821111111,+27822222222,+27823333333');
    expect(init.body.get('message')).toBe('Hello & welcome');
    expect(init.body.has('from')).toBe(false);
  });

  it('uses the sandbox host for the sandbox username', async () => {
    vi.stubEnv('AFRICASTALKING_USERNAME', 'sandbox');
    answer(201, { SMSMessageData: { Recipients: [{ number: '+27821111111', status: 'Success', statusCode: 101 }] } });
    await sendBulkSms(['+27821111111'], 'Hi');
    expect(fetchMock.mock.calls[0][0]).toContain('api.sandbox.africastalking.com');
  });

  it('explains account errors and warns against a blind retry', async () => {
    answer(201, { SMSMessageData: { Message: 'InvalidSenderId', Recipients: [] } });
    await expect(sendBulkSms(['+27821111111'], 'Hi')).rejects.toThrow('InvalidSenderId');
    answer(401, 'The supplied authentication is invalid');
    await expect(sendBulkSms(['+27821111111'], 'Hi')).rejects.toThrow('username or API key');
    fetchMock.mockRejectedValue(new Error('timeout'));
    await expect(sendBulkSms(['+27821111111'], 'Hi')).rejects.toThrow('dashboard before trying again');
  });
});
