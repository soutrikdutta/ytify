import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Song } from '../types';
import { useAuth } from '../context/AuthContext';
import { apiUrl, getHighResThumbnail } from '../api';
import { useMusicSource } from '../utils/musicSource';
import { registerBackHandler } from '../utils/backStack';
import { TrackOptionsSheet } from './TrackOptionsSheet';
import { 
  Search as SearchIcon, 
  X, 
  Play, 
  History, 
  Check, 
  ListMusic, 
  Plus,
  PlusCircle,
  CheckCircle2,
  Shuffle,
  ArrowLeft,
  Loader2,
  ChevronRight,
  MoreVertical
} from 'lucide-react';

interface SearchProps {
  onPlaySong: (song: Song) => void;
  onPlayPlaylist?: (songs: Song[], startIndex?: number) => void;
  currentSong: Song | null;
  isPlaying?: boolean;
  onPlayPause?: () => void;
  isShuffle?: boolean;
  onToggleShuffle?: () => void;
  externalQuery?: string;
  hideInputBar?: boolean;
}

export const Search: React.FC<SearchProps> = ({ 
  onPlaySong, 
  onPlayPlaylist, 
  currentSong, 
  isPlaying = false,
  onPlayPause,
  isShuffle = false,
  onToggleShuffle,
  externalQuery,
  hideInputBar = false
}) => {
  const { 
    user,
    userData, 
    addSongToPlaylist,
    toggleLike,
    isLiked,
    addSearchHistory,
    clearSearchHistory: clearGlobalSearchHistory,
    addRecentSearchSong,
    removeRecentSearchSong
  } = useAuth();
  const accountKey = (user?.email ? user.email.toLowerCase().trim() : user?.uid) || 'guest';
  const recentsStorageKey = `ytify_recent_songs_${accountKey}`;
  const musicSource = useMusicSource();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Song[]>([]);
  const [onlinePlaylists, setOnlinePlaylists] = useState<any[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<any | null>(null);
  const [playlistSongs, setPlaylistSongs] = useState<Song[]>([]);
  const [loadingPlaylist, setLoadingPlaylist] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'songs' | 'artists' | 'playlists'>('songs');
  const [songToAddToPlaylist, setSongToAddToPlaylist] = useState<Song | null>(null);
  const [optionsSong, setOptionsSong] = useState<Song | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isClosingPlaylist, setIsClosingPlaylist] = useState(false);
  const [playlistFilter, setPlaylistFilter] = useState('');
  const [recentSongs, setRecentSongs] = useState<Song[]>(() => {
    try {
      localStorage.removeItem('ytify_recent_played_songs');
      const saved = localStorage.getItem(recentsStorageKey);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return userData.recentSearchSongs || [];
  });
  const prevAccountKeyRef = useRef<string>(accountKey);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (externalQuery === undefined) return;
    setQuery(externalQuery);
    if (!externalQuery.trim()) {
      setResults([]);
      setOnlinePlaylists([]);
      setHasSearched(false);
    }
  }, [externalQuery]);

  // Reset search state and load ONLY the active account's recents whenever the account switches
  useEffect(() => {
    if (prevAccountKeyRef.current !== accountKey) {
      prevAccountKeyRef.current = accountKey;
      if (!externalQuery) {
        setQuery('');
      }
      setResults([]);
      setOnlinePlaylists([]);
      setSelectedPlaylist(null);
      setHasSearched(false);
    }

    if (Array.isArray(userData.recentSearchSongs) && userData.recentSearchSongs.length > 0) {
      setRecentSongs(userData.recentSearchSongs);
      try {
        localStorage.setItem(recentsStorageKey, JSON.stringify(userData.recentSearchSongs));
      } catch {}
      return;
    }

    try {
      const saved = localStorage.getItem(recentsStorageKey);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setRecentSongs(parsed);
          return;
        }
      }
    } catch {}

    setRecentSongs([]);
  }, [accountKey, recentsStorageKey, userData.recentSearchSongs]);

  const saveRecentSong = (song: Song) => {
    if (!song?.videoId) return;
    setRecentSongs((prev) => {
      const next = [song, ...prev.filter((s) => s.videoId !== song.videoId)].slice(0, 25);
      try {
        localStorage.setItem(recentsStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
    addRecentSearchSong(song).catch(() => {});
  };

  const removeRecentSong = (e: React.MouseEvent, videoId: string) => {
    e.stopPropagation();
    setRecentSongs((prev) => {
      const next = prev.filter((s) => s.videoId !== videoId);
      try {
        localStorage.setItem(recentsStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
    removeRecentSearchSong(videoId).catch(() => {});
  };

  const clearRecentSongs = () => {
    setRecentSongs([]);
    try {
      localStorage.setItem(recentsStorageKey, '[]');
    } catch {}
    clearGlobalSearchHistory();
  };

  const displayRecentSongs = recentSongs;

  const closeSelectedPlaylist = () => {
    if (isClosingPlaylist) return;
    setIsClosingPlaylist(true);
    setTimeout(() => {
      setSelectedPlaylist(null);
      setPlaylistFilter('');
      setIsClosingPlaylist(false);
    }, 230);
  };

  // Close open playlist overlay immediately when the user switches tabs via bottom nav / sidebar
  useEffect(() => {
    const handleCloseOverlays = () => {
      setSelectedPlaylist(null);
      setPlaylistFilter('');
      setIsClosingPlaylist(false);
    };
    window.addEventListener('ytify_close_overlays', handleCloseOverlays);
    return () => window.removeEventListener('ytify_close_overlays', handleCloseOverlays);
  }, []);



  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(c => c === msg ? null : c);
    }, 2800);
  };

  const VERSION_TAGS = ['remix', 'slowed', 'reverb', 'lofi', 'lo-fi', 'acoustic', 'live', 'instrumental', 'sped up', '8d', 'unplugged', 'cover', 'mashup', 'karaoke', 'nightcore', 'extended'];

  const dedupeSearchSongs = (songs: Song[]): Song[] => {
    const seen = new Set<string>();
    const out: Song[] = [];
    for (const s of songs || []) {
      if (!s || !s.videoId) continue;
      const rawTitle = (s.name || '').toLowerCase();
      const artistRaw = (typeof s.artist === 'string' ? s.artist : s.artist?.name || s.artists?.[0]?.name || '').toLowerCase();
      const baseTitle = rawTitle
        .replace(/\(.*?\)|\[.*?\]/g, ' ')
        .replace(/\bofficial\b|\baudio\b|\bvideo\b|\blyrics?\b|\bhd\b|\b4k\b/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const baseArtist = artistRaw.split(',')[0].replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
      const versionKey = VERSION_TAGS.filter((t) => rawTitle.includes(t)).sort().join('+');
      const key = `${baseTitle}::${baseArtist}::${versionKey}`;
      if (baseTitle && seen.has(key)) continue;
      if (baseTitle) seen.add(key);
      out.push(s);
    }
    return out;
  };

  // Live search: exact results as the user types (debounced, latest-request-wins)
  const liveSearchSeqRef = useRef(0);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const searchCacheRef = useRef<Map<string, { songs: Song[]; playlists: any[] }>>(new Map());

  const prevSourceRef = useRef(musicSource);

  useEffect(() => {
    const trimmed = query.trim();
    clearTimeout(debounceTimerRef.current);
    abortControllerRef.current?.abort();
    const seq = ++liveSearchSeqRef.current;

    if (prevSourceRef.current !== musicSource) {
      prevSourceRef.current = musicSource;
      setResults([]);
      setOnlinePlaylists([]);
    }

    if (!trimmed) {
      setResults([]);
      setOnlinePlaylists([]);
      setHasSearched(false);
      setLoading(false);
      return;
    }

    const cacheKey = `${musicSource}:${trimmed.toLowerCase()}`;
    const cached = searchCacheRef.current.get(cacheKey);
    if (cached) {
      setResults(cached.songs);
      setOnlinePlaylists(cached.playlists);
      setActiveFilter('songs');
      setHasSearched(true);
      setLoading(false);
      return;
    }

    debounceTimerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setLoading(true);
      try {
        const endpoint = musicSource === 'ytmusic' ? '/api/ytmusic/search' : '/api/search';
        const res = await fetch(apiUrl(`${endpoint}?q=${encodeURIComponent(trimmed)}`), {
          signal: controller.signal
        });
        const data = await res.json();
        if (seq !== liveSearchSeqRef.current) return;
        const songs = dedupeSearchSongs(data?.songs || []);
        const playlists = data?.playlists || [];
        searchCacheRef.current.set(cacheKey, { songs, playlists });
        setResults(songs);
        setOnlinePlaylists(playlists);
        setActiveFilter('songs');
        setHasSearched(true);
      } catch (err: any) {
        if (err?.name !== 'AbortError' && seq === liveSearchSeqRef.current) {
          console.error('Search error:', err);
        }
      } finally {
        if (seq === liveSearchSeqRef.current) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(debounceTimerRef.current);
      abortControllerRef.current?.abort();
    };
  }, [query, musicSource]);

  // Close playlist overlay on phone hardware/gesture Back button (LIFO stack)
  useEffect(() => {
    if (!selectedPlaylist) return;
    return registerBackHandler(() => {
      closeSelectedPlaylist();
    });
  }, [Boolean(selectedPlaylist)]);

  // Lock body scroll and prevent background horizontal shift/rubber-banding when playlist modal is open
  useEffect(() => {
    if (selectedPlaylist) {
      const scrollY = window.scrollY;
      const prevOverflow = document.body.style.overflow;
      const prevPosition = document.body.style.position;
      const prevWidth = document.body.style.width;
      const prevTop = document.body.style.top;
      const prevLeft = document.body.style.left;
      const prevRight = document.body.style.right;
      const prevTouchAction = document.body.style.touchAction;

      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.width = '100%';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.touchAction = 'none';

      return () => {
        document.body.style.overflow = prevOverflow;
        document.body.style.position = prevPosition;
        document.body.style.width = prevWidth;
        document.body.style.top = prevTop;
        document.body.style.left = prevLeft;
        document.body.style.right = prevRight;
        document.body.style.touchAction = prevTouchAction;
        window.scrollTo(0, scrollY);
      };
    }
  }, [selectedPlaylist]);

  const addToHistory = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    addSearchHistory(trimmed);
    window.dispatchEvent(new CustomEvent('ytify_search_performed', { detail: trimmed }));
  };

  const handleSearch = async (e?: React.FormEvent, customQuery?: string) => {
    if (e) e.preventDefault();
    const searchTarget = customQuery !== undefined ? customQuery : query;
    const trimmed = searchTarget.trim();
    if (!trimmed) return;

    if (customQuery !== undefined) {
      setQuery(customQuery);
    }

    const seq = ++liveSearchSeqRef.current;
    clearTimeout(debounceTimerRef.current);
    abortControllerRef.current?.abort();
    setActiveFilter('songs');
    setHasSearched(true);
    addToHistory(trimmed);

    const cacheKey = `${musicSource}:${trimmed.toLowerCase()}`;
    const cached = searchCacheRef.current.get(cacheKey);
    if (cached) {
      setResults(cached.songs);
      setOnlinePlaylists(cached.playlists);
      setLoading(false);
      try {
        (document.activeElement as HTMLElement)?.blur();
      } catch {}
      return;
    }

    setLoading(true);

    // Dismiss virtual keyboard on mobile
    try {
      (document.activeElement as HTMLElement)?.blur();
    } catch {}

    try {
      const endpoint = musicSource === 'ytmusic' ? '/api/ytmusic/search' : '/api/search';
      const res = await fetch(apiUrl(`${endpoint}?q=${encodeURIComponent(trimmed)}`));
      const data = await res.json();
      if (seq !== liveSearchSeqRef.current) return;
      if (data) {
        const songs = dedupeSearchSongs(data.songs || []);
        const playlists = data.playlists || [];
        searchCacheRef.current.set(cacheKey, { songs, playlists });
        setResults(songs);
        setOnlinePlaylists(playlists);
      }
    } catch (err) {
      if (seq === liveSearchSeqRef.current) {
        console.error('Search error:', err);
        showToast('Search error. Please try again.');
      }
    } finally {
      if (seq === liveSearchSeqRef.current) setLoading(false);
    }
  };

  // In-memory instant client cache for opened playlists (0ms subsequent loads)
  const playlistCacheRef = useRef<Map<string, { playlist: any; songs: Song[] }>>(new Map());

  const openPlaylistModal = async (pl: any) => {
    // 1. Immediately display modal with initial metadata
    setSelectedPlaylist(pl);

    // 2. Instant client-cache check (0ms load)
    if (playlistCacheRef.current.has(pl.id)) {
      const cached = playlistCacheRef.current.get(pl.id)!;
      setSelectedPlaylist(cached.playlist);
      setPlaylistSongs(cached.songs);
      setLoadingPlaylist(false);
      return;
    }

    setLoadingPlaylist(true);
    setPlaylistSongs([]);
    try {
      const res = await fetch(apiUrl(`/api/playlist?id=${encodeURIComponent(pl.id)}`));
      const data = await res.json();
      if (data?.playlist) {
        const fullPlaylist = { ...pl, ...data.playlist };
        const songs = data.playlist.songs || [];
        setPlaylistSongs(songs);
        setSelectedPlaylist(fullPlaylist);
        playlistCacheRef.current.set(pl.id, { playlist: fullPlaylist, songs });
      }
    } catch (err) {
      console.error('Error fetching playlist tracks:', err);
      showToast('Error loading playlist tracks');
    } finally {
      setLoadingPlaylist(false);
    }
  };

  const handlePlayOnlinePlaylistAll = async (pl: any, shuffle: boolean = false) => {
    let songs = (selectedPlaylist?.id === pl.id && playlistSongs.length > 0)
      ? playlistSongs
      : (playlistCacheRef.current.get(pl.id)?.songs || []);

    if (songs.length === 0) {
      try {
        showToast('Loading playlist tracks...');
        const res = await fetch(apiUrl(`/api/playlist?id=${encodeURIComponent(pl.id)}`));
        const data = await res.json();
        if (data?.playlist?.songs && data.playlist.songs.length > 0) {
          songs = data.playlist.songs;
          const fullPl = { ...pl, ...data.playlist };
          setPlaylistSongs(songs);
          setSelectedPlaylist(fullPl);
          playlistCacheRef.current.set(pl.id, { playlist: fullPl, songs });
        }
      } catch (err) {
        console.error(err);
      }
    }

    if (!songs || songs.length === 0) {
      showToast('Could not load songs for this playlist');
      return;
    }

    const list = [...songs];
    if (shuffle) {
      list.sort(() => Math.random() - 0.5);
    }

    if (onPlayPlaylist) {
      onPlayPlaylist(list, 0);
    } else {
      onPlaySong(list[0]);
    }
    showToast(`Playing "${pl.title}" (${list.length} tracks) 🎵`);
  };

  const getArtistName = (song: Song | null) => {
    if (!song) return 'Artist';
    if (typeof song.artist === 'string') return song.artist;
    if (song.artist && song.artist.name) return song.artist.name;
    if (song.artists && song.artists.length > 0) return song.artists.map((a) => a.name).join(', ');
    return 'Artist';
  };

  const getThumbnail = (song: Song | null) => {
    if (!song) return 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&h=300&fit=crop';
    if (song.thumbnails && Array.isArray(song.thumbnails) && song.thumbnails.length > 0) {
      const last = song.thumbnails[song.thumbnails.length - 1];
      if (last && typeof last === 'object' && last.url) return last.url;
      if (typeof last === 'string') return last;
    }
    if (song.videoId) {
      return `https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg`;
    }
    return 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&h=300&fit=crop';
  };

  // Group songs by artist for the 'artists' filter tab
  const artistMap = new Map<string, Song[]>();
  results.forEach(song => {
    const aName = getArtistName(song);
    if (!artistMap.has(aName)) {
      artistMap.set(aName, []);
    }
    artistMap.get(aName)!.push(song);
  });
  const primaryArtist = Array.from(artistMap.entries())[0] || null;

  // Custom Playlists matching query + Curated playlist bundles for the 'playlists' filter tab
  const matchingCustomPlaylists = (userData.playlists || []).filter(pl => 
    !query || pl.name.toLowerCase().includes(query.toLowerCase())
  );
  const desktopCenterEl = typeof document !== 'undefined' ? document.getElementById('desktop-center-portal') : null;
  const inlinePortalTarget = desktopCenterEl || document.body;
  const inlineOverlayPos = desktopCenterEl ? 'absolute inset-0 z-[30] rounded-[8px]' : 'fixed inset-0 z-[45]';

  return (
    <div className={`pb-48 px-3.5 sm:px-6 pt-3 w-full ${hideInputBar ? 'max-w-6xl pb-12' : 'max-w-3xl'} mx-auto`}>
      {/* Spotify-style Search Input Bar */}
      <div ref={searchContainerRef} className={`relative mb-3 z-30 ${hideInputBar ? 'hidden' : ''}`}>
        <form onSubmit={(e) => handleSearch(e)} className="flex items-center gap-2">
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setOnlinePlaylists([]);
                setHasSearched(false);
                inputRef.current?.blur();
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 active:scale-95 transition-transform cursor-pointer shrink-0"
              aria-label="Clear search and go back"
            >
              <ArrowLeft size={21} strokeWidth={2.2} />
            </button>
          )}
          <div className="relative flex-1 min-w-0">
            <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b3b3b3] pointer-events-none" size={18} strokeWidth={2.2} />
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => {
                if ((window as any).AndroidBridge?.showKeyboard) {
                  (window as any).AndroidBridge.showKeyboard();
                }
              }}
              onPointerDown={() => {
                inputRef.current?.focus();
              }}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="What do you want to listen to?"
              className="ios-search-input w-full h-11 rounded-full bg-[#242424] text-white placeholder:text-[#b3b3b3] pl-10 pr-10 text-[15px] font-medium outline-none border-0 transition-colors duration-150 focus:bg-[#2a2a2a]"
            />
            {query.length > 0 && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#b3b3b3] text-[#121212] flex items-center justify-center cursor-pointer active:scale-90 transition-transform border-0"
                aria-label="Clear search"
              >
                <X size={12} strokeWidth={3} />
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Filter Chips Row matching Spotify Reference */}
      {results.length > 0 && (
        <div className="flex items-center gap-2 mb-3 overflow-x-auto no-scrollbar py-0.5">
          {activeFilter !== 'songs' && (
            <button
              type="button"
              onClick={() => setActiveFilter('songs')}
              className="w-8 h-8 rounded-full bg-[#2a2a2a] text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
              aria-label="Reset filter"
            >
              <X size={15} />
            </button>
          )}
          {(['songs', 'artists', 'playlists'] as const).map((filter) => {
            const isActive = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`px-4 py-1.5 rounded-full text-[13px] font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap active:scale-95 ${
                  isActive
                    ? 'bg-[#1ed760] text-black'
                    : 'bg-[#2a2a2a] text-white hover:bg-[#333333]'
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center text-white/40 gap-3">
          <div className="w-8 h-8 border-2 border-white/20 border-t-[#1ed760] rounded-full animate-spin" />
          <p className="text-xs text-[#b3b3b3] font-medium">Searching...</p>
        </div>
      ) : results.length > 0 ? (
        <div
          key={activeFilter}
          className="animate-in fade-in duration-150"
        >
          {/* TAB 1: SONGS FILTER — Flat Spotify-style list with exact match on top */}
          {activeFilter === 'songs' && (
            <div className="flex flex-col">
              {results.map((song, idx) => {
                const isSelectedThis = currentSong?.videoId === song.videoId;
                const isPlayingThis = isPlaying && isSelectedThis;
                const liked = isLiked(song.videoId);
                return (
                  <div
                    key={`${song.videoId}-${idx}`}
                    onClick={() => {
                      saveRecentSong(song);
                      if (isSelectedThis && onPlayPause) {
                        onPlayPause();
                      } else {
                        onPlaySong(song);
                      }
                    }}
                    className="flex items-center gap-3 py-2.5 px-1 rounded-lg hover:bg-white/[0.06] active:bg-white/[0.1] cursor-pointer select-none transition-colors"
                  >
                    <div className="relative w-12 h-12 rounded-[6px] overflow-hidden flex-shrink-0 bg-neutral-900">
                      <img
                        src={getHighResThumbnail(song)}
                        alt={song.name}
                        className="w-full h-full object-cover object-center block"
                        loading={idx < 8 ? 'eager' : 'lazy'}
                      />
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
                      <h4
                        className={`text-[15px] font-medium truncate leading-snug ${
                          isSelectedThis ? 'text-[#1ed760]' : 'text-white'
                        }`}
                      >
                        {song.name}
                      </h4>
                      <p className="text-[13px] text-[#b3b3b3] truncate mt-0.5">
                        {getArtistName(song)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setOptionsSong(song)}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white active:scale-90 transition-colors cursor-pointer"
                        aria-label="Track options"
                      >
                        <MoreVertical size={18} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          toggleLike(song);
                          showToast(liked ? 'Removed from Liked Songs' : 'Saved to Liked Songs');
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                        aria-label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                      >
                        {liked ? (
                          <CheckCircle2 size={20} className="text-[#1ed760] fill-[#1ed760] text-black" />
                        ) : (
                          <PlusCircle size={20} className="text-[#b3b3b3] hover:text-white" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: ARTISTS FILTER */}
          {activeFilter === 'artists' && (
            <div className="space-y-4">
              {primaryArtist ? (
                <>
                  {/* Artist Hero Profile Banner */}
                  <div data-reveal="zoom" className="liquid-glass-card rounded-3xl p-5 border border-white/10 shadow-xl">
                    <div className="flex items-center gap-4">
                      <div className="w-18 h-18 rounded-full overflow-hidden border-2 border-white/30 shadow-lg flex-shrink-0">
                        <img 
                          src={getThumbnail(primaryArtist[1][0])} 
                          alt={primaryArtist[0]} 
                          className="w-full h-full object-cover scale-110"
                        />
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <div className="flex items-center gap-1.5 text-white text-xs font-bold">
                          <CheckCircle2 size={14} className="text-white" />
                          <span>Official Artist</span>
                        </div>
                        <h3 className="text-xl font-black text-white truncate mt-0.5">
                          {primaryArtist[0]}
                        </h3>
                        <p className="text-xs text-white/50 mt-0.5">
                          {primaryArtist[1].length} tracks in search
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (onPlayPlaylist && primaryArtist[1]?.length > 0) {
                            onPlayPlaylist(primaryArtist[1], 0);
                          } else {
                            onPlaySong(primaryArtist[1][0]);
                          }
                        }}
                        className="w-12 h-12 rounded-full bg-white hover:bg-neutral-200 text-black flex items-center justify-center shadow-xl active:scale-90 transition-transform cursor-pointer flex-shrink-0"
                        title="Play Top Track"
                      >
                        <Play size={20} fill="currentColor" className="ml-0.5" />
                      </button>
                    </div>
                  </div>

                  {/* Top Songs by this Artist */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white/40 px-1 mb-2">
                      Top Songs by {primaryArtist[0]}
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 stagger-reveal">
                      {primaryArtist[1].map((song, idx) => (
                        <div
                          key={`artist-song-${song.videoId}-${idx}`}
                          onClick={() => {
                            if (onPlayPlaylist && primaryArtist[1]?.length > 0) {
                              onPlayPlaylist(primaryArtist[1], idx);
                            } else {
                              onPlaySong(song);
                            }
                          }}
                          className="flex items-center gap-3 p-2.5 rounded-2xl liquid-glass-card hover:bg-white/10 cursor-pointer select-none transition-all active:scale-[0.98]"
                        >
                          <span className="text-xs font-mono text-white/30 w-4 text-center">{idx + 1}</span>
                          <div className="w-11 h-11 aspect-square rounded-xl overflow-hidden flex-shrink-0 shadow border border-white/10 bg-neutral-900 flex items-center justify-center">
                            <img src={getThumbnail(song)} alt={song.name} className="w-full h-full object-cover object-center block" loading="lazy" />
                          </div>
                          <div className="flex-1 overflow-hidden">
                            <p className="text-sm font-semibold text-white truncate">{song.name}</p>
                            <p className="text-xs sm:text-sm text-white/75 truncate mt-1 font-medium">{getArtistName(song)}</p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onPlayPlaylist && primaryArtist[1]?.length > 0) {
                                onPlayPlaylist(primaryArtist[1], idx);
                              } else {
                                onPlaySong(song);
                              }
                            }}
                            className="p-2 text-white/40 hover:text-white"
                          >
                            <Play size={16} fill="currentColor" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-16 text-center text-white/40 text-xs">
                  No artist profiles found for "{query}".
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PLAYLISTS FILTER */}
          {activeFilter === 'playlists' && (
            <div data-reveal="up-sm" className="space-y-6">
              {/* 1. Matching User Playlists */}
              {matchingCustomPlaylists.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white/60 px-1 mb-3">
                    Your Library Playlists ({matchingCustomPlaylists.length})
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {matchingCustomPlaylists.map(pl => (
                      <div
                        key={pl.id}
                        onClick={() => {
                          if (pl.songs && pl.songs.length > 0) {
                            if (onPlayPlaylist) {
                              onPlayPlaylist(pl.songs, 0);
                            } else {
                              onPlaySong(pl.songs[0]);
                            }
                            showToast(`Playing playlist "${pl.name}"`);
                          } else {
                            showToast('Playlist is empty');
                          }
                        }}
                        className="flex items-center justify-between p-3.5 rounded-2xl liquid-glass-card hover:bg-white/10 cursor-pointer transition-all active:scale-[0.98] group"
                      >
                        <div className="flex items-center gap-3.5 overflow-hidden">
                          <div className="w-13 h-13 rounded-xl bg-gradient-to-tr from-[#991b1b]/40 to-[#15803d]/40 border border-white/15 flex items-center justify-center text-emerald-400 shadow flex-shrink-0">
                            <ListMusic size={22} />
                          </div>
                          <div className="overflow-hidden">
                            <p className="text-sm font-bold text-white truncate group-hover:text-white/90 transition-colors">{pl.name}</p>
                            <p className="text-xs text-white/45 truncate mt-0.5">Your Playlist • {pl.songs?.length || 0} tracks</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="w-10 h-10 rounded-full liquid-segment-active text-white flex items-center justify-center hover:scale-105 active:scale-90 transition-all cursor-pointer flex-shrink-0"
                          title="Play Playlist"
                        >
                          <Play size={16} fill="currentColor" className="ml-0.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. YouTube Playlists from Search */}
              <div>
                <div className="flex items-center justify-between px-1 mb-3">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-white/60 flex items-center gap-2">
                    <ListMusic size={16} className="text-emerald-400" />
                    <span>YouTube Playlists & Albums ({onlinePlaylists.length})</span>
                  </h3>
                  <span className="text-xs text-white/50 hidden sm:inline">Tap playlist to view full tracklist</span>
                </div>

                {onlinePlaylists.length === 0 ? (
                  <div className="py-16 text-center text-white/50 text-sm">
                    {loading ? 'Searching YouTube playlists...' : `No playlists found for "${query}". Try searching an artist or genre + playlist.`}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 stagger-reveal">
                    {onlinePlaylists.map((pl) => (
                      <div
                        key={pl.id}
                        onClick={() => openPlaylistModal(pl)}
                        className="group flex flex-col justify-between p-3 rounded-2xl liquid-glass-card hover:bg-white/10 hover:border-emerald-500/40 cursor-pointer transition-all duration-300 active:scale-[0.98] border border-white/10 shadow-lg"
                      >
                        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-neutral-950 mb-3 border border-white/10 shadow pointer-events-none">
                          <img 
                            src={pl.thumbnail} 
                            alt={pl.title} 
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-80" />
                          
                          {/* Track count badge */}
                          <div className="absolute bottom-2 right-2 px-2.5 py-0.5 rounded-md bg-black/80 backdrop-blur-md text-xs font-bold text-white flex items-center gap-1 border border-white/15">
                            <ListMusic size={13} className="text-emerald-400" />
                            <span>{pl.trackCount}</span>
                          </div>
                        </div>

                        <div className="flex-1 overflow-hidden pointer-events-none">
                          <h4 className="text-sm font-bold text-white line-clamp-2 leading-snug group-hover:text-white/90 transition-colors" title={pl.title}>
                            {pl.title}
                          </h4>
                          <p className="text-xs text-white/60 truncate mt-1">
                            {pl.author}
                          </p>
                        </div>

                        <div className="flex items-center justify-between mt-3 pt-2 border-t border-white/10">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openPlaylistModal(pl);
                            }}
                            className="text-xs sm:text-sm font-bold text-white hover:text-white/80 flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <span>Open playlist</span>
                            <ChevronRight size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlayOnlinePlaylistAll(pl);
                            }}
                            className="px-3.5 py-1.5 rounded-full liquid-glass-pill hover:bg-white hover:text-black text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-90 cursor-pointer shadow-md"
                            title="Play All"
                          >
                            <Play size={12} fill="currentColor" />
                            <span>Play</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

        </div>
      ) : hasSearched && query.trim() ? (
        <div className="py-20 text-center text-white/50 space-y-2 animate-in fade-in">
          <p className="text-base font-bold text-white">No results found for "{query}"</p>
          <p className="text-xs text-white/40 max-w-xs mx-auto">
            Try checking for spelling or searching with different artist, song, or album keywords.
          </p>
        </div>
      ) : (
        /* Empty State: Spotify-style Recents (played songs, X to remove, no + icon, Clear all at top right) */
        <div className="py-1 animate-in fade-in duration-200">
          <div className="flex items-center justify-between mb-2 px-1">
            <h3 className="text-[20px] font-bold text-white tracking-tight">
              Recents
            </h3>
            {displayRecentSongs.length > 0 && (
              <button
                type="button"
                onClick={clearRecentSongs}
                className="text-[13px] font-semibold text-[#b3b3b3] hover:text-white active:scale-95 transition-all cursor-pointer px-2.5 py-1 rounded-full hover:bg-white/[0.08]"
              >
                Clear all
              </button>
            )}
          </div>

          {displayRecentSongs.length > 0 ? (
            <div className="flex flex-col">
              {displayRecentSongs.map((song, idx) => {
                const isSelectedThis = currentSong?.videoId === song.videoId;
                return (
                  <div
                    key={`${song.videoId}-${idx}`}
                    style={{ animationDelay: `${Math.min(idx * 28, 220)}ms` }}
                    onClick={() => {
                      if (isSelectedThis && onPlayPause) {
                        onPlayPause();
                      } else {
                        onPlaySong(song);
                      }
                    }}
                    className="recents-row-enter flex items-center gap-3 py-2.5 px-1 rounded-lg hover:bg-white/[0.06] active:bg-white/[0.1] cursor-pointer select-none transition-colors"
                  >
                    <div className="relative w-12 h-12 rounded-[6px] overflow-hidden flex-shrink-0 bg-neutral-900">
                      <img
                        src={getHighResThumbnail(song)}
                        alt={song.name}
                        className="w-full h-full object-cover object-center block"
                        loading={idx < 8 ? 'eager' : 'lazy'}
                      />
                    </div>

                    <div className="flex-1 min-w-0 pr-2">
                      <h4
                        className={`text-[15px] font-medium truncate leading-snug ${
                          isSelectedThis ? 'text-[#1ed760]' : 'text-white'
                        }`}
                      >
                        {song.name}
                      </h4>
                      <p className="text-[13px] text-[#b3b3b3] truncate mt-0.5">
                        Song • {getArtistName(song)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => removeRecentSong(e, song.videoId)}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white hover:bg-white/[0.08] active:scale-90 transition-all cursor-pointer shrink-0"
                      aria-label="Remove from recents"
                      title="Remove"
                    >
                      <X size={20} strokeWidth={1.8} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-16 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.06] flex items-center justify-center text-white/35 mb-3 border border-white/10">
                <History size={20} />
              </div>
              <p className="text-sm font-semibold text-white/70">No Recent Songs</p>
              <p className="text-xs text-[#b3b3b3] mt-1 max-w-xs">
                Songs you play will appear here. Start typing above to search.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Spotify-style Full-Screen Playlist Detail View */}
      {selectedPlaylist && createPortal(
        <div
          className={`${inlineOverlayPos} flex flex-col text-white select-none overflow-y-auto no-scrollbar ${
            isClosingPlaylist ? 'page-overlay-exit' : 'page-overlay-enter'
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
              onClick={closeSelectedPlaylist}
              className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft size={22} />
            </button>
          </div>

          <div className="px-4 max-w-3xl mx-auto w-full pb-44">
            {/* Header Info */}
            <div className="mt-2 mb-4">
              <h2 className="text-[28px] sm:text-4xl font-black text-white leading-tight tracking-tight">
                {selectedPlaylist.title}
              </h2>
              <p className="text-[13px] text-[#b3b3b3] font-medium mt-1">
                {selectedPlaylist.author || 'YouTube'} • {selectedPlaylist.trackCount || `${playlistSongs.length} songs`}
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
                    handlePlayOnlinePlaylistAll(selectedPlaylist, true);
                  }
                }}
                disabled={loadingPlaylist || playlistSongs.length === 0}
                className={`w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/10 disabled:opacity-40 active:scale-90 transition-colors cursor-pointer shrink-0 ${
                  isShuffle ? 'text-[#1ed760]' : 'text-white'
                }`}
                title="Shuffle"
              >
                <Shuffle size={22} />
              </button>

              <button
                type="button"
                onClick={() => handlePlayOnlinePlaylistAll(selectedPlaylist, isShuffle)}
                disabled={loadingPlaylist || playlistSongs.length === 0}
                className="w-12 h-12 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] disabled:opacity-40 text-black flex items-center justify-center shadow-lg active:scale-95 transition-transform cursor-pointer shrink-0"
                title="Play All"
              >
                <Play size={22} fill="currentColor" className="ml-0.5 text-black" />
              </button>
            </div>

            {/* Track List */}
            <div className="flex flex-col">
              {loadingPlaylist ? (
                <div className="space-y-3 py-4">
                  <div className="flex items-center justify-center gap-2 text-[#b3b3b3] text-xs font-medium py-1">
                    <Loader2 size={16} className="animate-spin text-[#1ed760]" />
                    <span>Loading tracks...</span>
                  </div>
                  {[1, 2, 3, 4, 5, 6].map((idx) => (
                    <div key={idx} className="flex items-center gap-3 py-2 animate-pulse">
                      <div className="w-12 h-12 bg-white/10 rounded-[6px] flex-shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 bg-white/10 rounded w-3/4" />
                        <div className="h-3 bg-white/5 rounded w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : playlistSongs.length === 0 ? (
                <div className="py-16 text-center text-[#b3b3b3] text-sm">
                  No tracks available in this playlist.
                </div>
              ) : (
                playlistSongs
                  .filter((s) => {
                    const q = playlistFilter.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (s.name || '').toLowerCase().includes(q) ||
                      (getArtistName(s) || '').toLowerCase().includes(q)
                    );
                  })
                  .map((song, idx) => {
                  const isCurrent = currentSong?.videoId === song.videoId;
                  const isPlayingNow = isCurrent && isPlaying;
                  return (
                    <div
                      key={`${song.videoId}-${idx}`}
                      onClick={() => {
                        if (isCurrent && onPlayPause) {
                          onPlayPause();
                        } else if (onPlayPlaylist) {
                          onPlayPlaylist(playlistSongs, idx);
                        } else {
                          onPlaySong(song);
                        }
                      }}
                      className="flex items-center gap-3 py-2.5 px-1 rounded-lg hover:bg-white/[0.06] active:bg-white/[0.1] cursor-pointer select-none transition-colors"
                    >
                      <div className="relative w-12 h-12 rounded-[6px] overflow-hidden flex-shrink-0 bg-neutral-900">
                        <img
                          src={getHighResThumbnail(song)}
                          alt={song.name}
                          className="w-full h-full object-cover object-center block"
                          loading="lazy"
                        />
                        {isPlayingNow && (
                          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <div className="flex items-end gap-[2.5px] h-4">
                              <span className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-1" />
                              <span className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-2" />
                              <span className="w-[2.5px] bg-[#1ed760] rounded-full animate-eq-3" />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 pr-1">
                        <p className={`text-[15px] font-medium truncate leading-snug ${isCurrent ? 'text-[#1ed760]' : 'text-white'}`}>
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
        onShowToast={showToast}
      />

      {/* Add To Playlist Modal */}
      {songToAddToPlaylist && createPortal(
        <div 
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setSongToAddToPlaylist(null)}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm liquid-glass-dock rounded-3xl p-5 border border-white/20 shadow-2xl animate-in slide-in-from-bottom-6 duration-300"
          >
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <ListMusic size={18} className="text-[#16a34a]" />
                <span>Add to Playlist</span>
              </div>
              <button 
                type="button"
                onClick={() => setSongToAddToPlaylist(null)}
                className="w-10 h-10 rounded-full liquid-glass-pill flex items-center justify-center text-white/70 hover:text-white transition-all active:scale-90 cursor-pointer"
              >
                <X size={20} className="w-5 h-5 shrink-0" strokeWidth={2.5} />
              </button>
            </div>

            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/5 mb-4">
              <img 
                src={getThumbnail(songToAddToPlaylist)} 
                alt={songToAddToPlaylist.name} 
                className="w-11 h-11 rounded-lg object-cover"
              />
              <div className="overflow-hidden">
                <p className="text-white text-xs font-semibold truncate">{songToAddToPlaylist.name}</p>
                <p className="text-white/75 text-xs sm:text-sm truncate mt-1 font-medium">{getArtistName(songToAddToPlaylist)}</p>
              </div>
            </div>

            {(!userData.playlists || userData.playlists.length === 0) ? (
              <div className="py-6 text-center text-white/40 text-xs">
                <p>No custom playlists yet.</p>
                <p className="text-white/60 mt-1">Go to Library tab to create your first playlist!</p>
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-1 no-scrollbar">
                {userData.playlists.map((pl) => {
                  const alreadyIn = pl.songs?.some((s) => s.videoId === songToAddToPlaylist.videoId);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={async () => {
                        if (alreadyIn) {
                          showToast(`Song already in "${pl.name}"`);
                          return;
                        }
                        await addSongToPlaylist(pl.id, songToAddToPlaylist);
                        showToast(`Added to "${pl.name}"`);
                        setSongToAddToPlaylist(null);
                      }}
                      className="w-full p-3 rounded-2xl liquid-glass-pill flex items-center justify-between text-left hover:border-white/40 transition-all cursor-pointer group"
                    >
                      <span className="text-xs font-bold text-white group-hover:text-white/80 truncate">
                        {pl.name}
                      </span>
                      {alreadyIn ? (
                        <span className="text-xs text-white font-bold flex items-center gap-1.5">
                          <Check size={14} /> In Playlist
                        </span>
                      ) : (
                        <span className="text-xs text-white/50 group-hover:text-white flex items-center gap-1.5 font-medium">
                          <Plus size={14} /> Add
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Floating Animated Toast */}
      {toastMessage && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-neutral-900/90 border border-white/20 shadow-2xl backdrop-blur-xl flex items-center gap-2 text-white text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200">
          <Check size={14} className="text-white" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
