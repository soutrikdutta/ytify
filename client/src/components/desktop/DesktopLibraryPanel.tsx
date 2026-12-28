import React, { useState, useMemo, useRef, useEffect } from 'react';
import type { Song } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { apiUrl, getHighResThumbnail } from '../../api';
import {
  Plus,
  Heart,
  Bookmark,
  Search,
  List,
  Volume2,
  Pin,
  Maximize2,
  FolderPlus,
  Link as LinkIcon,
  X,
  Loader2,
  Music
} from 'lucide-react';

export type DesktopCollectionSelection =
  | { type: 'liked' }
  | { type: 'downloads' }
  | { type: 'playlist'; id: string };

interface DesktopLibraryPanelProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  selectedCollection: DesktopCollectionSelection | null;
  onSelectCollection: (sel: DesktopCollectionSelection) => void;
  onOpenFullLibrary: () => void;
  currentSong: Song | null;
  isPlaying: boolean;
  onPlaySong: (song: Song) => void;
}

export const DesktopLibraryPanel: React.FC<DesktopLibraryPanelProps> = ({
  isCollapsed,
  onToggleCollapse,
  selectedCollection,
  onSelectCollection,
  onOpenFullLibrary,
  currentSong,
  isPlaying,
  onPlaySong
}) => {
  const { user, userData, createPlaylist, importYouTubePlaylist } = useAuth();
  const ownerName = user?.name ? user.name.split(' ')[0] : 'You';

  const [libFilter, setLibFilter] = useState<'all' | 'playlists' | 'singles' | 'downloads'>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<'recents' | 'az'>('recents');

  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const plusMenuRef = useRef<HTMLDivElement>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const [showImportModal, setShowImportModal] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const [downloadedSongs, setDownloadedSongs] = useState<Song[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ytify_downloaded_songs') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const syncDownloads = () => {
      try {
        setDownloadedSongs(JSON.parse(localStorage.getItem('ytify_downloaded_songs') || '[]'));
      } catch {}
    };
    window.addEventListener('ytify_downloads_updated', syncDownloads);
    window.addEventListener('storage', syncDownloads);
    return () => {
      window.removeEventListener('ytify_downloads_updated', syncDownloads);
      window.removeEventListener('storage', syncDownloads);
    };
  }, []);

  useEffect(() => {
    if (!plusMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [plusMenuOpen]);

  const getArtistName = (song: Song) => {
    if (typeof song.artist === 'string') return song.artist;
    if (song.artist && song.artist.name) return song.artist.name;
    if (song.artists && song.artists.length > 0) return song.artists.map((a) => a.name).join(', ');
    return 'Artist';
  };

  const playlists = useMemo(() => {
    const list = [...(userData.playlists || [])];
    if (sortBy === 'az') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    if (filterText.trim()) {
      const q = filterText.toLowerCase();
      return list.filter((p) => p.name.toLowerCase().includes(q));
    }
    return list;
  }, [userData.playlists, sortBy, filterText]);

  // Recent single tracks (just like "NO BATIDÃO — Single • ZXKAI" in the screenshot!)
  const recentSingles = useMemo(() => {
    const pool: Song[] = [];
    if (currentSong) pool.push(currentSong);
    for (const h of userData.history || []) {
      if (!pool.some((s) => s.videoId === h.videoId)) {
        pool.push(h);
      }
      if (pool.length >= 4) break;
    }
    if (filterText.trim()) {
      const q = filterText.toLowerCase();
      return pool.filter(
        (s) => s.name.toLowerCase().includes(q) || getArtistName(s).toLowerCase().includes(q)
      );
    }
    return pool;
  }, [currentSong, userData.history, filterText]);

  const isLikedPlaying =
    isPlaying &&
    Boolean(currentSong && (userData.likedSongs || []).some((s) => s.videoId === currentSong.videoId)) &&
    selectedCollection?.type === 'liked';

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    await createPlaylist(trimmed);
    setNewPlaylistName('');
    setShowCreateModal(false);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = importUrl.trim();
    if (!trimmed) return;
    setIsImporting(true);
    setImportError(null);
    try {
      const res = await fetch(apiUrl(`/api/playlist?id=${encodeURIComponent(trimmed)}`));
      const data = await res.json();
      if (!res.ok || !data?.playlist?.songs?.length) {
        throw new Error(data?.error || 'Could not load playlist. Make sure the link is public.');
      }
      await importYouTubePlaylist({
        title: data.playlist.title || 'Imported Playlist',
        songs: data.playlist.songs
      });
      setImportUrl('');
      setShowImportModal(false);
    } catch (err: any) {
      setImportError(err.message || 'Failed to import playlist.');
    } finally {
      setIsImporting(false);
    }
  };

  // Spotify 3-bar Library icon SVG
  const LibraryIconSvg = () => (
    <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current flex-shrink-0">
      <path d="M3 22a1 1 0 0 1-1-1V3a1 1 0 0 1 2 0v18a1 1 0 0 1-1 1zM15.5 2.134A1 1 0 0 0 14 3v18a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V6.464a1 1 0 0 0-.5-.866l-6-3.464zM9 2a1 1 0 0 0-1 1v18a1 1 0 1 0 2 0V3a1 1 0 0 0-1-1z" />
    </svg>
  );

  const showLikedTile =
    (libFilter === 'all' || libFilter === 'playlists') &&
    (!filterText.trim() || 'liked songs'.includes(filterText.toLowerCase()));

  const showDownloadsTile =
    (libFilter === 'all' || libFilter === 'downloads' || libFilter === 'playlists') &&
    (!filterText.trim() || 'your downloads saved'.includes(filterText.toLowerCase()));

  const showPlaylists = libFilter === 'all' || libFilter === 'playlists';
  const showSingles = libFilter === 'all' || libFilter === 'singles';

  return (
    <>
      <aside
        className={`${
          isCollapsed ? 'w-[72px]' : 'w-[280px] xl:w-[340px]'
        } flex-shrink-0 rounded-[8px] bg-[#121212] flex flex-col overflow-hidden select-none transition-[width] duration-200`}
      >
        {isCollapsed ? (
          /* COLLAPSED ICON RAIL (Screenshot 2) */
          <div className="flex flex-col items-center py-3 h-full overflow-hidden">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white transition-colors cursor-pointer mb-2"
              title="Expand Your Library"
            >
              <LibraryIconSvg />
            </button>

            <div className="relative mb-3" ref={plusMenuRef}>
              <button
                type="button"
                onClick={() => setPlusMenuOpen((v) => !v)}
                className="w-9 h-9 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-[#b3b3b3] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Create or import playlist"
              >
                <Plus size={18} />
              </button>

              {plusMenuOpen && (
                <div className="fixed left-20 top-28 w-56 rounded-lg bg-[#282828] border border-white/10 shadow-2xl py-1.5 z-50 text-[13px] text-white">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setShowCreateModal(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
                  >
                    <FolderPlus size={16} className="text-[#b3b3b3]" />
                    <span>Create a new playlist</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setShowImportModal(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
                  >
                    <LinkIcon size={16} className="text-[#1ed760]" />
                    <span>Import playlist URL</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 w-full overflow-y-auto no-scrollbar flex flex-col items-center gap-1.5 px-1.5">
              {/* Liked Songs Tile */}
              <button
                type="button"
                onClick={() => onSelectCollection({ type: 'liked' })}
                title={`Liked Songs • ${(userData.likedSongs || []).length} songs`}
                className={`p-1.5 rounded-[6px] transition-colors cursor-pointer ${
                  selectedCollection?.type === 'liked' ? 'bg-[#282828]' : 'hover:bg-[#1f1f1f]'
                }`}
              >
                <div
                  className="w-12 h-12 rounded-[6px] flex items-center justify-center shadow-md"
                  style={{
                    background: 'linear-gradient(135deg, #450af5 0%, #7c6df2 55%, #b8e5d8 100%)'
                  }}
                >
                  <Heart size={20} className="text-white fill-white" />
                </div>
              </button>

              {/* Saved / Downloads Tile */}
              <button
                type="button"
                onClick={() => onSelectCollection({ type: 'downloads' })}
                title={`Your Downloads • ${downloadedSongs.length} saved`}
                className={`p-1.5 rounded-[6px] transition-colors cursor-pointer ${
                  selectedCollection?.type === 'downloads' ? 'bg-[#282828]' : 'hover:bg-[#1f1f1f]'
                }`}
              >
                <div className="w-12 h-12 rounded-[6px] bg-[#006450] flex items-center justify-center shadow-md">
                  <Bookmark size={20} className="text-[#1ed760] fill-[#1ed760]" />
                </div>
              </button>

              {/* Recent Singles */}
              {recentSingles.slice(0, 2).map((song) => (
                <button
                  key={`rail-single-${song.videoId}`}
                  type="button"
                  onClick={() => onPlaySong(song)}
                  title={`${song.name} • Single`}
                  className="p-1.5 rounded-[6px] hover:bg-[#1f1f1f] transition-colors cursor-pointer"
                >
                  <img
                    src={getHighResThumbnail(song)}
                    alt={song.name}
                    className="w-12 h-12 rounded-[6px] object-cover bg-[#242424]"
                  />
                </button>
              ))}

              {/* Playlists */}
              {playlists.map((pl) => {
                const cover = pl.songs?.[0] ? getHighResThumbnail(pl.songs[0]) : null;
                const isSelected =
                  selectedCollection?.type === 'playlist' && selectedCollection.id === pl.id;
                return (
                  <button
                    key={`rail-pl-${pl.id}`}
                    type="button"
                    onClick={() => onSelectCollection({ type: 'playlist', id: pl.id })}
                    title={`${pl.name} • Playlist`}
                    className={`p-1.5 rounded-[6px] transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#282828]' : 'hover:bg-[#1f1f1f]'
                    }`}
                  >
                    {cover ? (
                      <img
                        src={cover}
                        alt={pl.name}
                        className="w-12 h-12 rounded-[6px] object-cover bg-[#242424]"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-[6px] bg-[#282828] flex items-center justify-center text-[#b3b3b3]">
                        <Music size={20} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* EXPANDED "YOUR LIBRARY" PANEL (Screenshot 1) */
          <div className="flex flex-col h-full overflow-hidden">
            {/* Header */}
            <div className="px-4 pt-3.5 pb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={onToggleCollapse}
                className="flex items-center gap-2.5 text-[#b3b3b3] hover:text-white transition-colors cursor-pointer group"
                title="Collapse Your Library"
              >
                <LibraryIconSvg />
                <span className="text-[15px] font-bold tracking-tight text-white">
                  Your Library
                </span>
              </button>

              <div className="flex items-center gap-1">
                <div className="relative" ref={plusMenuRef}>
                  <button
                    type="button"
                    onClick={() => setPlusMenuOpen((v) => !v)}
                    className="w-8 h-8 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-[#b3b3b3] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    title="Create playlist or import"
                  >
                    <Plus size={18} />
                  </button>

                  {plusMenuOpen && (
                    <div className="absolute right-0 top-10 w-56 rounded-lg bg-[#282828] border border-white/10 shadow-2xl py-1.5 z-50 text-[13px] text-white">
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          setShowCreateModal(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
                      >
                        <FolderPlus size={16} className="text-[#b3b3b3]" />
                        <span>Create a new playlist</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          setShowImportModal(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
                      >
                        <LinkIcon size={16} className="text-[#1ed760]" />
                        <span>Import Spotify / YT playlist</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onOpenFullLibrary}
                  className="w-8 h-8 rounded-full hover:bg-[#1f1f1f] text-[#b3b3b3] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Open full library manager"
                >
                  <Maximize2 size={15} />
                </button>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="px-3.5 py-1.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
              {libFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setLibFilter('all')}
                  className="w-7 h-7 rounded-full bg-[#232323] hover:bg-[#2e2e2e] text-white flex items-center justify-center flex-shrink-0 cursor-pointer"
                  title="Clear filter"
                >
                  <X size={14} />
                </button>
              )}
              {(
                [
                  { id: 'playlists', label: 'Playlists' },
                  { id: 'singles', label: 'Singles' },
                  { id: 'downloads', label: 'Downloads' }
                ] as const
              ).map((pill) => {
                const active = libFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setLibFilter(active ? 'all' : pill.id)}
                    className={`px-3 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-black font-semibold'
                        : 'bg-[#232323] hover:bg-[#2c2c2c] text-white'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Search & Sort Row */}
            <div className="px-3.5 py-1.5 flex items-center justify-between gap-2 text-[#b3b3b3]">
              {searchOpen ? (
                <div className="flex items-center gap-1.5 bg-[#242424] rounded-md px-2 py-1 flex-1">
                  <Search size={14} className="text-[#b3b3b3] flex-shrink-0" />
                  <input
                    autoFocus
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Search in Your Library"
                    className="bg-transparent text-xs text-white placeholder:text-[#b3b3b3] outline-none flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setFilterText('');
                      setSearchOpen(false);
                    }}
                    className="text-[#b3b3b3] hover:text-white cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="w-8 h-8 rounded-full hover:bg-[#1f1f1f] flex items-center justify-center text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
                  title="Search in Your Library"
                >
                  <Search size={16} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setSortBy((s) => (s === 'recents' ? 'az' : 'recents'))}
                className="flex items-center gap-1.5 text-xs font-medium text-[#b3b3b3] hover:text-white transition-colors cursor-pointer px-1.5 py-1"
                title="Change sort order"
              >
                <span>{sortBy === 'recents' ? 'Recents' : 'Alphabetical'}</span>
                <List size={15} />
              </button>
            </div>

            {/* Library Items List */}
            <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
              {/* 1. Liked Songs */}
              {showLikedTile && (
                <button
                  type="button"
                  onClick={() => onSelectCollection({ type: 'liked' })}
                  className={`w-full flex items-center gap-3 p-2 rounded-[6px] text-left transition-colors cursor-pointer group ${
                    selectedCollection?.type === 'liked' ? 'bg-[#242424]' : 'hover:bg-[#1f1f1f]'
                  }`}
                >
                  <div
                    className="w-12 h-12 rounded-[4px] flex items-center justify-center flex-shrink-0 shadow"
                    style={{
                      background: 'linear-gradient(135deg, #450af5 0%, #7c6df2 55%, #b8e5d8 100%)'
                    }}
                  >
                    <Heart size={20} className="text-white fill-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[15px] font-medium truncate ${
                        isLikedPlaying ? 'text-[#1ed760]' : 'text-white'
                      }`}
                    >
                      Liked Songs
                    </p>
                    <p className="text-[13px] text-[#b3b3b3] truncate flex items-center gap-1.5 mt-0.5">
                      <Pin size={12} className="text-[#1ed760] fill-[#1ed760] rotate-45 flex-shrink-0" />
                      <span className="truncate">
                        Playlist • {ownerName}
                      </span>
                    </p>
                  </div>
                  {isLikedPlaying && (
                    <Volume2 size={16} className="text-[#1ed760] flex-shrink-0 mr-1" />
                  )}
                </button>
              )}

              {/* 2. Saved & Downloads (matches "Your Episodes / Saved & downloaded" green tile) */}
              {showDownloadsTile && (
                <button
                  type="button"
                  onClick={() => onSelectCollection({ type: 'downloads' })}
                  className={`w-full flex items-center gap-3 p-2 rounded-[6px] text-left transition-colors cursor-pointer group ${
                    selectedCollection?.type === 'downloads' ? 'bg-[#242424]' : 'hover:bg-[#1f1f1f]'
                  }`}
                >
                  <div className="w-12 h-12 rounded-[4px] bg-[#006450] flex items-center justify-center flex-shrink-0 shadow">
                    <Bookmark size={20} className="text-[#1ed760] fill-[#1ed760]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium text-white truncate">
                      Your Downloads
                    </p>
                    <p className="text-[13px] text-[#b3b3b3] truncate flex items-center gap-1.5 mt-0.5">
                      <Pin size={12} className="text-[#1ed760] fill-[#1ed760] rotate-45 flex-shrink-0" />
                      <span className="truncate">
                        Playlist • Saved &amp; downloaded ({downloadedSongs.length})
                      </span>
                    </p>
                  </div>
                </button>
              )}

              {/* 3. Recent Singles (shows active playing track with green text + speaker icon!) */}
              {showSingles &&
                recentSingles.map((song) => {
                  const isActiveTrack = currentSong?.videoId === song.videoId;
                  return (
                    <button
                      key={`lib-single-${song.videoId}`}
                      type="button"
                      onClick={() => onPlaySong(song)}
                      className="w-full flex items-center gap-3 p-2 rounded-[6px] hover:bg-[#1f1f1f] text-left transition-colors cursor-pointer"
                    >
                      <img
                        src={getHighResThumbnail(song)}
                        alt={song.name}
                        className="w-12 h-12 rounded-[4px] object-cover flex-shrink-0 bg-[#242424]"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[15px] font-medium truncate ${
                            isActiveTrack ? 'text-[#1ed760]' : 'text-white'
                          }`}
                        >
                          {song.name}
                        </p>
                        <p className="text-[13px] text-[#b3b3b3] truncate mt-0.5">
                          Single • {getArtistName(song)}
                        </p>
                      </div>
                      {isActiveTrack && isPlaying && (
                        <Volume2 size={16} className="text-[#1ed760] flex-shrink-0 mr-1" />
                      )}
                    </button>
                  );
                })}

              {/* 4. User Playlists */}
              {showPlaylists &&
                playlists.map((pl) => {
                  const cover = pl.songs?.[0] ? getHighResThumbnail(pl.songs[0]) : null;
                  const isSelected =
                    selectedCollection?.type === 'playlist' && selectedCollection.id === pl.id;
                  const hasPlayingSong =
                    isPlaying &&
                    Boolean(
                      currentSong &&
                        isSelected &&
                        pl.songs?.some((s) => s.videoId === currentSong.videoId)
                    );
                  return (
                    <button
                      key={`lib-pl-${pl.id}`}
                      type="button"
                      onClick={() => onSelectCollection({ type: 'playlist', id: pl.id })}
                      className={`w-full flex items-center gap-3 p-2 rounded-[6px] text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#242424]' : 'hover:bg-[#1f1f1f]'
                      }`}
                    >
                      {cover ? (
                        <img
                          src={cover}
                          alt={pl.name}
                          className="w-12 h-12 rounded-[4px] object-cover flex-shrink-0 bg-[#242424]"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-[4px] bg-[#282828] flex items-center justify-center flex-shrink-0 text-[#b3b3b3]">
                          <Music size={20} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[15px] font-medium truncate ${
                            hasPlayingSong ? 'text-[#1ed760]' : 'text-white'
                          }`}
                        >
                          {pl.name}
                        </p>
                        <p className="text-[13px] text-[#b3b3b3] truncate mt-0.5">
                          Playlist • {ownerName}
                        </p>
                      </div>
                      {hasPlayingSong && (
                        <Volume2 size={16} className="text-[#1ed760] flex-shrink-0 mr-1" />
                      )}
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </aside>

      {/* Create Playlist Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-[#282828] border border-white/10 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Create a playlist</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-[#b3b3b3] hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <input
              autoFocus
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="My playlist #1"
              className="w-full h-11 rounded-md bg-[#3e3e3e] px-3.5 text-sm text-white placeholder:text-[#b3b3b3] outline-none focus:ring-2 focus:ring-white"
            />
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-full text-sm font-bold text-[#b3b3b3] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black text-sm font-bold cursor-pointer"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import Playlist Modal */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !isImporting && setShowImportModal(false)}
        >
          <form
            onSubmit={handleImportSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-[#282828] border border-white/10 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-white">Import Playlist</h3>
              <button
                type="button"
                onClick={() => !isImporting && setShowImportModal(false)}
                className="text-[#b3b3b3] hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-[#b3b3b3] mb-4">
              Paste any public Spotify or YouTube Music playlist link to import all tracks into Your Library.
            </p>
            <input
              autoFocus
              type="text"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="https://open.spotify.com/playlist/... or YouTube URL"
              className="w-full h-11 rounded-md bg-[#3e3e3e] px-3.5 text-sm text-white placeholder:text-[#b3b3b3] outline-none focus:ring-2 focus:ring-white"
            />
            {importError && (
              <p className="mt-2.5 text-xs text-rose-400">{importError}</p>
            )}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={isImporting}
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-full text-sm font-bold text-[#b3b3b3] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isImporting}
                className="px-6 py-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isImporting && <Loader2 size={15} className="animate-spin" />}
                <span>{isImporting ? 'Importing...' : 'Import'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
