import { ActivityLogProvider } from '../ActivityLogProvider';
import { LocaleProvider } from '../LocaleProvider';
import { locateSeat, type SeatPlan } from '@/lib/seating';
import DirectionsPage from './DirectionsPage';
import NoDirections from './NoDirections';

/** "My seat", shared by the two ways in: a personal link and the QR code page. */
export default function DirectionsShell({
  guestId,
  ...props
}: {
  plan: SeatPlan;
  seatHref: string;
  shareHref: string;
  guestId: string | null;
}) {
  return (
    <LocaleProvider>
      <ActivityLogProvider guestId={guestId}>
        {locateSeat(props.plan) ? <DirectionsPage {...props} /> : <NoDirections {...props} />}
      </ActivityLogProvider>
    </LocaleProvider>
  );
}
