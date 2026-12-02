import React, { useEffect, useMemo, useState } from 'react';
import logoImg from './assets/logo.png';
import {
  Activity,
  Check,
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
  Plus,
  Radar,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  Sun,
  Moon,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  AppLanguage,
  DownloadCategory,
  DownloadItem,
  EngineSettings,
  EngineStatus,
  SniffedMediaItem,
} from './types/idm';
import {
  formatBytes,
  formatEta,
  formatSpeed,
  getStatusLabel,
} from './utils/formatters';
import { VideoGrabberModal } from './components/VideoGrabberModal';
import {
  AddUrlModal,
  ConverterModal,
  ExtensionModal,
  SettingsModal,
  SnifferModal,
} from './components/Modals';
import { t } from './i18n/translations';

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

export function App() {
  const [appVersion, setAppVersion] = useState('3.2.0');
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'video' | 'music'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unfinished' | 'finished'>('all');
  const [searchQuery, setSearchQuery] = useState('');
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
  
  // Dedicated input states for Video & MP3 cards
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [audioUrlInput, setAudioUrlInput] = useState('');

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

  const selectedItem = useMemo(
    () => downloads.find((d) => d.id === selectedId) || null,
    [downloads, selectedId]
  );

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
    if (category === 'video') setVideoUrlInput('');
    else setAudioUrlInput('');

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

  return (
    <div className={`idm-app-shell liquid-glass-theme ${isDarkMode ? "theme-pitch-dark" : "theme-liquid-light"}`}>
      {/* Dynamic Nuvem Liquid Glass Ambient Canvas */}
      <div className="liquid-canvas-bg nuvem-ambient-canvas">
        <div className="nuvem-orb nuvem-orb-1" />
        <div className="nuvem-orb nuvem-orb-2" />
        <div className="nuvem-orb nuvem-orb-3" />
      </div>

      {/* Main Glass Workspace Window */}
      <div className={`liquid-window ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        {/* Left Liquid Glass Sidebar (Collapsible & Persistent) */}
        <aside className={`liquid-sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
          {/* Logo & Brand Header + Collapse Toggle */}
          <div className="liquid-brand-row">
            <img src={logoImg} className="liquid-logo-img" alt="Velotrap" />
            <div className="liquid-brand-meta">
              <span className="liquid-brand-title">Velotrap</span>
              <span className="liquid-brand-ver">v{appVersion}</span>
            </div>
            <button
              className="liquid-sidebar-toggle-btn"
              onClick={toggleSidebar}
              title={isEn ? 'Collapse Sidebar' : 'Menüyü Daralt / Kapat'}
            >
              <PanelLeftClose size={15} />
            </button>
          </div>

          {/* Navigation Section */}
          <div className="liquid-nav-group">
            <button
              className={`liquid-nav-item ${statusFilter === 'all' && categoryFilter === 'all' ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter('all');
                setCategoryFilter('all');
              }}
            >
              <HardDrive size={15} />
              <span className="nav-title">{isEn ? 'All' : 'Tümü'}</span>
              <span className="nav-count">({downloads.length})</span>
            </button>

            <button
              className={`liquid-nav-item ${statusFilter === 'unfinished' ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter('unfinished');
                setCategoryFilter('all');
              }}
            >
              <div className="nav-glow-pulse" />
              <span className="nav-title">{isEn ? 'Active' : 'İndiriliyor'}</span>
              <span className="nav-count">({activeDownloads.length})</span>
            </button>

            <button
              className={`liquid-nav-item ${statusFilter === 'finished' ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter('finished');
                setCategoryFilter('all');
              }}
            >
              <CheckCircle2 size={15} className="text-emerald" />
              <span className="nav-title">{isEn ? 'Completed' : 'Tamamlanan'}</span>
              <span className="nav-count">({completedDownloads.length})</span>
            </button>
          </div>

          <div className="liquid-divider" />

          {/* Categories: ONLY Videos & Audio as requested */}
          <div className="liquid-nav-group">
            <div className="liquid-section-label">{isEn ? 'CATEGORIES' : 'KATEGORİLER'}</div>
            
            <button
              className={`liquid-nav-item ${categoryFilter === 'video' ? 'active' : ''}`}
              onClick={() => {
                setCategoryFilter('video');
                setStatusFilter('all');
              }}
            >
              <Film size={15} className="text-sky" />
              <span className="nav-title">{isEn ? 'Videos' : 'Videolar'}</span>
              <span className="nav-count">({videoCount})</span>
            </button>

            <button
              className={`liquid-nav-item ${categoryFilter === 'music' ? 'active' : ''}`}
              onClick={() => {
                setCategoryFilter('music');
                setStatusFilter('all');
              }}
            >
              <Music size={15} className="text-rose" />
              <span className="nav-title">{isEn ? 'Audio / MP3' : 'Sesler & Müzik'}</span>
              <span className="nav-count">({musicCount})</span>
            </button>
          </div>

          {/* Sidebar Footer: Compact Chrome Extension Status */}
          <div className="liquid-sidebar-footer">
            <button
              className="liquid-disk-pill liquid-ext-sidebar-btn"
              onClick={handleStartExtensionInstall}
              title={isEn ? 'Chrome Extension Settings' : 'Chrome Eklenti Ayarları'}
            >
              <Globe size={14} className={extensionStatus.isInstalled ? 'text-emerald' : 'text-amber'} />
              <div className="disk-meta">
                <span className="disk-label">{isEn ? 'Chrome Extension' : 'Chrome Eklentisi'}</span>
                <span className="disk-free">
                  {extensionStatus.isInstalled
                    ? (isEn ? 'Connected' : 'Kurulu & Aktif')
                    : (isEn ? 'Click to install' : 'Kurmak için tıkla')}
                </span>
              </div>
            </button>
          </div>
        </aside>

        {/* Center Main Stage */}
        <main className="liquid-main-stage">
          {/* Clean Single-Column Workspace */}
          <div className="liquid-bento-grid single-col-clean">
            <div className="liquid-left-column">
              {/* Unified Minimal Liquid Glass Universal Input Bar */}
              <div className="liquid-universal-bar-row">
                {isSidebarCollapsed && (
                  <button
                    className="liquid-sidebar-reopen-btn"
                    onClick={toggleSidebar}
                    title={isEn ? 'Open Sidebar' : 'Sol Menüyü Aç'}
                  >
                    <PanelLeftOpen size={14} />
                  </button>
                )}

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
                    <button
                      className="liquid-btn-glass-queue"
                      title={isEn ? 'Queue without starting' : 'Başlatmadan sıraya ekle'}
                      onClick={() => handleQueueDownload(videoUrlInput, 'video')}
                    >
                      <Clock size={12} />
                      <span>{isEn ? 'Queue' : 'Sıra'}</span>
                    </button>
                    <button
                      className="liquid-btn-glass-queue"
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
                    </button>
                    <button
                      className="liquid-btn-primary"
                      onClick={() => {
                        setModalInitialUrl(videoUrlInput.trim());
                        setVideoUrlInput('');
                        setShowVideoModal(true);
                      }}
                    >
                      <Download size={12} />
                      <span>{isEn ? 'Download' : 'İndir'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* History Card: Expands upwards to fill all available space */}
              <div className="liquid-card downloaded-files-card">
                <div className="liquid-card-header">
                  <div className="header-left">
                    <button
                      className="liquid-btn-clear-history"
                      title={isEn ? 'Clear completed history' : 'Tamamlanan geçmişi temizle'}
                      onClick={handleClearCompleted}
                    >
                      <Trash2 size={12} />
                      <span>{isEn ? 'Clear' : 'Temizle'}</span>
                    </button>
                    <CheckCircle2 size={16} className="text-emerald" />
                    <h3>{isEn ? 'History' : 'Geçmiş'}</h3>
                    <span className="liquid-badge-counter">{completedDownloads.length}</span>
                  </div>
                  <div className="liquid-search-box">
                    <Search size={12} className="text-muted" />
                    <input
                      type="text"
                      placeholder={isEn ? 'Search files...' : 'Dosya ara...'}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>

                <div className="liquid-files-scroll">
                  {filteredDownloads.length > 0 ? (
                    filteredDownloads.map((item) => (
                      <div
                        key={item.id}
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
                            <span>{formatBytes(item.totalBytes || item.downloadedBytes, lang)}</span>
                            <span className="sep-bullet">•</span>
                            <span className={`file-status-tag status-${item.status}`}>
                              {item.status === 'completed'
                                ? isEn ? 'Finished' : 'Tamamlandı'
                                : item.status === 'downloading'
                                ? isEn ? 'Downloading' : 'İndiriliyor'
                                : item.status}
                            </span>
                          </div>
                        </div>

                        <div className="file-row-actions">
                          {item.status === 'completed' && (
                            <button
                              className="liquid-action-icon"
                              title={isEn ? 'Open File' : 'Dosyayı Aç'}
                              onClick={(e) => {
                                e.stopPropagation();
                                window.idmApi?.openFile(item.savePath);
                              }}
                            >
                              <ExternalLink size={13} />
                            </button>
                          )}
                          <button
                            className="liquid-action-icon"
                            title={isEn ? 'Show in Finder' : 'Dosyada Aç (Finder)'}
                            onClick={(e) => {
                              e.stopPropagation();
                              window.idmApi?.openFileLocation(item.savePath);
                            }}
                          >
                            <FolderOpen size={13} />
                          </button>
                          <button
                            className="liquid-action-icon danger"
                            title={isEn ? 'Delete' : 'Sil'}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(item.id, false);
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="liquid-empty-notice">
                      <CheckCircle2 size={24} className="text-muted" />
                      <span>{isEn ? 'No files found' : 'İndirilen dosya bulunamadı'}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Minimal Bottom Control Bar */}
          <footer className="liquid-bottom-bar">
            <div className="bottom-left-group">
              <div className="bottom-status-pill">
                <span className={`pulse-dot ${activeDownloads.length > 0 ? 'active' : ''}`} />
                <span>
                  {activeDownloads.length > 0
                    ? `${activeDownloads.length} ${isEn ? 'Active Downloads' : 'İndirme Aktif'}`
                    : (isEn ? 'Ready' : 'Hazır')}
                </span>
              </div>
            </div>

            <div className="bottom-center-group">
              <button
                className="liquid-glass-pill"
                title={isEn ? 'Download Queued' : 'Sıraya Alınanları İndir'}
                onClick={() => window.idmApi?.resumeAll().then(setDownloads)}
              >
                <Play size={12} fill="currentColor" />
                <span>{isEn ? 'Download Queued' : 'Sıraya Alınanları İndir'}</span>
              </button>
            </div>

            <div className="bottom-right-group">
              <div className="liquid-speed-capsule">
                <span className="speed-arrow">↓</span>
                <span className="speed-text">
                  {totalActiveSpeed > 0 ? formatSpeed(totalActiveSpeed, lang) : '0.0 KB/s'}
                </span>
              </div>

              {/* Sliding Theme Switcher */}
              <div
                className="liquid-theme-switch-track"
                onClick={toggleTheme}
                title={isDarkMode ? (isEn ? 'Switch to Light Mode' : 'Açık Temaya Geç') : (isEn ? 'Switch to Dark Mode' : 'Koyu Temaya Geç')}
              >
                <div className={`liquid-theme-switch-thumb ${isDarkMode ? 'thumb-dark' : 'thumb-light'}`}>
                  {isDarkMode ? <Moon size={11} className="theme-thumb-icon" /> : <Sun size={11} className="theme-thumb-icon" />}
                </div>
              </div>

              <button
                className="liquid-icon-btn"
                onClick={() => setShowSettingsModal(true)}
                title={isEn ? 'Settings' : 'Ayarlar'}
              >
                <Settings size={15} />
              </button>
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
  );
}
export default App;
