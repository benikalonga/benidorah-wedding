'use client';

import { useEffect, useRef, useState } from 'react';
import type { SeatPlan } from '@/lib/seating';
import { useLocale } from '../LocaleProvider';
import type { CameraMode, SeatScene } from './seatScene';

/** The 3D room. Give its parent a size and `position: relative`. */
export default function SeatView3D({
  plan,
  mode,
  progress = 0,
  camera = 'follow',
  onReady,
  onDrag,
  onUnsupported,
}: {
  plan: SeatPlan;
  mode: 'still' | 'walk';
  progress?: number;
  camera?: CameraMode;
  onReady?: () => void;
  onDrag?: () => void;
  /** No WebGL, or the 3D code couldn't be downloaded: show the 2D plan instead. */
  onUnsupported: () => void;
}) {
  const { t, locale } = useLocale();
  const container = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SeatScene | null>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef({ progress, camera, onReady, onDrag, onUnsupported });
  latest.current = { progress, camera, onReady, onDrag, onUnsupported };

  useEffect(() => {
    let cancelled = false;
    let scene: SeatScene | null = null;
    // The numbers are drawn on canvases, so the site's font has to be there first.
    Promise.all([import('./seatScene'), document.fonts?.ready])
      .then(([{ createSeatScene }]) => {
        if (cancelled || !container.current) return;
        scene = createSeatScene(container.current, {
          plan,
          mode,
          labels: { entrance: t('seating.entrance'), couple: t('seating.couple'), dj: t('seating.dj') },
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          onDrag: () => latest.current.onDrag?.(),
        });
        sceneRef.current = scene;
        scene.setProgress(latest.current.progress);
        if (mode === 'walk') scene.setCamera(latest.current.camera);
        setReady(true);
        latest.current.onReady?.();
      })
      .catch((err) => {
        console.warn('3D view unavailable', err);
        if (!cancelled) latest.current.onUnsupported();
      });
    return () => {
      cancelled = true;
      sceneRef.current = null;
      scene?.dispose();
    };
    // `t` changes with `locale`, which redraws the signs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, mode, locale]);

  useEffect(() => sceneRef.current?.setProgress(progress), [progress]);
  useEffect(() => {
    if (mode === 'walk') sceneRef.current?.setCamera(camera);
  }, [camera, mode]);

  return (
    <div className="absolute inset-0 bg-[#17151d]">
      <div
        ref={container}
        className="h-full w-full"
        role="img"
        aria-label={t('seating.pictureAlt').replace('{table}', String(plan.mine?.table))}
      />
      {!ready && (
        <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-ivory/80">
          {t('seating.loading')}
        </p>
      )}
    </div>
  );
}
