'use client';

// Browser side of the admin exports (Invited/RSVPs and Tables pages):
// download an .xlsx, or hand a plain-text list to WhatsApp.

import { toast } from 'sonner';
import type { SheetData, SheetOptions } from 'write-excel-file/universal';

type SheetColumns = NonNullable<SheetOptions<Blob>['columns']>;

export async function downloadXlsx(sheetData: SheetData, columns: SheetColumns, fileName: string) {
  try {
    const { default: writeExcelFile } = await import('write-excel-file/universal');
    const blob = await writeExcelFile(sheetData, { columns }).toBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    // Released a moment later: some browsers cancel a download whose URL
    // is revoked straight after the click.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast.error('Could not create the Excel file');
  }
}

export async function shareOnWhatsApp(text: string) {
  // Copied as well, in case the list is too long for WhatsApp to pre-fill.
  try {
    await navigator.clipboard.writeText(text);
    toast.success('List copied. Choose a chat in WhatsApp, or paste it.');
  } catch {
    // Clipboard can be blocked; the wa.me link below still carries the text.
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

/** e.g. "invited-rsvps-2026-12-05.xlsx" */
export function datedFileName(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10)}.xlsx`;
}
