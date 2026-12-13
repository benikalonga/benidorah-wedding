'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import Button from './ui/Button';
import Dialog from './ui/Dialog';
import Badge from './ui/Badge';
import { useConfirm } from './ui/ConfirmDialog';
import { Field, Input, Textarea } from './ui/form';
import { IconMessage } from './ui/icons';
import { guestDisplayName, rsvpStatusLabel } from '@/lib/guestExport';
import { isAttending } from '@/lib/tableExport';
import { defaultWeddingSms, fitsOneSms, normalizeSmsPhone, plainPunctuation, smsLength } from '@/lib/sms';

export interface SmsGuest {
  id: string;
  fullName: string;
  partnerName: string | null;
  phoneNumber: string;
  rsvp: { attending: string } | null;
}

interface SendReport {
  sent: number;
  failed: { name: string; reason: string }[];
  skipped: string[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const showError = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest' });

/** "Send SMS" button + popup on the Invited/RSVPs page: one text to all attending guests, or to a picked list. */
export default function SendSmsDialog({ guests }: { guests: SmsGuest[] }) {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(defaultWeddingSms);
  const [allAttending, setAllAttending] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [listOpen, setListOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SendReport | null>(null);

  const sorted = useMemo(() => [...guests].sort((a, b) => a.fullName.localeCompare(b.fullName)), [guests]);
  const visible = sorted.filter((g) => guestDisplayName(g).toLowerCase().includes(search.trim().toLowerCase()));

  const recipients = allAttending ? sorted.filter(isAttending) : sorted.filter((g) => selected.has(g.id));
  const phones = new Set(recipients.map((g) => normalizeSmsPhone(g.phoneNumber)).filter(Boolean));
  const unreachable = recipients.filter((g) => !normalizeSmsPhone(g.phoneNumber));
  const { used, limit } = smsLength(message.trim());
  const tooLong = !fitsOneSms(message.trim());

  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }

  function handleOpenChange(next: boolean) {
    if (sending) return;
    setOpen(next);
    if (next) {
      setError(null);
      setReport(null);
    }
  }

  async function handleSend() {
    const ok = await confirm({
      title: `Send SMS to ${plural(phones.size, 'number', 'numbers')}?`,
      description: `This sends ${phones.size} SMS from your Africa's Talking balance and can't be undone.`,
      confirmLabel: 'Send now',
    });
    if (!ok) return;

    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, allAttending, guestIds: allAttending ? [] : [...selected] }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send the SMS');
        return;
      }
      setReport(data);
      setSelected(new Set());
      if (data.sent) toast.success(`SMS sent to ${plural(data.sent, 'number', 'numbers')}`);
    } catch {
      setError("Connection lost. Some messages may have gone out: check your Africa's Talking dashboard before trying again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        icon={<IconMessage width={14} height={14} />}
        disabled={!guests.length}
        onClick={() => handleOpenChange(true)}
      >
        Send SMS
      </Button>

      <Dialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Send SMS"
        description="One text message to many guests at once."
        footer={
          report ? (
            <Button variant="primary" onClick={() => handleOpenChange(false)}>
              Done
            </Button>
          ) : (
            <>
              <Button variant="ghost" disabled={sending} onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button variant="primary" loading={sending} disabled={!phones.size || !message.trim() || tooLong} onClick={handleSend}>
                Send
              </Button>
            </>
          )
        }
      >
        {report ? (
          <div className="flex flex-col gap-4 text-sm text-onyx" role="status">
            <p>
              Accepted for <span className="font-semibold">{plural(report.sent, 'number', 'numbers')}</span>. Delivery to each
              phone shows in your Africa&apos;s Talking dashboard.
            </p>
            {report.failed.length > 0 && (
              <div>
                <p className="font-medium text-red-700">Not sent ({report.failed.length})</p>
                <ul className="mt-1 space-y-0.5 text-charcoal/70">
                  {report.failed.map((f, i) => (
                    <li key={i}>
                      {f.name}: {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {report.skipped.length > 0 && (
              <div>
                <p className="font-medium">Skipped, phone number incomplete ({report.skipped.length})</p>
                <p className="mt-1 text-charcoal/70">{report.skipped.join(', ')}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <Field
              label="Message"
              hint={`${used}/${limit} characters, 1 SMS per person.${limit < 160 ? ' An emoji or special accent lowers the limit to 70.' : ''}`}
              error={
                tooLong
                  ? `${used}/${limit} characters: too long for one SMS, remove ${used - limit}.${limit < 160 ? ' An emoji or special accent lowers the limit to 70.' : ''}`
                  : undefined
              }
            >
              <Textarea
                rows={5}
                value={message}
                disabled={sending}
                onChange={(e) => setMessage(plainPunctuation(e.target.value))}
              />
            </Field>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-onyx/10 px-4 py-3">
              <input
                type="checkbox"
                checked={allAttending}
                disabled={sending}
                onChange={(e) => setAllAttending(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-champagne-gold"
              />
              <span>
                <span className="block text-sm font-medium text-onyx">Send to all attending</span>
                <span className="block text-xs text-charcoal/55">Attending in full or only one of a couple.</span>
              </span>
            </label>

            {!allAttending && (
              <div className="rounded-xl border border-onyx/15">
                <button
                  type="button"
                  aria-expanded={listOpen}
                  disabled={sending}
                  onClick={() => setListOpen(!listOpen)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-4 py-3 text-left text-sm text-onyx"
                >
                  <span className={selected.size ? '' : 'text-charcoal/50'}>
                    {selected.size ? `${plural(selected.size, 'guest', 'guests')} selected` : 'Choose guests…'}
                  </span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`shrink-0 text-charcoal/50 transition-transform ${listOpen ? 'rotate-180' : ''}`}
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                {listOpen && (
                  <div className="border-t border-onyx/10 p-3">
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label="Search guests"
                        placeholder="Search by name…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                      <Button variant="ghost" size="sm" disabled={!selected.size || sending} onClick={() => setSelected(new Set())}>
                        Clear
                      </Button>
                    </div>
                    <ul className="mt-2 max-h-52 overflow-y-auto">
                      {visible.map((g) => {
                        const reachable = !!normalizeSmsPhone(g.phoneNumber);
                        return (
                          <li key={g.id}>
                            <label
                              className={`flex items-center gap-3 rounded-lg px-2 py-2 text-sm ${
                                reachable ? 'cursor-pointer text-onyx hover:bg-ivory' : 'text-charcoal/40'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={selected.has(g.id)}
                                disabled={!reachable || sending}
                                onChange={() => toggle(g.id)}
                                className="h-4 w-4 shrink-0 accent-champagne-gold"
                              />
                              <span className="min-w-0 flex-1 truncate">{guestDisplayName(g)}</span>
                              {reachable ? (
                                <Badge tone="neutral">{rsvpStatusLabel(g.rsvp?.attending)}</Badge>
                              ) : (
                                <span className="shrink-0 text-xs">No phone number</span>
                              )}
                            </label>
                          </li>
                        );
                      })}
                      {!visible.length && <li className="px-2 py-3 text-sm text-charcoal/50">No guests match.</li>}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="text-sm text-charcoal/60">
              <p>
                {phones.size
                  ? `Goes to ${plural(phones.size, 'phone number', 'phone numbers')}.`
                  : allAttending
                    ? 'No attending guest with a phone number yet.'
                    : 'Choose at least one guest.'}
              </p>
              {unreachable.length > 0 && (
                <p className="mt-1 text-red-700">
                  Phone number incomplete, won&apos;t get it: {unreachable.map(guestDisplayName).join(', ')}
                </p>
              )}
            </div>
            {error && (
              // Below the fold on phones, so bring it into view when it appears.
              <p ref={showError} role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
