import { ActivityLogProvider } from '../ActivityLogProvider';
import { LocaleProvider } from '../LocaleProvider';
import type { SeatPlan } from '@/lib/seating';
import DirectionsPage from './DirectionsPage';

/** Shared by the two ways in: a personal link and the QR code page. */
export default function DirectionsShell(props: { plan: SeatPlan; backHref: string; guestId: string | null }) {
  return (
    <LocaleProvider>
      <ActivityLogProvider guestId={props.guestId}>
        <DirectionsPage plan={props.plan} backHref={props.backHref} />
      </ActivityLogProvider>
    </LocaleProvider>
  );
}
