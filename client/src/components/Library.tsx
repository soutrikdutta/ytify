import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { Song } from '../types';
import { useAuth } from '../context/AuthContext';
import { 
  Heart, 
  Play, 
  Pause,
  Shuffle, 
  Plus, 
  ListMusic, 
  FolderPlus, 
  Trash2, 
  Music, 
  Disc3, 
  X, 
  Check, 
  ListPlus, 
  MoreVertical,
  Download,
  Link as LinkIcon,
  Loader2,
  ChevronDown,
  LayoutGrid,
  List as ListIcon,
  ArrowLeft,
  Search as SearchIcon,
  Pencil
} from 'lucide-react';
import { AuthModal } from './AuthModal';
import { TrackOptionsSheet } from './TrackOptionsSheet';
import { apiUrl } from '../api';
import { cancelPlaylistDownload } from '../utils/downloadManager';
import { registerBackHandler } from '../utils/backStack';

interface LibraryProps {
  onPlaySong: (song: Song) => void;
  onPlayPlaylist?: (songs: Song[], startIndex?: number) => void;
  currentSong: Song | null;
  isPlaying?: boolean;
  onPlayPause?: () => void;
  isOffline?: boolean;
  isShuffle?: boolean;
  onToggleShuffle?: () => void;
}

export const Library: React.FC<LibraryProps> = ({ 
  onPlaySong, 
  onPlayPlaylist, 
  currentSong, 
  isPlaying = false,
  onPlayPause,
  isOffline,
  isShuffle = false,
  onToggleShuffle
}) => {
  const { 
    user, 
    userData, 
    createPlaylist, 
    importYouTubePlaylist,
    renamePlaylist,
    deletePlaylist, 
    addSongToPlaylist, 
    removeSongFromPlaylist 
  } = useAuth();

  const [showModal, setShowModal] = useState(false);
  const [showNewPlaylistModal, setShowNewPlaylistModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [renameTarget, setRenameTarget] = useState<any | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [showLikedSongsModal, setShowLikedSongsModal] = useState(false);
  const [optionsSong, setOptionsSong] = useState<Song | null>(null);
  const [optionsContext, setOptionsContext] = useState<'liked' | 'playlist' | 'downloads'>('liked');
  const [showLibraryMenu, setShowLibraryMenu] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const menuBtnRef = React.useRef<HTMLButtonElement | null>(null);

  const openLibraryMenu = () => {
    const rect = menuBtnRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    setMenuPos({
      top: rect.bottom + 8,
      right: Math.max(8, window.innerWidth - rect.right),
    });
    setShowLibraryMenu(true);
  };

  const closeLibraryMenu = () => {
    setShowLibraryMenu(false);
    setMenuPos(null);
  };

  React.useEffect(() => {
    if (!showLibraryMenu) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') closeLibraryMenu();
    };
    window.addEventListener('scroll', closeLibraryMenu, true);
    window.addEventListener('resize', closeLibraryMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', closeLibraryMenu, true);
      window.removeEventListener('resize', closeLibraryMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, [showLibraryMenu]);
  const [showDownloadsModal, setShowDownloadsModal] = useState(false);
  const [isClosingOverlay, setIsClosingOverlay] = useState(false);
  const [playlistFilter, setPlaylistFilter] = useState('');

  const closeOverlays = () => {
    if (isClosingOverlay) return;
    setIsClosingOverlay(true);
    setTimeout(() => {
      setSelectedPlaylistId(null);
      setShowLikedSongsModal(false);
      setShowDownloadsModal(false);
      setPlaylistFilter('');
      setIsClosingOverlay(false);
    }, 230);
  };

  // Close open overlays immediately when the user switches tabs via bottom nav / sidebar
  React.useEffect(() => {
    const handleCloseOverlays = () => {
      setSelectedPlaylistId(null);
      setShowLikedSongsModal(false);
      setShowDownloadsModal(false);
      setPlaylistFilter('');
      setIsClosingOverlay(false);
    };
    window.addEventListener('ytify_close_overlays', handleCloseOverlays);
    return () => window.removeEventListener('ytify_close_overlays', handleCloseOverlays);
  }, []);

  // Open specific library collection directly when clicked from the Desktop "Your Library" panel
  React.useEffect(() => {
    const handleOpenItem = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail) return;
      setSelectedPlaylistId(null);
      setShowLikedSongsModal(false);
      setShowDownloadsModal(false);
      setPlaylistFilter('');
      setIsClosingOverlay(false);
      if (detail.type === 'liked') {
        setShowLikedSongsModal(true);
      } else if (detail.type === 'downloads') {
        setShowDownloadsModal(true);
      } else if (detail.type === 'playlist' && detail.id) {
        setSelectedPlaylistId(detail.id);
      }
    };
    window.addEventListener('ytify_open_library_item', handleOpenItem);
    return () => window.removeEventListener('ytify_open_library_item', handleOpenItem);
  }, []);

  // Close open playlist/liked/downloads overlay on phone hardware/gesture Back button (LIFO stack)
  const hasAnyOverlay = Boolean(selectedPlaylistId || showLikedSongsModal || showDownloadsModal);
  React.useEffect(() => {
    if (!hasAnyOverlay) return;
    return registerBackHandler(() => {
      closeOverlays();
    });
  }, [hasAnyOverlay]);
  const [isDownloadingPlaylist, setIsDownloadingPlaylist] = useState(false);
  const [offlineState, setOfflineState] = useState(!navigator.onLine);

  React.useEffect(() => {
    const handleOnline = () => setOfflineState(false);
    const handleOffline = () => setOfflineState(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const effectivelyOffline = isOffline !== undefined ? isOffline : offlineState;

  const [downloadedSongs, setDownloadedSongs] = useState<Song[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ytify_downloaded_songs') || '[]');
    } catch {
      return [];
    }
  });

  const [downloadedPlaylists, setDownloadedPlaylists] = useState<any[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ytify_downloaded_playlists') || '[]');
    } catch {
      return [];
    }
  });

  React.useEffect(() => {
    const handleUpdate = () => {
      try {
        setDownloadedSongs(JSON.parse(localStorage.getItem('ytify_downloaded_songs') || '[]'));
        setDownloadedPlaylists(JSON.parse(localStorage.getItem('ytify_downloaded_playlists') || '[]'));
      } catch {}
    };
    window.addEventListener('ytify_downloads_updated', handleUpdate);
    window.addEventListener('focus', handleUpdate);
    return () => {
      window.removeEventListener('ytify_downloads_updated', handleUpdate);
      window.removeEventListener('focus', handleUpdate);
    };
  }, []);
  const [activePlaylistOptions, setActivePlaylistOptions] = useState<{ id: string; name: string; songs?: Song[] } | null>(null);
  const [songToAddToPlaylist, setSongToAddToPlaylist] = useState<Song | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeFilter] = useState<'All' | 'Downloads' | 'Playlists' | 'Songs' | 'Albums'>('All');
  const [sortOrder, setSortOrder] = useState<'recent' | 'az'>(() => {
    try {
      return (localStorage.getItem('ytify_library_sort') as 'recent' | 'az') || 'recent';
    } catch {
      return 'recent';
    }
  });
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => {
    try {
      return localStorage.getItem('ytify_library_view_mode') === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });

  const userPlaylists = userData.playlists || [];
  const rawPlaylists = effectivelyOffline
    ? downloadedPlaylists
    : [
        ...userPlaylists,
        ...downloadedPlaylists.filter(dp => !userPlaylists.some(up => up.id === dp.id || up.name.toLowerCase() === dp.name.toLowerCase()))
      ];

  const playlists = useMemo(() => {
    const list = [...rawPlaylists];
    if (sortOrder === 'az') {
      return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    }
    return list;
  }, [rawPlaylists, sortOrder]);
  const selectedPlaylist = playlists.find(p => p.id === selectedPlaylistId) || 
    downloadedPlaylists.find(p => p.id === selectedPlaylistId) || null;
  const desktopCenterEl = typeof document !== 'undefined' ? document.getElementById('desktop-center-portal') : null;
  const inlinePortalTarget = desktopCenterEl || document.body;
  const inlineOverlayPos = desktopCenterEl ? 'absolute inset-0 z-[30] rounded-[8px]' : 'fixed inset-0 z-[45]';

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 2800);
  };

  const setAndSaveSortOrder = (order: 'recent' | 'az') => {
    setSortOrder(order);
    try {
      localStorage.setItem('ytify_library_sort', order);
    } catch {}
    setShowSortMenu(false);
    showToast(order === 'az' ? 'Sorted: Alphabetical (A-Z)' : 'Sorted: Recent Activity');
  };

  const getThumbnail = (song: Song) => {
    if (song.thumbnails && song.thumbnails.length > 0) {
      return song.thumbnails[song.thumbnails.length - 1].url;
    }
    return `https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg`;
  };

  const getArtistName = (song: Song) => {
    if (typeof song.artist === 'string') return song.artist;
    if (song.artist && song.artist.name) return song.artist.name;
    if (song.artists && song.artists.length > 0) return song.artists.map((a) => a.name).join(', ');
    return 'Artist';
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPlaylistName.trim();
    if (!name) return;
    await createPlaylist(name);
    setNewPlaylistName('');
    setShowNewPlaylistModal(false);
    showToast(`Created playlist "${name}"`);
  };

  const handleImportYTPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = importInput.trim();
    if (!input) return;

    setIsImporting(true);
    setImportError(null);

    try {
      const res = await fetch(apiUrl(`/api/playlist?id=${encodeURIComponent(input)}`));
      const data = await res.json();

      if (!res.ok || !data.playlist || !data.playlist.songs || data.playlist.songs.length === 0) {
        throw new Error(data.error || 'No songs found in this playlist. Please ensure it is Public or Unlisted.');
      }

      await importYouTubePlaylist({
        title: data.playlist.title || 'Imported Playlist',
        songs: data.playlist.songs
      });

      setImportInput('');
      setShowImportModal(false);
      showToast(`Imported "${data.playlist.title}" (${data.playlist.songs.length} songs) 🎉`);
    } catch (err: any) {
      setImportError(err.message || 'Failed to import playlist. Please check the URL.');
    } finally {
      setIsImporting(false);
    }
  };

  const playLikedAll = (shuffle: boolean = false) => {
    if (userData.likedSongs.length === 0) return;
    const list = [...userData.likedSongs];
    if (shuffle) {
      list.sort(() => Math.random() - 0.5);
    }
    if (onPlayPlaylist) {
      onPlayPlaylist(list, 0);
    } else {
      onPlaySong(list[0]);
    }
  };

  const playPlaylistAll = (pl: { songs: Song[] }, shuffle: boolean = false) => {
    if (!pl.songs || pl.songs.length === 0) {
      showToast('Playlist is empty. Add songs first!');
      return;
    }
    const list = [...pl.songs];
    if (shuffle) {
      list.sort(() => Math.random() - 0.5);
    }
    if (onPlayPlaylist) {
      onPlayPlaylist(list, 0);
    } else {
      onPlaySong(list[0]);
    }
  };

  return (
    <div className="pb-48 px-3.5 sm:px-6 pt-3 w-full max-w-7xl mx-auto relative select-none">
      {/* Floating Animated Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-5 inset-x-0 z-50 flex justify-center pointer-events-none px-4 animate-in fade-in slide-in-from-top-3 duration-300">
          <div className="bg-neutral-900/95 text-white border border-white/20 shadow-[0_12px_35px_rgba(0,0,0,0.8)] px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 backdrop-blur-xl">
            <Check size={14} className="text-white flex-shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}



      {/* Top Header: Large bold Library on left, Action buttons on right */}
      <div className="flex items-center justify-between mb-4 px-1 pt-1 anim-rise">
        <h1 className="text-3xl font-black tracking-tight text-white">
          Library
        </h1>

        <div className="relative">
          <button
            ref={menuBtnRef}
            type="button"
            onClick={() => (showLibraryMenu ? closeLibraryMenu() : openLibraryMenu())}
            className={`w-10 h-10 rounded-full flex items-center justify-center coloros-touch cursor-pointer transition-colors ${
              showLibraryMenu ? 'bg-white/15 text-white' : 'text-white/80 hover:text-white'
            }`}
            title="More options"
            aria-label="More options"
            aria-haspopup="menu"
            aria-expanded={showLibraryMenu}
          >
            <MoreVertical size={22} />
          </button>
        </div>
      </div>

      {/* Library overflow menu: portaled so page cards can never paint over it */}
      {showLibraryMenu && menuPos && createPortal(
        <>
          <div className="fixed inset-0 z-[75]" onClick={closeLibraryMenu} />
          <div
            role="menu"
            style={{ top: menuPos.top, right: menuPos.right }}
            className="fixed z-[80] w-56 rounded-2xl py-1.5 bg-[#16171d] border border-white/15 shadow-[0_18px_45px_rgba(0,0,0,0.85)] overflow-hidden anim-rise"
          >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowLibraryMenu(false);
                    setShowNewPlaylistModal(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-semibold text-white/85 hover:text-white hover:bg-white/10 transition-colors coloros-touch cursor-pointer"
                >
                  <Plus size={18} className="text-white/70 shrink-0" />
                  <span>New playlist</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowLibraryMenu(false);
                    setShowImportModal(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-semibold text-white/85 hover:text-white hover:bg-white/10 transition-colors coloros-touch cursor-pointer"
                >
                  <LinkIcon size={18} className="text-white/70 shrink-0" />
                  <span>Import playlist</span>
                </button>
          </div>
        </>,
        document.body
      )}

      {/* Offline Mode Indicator (when offline) */}
      {effectivelyOffline && (
        <div className="mb-4 px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse flex-shrink-0" />
          <span className="text-xs font-semibold text-amber-200">
            Offline Mode • Showing downloaded music & offline playlists only
          </span>
        </div>
      )}

      {/* Subheader: "Recent activity v" and List/Grid toggle */}
      <div className="flex items-center justify-between mb-4 px-1 text-xs text-white/70">
        <button 
          type="button" 
          onClick={() => setShowSortMenu(true)}
          className="flex items-center gap-1.5 font-semibold text-neutral-700 dark:text-white/80 hover:text-black dark:hover:text-white coloros-touch cursor-pointer py-1 px-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
        >
          <span>Sort by</span>
          <ChevronDown size={15} />
        </button>

        <button 
          type="button" 
          onClick={() => setViewMode(v => {
            const next = v === 'list' ? 'grid' : 'list';
            try { localStorage.setItem('ytify_library_view_mode', next); } catch {}
            return next;
          })}
          className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-neutral-700 dark:text-white/70 hover:text-black dark:hover:text-white coloros-touch cursor-pointer transition-colors"
          title={viewMode === 'list' ? 'Switch to Grid View' : 'Switch to List View'}
        >
          {viewMode === 'list' ? <LayoutGrid size={18} /> : <ListIcon size={18} />}
        </button>
      </div>

      {/* Library View: List (Default, Matching Reference Screenshot) vs Grid */}
      {viewMode === 'list' ? (
        <div className="space-y-2.5 mb-8 stagger-reveal">
          {/* Card: Downloads */}
          {(sortOrder === 'az' || !effectivelyOffline ? true : true) && (
            <>
              {/* When sorted A-Z, Downloads (D) comes before Liked Videos (L) */}
              {sortOrder === 'az' ? (
                <>
                  {/* Downloads Playlist (Dedicated Offline Stash) */}
                  <div 
                    onClick={() => setShowDownloadsModal(true)}
                    className="flex items-center justify-between p-3 sm:p-3.5 rounded-2xl liquid-glass-card hover:bg-black/[0.05] active:bg-black/[0.08] dark:hover:bg-white/[0.07] dark:active:bg-white/[0.12] transition-all duration-200 active:scale-[0.985] coloros-touch cursor-pointer group border border-black/5 dark:border-white/10 shadow-sm"
                  >
                    <div className="flex items-center gap-3.5 overflow-hidden flex-1">
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0088ff] via-[#0066f5] to-[#0047cc] flex items-center justify-center shadow-[0_8px_22px_rgba(0,102,245,0.35)] flex-shrink-0 relative overflow-hidden border border-white/30 group-hover:scale-105 transition-transform duration-300">
                        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />
                        <Download size={24} style={{ color: '#ffffff' }} className="drop-shadow-md stroke-[2.4]" />
                      </div>
                      <div className="overflow-hidden">
                        <h3 className="text-base font-extrabold text-neutral-900 dark:text-white truncate">Downloads</h3>
                        <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">
                          Auto playlist ({downloadedSongs.length} offline tracks)
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {downloadedSongs.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const shuffled = [...downloadedSongs].sort(() => Math.random() - 0.5);
                            if (onPlayPlaylist) {
                              onPlayPlaylist(shuffled, 0);
                            } else if (shuffled.length > 0) {
                              onPlaySong(shuffled[0]);
                            }
                          }}
                          className="w-9 h-9 rounded-full bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 dark:bg-white/10 dark:hover:bg-white/20 dark:text-white flex items-center justify-center coloros-touch cursor-pointer transition-all active:scale-90"
                          title="Shuffle Downloads"
                        >
                          <Shuffle size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowDownloadsModal(true);
                        }}
                        className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900 dark:text-white/50 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-all active:scale-90 coloros-touch cursor-pointer"
                        title="Options"
                      >
                        <MoreVertical size={18} />
                      </button>
                    </div>
                  </div>

                  {/* Liked Videos Playlist */}
                  {!effectivelyOffline && (
                    <div 
                      onClick={() => setShowLikedSongsModal(true)}
                      className="flex items-center justify-between p-3 sm:p-3.5 rounded-2xl liquid-glass-card hover:bg-black/[0.05] active:bg-black/[0.08] dark:hover:bg-white/[0.07] dark:active:bg-white/[0.12] transition-all duration-200 active:scale-[0.985] coloros-touch cursor-pointer group border border-black/5 dark:border-white/10 shadow-sm"
                    >
                      <div className="flex items-center gap-3.5 overflow-hidden flex-1">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#ff2a5f] via-[#fa2d48] to-[#c4143a] flex items-center justify-center shadow-[0_8px_22px_rgba(255,42,95,0.35)] flex-shrink-0 relative overflow-hidden border border-white/30 group-hover:scale-105 transition-transform duration-300">
                          <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />
                          <Heart size={24} style={{ color: '#ffffff', fill: '#ffffff' }} className="drop-shadow-md" />
                        </div>
                        <div className="overflow-hidden">
                          <h3 className="text-base font-extrabold text-neutral-900 dark:text-white truncate">Liked Videos</h3>
                          <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">
                            Auto playlist ({userData.likedSongs.length} tracks)
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowLikedSongsModal(true);
                          }}
                          className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900 dark:text-white/50 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-all active:scale-90 coloros-touch cursor-pointer"
                          title="Options"
                        >
                          <MoreVertical size={18} />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Liked Videos Playlist (Online only) */}
                  {!effectivelyOffline && (
                    <div 
                      onClick={() => setShowLikedSongsModal(true)}
                      className="flex items-center justify-between p-3 sm:p-3.5 rounded-2xl liquid-glass-card hover:bg-black/[0.05] active:bg-black/[0.08] dark:hover:bg-white/[0.07] dark:active:bg-white/[0.12] transition-all duration-200 active:scale-[0.985] coloros-touch cursor-pointer group border border-black/5 dark:border-white/10 shadow-sm"
                    >
                      <div className="flex items-center gap-3.5 overflow-hidden flex-1">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#ff2a5f] via-[#fa2d48] to-[#c4143a] flex items-center justify-center shadow-[0_8px_22px_rgba(255,42,95,0.35)] flex-shrink-0 relative overflow-hidden border border-white/30 group-hover:scale-105 transition-transform duration-300">
                          <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />
                          <Heart size={24} style={{ color: '#ffffff', fill: '#ffffff' }} className="drop-shadow-md" />
                        </div>
                        <div className="overflow-hidden">
                          <h3 className="text-base font-extrabold text-neutral-900 dark:text-white truncate">Liked Videos</h3>
                          <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">
                            Auto playlist ({userData.likedSongs.length} tracks)
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowLikedSongsModal(true);
                          }}
                          className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900 dark:text-white/50 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-all active:scale-90 coloros-touch cursor-pointer"
                          title="Options"
                        >
                          <MoreVertical size={18} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Downloads Playlist (Dedicated Offline Stash) */}
                  <div 
                    onClick={() => setShowDownloadsModal(true)}
                    className="flex items-center justify-between p-3 sm:p-3.5 rounded-2xl liquid-glass-card hover:bg-black/[0.05] active:bg-black/[0.08] dark:hover:bg-white/[0.07] dark:active:bg-white/[0.12] transition-all duration-200 active:scale-[0.985] coloros-touch cursor-pointer group border border-black/5 dark:border-white/10 shadow-sm"
                  >
                    <div className="flex items-center gap-3.5 overflow-hidden flex-1">
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0088ff] via-[#0066f5] to-[#0047cc] flex items-center justify-center shadow-[0_8px_22px_rgba(0,102,245,0.35)] flex-shrink-0 relative overflow-hidden border border-white/30 group-hover:scale-105 transition-transform duration-300">
                        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />
                        <Download size={24} style={{ color: '#ffffff' }} className="drop-shadow-md stroke-[2.4]" />
                      </div>
                      <div className="overflow-hidden">
                        <h3 className="text-base font-extrabold text-neutral-900 dark:text-white truncate">Downloads</h3>
                        <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">
                          Auto playlist ({downloadedSongs.length} offline tracks)
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {downloadedSongs.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const shuffled = [...downloadedSongs].sort(() => Math.random() - 0.5);
                            if (onPlayPlaylist) {
                              onPlayPlaylist(shuffled, 0);
                            } else if (shuffled.length > 0) {
                              onPlaySong(shuffled[0]);
                            }
                          }}
                          className="w-9 h-9 rounded-full bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 dark:bg-white/10 dark:hover:bg-white/20 dark:text-white flex items-center justify-center coloros-touch cursor-pointer transition-all active:scale-90"
                          title="Shuffle Downloads"
                        >
                          <Shuffle size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowDownloadsModal(true);
                        }}
                        className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900 dark:text-white/50 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-all active:scale-90 coloros-touch cursor-pointer"
                        title="Options"
                      >
                        <MoreVertical size={18} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* 3. User Playlists (Exact Subtitle & Layout from Reference Screenshot: Playlist • Author • X tracks) */}
          {(activeFilter === 'All' || activeFilter === 'Playlists') && (
            <>
              {playlists.map((pl) => {
                const songCount = pl.songs ? pl.songs.length : 0;
                const coverThumb = songCount > 0 ? getThumbnail(pl.songs[0]) : null;
                return (
                  <div
                    key={pl.id}
                    onClick={() => setSelectedPlaylistId(pl.id)}
                    className="flex items-center justify-between p-2 sm:p-2.5 rounded-2xl hover:bg-black/[0.04] active:bg-black/[0.07] dark:hover:bg-white/[0.06] dark:active:bg-white/[0.1] transition-all duration-200 active:scale-[0.985] coloros-touch cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 overflow-hidden flex-1">
                      <div className="w-14 h-14 rounded-2xl overflow-hidden bg-neutral-900/60 dark:bg-neutral-900 border border-black/5 dark:border-white/10 flex-shrink-0 flex items-center justify-center shadow-[0_6px_16px_rgba(0,0,0,0.12)] group-hover:scale-105 transition-transform duration-300">
                        {coverThumb ? (
                          <img src={coverThumb} alt={pl.name} className="w-full h-full object-cover" />
                        ) : (
                          <Disc3 size={24} className="text-white/60" />
                        )}
                      </div>
                      <div className="overflow-hidden">
                        <h3 className="text-base font-bold text-neutral-900 dark:text-white truncate">{pl.name}</h3>
                        <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">
                          Playlist by {user?.name || 'Soutrik Dutta'} ({songCount} tracks)
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivePlaylistOptions(pl);
                      }}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900 dark:text-white/50 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-all active:scale-90 coloros-touch cursor-pointer"
                      title="Options"
                    >
                      <MoreVertical size={18} />
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      ) : (
        /* Grid View Mode */
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 mb-8 stagger-reveal">
          {sortOrder === 'az' ? (
            <>
              {/* Downloads Grid Card */}
              <div
                onClick={() => setShowDownloadsModal(true)}
                className="liquid-glass-card rounded-3xl p-3 flex flex-col justify-between cursor-pointer group active:scale-[0.97] transition-all border border-black/5 dark:border-white/10 hover:border-black/15 dark:hover:border-white/30 shadow-lg relative overflow-hidden"
              >
                <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-gradient-to-br from-[#0088ff] via-[#0066f5] to-[#0047cc] border border-white/20 shadow-[0_8px_20px_rgba(0,102,245,0.25)] mb-2.5 flex items-center justify-center">
                  <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                  <Download size={36} style={{ color: '#ffffff' }} className="drop-shadow-md stroke-[2.4]" />
                </div>
                <h4 className="text-sm font-bold text-neutral-900 dark:text-white truncate">Downloads</h4>
                <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">Auto playlist ({downloadedSongs.length} tracks)</p>
              </div>

              {/* Liked Videos Grid Card */}
              {!effectivelyOffline && (
                <div
                  onClick={() => setShowLikedSongsModal(true)}
                  className="liquid-glass-card rounded-3xl p-3 flex flex-col justify-between cursor-pointer group active:scale-[0.97] transition-all border border-black/5 dark:border-white/10 hover:border-black/15 dark:hover:border-white/30 shadow-lg relative overflow-hidden"
                >
                  <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-gradient-to-br from-[#ff2a5f] via-[#fa2d48] to-[#c4143a] border border-white/20 shadow-[0_8px_20px_rgba(255,42,95,0.25)] mb-2.5 flex items-center justify-center">
                    <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                    <Heart size={36} style={{ color: '#ffffff', fill: '#ffffff' }} className="drop-shadow-md" />
                  </div>
                  <h4 className="text-sm font-bold text-neutral-900 dark:text-white truncate">Liked Videos</h4>
                  <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">Auto playlist ({userData.likedSongs.length} tracks)</p>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Liked Videos Grid Card */}
              {!effectivelyOffline && (
                <div
                  onClick={() => setShowLikedSongsModal(true)}
                  className="liquid-glass-card rounded-3xl p-3 flex flex-col justify-between cursor-pointer group active:scale-[0.97] transition-all border border-black/5 dark:border-white/10 hover:border-black/15 dark:hover:border-white/30 shadow-lg relative overflow-hidden"
                >
                  <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-gradient-to-br from-[#ff2a5f] via-[#fa2d48] to-[#c4143a] border border-white/20 shadow-[0_8px_20px_rgba(255,42,95,0.25)] mb-2.5 flex items-center justify-center">
                    <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                    <Heart size={36} style={{ color: '#ffffff', fill: '#ffffff' }} className="drop-shadow-md" />
                  </div>
                  <h4 className="text-sm font-bold text-neutral-900 dark:text-white truncate">Liked Videos</h4>
                  <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">Auto playlist ({userData.likedSongs.length} tracks)</p>
                </div>
              )}

              {/* Downloads Grid Card */}
              <div
                onClick={() => setShowDownloadsModal(true)}
                className="liquid-glass-card rounded-3xl p-3 flex flex-col justify-between cursor-pointer group active:scale-[0.97] transition-all border border-black/5 dark:border-white/10 hover:border-black/15 dark:hover:border-white/30 shadow-lg relative overflow-hidden"
              >
                <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-gradient-to-br from-[#0088ff] via-[#0066f5] to-[#0047cc] border border-white/20 shadow-[0_8px_20px_rgba(0,102,245,0.25)] mb-2.5 flex items-center justify-center">
                  <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                  <Download size={36} style={{ color: '#ffffff' }} className="drop-shadow-md stroke-[2.4]" />
                </div>
                <h4 className="text-sm font-bold text-neutral-900 dark:text-white truncate">Downloads</h4>
                <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">Auto playlist ({downloadedSongs.length} tracks)</p>
              </div>
            </>
          )}

          {playlists.map((pl) => {
            const songCount = pl.songs ? pl.songs.length : 0;
            const coverThumb = songCount > 0 ? getThumbnail(pl.songs[0]) : null;
            return (
              <div
                key={pl.id}
                onClick={() => setSelectedPlaylistId(pl.id)}
                className="liquid-glass-card rounded-3xl p-3 flex flex-col justify-between cursor-pointer group active:scale-[0.97] transition-all border border-black/5 dark:border-white/10 hover:border-black/15 dark:hover:border-white/30 shadow-lg relative overflow-hidden"
              >
                <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-neutral-900 border border-white/10 shadow-md mb-2.5 flex items-center justify-center">
                  {coverThumb ? (
                    <img src={coverThumb} alt={pl.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  ) : (
                    <Disc3 size={32} className="text-white/60" />
                  )}
                </div>
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-neutral-900 dark:text-white truncate">{pl.name}</h4>
                    <p className="text-xs text-neutral-500 dark:text-white/60 truncate mt-0.5 font-medium">{songCount} songs</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePlaylistOptions(pl);
                    }}
                    className="w-7 h-7 -mr-1 rounded-full flex items-center justify-center text-neutral-500 dark:text-white/60 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 active:scale-90 transition-all shrink-0 cursor-pointer"
                    aria-label="Playlist options"
                    title="Options"
                  >
                    <MoreVertical size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}


      {/* 5. SPOTIFY-STYLE PLAYLIST DETAIL VIEW */}
      {selectedPlaylist && createPortal(
        <div
          className={`${inlineOverlayPos} flex flex-col text-white select-none overflow-y-auto no-scrollbar ${
            isClosingOverlay ? 'page-overlay-exit' : 'page-overlay-enter'
          }`}
          style={{
            background:
              'radial-gradient(100% 55% at 50% -6%, rgba(30, 215, 96, 0.28), transparent 72%), linear-gradient(180deg, #071911 0%, #050a08 32%, #000000 100%)'
          }}
        >
          {/* Sticky Top Bar with Back Arrow */}
          <div className="sticky top-0 z-20 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={closeOverlays}
              className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
              aria-label="Back"
            >
              <ArrowLeft size={22} />
            </button>
          </div>

          <div className="w-full max-w-3xl mx-auto px-4 pb-44">
            {/* Title & Subtitle */}
            <div className="mt-2 mb-4">
              <h2 className="text-[28px] sm:text-4xl font-black text-white leading-tight tracking-tight">
                {selectedPlaylist.name}
              </h2>
              <p className="text-[13px] text-[#b3b3b3] font-medium mt-1">
                {selectedPlaylist.songs ? selectedPlaylist.songs.length : 0}{' '}
                {selectedPlaylist.songs?.length === 1 ? 'song' : 'songs'}
              </p>
            </div>

            {/* Action Row: In-playlist search beside Shuffle + Green Play */}
            <div className="flex items-center justify-between gap-2.5 mb-5">
              <div className="relative flex-1 min-w-0">
                <SearchIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b3b3b3] pointer-events-none" />
                <input
                  type="text"
                  value={playlistFilter}
                  onChange={(e) => setPlaylistFilter(e.target.value)}
                  placeholder="Search in playlist"
                  className="w-full h-10 rounded-full bg-white/[0.1] hover:bg-white/[0.14] focus:bg-white/[0.16] text-white placeholder:text-[#b3b3b3] pl-9 pr-8 text-[13px] font-medium outline-none border border-white/10 transition-colors"
                />
                {playlistFilter && (
                  <button
                    type="button"
                    onClick={() => setPlaylistFilter('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Clear filter"
                  >
                    <X size={12} strokeWidth={2.5} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (onToggleShuffle) {
                    onToggleShuffle();
                  } else {
                    playPlaylistAll(selectedPlaylist, true);
                  }
                }}
                className={`w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/10 active:scale-90 transition-colors cursor-pointer shrink-0 ${
                  isShuffle ? 'text-[#1ed760]' : 'text-white'
                }`}
                title="Shuffle"
              >
                <Shuffle size={22} />
              </button>

              <button
                type="button"
                onClick={() => {
                  const isPlActive =
                    !!currentSong &&
                    !!selectedPlaylist.songs &&
                    selectedPlaylist.songs.some((s: any) => s.videoId === currentSong.videoId);
                  if (isPlActive && onPlayPause) {
                    onPlayPause();
                  } else {
                    playPlaylistAll(selectedPlaylist, isShuffle);
                  }
                }}
                className="w-12 h-12 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black flex items-center justify-center shadow-lg active:scale-95 transition-transform cursor-pointer shrink-0"
                title="Play"
              >
                {isPlaying &&
                !!currentSong &&
                !!selectedPlaylist.songs &&
                selectedPlaylist.songs.some((s: any) => s.videoId === currentSong.videoId) ? (
                  <Pause size={22} fill="currentColor" className="text-black" />
                ) : (
                  <Play size={22} fill="currentColor" className="ml-0.5 text-black" />
                )}
              </button>
            </div>

            {/* Tracks List */}
            <div className="flex flex-col">
              {!selectedPlaylist.songs || selectedPlaylist.songs.length === 0 ? (
                <div className="py-20 text-center flex flex-col items-center">
                  <Music size={34} className="text-white/30 mb-3" />
                  <p className="text-base font-bold text-white mb-1">Playlist is empty</p>
                  <p className="text-xs text-[#b3b3b3] max-w-xs mb-4">
                    Add tracks from Search or Liked Songs using the triple-dot menu.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedPlaylistId(null)}
                    className="px-5 py-2 rounded-full bg-[#2a2a2a] text-white text-xs font-semibold hover:bg-[#333] cursor-pointer"
                  >
                    Browse Library
                  </button>
                </div>
              ) : (
                selectedPlaylist.songs
                  .filter((s: Song) => {
                    const q = playlistFilter.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (s.name || '').toLowerCase().includes(q) ||
                      (getArtistName(s) || '').toLowerCase().includes(q)
                    );
                  })
                  .map((song: Song, sIdx: number) => {
                  const isSelectedThis = currentSong?.videoId === song.videoId;
                  const isPlayingThis = isPlaying && isSelectedThis;
                  return (
                    <div
                      key={`pl-song-${song.videoId}-${sIdx}`}
                      onClick={() => {
                        if (isSelectedThis && onPlayPause) {
                          onPlayPause();
                        } else if (onPlayPlaylist && selectedPlaylist.songs) {
                          onPlayPlaylist(selectedPlaylist.songs, sIdx);
                        } else {
                          onPlaySong(song);
                        }
                      }}
                      className="flex items-center gap-3 py-2.5 px-1 rounded-lg hover:bg-white/[0.06] active:bg-white/[0.1] cursor-pointer select-none transition-colors"
                    >
                      <div className="relative w-12 h-12 rounded-[6px] overflow-hidden flex-shrink-0 bg-neutral-900">
                        <img src={getThumbnail(song)} alt={song.name} className="w-full h-full object-cover" loading="lazy" />
                        {isPlayingThis && (
                          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <div className="flex items-end gap-[2.5px] h-4">
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-1" />
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-2" />
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-3" />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 pr-1">
                        <h4 className={`text-[15px] font-medium truncate leading-snug ${isSelectedThis ? 'text-[#1ed760]' : 'text-white'}`}>
                          {song.name}
                        </h4>
                        <p className="text-[13px] text-[#b3b3b3] truncate mt-0.5">
                          {getArtistName(song)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOptionsContext('playlist');
                          setOptionsSong(song);
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white active:scale-90 transition-colors cursor-pointer flex-shrink-0"
                        aria-label="Track options"
                      >
                        <MoreVertical size={18} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        inlinePortalTarget
      )}



      {/* 5b. PLAYLIST OPTIONS HALF-SCREEN BOTTOM SHEET (iOS glassy) */}
      {activePlaylistOptions && createPortal(
        <div
          onClick={() => setActivePlaylistOptions(null)}
          className="fixed inset-0 z-[140] options-backdrop-blur flex items-end justify-center select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'rgba(22, 26, 24, 0.72)',
              backdropFilter: 'blur(34px) saturate(180%)',
              WebkitBackdropFilter: 'blur(34px) saturate(180%)',
              boxShadow: '0 -14px 45px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.22)'
            }}
            className="w-full max-w-lg text-white rounded-t-[24px] pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[52vh] overflow-y-auto no-scrollbar border-t border-white/25 options-sheet-enter"
          >
            <div className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-3" />

            <div className="px-4 pb-3.5 border-b border-white/10">
              <h3 className="text-[15px] font-semibold text-white truncate">{activePlaylistOptions.name}</h3>
              <p className="text-[13px] text-[#b3b3b3] mt-0.5">{activePlaylistOptions.songs?.length || 0} songs</p>
            </div>

            <div className="py-1.5">
              <button
                type="button"
                onClick={() => {
                  const pl = activePlaylistOptions;
                  setActivePlaylistOptions(null);
                  playPlaylistAll({ songs: pl.songs || [] });
                }}
                className="w-full px-4 py-3.5 flex items-center gap-4 hover:bg-white/[0.06] active:bg-white/[0.1] text-left cursor-pointer transition-colors"
              >
                <Play size={20} fill="currentColor" className="text-[#1ed760] shrink-0" />
                <span className="text-[15px] font-medium text-white">Play Playlist</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const pl = activePlaylistOptions;
                  setActivePlaylistOptions(null);
                  setRenameTarget(pl);
                  setRenameValue(pl.name || '');
                }}
                className="w-full px-4 py-3.5 flex items-center gap-4 hover:bg-white/[0.06] active:bg-white/[0.1] text-left cursor-pointer transition-colors"
              >
                <Pencil size={20} className="text-[#b3b3b3] shrink-0" />
                <span className="text-[15px] font-medium text-white">Rename Playlist</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const pl = activePlaylistOptions;
                  setActivePlaylistOptions(null);
                  deletePlaylist(pl.id);
                  if (selectedPlaylistId === pl.id) setSelectedPlaylistId(null);
                  showToast(`Deleted "${pl.name}"`);
                }}
                className="w-full px-4 py-3.5 flex items-center gap-4 hover:bg-white/[0.06] active:bg-white/[0.1] text-left cursor-pointer transition-colors"
              >
                <Trash2 size={20} className="text-rose-400 shrink-0" />
                <span className="text-[15px] font-medium text-rose-400">Delete Playlist</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 5c. RENAME PLAYLIST MODAL */}
      {renameTarget && createPortal(
        <div
          onClick={() => setRenameTarget(null)}
          className="fixed inset-0 z-[150] options-backdrop-blur flex items-center justify-center p-4 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#181c1a] border border-white/15 p-5 shadow-2xl animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Pencil size={17} className="text-[#1ed760]" />
                <span>Rename Playlist</span>
              </h3>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = renameValue.trim();
                if (!trimmed) return;
                renamePlaylist(renameTarget.id, trimmed);
                showToast(`Renamed to "${trimmed}"`);
                setRenameTarget(null);
              }}
              className="space-y-4"
            >
              <input
                type="text"
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder="Enter playlist name"
                className="w-full h-11 px-4 rounded-xl bg-white/[0.08] border border-white/15 text-white placeholder:text-white/40 text-sm font-medium outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!renameValue.trim()}
                  className="px-5 py-2 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] disabled:opacity-40 text-black text-xs font-bold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}



      {/* 6. ADD TO PLAYLIST QUICK PICKER MODAL */}
      {songToAddToPlaylist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-in fade-in duration-200">
          <div className="w-full max-w-sm liquid-glass-dock rounded-3xl p-5 border border-white/20 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ListPlus size={18} className="text-emerald-400" />
                <span>Add to Playlist</span>
              </h3>
              <button 
                onClick={() => setSongToAddToPlaylist(null)}
                className="w-10 h-10 rounded-full liquid-glass-pill flex items-center justify-center text-white/70 hover:text-white transition-all active:scale-90 cursor-pointer"
              >
                <X size={20} className="w-5 h-5 shrink-0" strokeWidth={2.5} />
              </button>
            </div>

            {/* Song Preview */}
            <div className="flex items-center gap-3 p-2 rounded-2xl bg-white/5 mb-4 border border-white/10">
              <img 
                src={getThumbnail(songToAddToPlaylist)} 
                alt={songToAddToPlaylist.name} 
                className="w-10 h-10 rounded-xl object-cover shadow"
              />
              <div className="overflow-hidden flex-1">
                <p className="text-sm font-bold text-white truncate">{songToAddToPlaylist.name}</p>
                <p className="text-xs text-white/60 truncate mt-0.5">{getArtistName(songToAddToPlaylist)}</p>
              </div>
            </div>

            {/* Playlists Selection */}
            <div className="space-y-2 max-h-56 overflow-y-auto no-scrollbar mb-4">
              {playlists.length === 0 ? (
                <div className="p-4 text-center text-white/40 text-xs">
                  No playlists created yet. Create one below!
                </div>
              ) : (
                playlists.map((pl) => {
                  const alreadyIn = pl.songs && pl.songs.some((s: any) => s.videoId === songToAddToPlaylist.videoId);
                  return (
                    <div
                      key={pl.id}
                      onClick={() => {
                        if (!alreadyIn) {
                          addSongToPlaylist(pl.id, songToAddToPlaylist);
                          showToast(`Added to "${pl.name}"`);
                          setSongToAddToPlaylist(null);
                        }
                      }}
                      className={`flex items-center justify-between p-3 rounded-2xl cursor-pointer transition-all ${
                        alreadyIn 
                          ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300' 
                          : 'liquid-glass-card hover:bg-white/10 text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <ListMusic size={16} className={alreadyIn ? 'text-emerald-400' : 'text-white/40'} />
                        <span className="text-sm font-semibold truncate">{pl.name}</span>
                      </div>
                      {alreadyIn ? (
                        <Check size={16} className="text-emerald-400" />
                      ) : (
                        <Plus size={16} className="text-white/40" />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick Create Playlist Inside Picker */}
            <button
              onClick={() => {
                setShowNewPlaylistModal(true);
              }}
              className="w-full py-2.5 rounded-2xl border border-dashed border-emerald-500/40 text-emerald-400 hover:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-500/10 transition-all cursor-pointer"
            >
              <Plus size={14} />
              <span>New Playlist</span>
            </button>
          </div>
        </div>
      )}



      {/* 7. CREATE NEW PLAYLIST MODAL */}
      {showNewPlaylistModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200">
          <form
            onSubmit={handleCreatePlaylist}
            className="w-full max-w-sm rounded-[28px] p-6 bg-[#161822] border border-white/15 shadow-2xl animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-white">
                <FolderPlus size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">New Playlist</h3>
                <p className="text-xs text-white/60 mt-0.5">Organize your favorite tracks</p>
              </div>
            </div>

            <input
              type="text"
              autoFocus
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Playlist name..."
              className="w-full bg-white/[0.06] border border-white/10 text-white placeholder-white/35 px-4 py-3.5 rounded-2xl text-sm outline-none focus:border-white/30 transition-all my-4 shadow-inner"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPlaylistModal(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-white/60 hover:text-white cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newPlaylistName.trim()}
                className="px-5 py-2.5 rounded-full bg-white hover:bg-neutral-100 disabled:opacity-40 text-neutral-950 font-bold text-xs shadow-md cursor-pointer transition-all active:scale-95"
              >
                Create
              </button>
            </div>

            <div className="pt-3.5 mt-4 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-white/50">Have a YouTube link?</span>
              <button
                type="button"
                onClick={() => {
                  setShowNewPlaylistModal(false);
                  setShowImportModal(true);
                }}
                className="text-xs font-bold text-white hover:text-white/80 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <LinkIcon size={13} className="text-white" />
                <span>Import Playlist</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 8. IMPORT PLAYLIST MODAL (YouTube or Spotify) */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200">
          <form
            onSubmit={handleImportYTPlaylist}
            className="w-full max-w-md rounded-[28px] p-6 bg-[#161822] border border-white/15 shadow-2xl animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <Download size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Import Playlist</h3>
                  <p className="text-xs text-white/50">Paste any YouTube or Spotify playlist / album link</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer"
              >
                <X size={20} className="w-5 h-5 shrink-0" strokeWidth={2.5} />
              </button>
            </div>

            <div className="space-y-2 my-4">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-white/40">
                  <LinkIcon size={15} />
                </div>
                <input
                  type="text"
                  autoFocus
                  value={importInput}
                  onChange={(e) => {
                    setImportInput(e.target.value);
                    if (importError) setImportError(null);
                  }}
                  placeholder="Paste YouTube or Spotify playlist link..."
                  className="w-full bg-white/[0.06] border border-white/10 text-white placeholder-white/35 pl-10 pr-4 py-3.5 rounded-2xl text-xs sm:text-sm outline-none focus:border-white/30 transition-all shadow-inner"
                />
              </div>

              {importError && (
                <p className="text-xs text-rose-400 font-medium px-1">
                  {importError}
                </p>
              )}

              <p className="text-xs text-white/60 leading-relaxed px-1">
                Tip: Works with public/unlisted YouTube playlists and Spotify playlists or albums. Spotify tracks are automatically matched to YouTube music!
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                disabled={isImporting}
                className="px-4 py-2 rounded-full text-sm font-bold text-white/60 hover:text-white cursor-pointer transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!importInput.trim() || isImporting}
                className="px-5 py-2.5 rounded-full bg-white hover:bg-neutral-100 disabled:opacity-40 text-neutral-950 font-bold text-xs shadow-md cursor-pointer transition-all active:scale-95 flex items-center gap-2"
              >
                {isImporting ? (
                  <>
                    <Loader2 size={14} className="animate-spin text-neutral-950" />
                    <span>Importing & Matching...</span>
                  </>
                ) : (
                  <span>Import</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LIKED SONGS FULL-WINDOW VIEW (Spotify-style Reference) */}
      {showLikedSongsModal && createPortal(
        <div
          className={`${inlineOverlayPos} flex flex-col text-white select-none overflow-y-auto no-scrollbar ${
            isClosingOverlay ? 'page-overlay-exit' : 'page-overlay-enter'
          }`}
          style={{
            background:
              'radial-gradient(100% 55% at 50% -6%, rgba(30, 215, 96, 0.28), transparent 72%), linear-gradient(180deg, #071911 0%, #050a08 32%, #000000 100%)'
          }}
        >
          {/* Sticky Top Bar with Back Arrow */}
          <div className="sticky top-0 z-20 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={closeOverlays}
              className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
              aria-label="Back"
            >
              <ArrowLeft size={22} />
            </button>
          </div>

          <div className="px-4 max-w-3xl mx-auto w-full pb-44">
            {/* Title & Subtitle */}
            <div className="mt-2 mb-4">
              <h2 className="text-[28px] sm:text-4xl font-black text-white leading-tight tracking-tight">Liked Songs</h2>
              <p className="text-[13px] text-[#b3b3b3] font-medium mt-1">
                {userData.likedSongs.length} {userData.likedSongs.length === 1 ? 'song' : 'songs'}
              </p>
            </div>

            {/* Action Row: In-playlist search beside Shuffle + Green Play */}
            {userData.likedSongs.length > 0 && (
              <div className="flex items-center justify-between gap-2.5 mb-5">
                <div className="relative flex-1 min-w-0">
                  <SearchIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b3b3b3] pointer-events-none" />
                  <input
                    type="text"
                    value={playlistFilter}
                    onChange={(e) => setPlaylistFilter(e.target.value)}
                    placeholder="Search in playlist"
                    className="w-full h-10 rounded-full bg-white/[0.1] hover:bg-white/[0.14] focus:bg-white/[0.16] text-white placeholder:text-[#b3b3b3] pl-9 pr-8 text-[13px] font-medium outline-none border border-white/10 transition-colors"
                  />
                  {playlistFilter && (
                    <button
                      type="button"
                      onClick={() => setPlaylistFilter('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      aria-label="Clear filter"
                    >
                      <X size={12} strokeWidth={2.5} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (onToggleShuffle) {
                      onToggleShuffle();
                    } else {
                      playLikedAll(true);
                    }
                  }}
                  className={`w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/10 active:scale-90 transition-colors cursor-pointer shrink-0 ${
                    isShuffle ? 'text-[#1ed760]' : 'text-white'
                  }`}
                  title="Shuffle"
                >
                  <Shuffle size={22} />
                </button>
                <button
                  type="button"
                  onClick={() => playLikedAll(isShuffle)}
                  className="w-12 h-12 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black flex items-center justify-center shadow-lg active:scale-95 transition-transform cursor-pointer shrink-0"
                  title="Play"
                >
                  <Play size={22} fill="currentColor" className="ml-0.5 text-black" />
                </button>
              </div>
            )}

            {/* Songs List */}
            <div className="flex flex-col">
              {userData.likedSongs.length === 0 ? (
                <div className="text-center py-24 text-[#b3b3b3] flex flex-col items-center">
                  <Heart size={36} className="text-white/30 mb-3" />
                  <p className="text-base font-bold text-white">No liked songs yet</p>
                  <p className="text-xs text-[#b3b3b3] mt-1">Tap the plus/heart on any song while listening to save it here</p>
                </div>
              ) : (
                userData.likedSongs
                  .filter((s) => {
                    const q = playlistFilter.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (s.name || '').toLowerCase().includes(q) ||
                      (getArtistName(s) || '').toLowerCase().includes(q)
                    );
                  })
                  .map((song, idx) => {
                  const isSelectedThis = currentSong?.videoId === song.videoId;
                  const isPlayingThis = isPlaying && isSelectedThis;
                  return (
                    <div
                      key={`liked-modal-${song.videoId}-${idx}`}
                      onClick={() => {
                        if (isSelectedThis && onPlayPause) {
                          onPlayPause();
                        } else if (onPlayPlaylist) {
                          onPlayPlaylist(userData.likedSongs, idx);
                        } else {
                          onPlaySong(song);
                        }
                      }}
                      className="flex items-center gap-3 py-2.5 px-1 rounded-lg hover:bg-white/[0.06] active:bg-white/[0.1] cursor-pointer select-none transition-colors"
                    >
                      <div className="relative w-12 h-12 rounded-[6px] overflow-hidden flex-shrink-0 bg-neutral-900">
                        <img src={getThumbnail(song)} alt={song.name} className="w-full h-full object-cover" loading="lazy" />
                        {isPlayingThis && (
                          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <div className="flex items-end gap-[2.5px] h-4">
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-1" />
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-2" />
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-3" />
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 pr-1">
                        <p className={`text-[15px] font-medium truncate leading-snug ${isSelectedThis ? 'text-[#1ed760]' : 'text-white'}`}>
                          {song.name}
                        </p>
                        <p className="text-[13px] text-[#b3b3b3] truncate mt-0.5">
                          {getArtistName(song)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOptionsContext('liked');
                          setOptionsSong(song);
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white active:scale-90 transition-colors cursor-pointer flex-shrink-0"
                        aria-label="Track options"
                      >
                        <MoreVertical size={18} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        inlinePortalTarget
      )}






      {/* DOWNLOADS FULL-WINDOW VIEW (Spotify-style Reference) */}
      {showDownloadsModal && createPortal(
        <div
          className={`${inlineOverlayPos} flex flex-col text-white select-none overflow-y-auto no-scrollbar ${
            isClosingOverlay ? 'page-overlay-exit' : 'page-overlay-enter'
          }`}
          style={{
            background:
              'radial-gradient(100% 55% at 50% -6%, rgba(30, 215, 96, 0.28), transparent 72%), linear-gradient(180deg, #071911 0%, #050a08 32%, #000000 100%)'
          }}
        >
          {/* Sticky Top Bar with Back Arrow */}
          <div className="sticky top-0 z-20 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={closeOverlays}
              className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
              aria-label="Back"
            >
              <ArrowLeft size={22} />
            </button>
          </div>

          <div className="px-4 max-w-3xl mx-auto w-full pb-44">
            {/* Title & Subtitle */}
            <div className="mt-2 mb-4">
              <h2 className="text-[28px] sm:text-4xl font-black text-white leading-tight tracking-tight">Downloads</h2>
              <p className="text-[13px] text-[#b3b3b3] font-medium mt-1">
                {downloadedSongs.length} offline {downloadedSongs.length === 1 ? 'song' : 'songs'}
              </p>
            </div>

            {/* Action Row */}
            {downloadedSongs.length > 0 && (
              <div className="flex items-center justify-between gap-2.5 mb-5">
                <div className="relative flex-1 min-w-0">
                  <SearchIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b3b3b3] pointer-events-none" />
                  <input
                    type="text"
                    value={playlistFilter}
                    onChange={(e) => setPlaylistFilter(e.target.value)}
                    placeholder="Search in playlist"
                    className="w-full h-10 rounded-full bg-white/[0.1] hover:bg-white/[0.14] focus:bg-white/[0.16] text-white placeholder:text-[#b3b3b3] pl-9 pr-8 text-[13px] font-medium outline-none border border-white/10 transition-colors"
                  />
                  {playlistFilter && (
                    <button
                      type="button"
                      onClick={() => setPlaylistFilter('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      aria-label="Clear filter"
                    >
                      <X size={12} strokeWidth={2.5} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (onToggleShuffle) {
                      onToggleShuffle();
                    } else {
                      const shuffled = [...downloadedSongs].sort(() => Math.random() - 0.5);
                      if (onPlayPlaylist) {
                        onPlayPlaylist(shuffled, 0);
                      } else if (shuffled.length > 0) {
                        onPlaySong(shuffled[0]);
                      }
                    }
                  }}
                  className={`w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/10 active:scale-90 transition-colors cursor-pointer shrink-0 ${
                    isShuffle ? 'text-[#1ed760]' : 'text-white'
                  }`}
                  title="Shuffle Downloads Playlist"
                >
                  <Shuffle size={22} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const list = isShuffle ? [...downloadedSongs].sort(() => Math.random() - 0.5) : downloadedSongs;
                    if (onPlayPlaylist) {
                      onPlayPlaylist(list, 0);
                    } else if (list.length > 0) {
                      onPlaySong(list[0]);
                    }
                  }}
                  className="w-12 h-12 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black flex items-center justify-center shadow-lg active:scale-95 transition-transform cursor-pointer shrink-0"
                  title="Play All Downloads"
                >
                  <Play size={22} fill="currentColor" className="ml-0.5 text-black" />
                </button>
              </div>
            )}

            {/* Downloaded Songs List */}
            <div className="flex flex-col">
              {downloadedSongs.length === 0 ? (
                <div className="text-center py-24 text-[#b3b3b3] flex flex-col items-center">
                  <Download size={36} className="text-white/30 mb-3" />
                  <p className="text-base font-bold text-white">No downloaded songs yet</p>
                  <p className="text-xs text-[#b3b3b3] mt-1">Download songs while online to play them without internet connection</p>
                </div>
              ) : (
                downloadedSongs
                  .filter((s) => {
                    const q = playlistFilter.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (s.name || '').toLowerCase().includes(q) ||
                      (getArtistName(s) || '').toLowerCase().includes(q)
                    );
                  })
                  .map((song, idx) => {
                  const isSelectedThis = currentSong?.videoId === song.videoId;
                  const isPlayingThis = isPlaying && isSelectedThis;
                  return (
                    <div
                      key={`dl-modal-${song.videoId}-${idx}`}
                      onClick={() => {
                        if (isSelectedThis && onPlayPause) {
                          onPlayPause();
                        } else if (onPlayPlaylist) {
                          onPlayPlaylist(downloadedSongs, idx);
                        } else {
                          onPlaySong(song);
                        }
                      }}
                      className="flex items-center gap-3 py-2.5 px-1 rounded-lg hover:bg-white/[0.06] active:bg-white/[0.1] cursor-pointer select-none transition-colors"
                    >
                      <div className="relative w-12 h-12 rounded-[6px] overflow-hidden flex-shrink-0 bg-neutral-900">
                        <img src={getThumbnail(song)} alt={song.name} className="w-full h-full object-cover" loading="lazy" />
                        {isPlayingThis && (
                          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <div className="flex items-end gap-[2.5px] h-4">
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-1" />
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-2" />
                              <div className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-3" />
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 pr-1">
                        <p className={`text-[15px] font-medium truncate leading-snug ${isSelectedThis ? 'text-[#1ed760]' : 'text-white'}`}>
                          {song.name}
                        </p>
                        <p className="text-[13px] text-[#b3b3b3] truncate mt-0.5">
                          {getArtistName(song)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOptionsContext('downloads');
                          setOptionsSong(song);
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white active:scale-90 transition-colors cursor-pointer flex-shrink-0"
                        aria-label="Track options"
                      >
                        <MoreVertical size={18} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        inlinePortalTarget
      )}

      {/* Half-Screen Track Options Bottom Sheet */}
      <TrackOptionsSheet
        song={optionsSong}
        onClose={() => setOptionsSong(null)}
        onAddToPlaylist={(s) => setSongToAddToPlaylist(s)}
        onRemoveFromPlaylist={
          optionsContext === 'playlist' && selectedPlaylist
            ? (s) => {
                removeSongFromPlaylist(selectedPlaylist.id, s.videoId);
                showToast(`Removed from "${selectedPlaylist.name}"`);
              }
            : undefined
        }
        onRemoveFromDownloads={
          optionsContext === 'downloads'
            ? (s) => {
                const updated = downloadedSongs.filter((d) => d.videoId !== s.videoId);
                setDownloadedSongs(updated);
                localStorage.setItem('ytify_downloaded_songs', JSON.stringify(updated));
                window.dispatchEvent(new CustomEvent('ytify_downloads_updated'));
                showToast(`Removed "${s.name}" from downloads`);
              }
            : undefined
        }
        onShowToast={showToast}
      />

      {/* Floating Active Download Cancel Pill */}
      {isDownloadingPlaylist && (
        <div className="fixed bottom-24 right-4 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#171822]/95 border border-white/20 shadow-2xl backdrop-blur-xl animate-in slide-in-from-bottom duration-200">
          <Loader2 size={16} className="animate-spin text-emerald-400" />
          <span className="text-xs text-white/90 font-medium">
            Downloading playlist...
          </span>
          <button
            type="button"
            onClick={() => {
              cancelPlaylistDownload();
              setIsDownloadingPlaylist(false);
              showToast('Download cancelled');
            }}
            className="ml-1 px-2.5 py-1 rounded-full bg-rose-500/25 hover:bg-rose-500/40 text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all active:scale-95"
          >
            <X size={12} />
            <span>Cancel</span>
          </button>
        </div>
      )}

      {/* Spotify-style Sort Menu Bottom Sheet (portaled so `fixed` always resolves to the viewport) */}
      {showSortMenu && createPortal(
        <div 
          className="fixed inset-0 z-[70] flex flex-col justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowSortMenu(false)}
        >
          <div 
            className="w-full max-w-md mx-auto rounded-t-[32px] px-6 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-h-[85dvh] overflow-y-auto no-scrollbar bg-[#161822] border-t border-white/15 shadow-2xl animate-in slide-in-from-bottom duration-200 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-5" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-white">Sort by</h3>
              <button
                type="button"
                onClick={() => setShowSortMenu(false)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setAndSaveSortOrder('recent')}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl transition-all cursor-pointer ${
                  sortOrder === 'recent'
                    ? 'bg-white/10 text-white font-bold'
                    : 'hover:bg-white/5 text-white/75 font-medium'
                }`}
              >
                <span className="text-sm">Recent activity</span>
                {sortOrder === 'recent' && <Check size={18} className="text-white shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => setAndSaveSortOrder('az')}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl transition-all cursor-pointer ${
                  sortOrder === 'az'
                    ? 'bg-white/10 text-white font-bold'
                    : 'hover:bg-white/5 text-white/75 font-medium'
                }`}
              >
                <span className="text-sm">Alphabetical (A-Z)</span>
                {sortOrder === 'az' && <Check size={18} className="text-white shrink-0" />}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <AuthModal isOpen={showModal} onClose={() => setShowModal(false)} />
    </div>
  );
};
