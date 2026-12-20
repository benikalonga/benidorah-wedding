'use client';

import { useState } from 'react';
import { useLocale } from '../LocaleProvider';
import { useActivityLog } from '../ActivityLogProvider';
import { MIN_NAME_LENGTH } from '@/lib/guestSearch';

interface SearchResult {
  name: string;
  token: string;
}

/** One field for both: six digits are a unique code, anything else searches invitation names. */
export default function FindInvitation({ onFound }: { onFound: () => void }) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [more, setMore] = useState(false);

  async function open(credentials: { code: string } | { token: string }, notFoundKey: string) {
    const res = await fetch('/api/share/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    if (res.ok) {
      logAction('share_guest_found', { by: 'code' in credentials ? 'code' : 'name' });
      onFound();
    } else {
      setError(res.status === 429 ? 'share.busy' : notFoundKey);
    }
  }

  async function search(name: string) {
    const res = await fetch('/api/share/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return setError(res.status === 429 ? 'share.busy' : 'share.error');
    const data = await res.json();
    setResults(data.results);
    setMore(data.more);
    if (!data.results.length) setError('share.nameNotFound');
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError('share.error');
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = value.trim();
    const digits = text.replace(/[\s-]/g, '');
    setResults([]);
    if (/^\d+$/.test(digits)) {
      if (digits.length !== 6) return setError('share.codeLength');
      run(() => open({ code: digits }, 'share.codeNotFound'));
    } else if (text.length < MIN_NAME_LENGTH) {
      setError('share.nameTooShort');
    } else {
      run(() => search(text));
    }
  }

  return (
    <div className="hairline-gold mx-auto mt-6 max-w-md p-6 sm:p-8">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <label className="block text-center">
          <span className="text-sm text-charcoal/80">{t('share.findLabel')}</span>
          <input
            type="text"
            autoComplete="off"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            placeholder={t('share.findPlaceholder')}
            maxLength={100}
            className="field-underline mt-4 text-center text-base"
          />
        </label>
        <button type="submit" disabled={busy || !value.trim()} className="btn-gold px-6 py-4 text-sm tracking-widest disabled:opacity-50">
          {busy ? t('share.searching') : t('share.find')}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-4 text-center text-sm text-red-700">
          {t(error)}
        </p>
      )}

      {results.length > 0 && (
        <div className="mt-6">
          <p className="text-center text-sm text-charcoal/70">{t('share.pickName')}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {results.map((r) => (
              <li key={r.token}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => open({ token: r.token }, 'share.expired'))}
                  className="w-full border border-charcoal/15 px-4 py-3 text-left text-sm text-onyx transition-colors hover:border-champagne-gold disabled:opacity-50"
                >
                  {r.name}
                </button>
              </li>
            ))}
          </ul>
          {more && <p className="mt-3 text-center text-xs text-charcoal/60">{t('share.moreResults')}</p>}
        </div>
      )}
    </div>
  );
}
