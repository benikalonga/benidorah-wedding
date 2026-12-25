import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { startShareSession } from '@/lib/shareSession';

export const dynamic = 'force-dynamic';

/** From a personal link to the photo page, without asking the guest who they are again. */
export async function GET(req: Request, { params }: { params: { hash: string } }) {
  const guest = await prisma.guest.findUnique({ where: { userHashCode: params.hash }, select: { id: true } });
  if (guest) await startShareSession(guest.id);
  // The thank-you message carries its language, for the page and its link preview.
  const lang = new URL(req.url).searchParams.get('lang');
  redirect(lang === 'en' || lang === 'fr' ? `/share?lang=${lang}` : '/share');
}
