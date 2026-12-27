import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import lottie, { AnimationItem } from 'lottie-web';
import Ola from 'ola';
import { animate as animeAnimate } from 'animejs';
import { CheckCircle2, Download } from 'lucide-react';
import { AppLanguage, DownloadItem } from '../types/idm';
import { formatSpeed } from '../utils/formatters';

interface DynamicIslandProps {
  activeDownloads: DownloadItem[];
  totalCount: number;
  totalSpeedBps: number;
  lang: AppLanguage;
  onClickActive?: () => void;
}

// Lightweight inline Lottie pulse ring JSON (100% offline, zero external requests)
const LOTTIE_PULSE_DATA = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 45,
  w: 36,
  h: 36,
  nm: 'VelotrapPulse',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'Ring',
      sr: 1,
      ks: {
        o: { a: 1, k: [{ t: 0, s: [95] }, { t: 35, s: [0] }, { t: 45, s: [0] }] },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [18, 18, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 1, k: [{ t: 0, s: [45, 45, 100] }, { t: 35, s: [115, 115, 100] }, { t: 45, s: [45, 45, 100] }] },
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          it: [
            { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [24, 24] } },
            { ty: 'st', c: { a: 0, k: [0.04, 0.52, 1, 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 3 } },
            { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
          ],
        },
      ],
      ip: 0,
      op: 45,
      st: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'Core',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [18, 18, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          it: [
            { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [10, 10] } },
            { ty: 'fl', c: { a: 0, k: [0.19, 0.82, 0.35, 1] }, o: { a: 0, k: 100 } },
            { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
          ],
        },
      ],
      ip: 0,
      op: 45,
      st: 0,
    },
  ],
};

export const DynamicIsland: React.FC<DynamicIslandProps> = ({
  activeDownloads,
  totalCount,
  totalSpeedBps,
  lang,
  onClickActive,
}) => {
  const isEn = lang === 'en';
  const isActive = activeDownloads.length > 0;
  const primaryActive = activeDownloads[0] || null;

  // Ola spring-smoothed numeric interpolation for speed and progress
  const olaRef = useRef(Ola({ speed: 0, progress: 0 }, 320));
  const [smoothSpeed, setSmoothSpeed] = useState(0);
  const [smoothProgress, setSmoothProgress] = useState(0);
  const lottieContainerRef = useRef<HTMLDivElement | null>(null);
  const lottieAnimRef = useRef<AnimationItem | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);

  const rawProgress = primaryActive
    ? primaryActive.totalBytes > 0
      ? Math.min(100, Math.round((primaryActive.downloadedBytes / primaryActive.totalBytes) * 100))
      : Math.min(100, Math.round(primaryActive.progress || 0))
    : 0;

  useEffect(() => {
    olaRef.current.speed = totalSpeedBps;
    olaRef.current.progress = rawProgress;

    let rafId = 0;
    let ticks = 0;
    const step = () => {
      setSmoothSpeed(Math.max(0, Math.round(olaRef.current.speed)));
      setSmoothProgress(Math.max(0, Math.min(100, Math.round(olaRef.current.progress))));
      ticks += 1;
      if (ticks < 24) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [totalSpeedBps, rawProgress]);

  // Mount Lottie pulse indicator when active
  useEffect(() => {
    if (!isActive || !lottieContainerRef.current) {
      if (lottieAnimRef.current) {
        lottieAnimRef.current.destroy();
        lottieAnimRef.current = null;
      }
      return;
    }

    lottieAnimRef.current = lottie.loadAnimation({
      container: lottieContainerRef.current,
      renderer: 'svg',
      loop: true,
      autoplay: true,
      animationData: LOTTIE_PULSE_DATA,
    });

    return () => {
      if (lottieAnimRef.current) {
        lottieAnimRef.current.destroy();
        lottieAnimRef.current = null;
      }
    };
  }, [isActive]);

  // Anime.js smooth elastic progress fill inside the Dynamic Island
  useEffect(() => {
    if (!isActive || !progressFillRef.current) return;
    try {
      animeAnimate(progressFillRef.current, {
        width: `${Math.max(6, smoothProgress)}%`,
        duration: 420,
        ease: 'outExpo',
      });
    } catch {
      if (progressFillRef.current) {
        progressFillRef.current.style.width = `${Math.max(6, smoothProgress)}%`;
      }
    }
  }, [isActive, smoothProgress]);

  return (
    <div className="vt-island-stage">
      <motion.button
        type="button"
        layout
        onClick={onClickActive}
        className={`vt-dynamic-island ${isActive ? 'is-active' : 'is-idle'}`}
        transition={{
          type: 'spring',
          stiffness: 420,
          damping: 32,
          mass: 0.75,
        }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        title={isActive ? (isEn ? 'View active downloads' : 'Aktif indirmeleri göster') : 'Velotrap'}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isActive ? (
            <motion.div
              key="island-active"
              className="vt-island-content active"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.18 }}
            >
              <div className="vt-island-lottie" ref={lottieContainerRef} />
              <div className="vt-island-eq" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="vt-island-active-meta">
                <span className="vt-island-title">
                  {primaryActive?.fileName
                    ? primaryActive.fileName.length > 26
                      ? `${primaryActive.fileName.slice(0, 26)}…`
                      : primaryActive.fileName
                    : `${activeDownloads.length} ${isEn ? 'Downloading' : 'İndiriliyor'}`}
                </span>
                <div className="vt-island-mini-bar">
                  <div className="vt-island-mini-fill" ref={progressFillRef} />
                </div>
              </div>
              <span className="vt-island-speed-pill">
                <Download size={10} />
                {smoothSpeed > 0 ? formatSpeed(smoothSpeed, lang) : `${smoothProgress}%`}
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="island-idle"
              className="vt-island-content idle"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.16 }}
            >
              <span className="vt-island-dot" />
              <span className="vt-island-idle-label">
                {isEn ? 'Ready' : 'Hazır'}
              </span>
              <span className="vt-island-sep">•</span>
              <span className="vt-island-count">
                <CheckCircle2 size={11} />
                {totalCount} {isEn ? 'Files' : 'Dosya'}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
};
