// The africastalking package ships no types; this covers the parts we use.
declare module 'africastalking' {
  interface SmsResponse {
    SMSMessageData?: {
      Message?: string;
      Recipients?: { number: string; status: string; statusCode?: number }[];
    };
  }
  interface Client {
    WHATSAPP: {
      sendMessage(payload: {
        waNumber: string;
        phoneNumber: string;
        body: { message: string };
      }): Promise<{ messageId?: string; phoneNumber?: string; status?: string }>;
    };
    SMS: {
      send(options: { to: string[]; message: string; senderId?: string; enqueue?: boolean }): Promise<SmsResponse>;
    };
  }
  export default function AfricasTalking(options: { username: string; apiKey: string }): Client;
}

declare module 'africastalking/lib/common' {
  const common: { phoneUtil: { isValidNumber(phone: string): boolean } };
  export default common;
}
