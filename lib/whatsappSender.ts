// Server-only: the WhatsApp number bulk messages go out from, shared by all admins.

import { prisma } from './db';

const KEY = 'whatsapp_sender_number';

export async function getWhatsAppSender(): Promise<string | null> {
  const row = await prisma.siteSetting.findUnique({ where: { key: KEY } });
  return row?.value ?? null;
}

export async function saveWhatsAppSender(value: string): Promise<void> {
  // The table's id defaults to a fixed "singleton", so each key needs its own.
  await prisma.siteSetting.upsert({ where: { key: KEY }, create: { id: KEY, key: KEY, value }, update: { value } });
}
