import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import logoImg from './assets/logo.png';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Globe,
  HardDrive,
  Link2,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Search,
  Settings,
  Sun,
  Moon,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  DownloadItem,
  EngineSettings,
  EngineStatus,
  SniffedMediaItem,
} from './types/idm';
import {
  formatBytes,
  formatSpeed,
} from './utils/formatters';
import { VideoGrabberModal } from './components/VideoGrabberModal';
import { DynamicIsland } from './components/DynamicIsland';
import {
  AddUrlModal,
  ConverterModal,
  ExtensionModal,
  SettingsModal,
  SnifferModal,
} from './components/Modals';

const DEFAULT_SETTINGS: EngineSettings = {
  downloadDir: '~/Downloads/Velotrap',
  maxConnectionsPerDownload: 16,
  maxConcurrentDownloads: 5,
  speedLimitKbps: 0,
  autoStartDownloads: true,
  clipboardMonitor: true,
  ytDlpPath: '',
  ffmpegPath: '/opt/homebrew/bin/ffmpeg',
  language: 'tr',
};

const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.72,
};

const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 30,
  mass: 0.85,
};

export function App() {
  const [appVersion] = useState('3.1.59');
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'video' | 'music'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unfinished' | 'finished'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchExpanded, setSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('velotrap_dark_mode');
    return saved !== null ? saved === 'true' : true;
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('velotrap_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleTheme = () => {
    setIsDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem('velotrap_dark_mode', String(next));
      return next;
    });
  };

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('velotrap_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [settings, setSettings] = useState<EngineSettings>(DEFAULT_SETTINGS);
  const lang: AppLanguage = settings.language || 'tr';
  const isEn = lang === 'en';
  const [engineStatus, setEngineStatus] = useState<EngineStatus>({
    ytDlpInstalled: true,
    ytDlpPath: null,
    ffmpegInstalled: true,
    ffmpegPath: '/opt/homebrew/bin/ffmpeg',
  });
  const [ytDlpProgress, setYtDlpProgress] = useState<{
    pct: number;
    statusText: string;
  } | null>(null);

  const [sniffedItems, setSniffedItems] = useState<SniffedMediaItem[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [showSnifferModal, setShowSnifferModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showExtensionModal, setShowExtensionModal] = useState(false);
  const [showConverterModal, setShowConverterModal] = useState(false);
  const [converterInitialFile, setConverterInitialFile] = useState('');
  const [converterInitialUrl, setConverterInitialUrl] = useState('');
  const [modalInitialUrl, setModalInitialUrl] = useState('');

  const [extensionStatus, setExtensionStatus] = useState<{
    isInstalled: boolean;
    version: string | null;
    lastSeenAt: number | null;
    extensionPath: string;
  }>({
    isInstalled: false,
    version: null,
    lastSeenAt: null,
    extensionPath: '',
  });

  const handleStartExtensionInstall = () => {
    if ((window.idmApi as any)?.installExtensionHelper) {
      (window.idmApi as any).installExtensionHelper();
    }
    setShowExtensionModal(true);
  };

  useEffect(() => {
    if (searchExpanded && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchExpanded]);

  useEffect(() => {
    const api = window.idmApi;
    if (!api) return;

    const checkExt = async () => {
      try {
        const res = await fetch('http://127.0.0.1:46890/api/status');
        if (res.ok) {
          const data = await res.json();
          const extObj = data.extension || {};
          const isInst = Boolean(
            extObj.isInstalled ||
              data.extensionInstalled ||
              (extObj.lastSeenAt && Date.now() - extObj.lastSeenAt < 60000)
          );
          setExtensionStatus({
            isInstalled: isInst,
            version: extObj.version || data.extensionVersion || '1.2.0',
            lastSeenAt: extObj.lastSeenAt || data.lastExtensionPing || Date.now(),
            extensionPath: extObj.extensionPath || data.extensionPath || '',
          });
        }
      } catch {}
    };

    checkExt();
    const extInterval = setInterval(checkExt, 3500);

    api.getDownloads().then((list) => {
      setDownloads(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    });
    api.getSettings().then(setSettings);
    api.getEngineStatus().then(setEngineStatus);
    api.getSniffedItems().then(setSniffedItems);

    const unsubDownloads = api.onDownloadsUpdated((items) => {
      setDownloads(items);
    });
    const unsubSniffer = api.onSnifferUpdated((items) => {
      setSniffedItems(items);
    });
    const unsubYtDlp = api.onYtDlpInstallProgress((data) => {
      setYtDlpProgress(data);
    });

    return () => {
      clearInterval(extInterval);
      unsubDownloads();
      unsubSniffer();
      unsubYtDlp();
    };
  }, []);

  const filteredDownloads = useMemo(() => {
    return downloads.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter === 'finished' && item.status !== 'completed') return false;
      if (statusFilter === 'unfinished' && item.status === 'completed') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.fileName.toLowerCase().includes(q) ||
          item.url.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [downloads, categoryFilter, statusFilter, searchQuery]);

  const totalActiveSpeed = useMemo(
    () =>
      downloads.reduce(
        (sum, d) => (d.status === 'downloading' ? sum + (d.speedBps || 0) : sum),
        0
      ),
    [downloads]
  );

  const activeDownloads = useMemo(
    () =>
      downloads.filter(
        (d) =>
          d.status === 'downloading' ||
          d.status === 'connecting' ||
          d.status === 'merging'
      ),
    [downloads]
  );

  const completedDownloads = useMemo(
    () => downloads.filter((d) => d.status === 'completed'),
    [downloads]
  );

  const videoCount = useMemo(
    () => downloads.filter((d) => d.category === 'video').length,
    [downloads]
  );

  const musicCount = useMemo(
    () => downloads.filter((d) => d.category === 'music').length,
    [downloads]
  );

  const activeNavKey =
    categoryFilter === 'video'
      ? 'cat-video'
      : categoryFilter === 'music'
      ? 'cat-music'
      : statusFilter === 'unfinished'
      ? 'status-active'
      : statusFilter === 'finished'
      ? 'status-finished'
      : 'status-all';

  const handleAddDownload = async (options: {
    url: string;
    fileName?: string;
    saveDir?: string;
    connectionsCount?: number;
    sourceType?: 'direct' | 'yt-dlp' | 'hls';
    videoFormatId?: string;
    videoResolution?: string;
    headers?: Record<string, string>;
    totalBytes?: number;
    autoStart?: boolean;
  }) => {
    if (!window.idmApi) return;
    const created = await window.idmApi.addDownload(options);
    setSelectedId(created.id);
  };

  const handleStart = async (id: string) => {
    if (window.idmApi) {
      const updated = await window.idmApi.startDownload(id);
      setDownloads(updated);
    }
  };

  const handlePause = async (id: string) => {
    if (window.idmApi) {
      const updated = await window.idmApi.pauseDownload(id);
      setDownloads(updated);
    }
  };

  const handleQueueDownload = async (url: string, category: 'video' | 'music') => {
    const clean = url.trim();
    if (!clean) return;
    setVideoUrlInput('');

    try {
      const isYt = clean.includes('youtube.com') || clean.includes('youtu.be');
      const isTiktok = clean.includes('tiktok.com');
      const ext = category === 'music' ? 'mp3' : 'mp4';
      const fallbackName = `${category === 'music' ? 'Müzik' : 'Video'}_${Date.now()}.${ext}`;

      if (window.idmApi) {
        await window.idmApi.addDownload({
          url: clean,
          fileName: fallbackName,
          connectionsCount: settings.maxConnectionsPerDownload || 16,
          sourceType: isYt || isTiktok ? 'yt-dlp' : 'direct',
          videoFormatId: category === 'music' ? 'bestaudio' : 'best',
          autoStart: false,
        });
      }
    } catch (err) {
      console.error('Queue add failed:', err);
    }
  };

  const handleClearCompleted = async () => {
    if (!window.idmApi) return;
    const toClear = downloads.filter((d) => d.status === 'completed');
    if (toClear.length === 0) return;
    for (const item of toClear) {
      await window.idmApi.deleteDownload(item.id, false);
    }
    const updated = await window.idmApi.getDownloads();
    setDownloads(updated);
  };

  const handleDelete = async (id: string, deleteDisk = false) => {
    if (window.idmApi) {
      const updated = await window.idmApi.deleteDownload(id, deleteDisk);
      setDownloads(updated);
      if (selectedId === id) {
        setSelectedId(updated[0]?.id || null);
      }
    }
  };

  const renderNavItem = (
    key: string,
    label: string,
    count: number,
    icon: React.ReactNode,
    onClick: () => void
  ) => {
    const isActive = activeNavKey === key;
    return (
      <motion.button
        type="button"
        className={`liquid-nav-item vt-spring-nav ${isActive ? 'active' : ''}`}
        onClick={onClick}
        whileTap={{ scale: 0.97 }}
        transition={SPRING_SNAPPY}
      >
        {isActive && (
          <motion.span
            layoutId="vt-nav-active-pill"
            className="vt-nav-active-bg"
            transition={SPRING_SNAPPY}
          />
        )}
        <span className="vt-nav-inner">
          {icon}
          <span className="nav-title">{label}</span>
          <span className="nav-count">{count}</span>
        </span>
      </motion.button>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`idm-app-shell liquid-glass-theme vt-tactile-ui ${
          isDarkMode ? 'theme-pitch-dark' : 'theme-liquid-light'
        }`}
      >
        {/* Subtle Ambient Canvas */}
        <div className="liquid-canvas-bg nuvem-ambient-canvas vt-ambient-canvas">
          <div className="nuvem-orb nuvem-orb-1" />
          <div className="nuvem-orb nuvem-orb-2" />
          <div className="nuvem-orb nuvem-orb-3" />
        </div>

        {/* Main Workspace Window */}
        <div className={`liquid-window ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
          {/* Collapsible & Persistent Sidebar */}
          <aside className={`liquid-sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
            <div className="liquid-brand-row">
              <img src={logoImg} className="liquid-logo-img" alt="Velotrap" />
              <div className="liquid-brand-meta">
                <span className="liquid-brand-title">Velotrap</span>
                <span className="liquid-brand-ver">v{appVersion}</span>
              </div>
              <motion.button
                type="button"
                className="liquid-sidebar-toggle-btn"
                onClick={toggleSidebar}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                transition={SPRING_SNAPPY}
                title={isEn ? 'Collapse Sidebar' : 'Menüyü Daralt / Kapat'}
              >
                <PanelLeftClose size={14} />
              </motion.button>
            </div>

            <div className="liquid-nav-group">
              {renderNavItem(
                'status-all',
                isEn ? 'All' : 'Tümü',
                downloads.length,
                <HardDrive size={15} />,
                () => {
                  setStatusFilter('all');
                  setCategoryFilter('all');
                }
              )}
              {renderNavItem(
                'status-active',
                isEn ? 'Active' : 'İndiriliyor',
                activeDownloads.length,
                <span className={`vt-nav-pulse ${activeDownloads.length > 0 ? 'live' : ''}`} />,
                () => {
                  setStatusFilter('unfinished');
                  setCategoryFilter('all');
                }
              )}
              {renderNavItem(
                'status-finished',
                isEn ? 'Completed' : 'Tamamlanan',
                completedDownloads.length,
                <CheckCircle2 size={15} className="text-emerald" />,
                () => {
                  setStatusFilter('finished');
                  setCategoryFilter('all');
                }
              )}
            </div>

            <div className="liquid-divider" />

            <div className="liquid-nav-group">
              <div className="liquid-section-label">{isEn ? 'CATEGORIES' : 'KATEGORİLER'}</div>
              {renderNavItem(
                'cat-video',
                isEn ? 'Videos' : 'Videolar',
                videoCount,
                <Film size={15} className="text-sky" />,
                () => {
                  setCategoryFilter('video');
                  setStatusFilter('all');
                }
              )}
              {renderNavItem(
                'cat-music',
                isEn ? 'Audio / MP3' : 'Sesler & Müzik',
                musicCount,
                <Music size={15} className="text-rose" />,
                () => {
                  setCategoryFilter('music');
                  setStatusFilter('all');
                }
              )}
            </div>

            <div className="liquid-sidebar-footer">
              <motion.button
                type="button"
                className="liquid-disk-pill liquid-ext-sidebar-btn"
                onClick={handleStartExtensionInstall}
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_SNAPPY}
                title={isEn ? 'Chrome Extension Settings' : 'Chrome Eklenti Ayarları'}
              >
                <Globe
                  size={14}
                  className={extensionStatus.isInstalled ? 'text-emerald' : 'text-amber'}
                />
                <div className="disk-meta">
                  <span className="disk-label">
                    {isEn ? 'Chrome Extension' : 'Chrome Eklentisi'}
                  </span>
                  <span className="disk-free">
                    {extensionStatus.isInstalled
                      ? isEn
                        ? 'Connected'
                        : 'Kurulu & Aktif'
                      : isEn
                      ? 'Click to install'
                      : 'Kurmak için tıkla'}
                  </span>
                </div>
              </motion.button>
            </div>
          </aside>

          {/* Center Main Stage */}
          <main className="liquid-main-stage">
            {/* Top Dynamic Island Header Strip (Draggable) */}
            <div className="vt-top-island-row">
              <DynamicIsland
                activeDownloads={activeDownloads}
                totalCount={downloads.length}
                totalSpeedBps={totalActiveSpeed}
                lang={lang}
                onClickActive={() => {
                  if (activeDownloads.length > 0) {
                    setStatusFilter('unfinished');
                    setCategoryFilter('all');
                  } else {
                    setStatusFilter('all');
                    setCategoryFilter('all');
                  }
                }}
              />
            </div>

            {/* Single-Column Tactile Workspace */}
            <div className="liquid-bento-grid single-col-clean">
              <div className="liquid-left-column">
                {/* Universal Floating URL Pill */}
                <div className="liquid-universal-bar-row">
                  <AnimatePresence>
                    {isSidebarCollapsed && (
                      <motion.button
                        type="button"
                        key="reopen-sidebar"
                        className="liquid-sidebar-reopen-btn"
                        onClick={toggleSidebar}
                        initial={{ opacity: 0, scale: 0.8, x: -8 }}
                        animate={{ opacity: 1, scale: 1, x: 0 }}
                        exit={{ opacity: 0, scale: 0.8, x: -8 }}
                        whileHover={{ scale: 1.07 }}
                        whileTap={{ scale: 0.92 }}
                        transition={SPRING_SNAPPY}
                        title={isEn ? 'Open Sidebar' : 'Sol Menüyü Aç'}
                      >
                        <PanelLeftOpen size={14} />
                      </motion.button>
                    )}
                  </AnimatePresence>

                  <div className="liquid-strip-card universal-strip">
                    <div className="strip-input-bar universal-input-bar">
                      <Link2 size={15} className="strip-input-icon" />
                      <input
                        type="text"
                        className="strip-input-field"
                        placeholder={
                          isEn
                            ? 'Paste video or audio link (YouTube, Vimeo, TikTok, X, Instagram)...'
                            : 'Video veya ses bağlantısını yapıştırın (YouTube, Vimeo, TikTok, X, Instagram)...'
                        }
                        value={videoUrlInput}
                        onChange={(e) => setVideoUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && videoUrlInput.trim()) {
                            setModalInitialUrl(videoUrlInput.trim());
                            setVideoUrlInput('');
                            setShowVideoModal(true);
                          }
                        }}
                      />
                      <motion.button
                        type="button"
                        className="liquid-btn-glass-queue"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.95 }}
                        transition={SPRING_SNAPPY}
                        title={isEn ? 'Queue without starting' : 'Başlatmadan sıraya ekle'}
                        onClick={() => handleQueueDownload(videoUrlInput, 'video')}
                      >
                        <Clock size={12} />
                        <span>{isEn ? 'Queue' : 'Sıra'}</span>
                      </motion.button>
                      <motion.button
                        type="button"
                        className="liquid-btn-glass-queue"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.95 }}
                        transition={SPRING_SNAPPY}
                        title={isEn ? 'Download as MP3' : 'MP3 olarak indir'}
                        onClick={() => {
                          setConverterInitialFile('');
                          setConverterInitialUrl(videoUrlInput.trim());
                          setVideoUrlInput('');
                          setShowConverterModal(true);
                        }}
                      >
                        <Music size={12} />
                        <span>MP3</span>
                      </motion.button>
                      <motion.button
                        type="button"
                        className="liquid-btn-primary vt-primary-pill"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.95 }}
                        transition={SPRING_SNAPPY}
                        onClick={() => {
                          setModalInitialUrl(videoUrlInput.trim());
                          setVideoUrlInput('');
                          setShowVideoModal(true);
                        }}
                      >
                        <Download size={12} />
                        <span>{isEn ? 'Download' : 'İndir'}</span>
                      </motion.button>
                    </div>
                  </div>
                </div>

                {/* History Card */}
                <div className="liquid-card downloaded-files-card">
                  <div className="liquid-card-header">
                    <div className="header-left">
                      <CheckCircle2 size={16} className="text-emerald" />
                      <h3>{isEn ? 'History' : 'Geçmiş'}</h3>
                      <span className="liquid-badge-counter">{filteredDownloads.length}</span>
                      {completedDownloads.length > 0 && (
                        <motion.button
                          type="button"
                          className="liquid-btn-clear-history"
                          whileHover={{ scale: 1.04 }}
                          whileTap={{ scale: 0.94 }}
                          transition={SPRING_SNAPPY}
                          title={isEn ? 'Clear completed history' : 'Tamamlanan geçmişi temizle'}
                          onClick={handleClearCompleted}
                        >
                          <Trash2 size={11} />
                          <span>{isEn ? 'Clear' : 'Temizle'}</span>
                        </motion.button>
                      )}
                    </div>

                    {/* Morphing Search Pill (arayuz.mp4 style) */}
                    <div className="vt-header-right">
                      <AnimatePresence mode="wait" initial={false}>
                        {searchExpanded || searchQuery ? (
                          <motion.div
                            key="search-input"
                            className="liquid-search-box vt-search-expanded"
                            initial={{ opacity: 0, width: 34 }}
                            animate={{ opacity: 1, width: 210 }}
                            exit={{ opacity: 0, width: 34 }}
                            transition={SPRING_SNAPPY}
                          >
                            <Search size={12} className="text-muted" />
                            <input
                              ref={searchInputRef}
                              type="text"
                              placeholder={isEn ? 'Search files...' : 'Dosya ara...'}
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              onBlur={() => {
                                if (!searchQuery.trim()) setSearchExpanded(false);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setSearchQuery('');
                                  setSearchExpanded(false);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="vt-search-clear-btn"
                              onClick={() => {
                                setSearchQuery('');
                                setSearchExpanded(false);
                              }}
                              aria-label="Close search"
                            >
                              <X size={11} />
                            </button>
                          </motion.div>
                        ) : (
                          <motion.button
                            key="search-fab"
                            type="button"
                            className="vt-search-fab"
                            onClick={() => setSearchExpanded(true)}
                            whileHover={{ scale: 1.07 }}
                            whileTap={{ scale: 0.92 }}
                            transition={SPRING_SNAPPY}
                            title={isEn ? 'Search files' : 'Dosya ara'}
                          >
                            <Search size={13} />
                          </motion.button>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  <div className="liquid-files-scroll">
                    <AnimatePresence initial={false}>
                      {filteredDownloads.length > 0 ? (
                        filteredDownloads.map((item, idx) => {
                          const isDownloading =
                            item.status === 'downloading' ||
                            item.status === 'connecting' ||
                            item.status === 'merging';
                          const pct =
                            item.totalBytes > 0
                              ? Math.min(100, Math.round((item.downloadedBytes / item.totalBytes) * 100))
                              : Math.min(100, Math.round(item.progress || 0));

                          return (
                            <motion.div
                              key={item.id}
                              layout="position"
                              initial={{ opacity: 0, y: 10, scale: 0.985 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
                              transition={{
                                ...SPRING_GENTLE,
                                delay: Math.min(idx * 0.025, 0.18),
                              }}
                              className={`liquid-file-row ${item.id === selectedId ? 'selected' : ''}`}
                              onClick={() => setSelectedId(item.id)}
                              onDoubleClick={() => {
                                if (item.status === 'completed') {
                                  window.idmApi?.openFile(item.savePath);
                                }
                              }}
                            >
                              <div className="file-cat-icon">
                                {item.category === 'music' ? (
                                  <Music size={14} className="text-rose" />
                                ) : (
                                  <Film size={14} className="text-sky" />
                                )}
                              </div>

                              <div className="file-meta-col">
                                <span className="file-row-name" title={item.fileName}>
                                  {item.fileName}
                                </span>
                                <div className="file-row-sub">
                                  <span>
                                    {formatBytes(item.totalBytes || item.downloadedBytes, lang)}
                                  </span>
                                  <span className="sep-bullet">•</span>
                                  <span className={`file-status-tag status-${item.status}`}>
                                    {item.status === 'completed'
                                      ? isEn
                                        ? 'Finished'
                                        : 'Tamamlandı'
                                      : isDownloading
                                      ? `${isEn ? 'Downloading' : 'İndiriliyor'} ${pct}%`
                                      : item.status === 'paused'
                                      ? isEn
                                        ? 'Paused'
                                        : 'Duraklatıldı'
                                      : item.status === 'queued'
                                      ? isEn
                                        ? 'Queued'
                                        : 'Sırada'
                                      : item.status}
                                  </span>
                                  {isDownloading && item.speedBps > 0 && (
                                    <>
                                      <span className="sep-bullet">•</span>
                                      <span className="vt-row-speed">
                                        {formatSpeed(item.speedBps, lang)}
                                      </span>
                                    </>
                                  )}
                                </div>
                                {isDownloading && (
                                  <div className="vt-row-progress-track">
                                    <motion.div
                                      className="vt-row-progress-fill"
                                      initial={false}
                                      animate={{ width: `${Math.max(4, pct)}%` }}
                                      transition={{ duration: 0.35, ease: 'easeOut' }}
                                    />
                                  </div>
                                )}
                              </div>

                              <div className="file-row-actions">
                                {isDownloading && (
                                  <motion.button
                                    type="button"
                                    className="liquid-action-icon"
                                    whileTap={{ scale: 0.9 }}
                                    title={isEn ? 'Pause' : 'Duraklat'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handlePause(item.id);
                                    }}
                                  >
                                    <Pause size={13} />
                                  </motion.button>
                                )}
                                {(item.status === 'paused' || item.status === 'queued' || item.status === 'error') && (
                                  <motion.button
                                    type="button"
                                    className="liquid-action-icon"
                                    whileTap={{ scale: 0.9 }}
                                    title={isEn ? 'Resume' : 'Devam Et'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleStart(item.id);
                                    }}
                                  >
                                    <Play size={13} />
                                  </motion.button>
                                )}
                                {item.status === 'completed' && (
                                  <motion.button
                                    type="button"
                                    className="liquid-action-icon"
                                    whileTap={{ scale: 0.9 }}
                                    title={isEn ? 'Open File' : 'Dosyayı Aç'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      window.idmApi?.openFile(item.savePath);
                                    }}
                                  >
                                    <ExternalLink size={13} />
                                  </motion.button>
                                )}
                                <motion.button
                                  type="button"
                                  className="liquid-action-icon"
                                  whileTap={{ scale: 0.9 }}
                                  title={isEn ? 'Show in Finder' : 'Dosyada Aç (Finder)'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    window.idmApi?.openFileLocation(item.savePath);
                                  }}
                                >
                                  <FolderOpen size={13} />
                                </motion.button>
                                <motion.button
                                  type="button"
                                  className="liquid-action-icon danger"
                                  whileTap={{ scale: 0.9 }}
                                  title={isEn ? 'Delete' : 'Sil'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDelete(item.id, false);
                                  }}
                                >
                                  <Trash2 size={13} />
                                </motion.button>
                              </div>
                            </motion.div>
                          );
                        })
                      ) : (
                        <motion.div
                          key="empty-state"
                          className="liquid-empty-notice"
                          initial={{ opacity: 0, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={SPRING_GENTLE}
                        >
                          <CheckCircle2 size={24} className="text-muted" />
                          <span>
                            {isEn ? 'No files found' : 'İndirilen dosya bulunamadı'}
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Pill Dock Bottom Bar */}
            <footer className="liquid-bottom-bar vt-floating-dock">
              <div className="bottom-left-group">
                <div className="bottom-status-pill">
                  <span className={`pulse-dot ${activeDownloads.length > 0 ? 'active' : ''}`} />
                  <span>
                    {activeDownloads.length > 0
                      ? `${activeDownloads.length} ${isEn ? 'Active' : 'Aktif'}`
                      : isEn
                      ? 'Ready'
                      : 'Hazır'}
                  </span>
                </div>
              </div>

              <div className="bottom-center-group">
                <motion.button
                  type="button"
                  className="liquid-glass-pill"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.95 }}
                  transition={SPRING_SNAPPY}
                  title={isEn ? 'Download Queued' : 'Sıraya Alınanları İndir'}
                  onClick={() => window.idmApi?.resumeAll().then(setDownloads)}
                >
                  <Play size={12} fill="currentColor" />
                  <span>{isEn ? 'Download Queued' : 'Sıraya Alınanları İndir'}</span>
                </motion.button>
              </div>

              <div className="bottom-right-group">
                <div className="liquid-speed-capsule">
                  <span className="speed-arrow">↓</span>
                  <span className="speed-text">
                    {totalActiveSpeed > 0 ? formatSpeed(totalActiveSpeed, lang) : '0.0 KB/s'}
                  </span>
                </div>

                {/* Spring Toggle Switch (arayuz.mp4 style) */}
                <button
                  type="button"
                  className={`liquid-theme-switch-track vt-spring-toggle ${
                    isDarkMode ? 'is-dark' : 'is-light'
                  }`}
                  onClick={toggleTheme}
                  title={
                    isDarkMode
                      ? isEn
                        ? 'Switch to Light Mode'
                        : 'Açık Temaya Geç'
                      : isEn
                      ? 'Switch to Dark Mode'
                      : 'Koyu Temaya Geç'
                  }
                >
                  <motion.div
                    className="liquid-theme-switch-thumb vt-spring-thumb"
                    layout
                    transition={SPRING_SNAPPY}
                  >
                    {isDarkMode ? (
                      <Moon size={11} className="theme-thumb-icon" />
                    ) : (
                      <Sun size={11} className="theme-thumb-icon" />
                    )}
                  </motion.div>
                </button>

                <motion.button
                  type="button"
                  className="liquid-icon-btn"
                  whileHover={{ scale: 1.07 }}
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setShowSettingsModal(true)}
                  title={isEn ? 'Settings' : 'Ayarlar'}
                >
                  <Settings size={15} />
                </motion.button>
              </div>
            </footer>
          </main>
        </div>

        {/* Modals */}
        {showAddModal && (
          <AddUrlModal
            initialUrl={modalInitialUrl}
            settings={settings}
            onClose={() => setShowAddModal(false)}
            onProbe={(u, h) =>
              window.idmApi
                ? window.idmApi.probeUrl(u, h)
                : Promise.reject(new Error('No IPC'))
            }
            onSelectDir={() =>
              window.idmApi ? window.idmApi.selectDirectory() : Promise.resolve(null)
            }
            onConfirm={handleAddDownload}
          />
        )}

        {showVideoModal && (
          <VideoGrabberModal
            initialUrl={modalInitialUrl}
            engineStatus={engineStatus}
            ytDlpProgress={ytDlpProgress}
            onClose={() => setShowVideoModal(false)}
            onAnalyze={(u) =>
              window.idmApi
                ? window.idmApi.analyzeVideo(u)
                : Promise.reject(new Error('No IPC'))
            }
            onInstallYtDlp={() => window.idmApi?.installYtDlp()}
            onOpenLiveSniffer={(u) => {
              window.idmApi?.openSnifferBrowser(u);
              setShowSnifferModal(true);
            }}
            onConfirmDownload={handleAddDownload}
          />
        )}

        {showSnifferModal && (
          <SnifferModal
            items={sniffedItems}
            onClose={() => setShowSnifferModal(false)}
            onClear={() => window.idmApi?.clearSniffedItems()}
            onOpenBrowser={(u) => window.idmApi?.openSnifferBrowser(u)}
            onDownloadSniffed={async (item) => {
              const isHls = item.ext === 'm3u8' || item.url.includes('.m3u8');
              const safeName = `${item.pageTitle.replace(/[<>:"/\\|?*]/g, '_')}_${Date.now()}.${
                isHls ? 'mp4' : item.ext || 'mp4'
              }`;
              await handleAddDownload({
                url: item.url,
                fileName: safeName,
                connectionsCount: settings.maxConnectionsPerDownload || 16,
                sourceType: isHls ? 'hls' : 'direct',
                headers: item.headers,
                totalBytes: item.sizeBytes || undefined,
                autoStart: true,
              });
              setShowSnifferModal(false);
            }}
          />
        )}

        {showSettingsModal && (
          <SettingsModal
            settings={settings}
            engineStatus={engineStatus}
            ytDlpProgress={ytDlpProgress}
            onClose={() => setShowSettingsModal(false)}
            onSave={async (partial) => {
              if (window.idmApi) {
                const updated = await window.idmApi.updateSettings(partial);
                setSettings(updated);
              }
            }}
            onSelectDir={() =>
              window.idmApi ? window.idmApi.selectDirectory() : Promise.resolve(null)
            }
            onInstallYtDlp={() => window.idmApi?.installYtDlp()}
          />
        )}

        {showExtensionModal && (
          <ExtensionModal
            language={lang}
            onClose={() => setShowExtensionModal(false)}
            customExtPath={extensionStatus.extensionPath}
            onInstallHelper={handleStartExtensionInstall}
            onOpenExtensionFolder={() =>
              (window.idmApi as any)?.openExtensionFolder
                ? (window.idmApi as any).openExtensionFolder()
                : extensionStatus.extensionPath
                ? window.idmApi?.openFileLocation(
                    extensionStatus.extensionPath + '/manifest.json'
                  )
                : undefined
            }
          />
        )}

        {showConverterModal && (
          <ConverterModal
            initialFilePath={converterInitialFile}
            initialUrl={converterInitialUrl}
            onClose={() => setShowConverterModal(false)}
            onSelectFile={() =>
              window.idmApi ? window.idmApi.selectMediaFile() : Promise.resolve(null)
            }
            onAnalyzeUrl={(u) =>
              window.idmApi
                ? window.idmApi.analyzeVideo(u)
                : Promise.reject(new Error('No IPC'))
            }
            onStartUrlConvertDownload={handleAddDownload}
            onConvert={(input, fmt) =>
              window.idmApi
                ? window.idmApi.convertMedia(input, fmt)
                : Promise.reject(new Error('No IPC'))
            }
            onOpenFolder={(p) => window.idmApi?.openFileLocation(p)}
          />
        )}
      </div>
    </MotionConfig>
  );
}

export default App;
