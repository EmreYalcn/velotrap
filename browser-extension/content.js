(function () {
  if (window.__IDM_PRO_CONTENT_LOADED__) return;
  window.__IDM_PRO_CONTENT_LOADED__ = true;

  let activeVideo = null;
  let isHoveringWidget = false;
  let isDropdownOpen = false;
  let isDismissedForPage = false;
  let selectedConnections = 16;
  let activeMode = 'video'; // 'video' | 'audio'
  let currentAnalysis = null;
  let currentCtx = null;
  let hideTimeout = null;

  const localAnalysisCache = new Map();
  const capturedFrameStreams = new Set();
  const boundVideos = new WeakSet();
  const IDM_DIRECT_API = 'http://127.0.0.1:46890';

  async function directApiFallback(payload) {
    try {
      if (payload.type === 'FOCUS_IDM_APP') {
        const r = await fetch(`${IDM_DIRECT_API}/api/focus`, { method: 'POST' });
        return await r.json();
      }
      if (payload.type === 'ANALYZE_VIDEO') {
        const extraStreams = Array.isArray(payload.extraStreams)
          ? payload.extraStreams.map((u) => ({
              url: u,
              ext: String(u).toLowerCase().includes('.m3u8') ? 'm3u8' : 'mp4',
            }))
          : [];
        const r = await fetch(`${IDM_DIRECT_API}/api/analyze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: payload.url,
            videoSrc: payload.videoSrc || '',
            pageUrl: payload.pageUrl || window.location.href,
            title: payload.title || document.title || 'Video',
            headers: {
              Referer: window.location.href,
              'User-Agent': navigator.userAgent,
            },
            sniffedStreams: extraStreams,
          }),
        });
        return await r.json();
      }
      if (payload.type === 'START_DOWNLOAD') {
        const r = await fetch(`${IDM_DIRECT_API}/api/add`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: payload.url,
            fileName: payload.fileName,
            connectionsCount: payload.connectionsCount || 16,
            sourceType: payload.sourceType || 'yt-dlp',
            videoFormatId: payload.videoFormatId,
            videoResolution: payload.videoResolution,
            totalBytes: payload.totalBytes,
            pageUrl: payload.pageUrl || window.location.href,
            fallbackStreamUrls: payload.fallbackStreamUrls || [],
            headers: {
              Referer: window.location.href,
              'User-Agent': navigator.userAgent,
              ...(payload.headers || {}),
            },
            focusWindow: Boolean(payload.focusWindow),
            autoStart: true,
            clipRange: payload.clipRange,
          }),
        });
        return await r.json();
      }
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Connection failed' };
    }
    return { ok: false };
  }

  function sendIdmMessage(payload, callback) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
        chrome.runtime.sendMessage(payload, (res) => {
          const lastErr = chrome.runtime.lastError;
          if (!lastErr && res && res.ok) {
            if (callback) callback(res);
            return;
          }
          directApiFallback(payload).then((fallbackRes) => {
            if (callback) callback(fallbackRes);
          });
        });
        return;
      }
    } catch {
      // Extension context invalidated -> use direct HTTP bridge
    }
    directApiFallback(payload).then((fallbackRes) => {
      if (callback) callback(fallbackRes);
    });
  }

  // Listen for stream URLs intercepted by page-hook.js (fetch / XHR / player configs)
  window.addEventListener('message', (event) => {
    const data = event && event.data;
    if (data && typeof data.__idmProSniffedUrl === 'string') {
      const u = data.__idmProSniffedUrl;
      if (!capturedFrameStreams.has(u)) {
        capturedFrameStreams.add(u);
        try {
          if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
            chrome.runtime.sendMessage({
              type: 'REPORT_SNIFFED_STREAM',
              url: u,
            });
          }
        } catch {}
      }
    }
  });

  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg && msg.type === 'IDM_STREAMS_UPDATED' && Array.isArray(msg.streams)) {
          for (const s of msg.streams) {
            if (s && s.url) capturedFrameStreams.add(s.url);
          }
        }
      });
    }
  } catch {}

  let contentLang = 'tr';

  const I18N_CONTENT = {
    tr: {
      downloadVideo: 'İndir',
      triggerTitle: 'Kalite Seçerek Video veya MP3 İndir',
      quickMp3Title: 'Tek Tıkla 320kbps MP3 Olarak İndir',
      videoReady: 'Video Hazır',
      statusReady: 'Hazır',
      statusRealQualities: '✓ Gerçek Kaliteler',
      statusUpdated: '✓ Boyutlar Güncellendi',
      tabVideo: '🎬 Video Kaliteleri',
      tabAudio: '🎵 MP3 / Ses İndir',
      collapseWidget: 'Bu sayfada kapat (F5 ile tekrar açılır)',
      expandWidget: 'Velotrap İndiriciyi Aç',
      dragHandle: 'Taşımak için basılı tutup sürükleyin (Sıfırlamak için çift tıklayın)',
      closeMenu: 'Menüyü Kapat',
      connSpeed: 'Bağlantılar:',
      engineFooter: 'Velotrap Evrensel Motor',
      openApp: "Velotrap'ı Aç ↗",
      autoBadge: 'OTO',
      bestQualityTag: 'EnYuksekKalite',
      downloadNow: 'Hemen İndir',
      sendingMp3: '⏳ MP3 İndiriliyor...',
      sendingVideo: '⏳ Velotrap’a Gönderildi...',
      sentMp3: '✓ MP3 İndiriliyor!',
      sentVideo: '✓ İndiriliyor',
      appOffline: '⚠️ Velotrap Açık Değil!',
      // Presets
      pBestRes: 'En Yüksek Kalite (Videodaki En Üst Kalite)',
      pBestNote: 'Videoda mevcut en yüksek çözünürlüğü (4K/1440p/1080p/720p) otomatik indirir',
      p4kRes: '4K Ultra HD (2160p)',
      p4kNote: 'Maksimum ultra net çözünürlük (Varsa 4K, yoksa en üst)',
      p2kRes: '2K QHD (1440p)',
      p2kNote: 'Yüksek çözünürlük (Varsa 1440p, yoksa en üst)',
      pFhdRes: '1080p Full HD (Varsa 1080p, yoksa en üst)',
      pFhdNote: 'MP4 Video + Ses (H.264 Tam Uyumlu)',
      pHdRes: '720p HD Kalite',
      pHdNote: 'MP4 Video + Ses (H.264 Tam Uyumlu)',
      pSdRes: '480p SD Kalite',
      pSdNote: 'MP4 Video + Ses (Standart Kalite)',
      pLowRes: '360p Düşük Boyut',
      pLowNote: 'MP4 Video + Ses (Hızlı & Düşük Veri)',
      pMp3StudioRes: 'MP3 Ses (320 kbps Stüdyo Kalitesi)',
      pMp3StudioNote: 'Videoyu doğrudan 320 kbps MP3 ses dosyasına dönüştürür',
      pMp3StdRes: 'MP3 Ses (192 kbps Standart)',
      pMp3StdNote: 'Videoyu kompakt MP3 ses dosyasına dönüştürür',
      pM4aRes: 'M4A / AAC Ses (256 kbps Orijinal)',
      pM4aNote: 'Yüksek kalite AAC ses çıkarıcı',
      pWavRes: 'WAV Ses (Kayıpsız PCM)',
      pWavNote: 'Sıkıştırmasız stüdyo WAV ses dosyası',
      clipTitle: '✂️ Bölüm Kırp (Clip)',
      clipOff: 'Kapalı',
      clipOn: 'Açık',
      clipStartLabel: 'Başlangıç:',
      clipEndLabel: 'Bitiş:',
      clipNowBtn: '📍 Şu An',
      clipEndNowBtn: '🏁 Şu An',
    },
    en: {
      downloadVideo: 'Download',
      triggerTitle: 'Download Video or MP3 with Quality Selection',
      quickMp3Title: '1-Click 320kbps MP3 Download',
      videoReady: 'Video Ready',
      statusReady: 'Ready',
      statusRealQualities: '✓ Real Qualities',
      statusUpdated: '✓ Sizes Updated',
      tabVideo: '🎬 Video Qualities',
      tabAudio: '🎵 Download MP3 / Audio',
      collapseWidget: 'Close on this page (refresh to restore)',
      expandWidget: 'Expand Velotrap Downloader',
      dragHandle: 'Click and drag to move (Double-click to reset)',
      closeMenu: 'Close Menu',
      connSpeed: 'Links:',
      engineFooter: 'Velotrap Universal Engine',
      openApp: 'Open Velotrap ↗',
      autoBadge: 'AUTO',
      bestQualityTag: 'BestQuality',
      downloadNow: 'Download',
      sendingMp3: '⏳ Downloading MP3...',
      sendingVideo: '⏳ Sent to Velotrap...',
      sentMp3: '✓ Downloading MP3!',
      sentVideo: '✓ Downloading',
      appOffline: '⚠️ Velotrap Not Open!',
      clipTitle: '✂️ Clip & Download',
      clipOff: 'Off',
      clipOn: 'Active',
      clipStartLabel: 'Start:',
      clipEndLabel: 'End:',
      clipNowBtn: '📍 Current',
      clipEndNowBtn: '🏁 Current',
      // Presets
      pBestRes: 'Highest Quality (Best Available in Video)',
      pBestNote: 'Auto downloads highest available resolution (4K/1440p/1080p/720p)',
      p4kRes: '4K Ultra HD (2160p)',
      p4kNote: 'Maximum crisp resolution (4K if available)',
      p2kRes: '2K QHD (1440p)',
      p2kNote: 'Studio resolution (1440p if available)',
      pFhdRes: '1080p Full HD (or highest available)',
      pFhdNote: 'MP4 Video + Audio (H.264 Compatible)',
      pHdRes: '720p HD Quality',
      pHdNote: 'MP4 Video + Audio (H.264 Compatible)',
      pSdRes: '480p SD Quality',
      pSdNote: 'MP4 Video + Audio (Standard Quality)',
      pLowRes: '360p Data Saver',
      pLowNote: 'MP4 Video + Audio (Fast & Low Data)',
      pMp3StudioRes: 'MP3 Audio (320 kbps Studio Quality)',
      pMp3StudioNote: 'Directly converts video to 320 kbps MP3 audio file',
      pMp3StdRes: 'MP3 Audio (192 kbps Standard)',
      pMp3StdNote: 'Converts video to compact MP3 audio file',
      pM4aRes: 'M4A / AAC Audio (256 kbps Original)',
      pM4aNote: 'High quality AAC audio extractor',
      pWavRes: 'WAV Audio (Lossless PCM)',
      pWavNote: 'Studio quality raw uncompressed audio',
    },
  };

  function t(key) {
    const dict = I18N_CONTENT[contentLang] || I18N_CONTENT.tr;
    return dict[key] || I18N_CONTENT.tr[key] || '';
  }

  /**
   * Instant Preset Options — Shown in 0ms the instant the user clicks "Videoyu İndir"!
   * Works with yt-dlp's smart height/codec selectors AND HLS/Direct stream fallbacks.
   */
  function getInstantDefaultAnalysis(ctx) {
    return {
      url: ctx.url,
      title: ctx.title || 'Video',
      extractor: 'instant',
      headers: { Referer: ctx.pageUrl },
      formats: [
        {
          formatId: 'best',
          ext: 'mp4',
          resolution: t('pBestRes'),
          note: t('pBestNote'),
          isAudioOnly: false,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'height:2160',
          ext: 'mp4',
          resolution: t('p4kRes'),
          note: t('p4kNote'),
          isAudioOnly: false,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'height:1440',
          ext: 'mp4',
          resolution: t('p2kRes'),
          note: t('p2kNote'),
          isAudioOnly: false,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'height:1080',
          ext: 'mp4',
          resolution: t('pFhdRes'),
          note: t('pFhdNote'),
          isAudioOnly: false,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'height:720',
          ext: 'mp4',
          resolution: t('pHdRes'),
          note: t('pHdNote'),
          isAudioOnly: false,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'height:480',
          ext: 'mp4',
          resolution: t('pSdRes'),
          note: t('pSdNote'),
          isAudioOnly: false,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'height:360',
          ext: 'mp4',
          resolution: t('pLowRes'),
          note: t('pLowNote'),
          isAudioOnly: false,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'audio:mp3:320',
          ext: 'mp3',
          resolution: t('pMp3StudioRes'),
          note: t('pMp3StudioNote'),
          isAudioOnly: true,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'audio:mp3:192',
          ext: 'mp3',
          resolution: t('pMp3StdRes'),
          note: t('pMp3StdNote'),
          isAudioOnly: true,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'audio:m4a:256',
          ext: 'm4a',
          resolution: t('pM4aRes'),
          note: t('pM4aNote'),
          isAudioOnly: true,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
        {
          formatId: 'audio:wav:0',
          ext: 'wav',
          resolution: t('pWavRes'),
          note: t('pWavNote'),
          isAudioOnly: true,
          needsMerge: true,
          protocol: 'yt-dlp',
        },
      ],
    };
  }

  // Only render the floating UI overlay in the top-level window.
  // In sub-frames / iframes, stream sniffing and reporting to background is active,
  // but we do NOT render a separate floating widget to avoid duplicates, traps, or clicks being blocked.
  if (window.self !== window.top) {
    return;
  }

  // Claim single-instance ownership in DOM so any older reloaded extension script shuts itself down
  const VELOTRAP_INSTANCE_ID = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  document.documentElement.dataset.velotrapInstanceId = VELOTRAP_INSTANCE_ID;

  // Clean up any stale host left from a previous extension reload
  document.querySelectorAll('#idm-pro-extension-host').forEach((oldHost) => {
    try {
      oldHost.remove();
    } catch {}
  });

  // Create Shadow DOM host for complete CSS isolation
  const host = document.createElement('div');
  host.id = 'idm-pro-extension-host';
  host.dataset.velotrapInstance = VELOTRAP_INSTANCE_ID;

  function isStaleInstance() {
    if (typeof chrome !== 'undefined' && (!chrome.runtime || !chrome.runtime.id)) {
      return true;
    }
    return document.documentElement.dataset.velotrapInstanceId !== VELOTRAP_INSTANCE_ID;
  }

  function cleanupIfStale() {
    if (!isStaleInstance()) return false;
    try {
      host.remove();
    } catch {}
    return true;
  }
  Object.assign(host.style, {
    position: 'fixed',
    top: '0px',
    left: '0px',
    width: '100vw',
    height: '100vh',
    zIndex: '2147483647',
    pointerEvents: 'none',
    overflow: 'visible',
  });
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = `
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
    }

    .idm-widget {
      position: fixed;
      z-index: 2147483647;
      pointer-events: auto !important;
      display: none;
      flex-direction: column;
      align-items: flex-end;
      user-select: none;
      filter: drop-shadow(0 8px 24px rgba(0, 0, 0, 0.65));
      transition: filter 0.15s ease;
      touch-action: manipulation;
    }

    .idm-widget,
    .idm-widget * {
      pointer-events: auto !important;
    }

    .idm-widget.visible {
      display: flex;
    }

    .idm-widget.dragging {
      opacity: 0.95;
      cursor: grabbing !important;
      transition: none !important;
      filter: drop-shadow(0 12px 30px rgba(59, 130, 246, 0.45));
    }

    .idm-bar {
      display: inline-flex;
      align-items: center;
      height: 26px;
      padding: 0 2px;
      background: linear-gradient(155deg, rgba(255, 255, 255, 0.14) 0%, rgba(18, 24, 30, 0.56) 55%, rgba(10, 15, 18, 0.68) 100%);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-top-color: rgba(255, 255, 255, 0.48);
      border-radius: 9999px;
      overflow: hidden;
      backdrop-filter: blur(22px) saturate(180%);
      -webkit-backdrop-filter: blur(22px) saturate(180%);
      box-shadow: 0 10px 28px -8px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.26);
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }

    .idm-bar:hover {
      border-color: rgba(255, 255, 255, 0.34);
      border-top-color: rgba(255, 255, 255, 0.58);
    }

    .idm-drag-handle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0 6px 0 8px;
      height: 24px;
      color: rgba(255, 255, 255, 0.42);
      cursor: grab;
      user-select: none;
      background: transparent;
      border-right: 1px solid rgba(255, 255, 255, 0.12);
      transition: color 0.15s, background 0.15s;
    }

    .idm-drag-handle:hover {
      color: rgba(255, 255, 255, 0.92);
      background: rgba(255, 255, 255, 0.08);
    }

    .idm-drag-handle:active,
    .idm-widget.dragging .idm-drag-handle {
      cursor: grabbing !important;
    }

    .idm-collapse-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      padding-right: 2px;
      background: transparent;
      color: rgba(255, 255, 255, 0.52);
      border: none;
      border-left: 1px solid rgba(255, 255, 255, 0.12);
      font-size: 11px;
      cursor: pointer;
      transition: color 0.15s, background 0.15s;
    }

    .idm-collapse-btn:hover {
      color: #fca5a5;
      background: rgba(239, 68, 68, 0.2);
    }

    .idm-mini-pill {
      display: none;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      background: linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 41, 59, 0.96));
      border: 1px solid rgba(99, 102, 241, 0.65);
      border-radius: 9999px;
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      cursor: grab;
      backdrop-filter: blur(12px);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6);
      transition: border-color 0.15s, box-shadow 0.15s;
      user-select: none;
      touch-action: none;
    }

    .idm-mini-pill:hover {
      border-color: #38bdf8;
      box-shadow: 0 6px 20px rgba(56, 189, 248, 0.35);
    }

    .idm-mini-pill:active,
    .idm-widget.dragging .idm-mini-pill {
      cursor: grabbing !important;
    }

    .idm-mini-drag {
      display: inline-flex;
      align-items: center;
      color: rgba(255, 255, 255, 0.4);
      cursor: grab;
      margin-right: 1px;
    }

    .idm-mini-drag:hover {
      color: #38bdf8;
    }

    .idm-mini-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 17px;
      height: 17px;
      background: linear-gradient(135deg, #f59e0b, #ef4444);
      border-radius: 50%;
      font-size: 10px;
      box-shadow: 0 0 8px rgba(245, 158, 11, 0.5);
    }

    .idm-mini-label {
      letter-spacing: 0.3px;
      color: #f1f5f9;
    }

    .idm-mini-expand-icon {
      font-size: 10px;
      color: #38bdf8;
      opacity: 0.8;
      margin-left: 2px;
    }

    .idm-widget.collapsed .idm-bar,
    .idm-widget.collapsed .idm-dropdown {
      display: none !important;
    }

    .idm-widget.collapsed .idm-mini-pill {
      display: inline-flex !important;
    }

    .idm-dd-drag-indicator {
      display: inline-flex;
      align-items: center;
      color: rgba(255, 255, 255, 0.35);
      cursor: grab;
      padding: 0 4px;
    }

    .idm-dd-drag-indicator:hover {
      color: #38bdf8;
    }

    .idm-dd-close-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 4px;
      color: #94a3b8;
      font-size: 11px;
      cursor: pointer;
      transition: background 0.12s, color 0.12s;
    }

    .idm-dd-close-btn:hover {
      background: rgba(239, 68, 68, 0.3);
      color: #fca5a5;
    }

    .idm-main-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 0 9px;
      height: 24px;
      background: transparent;
      color: rgba(255, 255, 255, 0.94);
      border: none;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      letter-spacing: 0.15px;
      transition: background 0.15s, color 0.15s;
    }

    .idm-main-btn:hover {
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
    }

    .idm-quick-mp3-btn {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 0 8px;
      height: 24px;
      background: transparent;
      color: rgba(255, 255, 255, 0.78);
      border: none;
      border-left: 1px solid rgba(255, 255, 255, 0.12);
      font-size: 10.5px;
      font-weight: 600;
      cursor: pointer;
      letter-spacing: 0.2px;
      transition: background 0.15s, color 0.15s;
    }

    .idm-quick-mp3-btn:hover {
      background: rgba(255, 255, 255, 0.14);
      color: #ffffff;
    }

    .idm-logo-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 14px;
      background: rgba(255, 255, 255, 0.14);
      border-radius: 9999px;
      font-size: 9px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
    }

    .idm-caret {
      font-size: 9px;
      opacity: 0.75;
      margin-left: 1px;
      transition: transform 0.15s;
    }

    .idm-widget.open .idm-caret {
      transform: rotate(180deg);
    }

    .idm-dropdown {
      margin-top: 8px;
      width: 356px;
      max-height: 410px;
      background: linear-gradient(155deg, rgba(255, 255, 255, 0.10) 0%, rgba(16, 22, 28, 0.74) 55%, rgba(10, 15, 18, 0.84) 100%);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-top-color: rgba(255, 255, 255, 0.44);
      border-radius: 16px;
      overflow: hidden;
      display: none;
      flex-direction: column;
      color: #f8fafc;
      backdrop-filter: blur(26px) saturate(185%);
      -webkit-backdrop-filter: blur(26px) saturate(185%);
      box-shadow: 0 22px 48px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.24), inset 0 -1px 0 rgba(255, 255, 255, 0.05);
    }

    .idm-widget.open .idm-dropdown {
      display: flex;
    }

    .idm-dd-header {
      padding: 11px 12px;
      background: rgba(255, 255, 255, 0.04);
      border-bottom: 1px solid rgba(255, 255, 255, 0.10);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .idm-dd-title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .idm-video-title {
      font-size: 12px;
      font-weight: 600;
      color: #f8fafc;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
    }

    .idm-scan-badge {
      font-size: 10px;
      color: #94c73d;
      background: rgba(148, 199, 61, 0.14);
      border: 1px solid rgba(148, 199, 61, 0.3);
      padding: 2px 7px;
      border-radius: 99px;
      white-space: nowrap;
    }

    .idm-mode-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      background: rgba(255, 255, 255, 0.06);
      padding: 3px;
      border-radius: 9999px;
      border: 1px solid rgba(255, 255, 255, 0.10);
    }

    .idm-mode-tab {
      padding: 5px 8px;
      border-radius: 9999px;
      border: 1px solid transparent;
      background: transparent;
      color: rgba(255, 255, 255, 0.65);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: all 0.18s ease;
    }

    .idm-mode-tab:hover {
      color: #ffffff;
    }

    .idm-mode-tab.active-video,
    .idm-mode-tab.active-audio {
      background: rgba(255, 255, 255, 0.22);
      border-color: rgba(255, 255, 255, 0.28);
      color: #ffffff;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22), inset 0 1px 1px rgba(255, 255, 255, 0.45);
    }

    .idm-conn-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: rgba(255, 255, 255, 0.62);
    }

    .idm-conn-pills {
      display: flex;
      gap: 4px;
    }

    .conn-pill {
      padding: 2px 8px;
      border-radius: 9999px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.68);
      font-size: 10px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .conn-pill.active {
      background: rgba(255, 255, 255, 0.24);
      border-color: rgba(255, 255, 255, 0.38);
      color: #ffffff;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.45);
    }

    .idm-clip-section {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 10px;
      padding: 6px 9px;
      margin-top: 2px;
    }

    .idm-clip-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      font-size: 11px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.85);
      user-select: none;
    }

    .idm-clip-status {
      font-size: 9.5px;
      background: rgba(255, 255, 255, 0.10);
      padding: 1px 6px;
      border-radius: 9999px;
      color: rgba(255, 255, 255, 0.72);
    }

    .idm-clip-status.active {
      background: rgba(148, 199, 61, 0.28);
      border: 1px solid rgba(148, 199, 61, 0.5);
      color: #d9f99d;
    }

    .idm-clip-inputs {
      margin-top: 6px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      border-top: 1px solid rgba(255, 255, 255, 0.10);
      padding-top: 6px;
    }

    .idm-clip-row {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 10.5px;
      color: rgba(255, 255, 255, 0.68);
    }

    .idm-clip-row label {
      width: 58px;
      flex-shrink: 0;
    }

    .idm-clip-field {
      flex: 1;
      min-width: 0;
      background: rgba(0, 0, 0, 0.28);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 7px;
      color: #fff;
      padding: 3px 7px;
      font-size: 11px;
      font-family: monospace;
      outline: none;
    }

    .idm-clip-field:focus {
      border-color: rgba(255, 255, 255, 0.45);
    }

    .idm-clip-cur-btn {
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.2);
      color: #f8fafc;
      border-radius: 7px;
      padding: 3px 7px;
      font-size: 10px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s;
    }

    .idm-clip-cur-btn:hover {
      background: rgba(255, 255, 255, 0.22);
      color: #fff;
    }

    .idm-dd-list {
      overflow-y: auto;
      max-height: 260px;
      display: flex;
      flex-direction: column;
    }

    .idm-format-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      background: transparent;
      color: #f8fafc;
      text-align: left;
      border-left: none;
      border-right: none;
      border-top: none;
      width: 100%;
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .idm-format-item:hover {
      background: rgba(255, 255, 255, 0.12);
    }

    .idm-format-item.best-row {
      background: rgba(148, 199, 61, 0.10);
      border-bottom: 1px solid rgba(148, 199, 61, 0.22);
    }

    .idm-format-item.best-row:hover {
      background: rgba(148, 199, 61, 0.18);
    }

    .fmt-badge {
      padding: 2px 7px;
      border-radius: 9999px;
      font-size: 9.5px;
      font-weight: 700;
      font-family: monospace;
      min-width: 38px;
      text-align: center;
      background: rgba(255, 255, 255, 0.12);
      color: rgba(255, 255, 255, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.2);
    }

    .fmt-badge.audio {
      background: rgba(56, 189, 248, 0.15);
      color: #7dd3fc;
      border-color: rgba(56, 189, 248, 0.32);
    }

    .fmt-badge.best {
      background: rgba(148, 199, 61, 0.2);
      color: #bef264;
      border-color: rgba(148, 199, 61, 0.42);
    }

    .fmt-info {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
      overflow: hidden;
    }

    .fmt-res {
      font-size: 12px;
      font-weight: 600;
      color: #f8fafc;
    }

    .fmt-note {
      font-size: 10px;
      color: rgba(255, 255, 255, 0.56);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .fmt-size {
      font-size: 10.5px;
      font-family: monospace;
      color: rgba(255, 255, 255, 0.78);
      font-weight: 600;
      white-space: nowrap;
    }

    .idm-dd-footer {
      padding: 8px 12px;
      background: rgba(255, 255, 255, 0.04);
      border-top: 1px solid rgba(255, 255, 255, 0.10);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10.5px;
      color: rgba(255, 255, 255, 0.52);
    }

    .idm-link-btn {
      background: none;
      border: none;
      color: #94c73d;
      font-size: 10.5px;
      font-weight: 600;
      cursor: pointer;
    }

    .idm-link-btn:hover {
      color: #ffffff;
    }
  `;
  shadow.appendChild(styleEl);

  const widget = document.createElement('div');
  widget.className = 'idm-widget';
  widget.innerHTML = `
    <!-- Compact Download Bar -->
    <div class="idm-bar" id="idm-bar">
      <div class="idm-drag-handle" id="idm-drag-handle" title="${t('dragHandle')}">
        <svg width="6" height="10" viewBox="0 0 8 12" fill="currentColor">
          <circle cx="2" cy="2" r="1.3"/>
          <circle cx="6" cy="2" r="1.3"/>
          <circle cx="2" cy="6" r="1.3"/>
          <circle cx="6" cy="6" r="1.3"/>
          <circle cx="2" cy="10" r="1.3"/>
          <circle cx="6" cy="10" r="1.3"/>
        </svg>
      </div>
      <button class="idm-main-btn" id="idm-trigger-btn" title="${t('triggerTitle')}">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.92;flex-shrink:0">
          <path d="M12 3v12"/>
          <path d="m7 10 5 5 5-5"/>
          <path d="M5 20h14"/>
        </svg>
        <span id="idm-btn-label">${t('downloadVideo')}</span>
        <span class="idm-caret">▾</span>
      </button>
      <button class="idm-quick-mp3-btn" id="idm-quick-mp3" title="${t('quickMp3Title')}">
        MP3
      </button>
      <button class="idm-collapse-btn" id="idm-collapse-btn" title="${t('collapseWidget')}">
        ✕
      </button>
    </div>

    <!-- Collapsed / Mini Floating Pill -->
    <div class="idm-mini-pill" id="idm-mini-pill" title="${t('expandWidget')}">
      <div class="idm-mini-drag" id="idm-mini-drag" title="${t('dragHandle')}">
        <svg width="7" height="11" viewBox="0 0 7 11" fill="currentColor">
          <circle cx="1.5" cy="2" r="1.2"/>
          <circle cx="5.5" cy="2" r="1.2"/>
          <circle cx="1.5" cy="5.5" r="1.2"/>
          <circle cx="5.5" cy="5.5" r="1.2"/>
          <circle cx="1.5" cy="9" r="1.2"/>
          <circle cx="5.5" cy="9" r="1.2"/>
        </svg>
      </div>
      <span class="idm-mini-icon">⚡</span>
      <span class="idm-mini-label">Velotrap</span>
      <span class="idm-mini-expand-icon">↗</span>
    </div>

    <!-- Dropdown Menu -->
    <div class="idm-dropdown" id="idm-dropdown">
      <div class="idm-dd-header">
        <div class="idm-dd-title-row">
          <div class="idm-dd-drag-indicator" id="idm-dd-drag" title="${t('dragHandle')}">
            <svg width="8" height="12" viewBox="0 0 8 12" fill="currentColor">
              <circle cx="2" cy="2" r="1.3"/>
              <circle cx="6" cy="2" r="1.3"/>
              <circle cx="2" cy="6" r="1.3"/>
              <circle cx="6" cy="6" r="1.3"/>
              <circle cx="2" cy="10" r="1.3"/>
              <circle cx="6" cy="10" r="1.3"/>
            </svg>
          </div>
          <span class="idm-video-title" id="idm-dd-title">Video Hazır</span>
          <span class="idm-scan-badge" id="idm-scan-status">Hazır</span>
          <button class="idm-dd-close-btn" id="idm-dd-close" title="${t('closeMenu')}">✕</button>
        </div>
        <div class="idm-mode-tabs">
          <button class="idm-mode-tab active-video" id="idm-tab-video">
            🎬 Video Kaliteleri
          </button>
          <button class="idm-mode-tab" id="idm-tab-audio">
            🎵 MP3 / Ses İndir
          </button>
        </div>
        <div class="idm-conn-row">
          <span>Bağlantılar:</span>
          <div class="idm-conn-pills" id="idm-conn-pills">
            <button class="conn-pill" data-conn="8">8x</button>
            <button class="conn-pill active" data-conn="16">16x</button>
            <button class="conn-pill" data-conn="32">32x</button>
          </div>
        </div>
        <div class="idm-clip-section" id="idm-clip-section">
          <div class="idm-clip-header" id="idm-clip-toggle-btn">
            <span class="idm-clip-toggle-label">${t('clipTitle')}</span>
            <span class="idm-clip-status" id="idm-clip-badge">${t('clipOff')}</span>
          </div>
          <div class="idm-clip-inputs" id="idm-clip-inputs" style="display: none;">
            <div class="idm-clip-row">
              <label>${t('clipStartLabel')}</label>
              <input type="text" id="idm-clip-start" class="idm-clip-field" placeholder="00:00" value="00:00" />
              <button type="button" class="idm-clip-cur-btn" id="idm-clip-set-start" title="Videonun şu anki anını başlangıç yap">${t('clipNowBtn')}</button>
            </div>
            <div class="idm-clip-row">
              <label>${t('clipEndLabel')}</label>
              <input type="text" id="idm-clip-end" class="idm-clip-field" placeholder="00:00 (Sona kadar)" />
              <button type="button" class="idm-clip-cur-btn" id="idm-clip-set-end" title="Videonun şu anki anını bitiş yap">${t('clipEndNowBtn')}</button>
            </div>
          </div>
        </div>
      </div>
      <div class="idm-dd-list" id="idm-dd-list"></div>
      <div class="idm-dd-footer">
        <span>Velotrap Evrensel Motor</span>
        <button class="idm-link-btn" id="idm-open-app-btn">Velotrap'ı Aç ↗</button>
      </div>
    </div>
  `;
  shadow.appendChild(widget);

  const triggerBtn = widget.querySelector('#idm-trigger-btn');
  const quickMp3Btn = widget.querySelector('#idm-quick-mp3');
  const btnLabel = widget.querySelector('#idm-btn-label');
  const ddTitle = widget.querySelector('#idm-dd-title');
  const scanStatus = widget.querySelector('#idm-scan-status');
  const ddList = widget.querySelector('#idm-dd-list');
  const openAppBtn = widget.querySelector('#idm-open-app-btn');
  const tabVideoBtn = widget.querySelector('#idm-tab-video');
  const tabAudioBtn = widget.querySelector('#idm-tab-audio');
  const connPills = widget.querySelectorAll('.conn-pill');
  const collapseBtn = widget.querySelector('#idm-collapse-btn');
  const miniPill = widget.querySelector('#idm-mini-pill');
  const ddCloseBtn = widget.querySelector('#idm-dd-close');
  const dragHandle = widget.querySelector('#idm-drag-handle');
  const miniDrag = widget.querySelector('#idm-mini-drag');
  const ddDrag = widget.querySelector('#idm-dd-drag');
  const clipToggleBtn = widget.querySelector('#idm-clip-toggle-btn');
  const clipBadge = widget.querySelector('#idm-clip-badge');
  const clipInputs = widget.querySelector('#idm-clip-inputs');
  const clipStartInput = widget.querySelector('#idm-clip-start');
  const clipEndInput = widget.querySelector('#idm-clip-end');
  const clipSetStartBtn = widget.querySelector('#idm-clip-set-start');
  const clipSetEndBtn = widget.querySelector('#idm-clip-set-end');
  let isClipActive = false;

  function formatCurrentTime(sec, forceHours = false) {
    if (!sec || isNaN(sec) || sec < 0) return forceHours ? '00:00:00' : '00:00';
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (h > 0 || forceHours) return `${pad(h)}:${pad(m)}:${pad(s)}`;
    return `${pad(m)}:${pad(s)}`;
  }

  function applyContentLanguage(newLang) {
    if (!newLang || (newLang !== 'tr' && newLang !== 'en')) return;
    contentLang = newLang;

    if (
      btnLabel &&
      !btnLabel.textContent.startsWith('✓') &&
      !btnLabel.textContent.startsWith('⏳') &&
      !btnLabel.textContent.startsWith('⚠️')
    ) {
      btnLabel.textContent = t('downloadVideo');
    }
    if (triggerBtn) triggerBtn.title = t('triggerTitle');
    if (quickMp3Btn) quickMp3Btn.title = t('quickMp3Title');
    if (tabVideoBtn) tabVideoBtn.textContent = t('tabVideo');
    if (tabAudioBtn) tabAudioBtn.textContent = t('tabAudio');
    if (collapseBtn) collapseBtn.title = t('collapseWidget');
    if (miniPill) miniPill.title = t('expandWidget');
    if (dragHandle) dragHandle.title = t('dragHandle');
    if (miniDrag) miniDrag.title = t('dragHandle');
    if (ddDrag) ddDrag.title = t('dragHandle');
    if (ddCloseBtn) ddCloseBtn.title = t('closeMenu');

    const connRowSpan = widget.querySelector('.idm-conn-row > span');
    if (connRowSpan) connRowSpan.textContent = t('connSpeed');

    const footerSpan = widget.querySelector('.idm-dd-footer > span');
    if (footerSpan) footerSpan.textContent = t('engineFooter');

    if (openAppBtn) openAppBtn.textContent = t('openApp');

    const clipToggleLabel = widget.querySelector('.idm-clip-toggle-label');
    if (clipToggleLabel) clipToggleLabel.textContent = t('clipTitle');
    if (clipBadge) clipBadge.textContent = isClipActive ? t('clipOn') : t('clipOff');
    const clipStartLbl = widget.querySelector('#idm-clip-inputs .idm-clip-row:first-child label');
    if (clipStartLbl) clipStartLbl.textContent = t('clipStartLabel');
    const clipEndLbl = widget.querySelector('#idm-clip-inputs .idm-clip-row:last-child label');
    if (clipEndLbl) clipEndLbl.textContent = t('clipEndLabel');
    if (clipSetStartBtn) clipSetStartBtn.textContent = t('clipNowBtn');
    if (clipSetEndBtn) clipSetEndBtn.textContent = t('clipEndNowBtn');

    if (isDropdownOpen && currentCtx) {
      if (currentAnalysis && currentAnalysis.extractor === 'instant') {
        currentAnalysis = getInstantDefaultAnalysis(currentCtx);
      }
      renderFormatsList(currentAnalysis, currentCtx);
    }
  }

  // Load language preference from storage
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['appLanguage'], (res) => {
      if (res && res.appLanguage) {
        applyContentLanguage(res.appLanguage);
      }
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.appLanguage) {
        applyContentLanguage(changes.appLanguage.newValue);
      }
    });
  }

  function bindAction(el, handler) {
    if (!el) return;
    let lastActionTime = 0;

    const execute = (e) => {
      if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
      }
      const now = Date.now();
      if (now - lastActionTime < 320) return;
      lastActionTime = now;
      handler(e);
    };

    el.addEventListener('click', execute, { capture: true });
    el.addEventListener('pointerup', (e) => {
      if (e.button === 0 && !dragHasMoved) {
        execute(e);
      }
    }, { capture: true });
    el.addEventListener('touchend', (e) => {
      if (!dragHasMoved) {
        execute(e);
      }
    }, { capture: true });

    el.addEventListener('pointerdown', (e) => {
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }, { capture: true });
    el.addEventListener('mousedown', (e) => {
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }, { capture: true });
  }

  function setMode(mode) {
    activeMode = mode;
    if (mode === 'video') {
      tabVideoBtn.classList.add('active-video');
      tabAudioBtn.classList.remove('active-audio');
    } else {
      tabVideoBtn.classList.remove('active-video');
      tabAudioBtn.classList.add('active-audio');
    }
    if (currentAnalysis && currentCtx) {
      renderFormatsList(currentAnalysis, currentCtx);
    }
  }

  bindAction(tabVideoBtn, () => {
    setMode('video');
  });

  bindAction(tabAudioBtn, () => {
    setMode('audio');
  });

  connPills.forEach((pill) => {
    bindAction(pill, () => {
      selectedConnections = Number(pill.dataset.conn) || 16;
      connPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
    });
  });

  bindAction(openAppBtn, () => {
    sendIdmMessage({ type: 'FOCUS_IDM_APP' });
  });

  if (clipToggleBtn) {
    bindAction(clipToggleBtn, () => {
      isClipActive = !isClipActive;
      if (clipInputs) clipInputs.style.display = isClipActive ? 'flex' : 'none';
      if (clipBadge) {
        clipBadge.textContent = isClipActive ? t('clipOn') : t('clipOff');
        clipBadge.classList.toggle('active', isClipActive);
      }
      if (isClipActive && activeVideo) {
        clipStartInput.value = formatCurrentTime(
          activeVideo.currentTime,
          Boolean(activeVideo.duration >= 3600)
        );
      }
      requestAnimationFrame(updateWidgetPosition);
    });
  }

  if (clipSetStartBtn) {
    bindAction(clipSetStartBtn, () => {
      if (activeVideo) {
        clipStartInput.value = formatCurrentTime(
          activeVideo.currentTime,
          Boolean(activeVideo.duration >= 3600)
        );
      }
    });
  }

  if (clipSetEndBtn) {
    bindAction(clipSetEndBtn, () => {
      if (activeVideo) {
        clipEndInput.value = formatCurrentTime(
          activeVideo.currentTime,
          Boolean(activeVideo.duration >= 3600)
        );
      }
    });
  }

  let isDragging = false;
  let dragHasMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let widgetStartLeft = 0;
  let widgetStartTop = 0;
  let customOffsetX = null;
  let customOffsetY = null;
  let isCollapsed = false;

  function onWidgetPointerDown(e) {
    if (e.button !== 0) return;
    if (e.target.closest('button, input, select, .idm-format-item, .conn-pill, .idm-mode-tab, .idm-clip-section')) {
      return;
    }

    isDragging = true;
    dragHasMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;

    const rect = widget.getBoundingClientRect();
    widgetStartLeft = rect.left;
    widgetStartTop = rect.top;

    widget.classList.add('dragging');
    window.addEventListener('pointermove', onWindowPointerMove, { passive: false });
    window.addEventListener('pointerup', onWindowPointerUp, { passive: false });
  }

  function onWindowPointerMove(e) {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;

    if (!dragHasMoved && Math.hypot(dx, dy) > 3) {
      dragHasMoved = true;
    }

    if (dragHasMoved) {
      e.preventDefault();
      let newLeft = widgetStartLeft + dx;
      let newTop = widgetStartTop + dy;

      const maxLeft = Math.max(5, window.innerWidth - widget.offsetWidth - 5);
      const maxTop = Math.max(5, window.innerHeight - widget.offsetHeight - 5);
      newLeft = Math.max(5, Math.min(newLeft, maxLeft));
      newTop = Math.max(5, Math.min(newTop, maxTop));

      widget.style.left = `${newLeft}px`;
      widget.style.top = `${newTop}px`;

      if (activeVideo && document.contains(activeVideo)) {
        const vRect = activeVideo.getBoundingClientRect();
        customOffsetX = newLeft - vRect.left;
        customOffsetY = newTop - vRect.top;
      }
    }
  }

  function onWindowPointerUp(e) {
    if (!isDragging) return;
    isDragging = false;
    widget.classList.remove('dragging');
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', onWindowPointerUp);
    setTimeout(() => {
      dragHasMoved = false;
    }, 60);
  }

  widget.addEventListener('pointerdown', (e) => {
    cancelHideOnHover();
    e.stopPropagation();
    onWidgetPointerDown(e);
  });
  widget.addEventListener('mousedown', (e) => {
    e.stopPropagation();
  });
  widget.addEventListener('mouseup', (e) => {
    e.stopPropagation();
  });
  widget.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  bindAction(collapseBtn, () => {
    isDismissedForPage = true;
    isCollapsed = false;
    isDropdownOpen = false;
    isHoveringWidget = false;
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
    hideWidgetImmediate();
    try {
      host.style.display = 'none';
    } catch {}
  });

  // Mini pill (collapsed state) drag & click-to-expand handling
  miniPill.addEventListener('pointerdown', (e) => {
    cancelHideOnHover();
    e.stopPropagation();
    onWidgetPointerDown(e);
  });

  miniPill.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (dragHasMoved) return;
    isCollapsed = false;
    widget.classList.remove('collapsed');
    requestAnimationFrame(updateWidgetPosition);
  });

  miniPill.addEventListener('touchend', (e) => {
    if (dragHasMoved) return;
    e.stopPropagation();
    e.preventDefault();
    isCollapsed = false;
    widget.classList.remove('collapsed');
    requestAnimationFrame(updateWidgetPosition);
  });

  bindAction(ddCloseBtn, () => {
    isDropdownOpen = false;
    widget.classList.remove('open');
    requestAnimationFrame(updateWidgetPosition);
  });

  function resetWidgetPosition(e) {
    if (e) e.stopPropagation();
    customOffsetX = null;
    customOffsetY = null;
    requestAnimationFrame(updateWidgetPosition);
  }

  if (dragHandle) dragHandle.addEventListener('dblclick', resetWidgetPosition);
  if (miniDrag) miniDrag.addEventListener('dblclick', resetWidgetPosition);
  if (miniPill) miniPill.addEventListener('dblclick', resetWidgetPosition);
  if (ddDrag) ddDrag.addEventListener('dblclick', resetWidgetPosition);

  function cancelHideOnHover() {
    isHoveringWidget = true;
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
  }

  widget.addEventListener('mouseenter', cancelHideOnHover);
  widget.addEventListener('pointerenter', cancelHideOnHover);
  widget.addEventListener('pointerover', cancelHideOnHover);
  widget.addEventListener('mousemove', cancelHideOnHover);
  widget.addEventListener('pointerdown', cancelHideOnHover, { capture: true });
  widget.addEventListener('touchstart', cancelHideOnHover, { passive: true, capture: true });

  widget.addEventListener('mouseleave', () => {
    isHoveringWidget = false;
    if (!isDropdownOpen && !isDragging) {
      scheduleHide();
    }
  });

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return t('downloadNow');
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
  }

  const EXCLUDE_STREAM_REGEX = /(?:sf16-website-login|tiktok_web_login_static|playback1\.mp4|\.json(?:\?|$)|static\/(?:js|css)\/|\.(?:jpe?g|png|gif|webp|svg|ico|woff2?)(?:\?|$|#)|\/tos-[^/]+-(?:avt|image|photomode|cropcenter))/i;
  const TIKTOK_STREAM_REGEX = /(?:\/video\/tos\/|[\?&]mime_type=(?:video|audio)|media-(?:video|audio))/i;

  /**
   * Scans Performance API + DOM + page-hook for all .m3u8 / .mp4 stream URLs in this frame
   */
  function collectAllPageStreams(videoEl) {
    const streams = new Set(capturedFrameStreams);

    // 1. Check Performance Resource Timing API for any .m3u8 / .mp4 / .webm / .m4a requests
    try {
      const resources = performance.getEntriesByType('resource') || [];
      for (const r of resources) {
        const name = r.name || '';
        if (!name.startsWith('http')) continue;
        if (name.includes('googlevideo.com/videoplayback')) continue;
        if (EXCLUDE_STREAM_REGEX.test(name)) continue;
        if (
          /\.(m3u8|mp4|webm|mkv|mov|flv|m4a|mp3)(\?|$|#)/i.test(name) ||
          name.toLowerCase().includes('.m3u8') ||
          TIKTOK_STREAM_REGEX.test(name)
        ) {
          streams.add(name);
        }
      }
    } catch {}

    // 2. Check <video> and <source> elements
    if (videoEl) {
      const rawSrc = videoEl.currentSrc || videoEl.src || '';
      if (
        (rawSrc.startsWith('http://') || rawSrc.startsWith('https://')) &&
        !EXCLUDE_STREAM_REGEX.test(rawSrc)
      ) {
        streams.add(rawSrc);
      }
      videoEl.querySelectorAll('source[src^="http"]').forEach((s) => {
        if (s.src && !EXCLUDE_STREAM_REGEX.test(s.src)) streams.add(s.src);
      });
    }

    return Array.from(streams).filter((u) => !EXCLUDE_STREAM_REGEX.test(u));
  }

  function extractVideoContext(videoEl) {
    const hostName = window.location.hostname.toLowerCase();
    let targetUrl = window.location.href;
    let title = document.title || 'Video';

    if (hostName.includes('x.com') || hostName.includes('twitter.com')) {
      const article = videoEl.closest('article');
      if (article) {
        const statusLink = article.querySelector('a[href*="/status/"]');
        if (statusLink && statusLink.href) {
          targetUrl = statusLink.href.replace(/\/(photo|video)\/\d+.*$/, '');
        }
        const tweetTextEl = article.querySelector('[data-testid="tweetText"]');
        if (tweetTextEl && tweetTextEl.innerText.trim()) {
          title = tweetTextEl.innerText.trim().slice(0, 70);
        }
      }
    } else if (hostName.includes('youtube.com')) {
      let card = videoEl.closest(
        'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-reel-video-renderer'
      );

      // If videoEl is inside YouTube's global <ytd-video-preview> hover player on the homepage,
      // find the card underneath the video's center coordinates using elementsFromPoint!
      if (!card && (videoEl.closest('ytd-video-preview') || window.location.pathname === '/')) {
        try {
          const r = videoEl.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const els = document.elementsFromPoint(cx, cy) || [];
          for (const el of els) {
            const foundCard =
              el.closest &&
              el.closest(
                'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer'
              );
            if (foundCard) {
              card = foundCard;
              break;
            }
          }
        } catch {}
      }

      if (card) {
        const a = card.querySelector(
          'a#thumbnail[href*="/watch"], a#thumbnail[href*="/shorts/"], a#video-title-link[href], a#video-title[href], a[href*="/watch?v="]'
        );
        if (a && a.href) {
          targetUrl = a.href;
        }
        const cardTitle = card.querySelector('#video-title, #video-title-link');
        if (cardTitle && cardTitle.textContent && cardTitle.textContent.trim()) {
          title = cardTitle.textContent.trim();
        }
      } else {
        // Main watch page or Shorts player
        const previewLink = document.querySelector(
          'ytd-video-preview a[href*="/watch?v="], ytd-video-preview a[href*="/shorts/"]'
        );
        if (
          previewLink &&
          previewLink.href &&
          !window.location.pathname.startsWith('/watch') &&
          !window.location.pathname.startsWith('/shorts')
        ) {
          targetUrl = previewLink.href;
        }
        const ytTitle = document.querySelector(
          'h1.ytd-watch-metadata yt-formatted-string, ytd-reel-player-header-renderer h2'
        );
        if (ytTitle && ytTitle.innerText.trim()) {
          title = ytTitle.innerText.trim();
        } else {
          title = (document.title || 'YouTube Video')
            .replace(/^\(\d+\)\s*/, '')
            .replace(/\s*-\s*YouTube$/i, '');
        }
      }

      // Clean playlist/radio query params from YouTube watch URLs
      try {
        const parsedYt = new URL(targetUrl);
        if (parsedYt.searchParams.has('v')) {
          parsedYt.searchParams.delete('list');
          parsedYt.searchParams.delete('index');
          parsedYt.searchParams.delete('start_radio');
          parsedYt.searchParams.delete('pp');
          targetUrl = parsedYt.toString();
        }
      } catch {}
    } else if (hostName.includes('tiktok.com')) {
      let foundVideoId = '';
      let authorName = 'tiktok';

      // 1. Check window.location.href (e.g. https://www.tiktok.com/@user/video/1234567890123456789)
      const locMatch = window.location.href.match(/\/@([^\/?#]+)\/video\/(\d{15,22})/);
      if (locMatch) {
        authorName = locMatch[1];
        foundVideoId = locMatch[2];
      } else {
        const simpleLoc = window.location.href.match(/\/video\/(\d{15,22})/);
        if (simpleLoc) foundVideoId = simpleLoc[1];
      }

      // 2. Search card around videoEl
      const card = (videoEl.closest && videoEl.closest(
        '[data-e2e="recommend-list-item-container"], [data-e2e="feed-item"], [class*="ItemContainer"], [class*="DivItemContainer"], [class*="FeedVideoItem"], [class*="DivContentContainer"], div[tabindex="-1"], section'
      )) || videoEl.parentElement?.parentElement?.parentElement || videoEl.parentElement;

      if (!foundVideoId && card) {
        // 2a. Any anchor with /video/<id>
        const anchors = card.querySelectorAll ? card.querySelectorAll('a[href*="/video/"]') : [];
        for (const a of anchors) {
          const href = a.href || a.getAttribute('href') || '';
          const m = href.match(/\/@([^\/?#]+)\/video\/(\d{15,22})/) || href.match(/\/video\/(\d{15,22})/);
          if (m) {
            if (m.length === 3) authorName = m[1];
            foundVideoId = m[m.length - 1];
            break;
          }
        }

        // 2b. XGPlayer ID or data attributes: id="xgwrapper-0-<video_id>"
        if (!foundVideoId) {
          const els = card.querySelectorAll ? card.querySelectorAll('[id*="xgwrapper"], [id*="xgplayer"], [id*="video"], [data-id], [data-video-id], [data-aweme-id], div, button') : [];
          for (const el of els) {
            const attrStr = `${el.id || ''} ${el.getAttribute('data-id') || ''} ${el.getAttribute('data-video-id') || ''} ${el.getAttribute('data-aweme-id') || ''}`;
            const m = attrStr.match(/\b(\d{18,21})\b/);
            if (m) {
              foundVideoId = m[1];
              break;
            }
          }
        }

        // 2c. Scan card HTML for 18-21 digit video ID
        if (!foundVideoId) {
          try {
            const html = card.innerHTML || '';
            const m = html.match(/(?:xgwrapper-\d+-|xgplayer-|data-id=["']?|data-video-id=["']?|\/video\/)(\d{18,21})/);
            if (m) foundVideoId = m[1];
          } catch {}
        }

        // 2d. Find author username in the card
        if (authorName === 'tiktok') {
          const authorA = card.querySelector ? card.querySelector('a[href*="/@"]') : null;
          if (authorA) {
            const aHref = authorA.getAttribute('href') || authorA.href || '';
            const aMatch = aHref.match(/\/@([^\/?#]+)/);
            if (aMatch) authorName = aMatch[1];
          }
        }
      }

      // 3. Inspect React Fiber on videoEl or its parents
      if (!foundVideoId) {
        let curEl = videoEl;
        for (let i = 0; i < 8 && curEl; i++) {
          const keys = Object.keys(curEl);
          for (const k of keys) {
            if (k.startsWith('__reactFiber$') || k.startsWith('__reactProps$') || k.startsWith('__reactInternalInstance$')) {
              try {
                let fiber = curEl[k];
                for (let depth = 0; depth < 12 && fiber; depth++) {
                  const p = fiber.memoizedProps || fiber.props;
                  if (p) {
                    const rawId = (p.item && (p.item.id || p.item.awemeId)) ||
                                  (p.itemInfo && (p.itemInfo.id || p.itemInfo.itemId)) ||
                                  (p.video && (p.video.id || p.video.videoId)) ||
                                  p.awemeId ||
                                  (p.id && /^\d{18,21}$/.test(p.id) ? p.id : null);
                    if (rawId) {
                      foundVideoId = String(rawId);
                      if (p.item && p.item.author && p.item.author.uniqueId) {
                        authorName = p.item.author.uniqueId;
                      }
                      break;
                    }
                  }
                  fiber = fiber.return || fiber.parent;
                }
              } catch {}
            }
            if (foundVideoId) break;
          }
          if (foundVideoId) break;
          curEl = curEl.parentElement;
        }
      }

      if (foundVideoId) {
        targetUrl = `https://www.tiktok.com/@${authorName}/video/${foundVideoId}`;
      }

      // Extract title from video description
      let cur = videoEl;
      while (cur && cur !== document.body) {
        const descEl = cur.querySelector && cur.querySelector(
          '[data-e2e="video-desc"], [data-e2e="browse-video-desc"], h1[data-e2e="video-title"], [class*="DivTextContainer"], [class*="SpanText"], [class*="DivDescription"]'
        );
        if (descEl && descEl.innerText && descEl.innerText.trim()) {
          title = descEl.innerText.trim().slice(0, 80);
          break;
        }
        cur = cur.parentElement;
      }
      if (!title || title === 'Video' || /tiktok/i.test(title)) {
        const ogTitle = document.querySelector('meta[property="og:title"]');
        if (ogTitle && ogTitle.getAttribute('content')) {
          title = ogTitle.getAttribute('content').replace(/\s*\|\s*TikTok$/i, '').trim();
        }
      }
    } else if (
      hostName.includes('instagram.com') ||
      hostName.includes('reddit.com')
    ) {
      const container = videoEl.closest(
        'article, [data-e2e="recommend-list-item-container"], shreddit-post'
      );
      if (container) {
        const link = container.querySelector(
          'a[href*="/p/"], a[href*="/reel/"], a[href*="/video/"], a[href*="/comments/"]'
        );
        if (link && link.href) {
          targetUrl = link.href;
        }
      }
    }

    const discoveredStreams = collectAllPageStreams(videoEl);
    let videoSrc = '';
    let rawSrc = videoEl.currentSrc || videoEl.src || '';
    if (!rawSrc && videoEl.querySelector) {
      const srcEl = videoEl.querySelector('source[src]');
      if (srcEl) {
        rawSrc = srcEl.src || srcEl.getAttribute('src') || '';
      }
    }
    if (
      (rawSrc.startsWith('http://') || rawSrc.startsWith('https://')) &&
      !EXCLUDE_STREAM_REGEX.test(rawSrc)
    ) {
      videoSrc = rawSrc;
      if (
        videoEl.tagName === 'IFRAME' &&
        /player\.vimeo\.com\/video\/|youtube\.com\/embed\/|youtube-nocookie\.com\/embed\/|dailymotion\.com\/embed\//i.test(
          rawSrc
        )
      ) {
        targetUrl = rawSrc;
      }
    } else if (discoveredStreams.length > 0) {
      const preferredStream = discoveredStreams.find(
        (u) =>
          u.includes('/video/tos/') ||
          /[\?&]mime_type=(?:video|audio)/i.test(u) ||
          u.includes('.tiktokcdn.com/') ||
          u.includes('.byteoversea.com/') ||
          u.toLowerCase().includes('.m3u8')
      );
      videoSrc = preferredStream || discoveredStreams[0];
    }

    return {
      url: targetUrl,
      videoSrc,
      fallbackStreamUrls: discoveredStreams,
      pageUrl: window.location.href,
      title: title.replace(/\s+/g, ' ').trim(),
    };
  }

  function isTargetVideoOrPlayer(el) {
    if (!el || !document.contains(el)) return false;
    if (el.tagName === 'VIDEO') return true;
    if (el.tagName === 'IFRAME') {
      const src = (el.src || '').toLowerCase();
      const cls = (el.className || '').toString().toLowerCase();
      const id = (el.id || '').toLowerCase();
      const isPlayer = (
        src.includes('video') ||
        src.includes('player') ||
        src.includes('embed') ||
        src.includes('youtube') ||
        src.includes('vimeo') ||
        src.includes('stream') ||
        src.includes('mux') ||
        cls.includes('video') ||
        cls.includes('player') ||
        id.includes('video') ||
        id.includes('player')
      );
      if (isPlayer) return true;
      const r = el.getBoundingClientRect();
      if (r.width >= 240 && r.height >= 140 && r.width <= window.innerWidth && r.height <= window.innerHeight) {
        return true;
      }
    }
    return false;
  }

  function getMediaTargets() {
    const list = [];
    document.querySelectorAll('video').forEach((v) => {
      if (document.contains(v)) list.push(v);
    });
    document.querySelectorAll('iframe').forEach((ifr) => {
      if (document.contains(ifr) && isTargetVideoOrPlayer(ifr)) {
        list.push(ifr);
      }
    });
    return list;
  }

  function updateWidgetPosition() {
    if (cleanupIfStale()) return;
    if (isDismissedForPage) {
      hideWidgetImmediate();
      return;
    }
    if (!activeVideo || !document.contains(activeVideo)) {
      hideWidgetImmediate();
      return;
    }

    const rect = activeVideo.getBoundingClientRect();
    if (
      rect.width < 120 ||
      rect.height < 80 ||
      rect.bottom < 40 ||
      rect.top > window.innerHeight - 40
    ) {
      if (!isDropdownOpen && !isDragging) {
        widget.classList.remove('visible');
      }
      return;
    }

    const wWidth = widget.offsetWidth || 140;
    const wHeight = widget.offsetHeight || 26;

    let top, left;
    if (customOffsetX !== null && customOffsetY !== null) {
      left = rect.left + customOffsetX;
      top = rect.top + customOffsetY;
    } else {
      top = Math.max(10, rect.top + 10);
      const rightEdge = Math.min(window.innerWidth - 10, rect.right - 10);
      left = Math.max(10, rightEdge - wWidth);
    }

    const maxLeft = Math.max(5, window.innerWidth - wWidth - 5);
    const maxTop = Math.max(5, window.innerHeight - wHeight - 5);
    left = Math.max(5, Math.min(left, maxLeft));
    top = Math.max(5, Math.min(top, maxTop));

    widget.style.top = `${top}px`;
    widget.style.left = `${left}px`;
  }

  function showWidgetForVideo(videoEl) {
    if (cleanupIfStale()) return;
    if (isDismissedForPage) return;
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
    if (activeVideo !== videoEl && !isDropdownOpen) {
      activeVideo = videoEl;
      btnLabel.textContent = t('downloadVideo');
    }
    widget.classList.add('visible');
    requestAnimationFrame(updateWidgetPosition);
  }

  function scheduleHide() {
    if (hideTimeout) clearTimeout(hideTimeout);
    hideTimeout = setTimeout(() => {
      if (!isHoveringWidget && !isDropdownOpen && !isDragging) {
        widget.classList.remove('visible');
      }
    }, 1500);
  }

  function hideWidgetImmediate() {
    isDropdownOpen = false;
    widget.classList.remove('open');
    widget.classList.remove('visible');
  }

  function getBestActiveVideo() {
    if (activeVideo && document.contains(activeVideo)) {
      return activeVideo;
    }
    const targets = getMediaTargets().filter(
      (v) => document.contains(v) && v.getBoundingClientRect().width >= 120
    );
    const playing = targets.find((v) => v.tagName === 'VIDEO' && !v.paused && v.readyState > 1);
    if (playing) return playing;
    return activeVideo || targets[0] || null;
  }

  // Direct 1-click MP3 button right on the floating bar!
  bindAction(quickMp3Btn, () => {
    const vid = getBestActiveVideo();
    if (!vid) return;
    activeVideo = vid;
    const ctx = extractVideoContext(vid);
    const defaultAnalysis = getInstantDefaultAnalysis(ctx);
    const mp3Fmt = defaultAnalysis.formats.find((f) => f.formatId === 'audio:mp3:320');
    triggerFormatDownload(defaultAnalysis, mp3Fmt, ctx);
  });

  // Clicking "Videoyu İndir" opens the dropdown INSTANTLY (0ms delay!)
  bindAction(triggerBtn, () => {
    const vid = getBestActiveVideo();
    if (!vid) return;
    activeVideo = vid;

    if (isDropdownOpen) {
      isDropdownOpen = false;
      widget.classList.remove('open');
      requestAnimationFrame(updateWidgetPosition);
      return;
    }

    isDropdownOpen = true;
    widget.classList.add('open');

    const ctx = extractVideoContext(vid);
    currentCtx = ctx;
    ddTitle.textContent = ctx.title;

    const cacheKey = ctx.url + '|' + ctx.videoSrc;
    const cached = localAnalysisCache.get(cacheKey);
    if (cached) {
      currentAnalysis = cached;
      scanStatus.textContent = t('statusRealQualities');
      renderFormatsList(cached, ctx);
      requestAnimationFrame(updateWidgetPosition);
      return;
    }

    // 1. IMMEDIATELY render instant presets in 0ms so the user NEVER waits!
    currentAnalysis = getInstantDefaultAnalysis(ctx);
    scanStatus.textContent = '⚡ ' + t('statusReady');
    renderFormatsList(currentAnalysis, ctx);
    requestAnimationFrame(updateWidgetPosition);

    // 2. Simultaneously query exact formats in the background and update smoothly if open
    sendIdmMessage(
      {
        type: 'ANALYZE_VIDEO',
        url: ctx.url,
        videoSrc: ctx.videoSrc,
        extraStreams: ctx.fallbackStreamUrls,
        pageUrl: ctx.pageUrl,
        title: ctx.title,
      },
      (response) => {
        if (response && response.ok && response.analysis && Array.isArray(response.analysis.formats) && response.analysis.formats.length > 0) {
          localAnalysisCache.set(cacheKey, response.analysis);
          if (isDropdownOpen && currentCtx && currentCtx.url === ctx.url) {
            currentAnalysis = response.analysis;
            scanStatus.textContent = t('statusUpdated');
            renderFormatsList(response.analysis, ctx);
          }
        }
      }
    );
  });

  function renderFormatsList(analysis, ctx) {
    ddTitle.textContent = analysis.title || ctx.title;
    ddList.innerHTML = '';

    const allFormats = Array.isArray(analysis.formats) ? analysis.formats : [];
    const filtered = allFormats.filter((f) =>
      activeMode === 'audio' ? Boolean(f.isAudioOnly) : !f.isAudioOnly
    );

    filtered.forEach((fmt) => {
      const btn = document.createElement('button');
      const isAudio = Boolean(fmt.isAudioOnly);
      const isBest = fmt.formatId === 'best' || fmt.formatId === 'hls_best';
      btn.className = `idm-format-item ${isBest ? 'best-row' : ''}`;
      const extLabel = (fmt.ext || 'mp4').toUpperCase();
      const sizeLabel = formatBytes(fmt.filesize);

      const escapeHtml = (val) =>
        String(val ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      btn.innerHTML = `
        <span class="fmt-badge ${isAudio ? 'audio' : isBest ? 'best' : ''}">
          ${escapeHtml(isBest ? t('autoBadge') : extLabel)}
        </span>
        <div class="fmt-info">
          <span class="fmt-res">${escapeHtml(fmt.resolution)}</span>
          <span class="fmt-note">${escapeHtml(fmt.note || '')}</span>
        </div>
        <span class="fmt-size">${escapeHtml(sizeLabel)}</span>
      `;

      bindAction(btn, () => {
        triggerFormatDownload(analysis, fmt, ctx);
      });

      ddList.appendChild(btn);
    });

    requestAnimationFrame(updateWidgetPosition);
  }

  function triggerFormatDownload(analysis, fmt, ctx) {
    const ext = fmt.ext || (fmt.isAudioOnly ? 'mp3' : 'mp4');
    const cleanTitle = (analysis.title || ctx.title || 'video')
      .replace(/^\s*[\(\[]\d+[\)\]]\s*/, '')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
      .trim()
      .slice(0, 80);
    const resStr = String(fmt.resolution || '');
    const pMatch = resStr.match(/(\d{3,4}p)/i);
    const shortRes = fmt.isAudioOnly
      ? ext.toUpperCase()
      : /\b(4K|2160p)\b/i.test(resStr)
      ? '4K'
      : pMatch
      ? pMatch[1].toLowerCase()
      : 'HD';
    const fileName = `${cleanTitle}-${shortRes}.${ext}`;

    let sourceType = 'yt-dlp';
    let targetDownloadUrl = analysis.url || ctx.url;

    if (fmt.protocol === 'm3u8' && fmt.streamUrl) {
      sourceType = 'hls';
      targetDownloadUrl = fmt.streamUrl;
    } else if (fmt.protocol === 'https' && fmt.streamUrl && !fmt.isAudioOnly) {
      sourceType = isClipActive ? 'yt-dlp' : 'direct';
      targetDownloadUrl = fmt.streamUrl;
    }

    btnLabel.textContent = fmt.isAudioOnly
      ? t('sendingMp3')
      : t('sendingVideo');
    isDropdownOpen = false;
    widget.classList.remove('open');

    let clipRange = null;
    if (isClipActive && clipStartInput) {
      const sVal = clipStartInput.value.trim();
      const eVal = clipEndInput ? clipEndInput.value.trim() : '';
      if (sVal) {
        clipRange = {
          startTime: sVal,
          endTime: eVal || undefined,
        };
      }
    }

    sendIdmMessage(
      {
        type: 'START_DOWNLOAD',
        url: targetDownloadUrl,
        fileName,
        connectionsCount: selectedConnections,
        sourceType,
        videoFormatId: fmt.formatId,
        videoResolution: fmt.resolution,
        totalBytes: fmt.filesize,
        pageUrl: ctx.pageUrl,
        fallbackStreamUrls: ctx.fallbackStreamUrls || [],
        headers: analysis.headers || {},
        focusWindow: true,
        clipRange: clipRange || undefined,
      },
      (res) => {
        if (res && res.ok) {
          btnLabel.textContent = fmt.isAudioOnly
            ? t('sentMp3')
            : `${t('sentVideo')} (${shortRes || 'MP4'})`;
        } else {
          btnLabel.textContent = t('appOffline');
        }
        setTimeout(() => {
          btnLabel.textContent = t('downloadVideo');
        }, 3500);
      }
    );
  }

  document.addEventListener('click', (e) => {
    if (isDropdownOpen) {
      if (e && e.composedPath && e.composedPath().includes(widget)) {
        return;
      }
      if (!isHoveringWidget) {
        isDropdownOpen = false;
        widget.classList.remove('open');
        requestAnimationFrame(updateWidgetPosition);
      }
    }
  });

  function isCursorNearWidget(clientX, clientY, margin = 30) {
    if (!widget.classList.contains('visible')) return false;
    const wRect = widget.getBoundingClientRect();
    if (!wRect || (wRect.width === 0 && wRect.height === 0)) return false;
    return (
      clientX >= wRect.left - margin &&
      clientX <= wRect.right + margin &&
      clientY >= wRect.top - margin &&
      clientY <= wRect.bottom + margin
    );
  }

  function bindVideoElement(videoEl) {
    if (!videoEl || boundVideos.has(videoEl)) return;
    boundVideos.add(videoEl);

    videoEl.addEventListener('mouseenter', () => {
      showWidgetForVideo(videoEl);
    });

    videoEl.addEventListener('mousemove', () => {
      if (activeVideo !== videoEl && !isDropdownOpen) {
        showWidgetForVideo(videoEl);
      } else if (!widget.classList.contains('visible')) {
        showWidgetForVideo(videoEl);
      }
    });

    if (typeof videoEl.addEventListener === 'function') {
      videoEl.addEventListener('play', () => {
        if (!isDropdownOpen) {
          showWidgetForVideo(videoEl);
        }
      });
    }

    videoEl.addEventListener('mouseleave', (e) => {
      if (isDropdownOpen || isHoveringWidget) return;
      if (isCursorNearWidget(e.clientX, e.clientY, 30)) {
        cancelHideOnHover();
        return;
      }
      scheduleHide();
    });
  }

  document.addEventListener(
    'mousemove',
    (e) => {
      if (cleanupIfStale()) return;
      if (isDismissedForPage || isHoveringWidget || isDropdownOpen || isDragging) return;

      // Keep widget visible if hovering near or directly over it
      if (isCursorNearWidget(e.clientX, e.clientY, 30)) {
        cancelHideOnHover();
        return;
      }

      const targets = getMediaTargets();
      for (const t of targets) {
        bindVideoElement(t);
        const r = t.getBoundingClientRect();
        if (
          r.width >= 120 &&
          r.height >= 80 &&
          e.clientX >= r.left - 8 &&
          e.clientX <= r.right + 8 &&
          e.clientY >= r.top - 8 &&
          e.clientY <= r.bottom + 8
        ) {
          showWidgetForVideo(t);
          return;
        }
      }

      if (widget.classList.contains('visible')) {
        scheduleHide();
      }
    },
    { passive: true }
  );

  window.addEventListener('scroll', updateWidgetPosition, { passive: true, capture: true });
  window.addEventListener('resize', updateWidgetPosition, { passive: true });

  const observer = new MutationObserver(() => {
    if (cleanupIfStale()) {
      observer.disconnect();
      return;
    }
    if (isDismissedForPage) return;
    // Remove any duplicate foreign host if somehow present
    document.querySelectorAll('#idm-pro-extension-host').forEach((el) => {
      if (el !== host) {
        try {
          el.remove();
        } catch {}
      }
    });
    if (!document.documentElement.contains(host)) {
      document.documentElement.appendChild(host);
    }
    getMediaTargets().forEach(bindVideoElement);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  getMediaTargets().forEach((v) => {
    bindVideoElement(v);
    if (v.tagName === 'VIDEO' && !v.paused && v.readyState > 1) {
      showWidgetForVideo(v);
    }
  });
})();
