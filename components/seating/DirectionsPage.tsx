'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { METERS_PER_UNIT, currentStep, locateSeat, type SeatPlan } from '@/lib/seating';
import GuestMenu from '../GuestMenu';
import LocaleToggle from '../LocaleToggle';
import { useLocale } from '../LocaleProvider';
import { useActivityLog } from '../ActivityLogProvider';
import FloorPlan2D from './FloorPlan2D';
import SeatView3D from './SeatView3D';
import type { CameraMode } from './seatScene';
import { seatsLabel, tableLabel } from './seatText';

const WALKING_METERS_PER_SECOND = 1.7;

/** "Direct Me": the walk from the main entrance to the guest's seat, in 3D or on the 2D plan. */
export default function DirectionsPage({ plan, seatHref, shareHref }: { plan: SeatPlan; seatHref: string; shareHref: string }) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  // The page only opens for a guest whose seat is on the plan.
  const { route, table } = useMemo(() => locateSeat(plan)!, [plan]);
  const seconds = (route.total * METERS_PER_UNIT) / WALKING_METERS_PER_SECOND;

  const [view, setView] = useState<'3d' | '2d'>('3d');
  const [no3d, setNo3d] = useState(false);
  const [camera, setCamera] = useState<CameraMode>('follow');
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      setProgress((p) => Math.min(1, p + dt / seconds));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, seconds]);

  useEffect(() => {
    if (progress >= 1) setPlaying(false);
  }, [progress]);

  // Sets off by itself the first time, unless the phone asks for less motion.
  const handleReady = useCallback(() => {
    if (started.current) return;
    started.current = true;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true);
  }, []);

  const handleUnsupported = useCallback(() => {
    setNo3d(true);
    setView('2d');
    handleReady();
  }, [handleReady]);

  function handlePlay() {
    if (playing) return setPlaying(false);
    if (progress >= 1) {
      setProgress(0);
      setCamera('follow');
    }
    setPlaying(true);
  }

  const mine = plan.mine!;
  const stepIndex = currentStep(route, progress);
  const step = route.steps[stepIndex];
  const big = route.steps.some((s) => s.kind === 'bigRoom');
  const stepText = t(`seating.steps.${step.kind === 'aisle' ? (big ? 'aisleBig' : 'aisleSmall') : step.kind}`)
    .replace('{table}', String(table.number))
    .replace('{seats}', seatsLabel(t, mine).toLowerCase());
  const arrived = step.kind === 'arrive';

  const viewSwitch = !no3d && (
    <div role="group" aria-label={t('seating.viewAria')} className="flex border border-ivory/30">
      {(['2d', '3d'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => {
            setView(v);
            logAction('seat_view', { view: v });
          }}
          className={`min-h-11 px-3 text-sm font-semibold ${view === v ? 'bg-ivory text-onyx' : 'text-ivory hover:bg-ivory/10'}`}
        >
          {t(`seating.view${v}`)}
        </button>
      ))}
    </div>
  );

  return (
    <main className="fixed inset-0 flex flex-col bg-[#17151d] text-ivory">
      <header className="flex items-center justify-between gap-4 px-4 py-3">
        <h1>
          <span className="sr-only">{t('seating.pageTitle')}: </span>
          <span className="section-title block text-2xl">{seatsLabel(t, mine)}</span>
          <span className="mt-1 block text-sm text-ivory/80">{tableLabel(t, table.number)}</span>
        </h1>
        <LocaleToggle variant="dark" />
      </header>

      {view === '3d' ? (
        <>
          <div className="relative min-h-0 flex-1">
            <SeatView3D
              plan={plan}
              mode="walk"
              progress={progress}
              camera={camera}
              onReady={handleReady}
              onDrag={() => setCamera('free')}
              onUnsupported={handleUnsupported}
            />
          </div>
          <div className="flex flex-wrap justify-center gap-2 px-4 py-2">
            {viewSwitch}
            {camera !== 'follow' && <ViewButton onClick={() => setCamera('follow')}>{t('seating.follow')}</ViewButton>}
            {camera === 'follow' && <ViewButton onClick={() => setCamera('overview')}>{t('seating.overview')}</ViewButton>}
          </div>
        </>
      ) : (
        <TransformWrapper minScale={1} maxScale={6} onTransformed={(_, { scale }) => setZoomed(scale > 1.05)}>
          {({ zoomToElement, resetTransform }) => (
            <>
              <div className="relative min-h-0 flex-1">
                <div className="absolute inset-0">
                  <TransformComponent
                    wrapperStyle={{ width: '100%', height: '100%' }}
                    contentStyle={{ width: '100%', height: '100%' }}
                  >
                    <FloorPlan2D plan={plan} progress={progress} />
                  </TransformComponent>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-2 px-4 py-2">
                {viewSwitch}
                {zoomed ? (
                  <ViewButton onClick={() => resetTransform()}>{t('seating.overview')}</ViewButton>
                ) : (
                  <ViewButton onClick={() => zoomToElement('my-seat', 3.2)}>{t('seating.zoomSeat')}</ViewButton>
                )}
              </div>
            </>
          )}
        </TransformWrapper>
      )}

      <footer className="border-t border-ivory/15 bg-onyx px-4 py-3">
        <div className="mx-auto max-w-xl">
          {no3d && <p className="mb-2 text-sm text-ivory/80">{t('seating.no3d')}</p>}
          <div className="flex min-h-14 items-center gap-3" aria-live="polite">
            <StepIcon kind={step.kind} />
            <div>
              <p className="text-base font-semibold">{stepText}</p>
              {!arrived && (
                <p className="text-sm text-ivory/70">
                  {t('seating.stepOf')
                    .replace('{step}', String(stepIndex + 1))
                    .replace('{total}', String(route.steps.length))}
                </p>
              )}
            </div>
          </div>
          <div className="mt-2 flex items-center gap-4">
            <button type="button" onClick={handlePlay} className={`min-h-12 min-w-28 px-5 text-sm font-bold ${arrived ? 'border border-ivory/40' : 'btn-gold'}`}>
              {t(playing ? 'seating.pause' : progress >= 1 ? 'seating.replay' : 'seating.play')}
            </button>
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              onChange={(e) => {
                setPlaying(false);
                setProgress(Number(e.target.value) / 1000);
              }}
              aria-label={t('seating.progress')}
              aria-valuetext={stepText}
              className="h-11 flex-1 accent-champagne-gold-light"
            />
          </div>
          {arrived && (
            <a
              href={`${shareHref}#photos`}
              onClick={() => logAction('seat_to_photos')}
              className="btn-gold mt-3 flex min-h-12 items-center justify-center px-6 text-base"
            >
              {t('guide.shareTitle')}
            </a>
          )}
        </div>
      </footer>
      <GuestMenu inline active="seat" seatHref={seatHref} shareHref={shareHref} />
    </main>
  );
}

function ViewButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 border border-ivory/30 px-4 text-sm font-semibold text-ivory hover:border-champagne-gold-light hover:text-champagne-gold-light"
    >
      {children}
    </button>
  );
}

const STEP_PATHS: Record<string, string> = {
  left: 'M19 19v-5a4 4 0 0 0-4-4H5m5-5-5 5 5 5',
  right: 'M5 19v-5a4 4 0 0 1 4-4h10m-5-5 5 5-5 5',
  arrive: 'm5 12.5 4.5 4.5L19 7.5',
};

function StepIcon({ kind }: { kind: string }) {
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-champagne-gold text-onyx">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={STEP_PATHS[kind] ?? 'M12 20V4m-6 6 6-6 6 6'} />
      </svg>
    </span>
  );
}
