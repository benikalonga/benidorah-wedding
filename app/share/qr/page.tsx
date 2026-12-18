import type { Metadata } from 'next';
import QrPoster from '@/components/share/QrPoster';

export const metadata: Metadata = { title: 'Share a Moment QR code — Beni & Dorah' };

/** Public page with the printable "Share a Moment" QR poster. */
export default function Page() {
  return <QrPoster />;
}
