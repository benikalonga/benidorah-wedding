'use client';

import type { ReactNode } from 'react';
import * as RadixMenu from '@radix-ui/react-dropdown-menu';
import Button from './Button';
import { IconWhatsApp } from './icons';
import type { Locale } from '@/lib/i18n';

/**
 * The "Send Invitation" (Guests page) / "Resend" (Invited/RSVPs page)
 * button — a single WhatsApp-icon button that, on click, offers a choice
 * of language before opening the wa.me link. The chosen language is also
 * what the guest's personal link opens the site in (see lib/invitation.ts).
 */
export default function WhatsAppSendButton({
  label,
  icon,
  onSend,
  sentAt,
  onClearSent,
}: {
  label: string;
  icon?: ReactNode;
  onSend: (locale: Locale) => void;
  /** When set, the button turns blue to show this guest already got the message. */
  sentAt?: string | null;
  /** Offers "Mark as not sent" in the menu once sent. */
  onClearSent?: () => void;
}) {
  const sentLabel = sentAt ? `${label} sent ${new Date(sentAt).toLocaleDateString()}` : undefined;
  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger asChild>
        <Button
          variant={sentAt ? 'primary' : 'outline'}
          size="sm"
          title={sentLabel}
          aria-label={sentLabel}
          icon={icon ?? <IconWhatsApp width={14} height={14} />}
        >
          {label}
        </Button>
      </RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-[10rem] overflow-hidden rounded-xl border border-onyx/10 bg-white py-1.5 shadow-lg
            data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95
            data-[state=closed]:animate-out data-[state=closed]:fade-out"
        >
          <RadixMenu.Item
            onSelect={() => onSend('en')}
            className="cursor-pointer px-3.5 py-2 text-sm text-onyx outline-none transition-colors hover:bg-ivory data-[highlighted]:bg-ivory"
          >
            Send in English
          </RadixMenu.Item>
          <RadixMenu.Item
            onSelect={() => onSend('fr')}
            className="cursor-pointer px-3.5 py-2 text-sm text-onyx outline-none transition-colors hover:bg-ivory data-[highlighted]:bg-ivory"
          >
            Send in French
          </RadixMenu.Item>
          {sentAt && onClearSent && (
            <RadixMenu.Item
              onSelect={onClearSent}
              className="cursor-pointer border-t border-onyx/10 px-3.5 py-2 text-sm text-charcoal/60 outline-none transition-colors hover:bg-ivory data-[highlighted]:bg-ivory"
            >
              Mark as not sent
            </RadixMenu.Item>
          )}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}
