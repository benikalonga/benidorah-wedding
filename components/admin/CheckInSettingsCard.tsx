'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Button from './ui/Button';
import Card from './ui/Card';
import Skeleton from './ui/Skeleton';
import {
  CHECK_IN_RADIUS_KM,
  CLOSES_AT,
  DEFAULT_OPENS_AT,
  VENUE_LOCATION,
  distanceKm,
  fromVenueTime,
  parseCoordinates,
  toVenueTime,
  type CheckInWindow,
  type Coordinates,
} from '@/lib/checkIn';

const formatCoordinates = (c: Coordinates) => `${c.latitude}, ${c.longitude}`;

const STATUS: Record<CheckInWindow, string> = {
  early: 'Not open yet: guests do not see it.',
  open: 'Open now: guests can check in and share.',
  over: 'Check-in is closed.',
};

/** When guests see "I am PRESENT" and the Share a Moment page, and whether they must be at the venue. */
export default function CheckInSettingsCard() {
  // Edited as South African wall-clock time, wherever the admin's computer is.
  const [opensAt, setOpensAt] = useState('');
  const [requireVenue, setRequireVenue] = useState(true);
  const [venueText, setVenueText] = useState('');
  const [locating, setLocating] = useState(false);
  const [status, setStatus] = useState<CheckInWindow | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  function show(data: { opensAt: string; requireVenue: boolean; venue: Coordinates; window: CheckInWindow }) {
    setOpensAt(toVenueTime(data.opensAt));
    setRequireVenue(data.requireVenue);
    setVenueText(formatCoordinates(data.venue));
    setStatus(data.window);
  }

  useEffect(() => {
    fetch('/api/admin/settings/check-in')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(show)
      .catch(() => setFailed(true));
  }, []);

  // With the rule off the field is hidden, so a typo in it must not block saving.
  const venue = parseCoordinates(venueText) ?? (requireVenue ? null : VENUE_LOCATION);
  const kmFromRealVenue = venue ? distanceKm(venue, VENUE_LOCATION) : 0;

  function fillMyLocation() {
    if (!('geolocation' in navigator)) {
      toast.error('This browser cannot find your location.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setVenueText(`${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
        toast.success(`Location found, accurate to about ${Math.round(coords.accuracy)} m. Press Save to use it.`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === 1 ? 'Allow location for this site in your browser, then try again.' : 'Could not find your location. Please try again.');
      },
      { enableHighAccuracy: true, timeout: 20_000 },
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!venue) {
      toast.error('Enter the location as two numbers, like -26.5264928, 27.9813308.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings/check-in', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opensAt: opensAt ? fromVenueTime(opensAt) : null, requireVenue, venue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not save');
        return;
      }
      show(data);
      toast.success('Saved');
    } catch {
      toast.error('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="max-w-xl">
      <h2 className="text-base font-semibold text-onyx">Check-in and Share a Moment</h2>
      <p className="mt-1 text-sm text-charcoal/70">
        Choose when guests see the &quot;I am PRESENT&quot; button on their invitation and can use the page behind the QR code.
      </p>

      {failed ? (
        <p className="mt-4 text-sm text-red-600">Could not load these settings. Please reload the page.</p>
      ) : !status ? (
        <Skeleton className="mt-4 h-40 w-full" />
      ) : (
        <form onSubmit={handleSave} className="mt-5 flex flex-col gap-5">
          <p className={`rounded-xl px-4 py-3 text-sm ${status === 'open' ? 'bg-green-50 text-green-800' : 'bg-onyx/[0.04] text-onyx'}`}>
            {STATUS[status]}
          </p>

          <label className="flex flex-col gap-1.5 text-sm font-medium text-onyx">
            Visible from
            <input
              type="datetime-local"
              required
              value={opensAt}
              max={toVenueTime(CLOSES_AT)}
              onChange={(e) => setOpensAt(e.target.value)}
              className="w-full max-w-xs rounded-xl border border-onyx/15 bg-white px-3 py-2.5 text-base font-normal text-onyx sm:text-sm"
            />
            <span className="text-xs font-normal text-charcoal/70">South African time. Check-in closes on 24 December 2026 at 06:00.</span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 text-sm text-onyx">
            <input
              type="checkbox"
              checked={requireVenue}
              onChange={(e) => setRequireVenue(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-champagne-gold"
            />
            <span>
              <span className="font-medium">Check that guests are within {CHECK_IN_RADIUS_KM} km of the venue</span>
              <span className="mt-0.5 block text-xs text-charcoal/70">
                Guests further away see a warning, and can still confirm they are present. If unticked, nobody is asked for their location.
              </span>
            </span>
          </label>

          {requireVenue && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="check-in-venue" className="text-sm font-medium text-onyx">
                Venue location for check-in
              </label>
              <input
                id="check-in-venue"
                type="text"
                required
                autoComplete="off"
                value={venueText}
                onChange={(e) => setVenueText(e.target.value)}
                className="w-full max-w-xs rounded-xl border border-onyx/15 bg-white px-3 py-2.5 text-base text-onyx sm:text-sm"
              />
              <p className="text-xs text-charcoal/70">
                Coordinates, as copied from Google Maps. This does not change the address shown to guests.
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button variant="outline" size="sm" type="button" loading={locating} onClick={fillMyLocation}>
                  Use my current location
                </Button>
                {venue && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${venue.latitude},${venue.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-onyx underline underline-offset-4"
                  >
                    View on map
                  </a>
                )}
              </div>
              {kmFromRealVenue >= 0.5 && (
                <p className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  This is {kmFromRealVenue.toFixed(1)} km from Suitability Gardens. Change it back before the wedding, or guests there will be told they are too far away.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" type="submit" loading={saving}>
              Save
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setOpensAt(toVenueTime(DEFAULT_OPENS_AT));
                setRequireVenue(true);
                setVenueText(formatCoordinates(VENUE_LOCATION));
              }}
            >
              Use wedding day settings
            </Button>
          </div>
        </form>
      )}

      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-onyx/10 pt-4 text-sm">
        <a href="/share/qr" target="_blank" className="text-onyx underline underline-offset-4">
          QR code to print
        </a>
        <a href="/share" target="_blank" className="text-onyx underline underline-offset-4">
          Share a Moment page
        </a>
      </div>
    </Card>
  );
}
