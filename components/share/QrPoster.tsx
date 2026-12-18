'use client';

import { useEffect, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { SITE_COPY } from '@/lib/content';
import { jpegToPdf } from '@/lib/jpegPdf';

// Portrait 3:4 — 9 × 12 inches at 300 dpi.
const INCHES = { width: 9, height: 12 };
const W = 2700;
const H = 3600;

const INK = '#111014';
const PAPER = '#F5F2EA';
const GOLD = '#8F6F2B'; // a shade deeper than the site's gold, for small text on paper

// A printed code must never point at a developer's own machine.
const configured = process.env.NEXT_PUBLIC_SITE_URL || '';
const SITE = /^https:/.test(configured) ? configured.replace(/\/$/, '') : 'https://benidorah.com';
const TARGET_URL = `${SITE}/share`;

const STEPS = [
  ['Scan the code with your phone camera', 'Scannez le code avec votre téléphone'],
  ['Enter your unique code or your name', 'Entrez votre code unique ou votre nom'],
  ['Share your photos and videos', 'Partagez vos photos et vidéos'],
];

function drawPoster(canvas: HTMLCanvasElement, fonts: { display: string; sans: string }) {
  const ctx = canvas.getContext('2d')!;
  const text = (value: string, y: number, font: string, color = INK, x = W / 2, align: CanvasTextAlign = 'center') => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  };

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 6;
  ctx.strokeRect(110, 110, W - 220, H - 220);

  // "B & D" with a gold ampersand.
  ctx.font = `600 250px ${fonts.display}`;
  const parts = [['B ', INK], ['&', GOLD], [' D', INK]];
  let x = (W - parts.reduce((sum, [s]) => sum + ctx.measureText(s).width, 0)) / 2;
  for (const [s, color] of parts) {
    text(s, 480, `600 250px ${fonts.display}`, color, x, 'left');
    x += ctx.measureText(s).width;
  }

  text('Share a Moment', 800, `600 235px ${fonts.display}`);
  text('Partagez un Instant', 960, `600 120px ${fonts.display}`, GOLD);

  // The QR code, with its quiet zone, on white for the best contrast.
  const qr = qrcode(0, 'Q');
  qr.addData(TARGET_URL);
  qr.make();
  const count = qr.getModuleCount();
  const cell = Math.floor(1280 / (count + 8));
  const box = cell * (count + 8);
  const left = Math.round((W - box) / 2);
  const top = 1080;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(left, top, box, box);
  ctx.fillStyle = '#000000';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) ctx.fillRect(left + (col + 4) * cell, top + (row + 4) * cell, cell, cell);
    }
  }
  text(TARGET_URL.replace(/^https:\/\//, ''), top + box + 125, `700 78px ${fonts.sans}`);

  STEPS.forEach(([en, fr], i) => {
    const y = 2680 + i * 215;
    text(String(i + 1), y + 48, `600 150px ${fonts.display}`, GOLD, 520, 'center');
    text(en, y, `700 76px ${fonts.sans}`, INK, 660, 'left');
    text(fr, y + 82, `500 62px ${fonts.sans}`, '#55504A', 660, 'left');
  });

  text(`23 . 12 . 2026  ·  ${SITE_COPY.venueName}`, H - 210, `600 64px ${fonts.sans}`, GOLD);
}

/** The poster on screen is the very image that goes into the PDF. */
export default function QrPoster() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    const fonts = {
      display: css.getPropertyValue('--font-display') || 'serif',
      sans: css.getPropertyValue('--font-sans') || 'sans-serif',
    };
    const wanted = [`600 100px ${fonts.display}`, `500 60px ${fonts.sans}`, `600 60px ${fonts.sans}`, `700 60px ${fonts.sans}`];
    let cancelled = false;
    // Canvas text doesn't wait for web fonts by itself.
    Promise.allSettled(wanted.map((f) => document.fonts.load(f))).then(() => {
      if (cancelled || !canvasRef.current) return;
      drawPoster(canvasRef.current, fonts);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function handlePrint() {
    canvasRef.current!.toBlob(
      async (blob) => {
        if (!blob) return;
        const pdf = jpegToPdf(new Uint8Array(await blob.arrayBuffer()), { width: W, height: H }, INCHES);
        const url = URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'benidorah-share-a-moment-qr.pdf';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      },
      'image/jpeg',
      0.95,
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center gap-6 bg-cream px-5 py-8">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        role="img"
        aria-label={`QR code poster: Share a Moment, ${TARGET_URL}`}
        className="h-auto w-full max-w-lg bg-ivory shadow-lg"
      />
      <div className="flex flex-wrap items-center justify-center gap-4">
        <button type="button" onClick={handlePrint} disabled={!ready} className="btn-gold px-10 py-4 text-sm tracking-widest disabled:opacity-50">
          Print (PDF)
        </button>
        <a href="/share" className="text-sm text-charcoal underline underline-offset-4 hover:text-onyx">
          Open the page / Ouvrir la page
        </a>
      </div>
    </main>
  );
}
