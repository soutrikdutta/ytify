import React, { useState, useEffect, useRef } from 'react';
import type { Song, ExploreSection } from '../types';
import { useAuth } from '../context/AuthContext';
import { apiUrl, getHighResThumbnail, isDataSaver } from '../api';
import { filterCleanSongs, extractUserTasteArtists } from '../utils/musicFilter';
import { 
  Play, 
  Sparkles, 
  Flame, 
  Headphones, 
  Heart, 
  Radio, 
  Music2, 
  ChevronRight
} from 'lucide-react';

interface HomeProps {
  onPlaySong: (song: Song) => void;
  currentSong: Song | null;
  isPlaying?: boolean;
  onOpenAuth?: () => void;
  onOpenTaste?: () => void;
  onOpenProfile?: () => void;
}

export const Home: React.FC<HomeProps> = ({ 
  onPlaySong, 
  currentSong, 
 isPlaying = false
}) => {
  const { user, userData } = useAuth();
  const [activeMood, setActiveMood] = useState('All');
  const accountUid = (user?.email ? user.email.toLowerCase().trim() : user?.uid) || 'guest';
  const tasteArtists = extractUserTasteArtists(
    userData.history || [],
    userData.likedSongs || [],
    userData.preferences?.artists || []
  );

  const cleanSections = (rawSections: ExploreSection[]): ExploreSection[] => {
    return (rawSections || [])
      .map((section) => ({
        ...section,
        items: filterCleanSongs(section.items || [])
      }))
      .filter((section) => section.items.length > 0);
  };

  const getCacheKey = (mood: string, artists: string[]) => 
    mood === 'All' 
      ? `ytify_feed_${accountUid}_All_${artists.slice(0, 5).join('_') || 'default'}` 
      : `ytify_feed_mood_${mood}`;

  // Persistent feed state loaded strictly per Google Account
  const [sections, setSections] = useState<ExploreSection[]>(() => {
    try {
      const cached = localStorage.getItem(getCacheKey('All', tasteArtists));
      return cached ? cleanSections(JSON.parse(cached)) : [];
    } catch {
      return [];
    }
  });

  const [loading, setLoading] = useState<boolean>(() => {
    try {
      const cached = localStorage.getItem(getCacheKey('All', tasteArtists));
      return !cached;
    } catch {
      return true;
    }
  });

  const [recentSearchSongs, setRecentSearchSongs] = useState<{ query: string; items: Song[] } | null>(null);

// Home shortcuts: recent plays first, then favourites and the freshest feed picks.
// Keep the displayed order stable for the current session/account so tapping a card plays it in-place
// instead of jumping it to the first slot under the user's finger.
const rawShortcutSongs = filterCleanSongs([
...(userData.history || []),
...(userData.likedSongs || []),
...(sections[0]?.items || [])
]).filter((song, index, list) => list.findIndex((entry) => entry.videoId === song.videoId) === index).slice(0, 8);

const hasUserHistoryOrLikes = (userData.history?.length || 0) + (userData.likedSongs?.length || 0) > 0;
const stableShortcutsRef = useRef<{ uid: string; ids: string[]; hadUserSignals: boolean }>({
  uid: accountUid,
  ids: [],
  hadUserSignals: false
});
if (stableShortcutsRef.current.uid !== accountUid) {
  stableShortcutsRef.current = { uid: accountUid, ids: [], hadUserSignals: false };
}
// Refresh once when the user's synced history/likedSongs arrive from Firestore so desktop & mobile match
if (hasUserHistoryOrLikes && !stableShortcutsRef.current.hadUserSignals && rawShortcutSongs.length > 0) {
  stableShortcutsRef.current.ids = rawShortcutSongs.map((s) => s.videoId);
  stableShortcutsRef.current.hadUserSignals = true;
} else if (stableShortcutsRef.current.ids.length === 0 && rawShortcutSongs.length > 0) {
  stableShortcutsRef.current.ids = rawShortcutSongs.map((s) => s.videoId);
}
const rawById = new Map(rawShortcutSongs.map((s) => [s.videoId, s]));
const orderedFromExisting = stableShortcutsRef.current.ids
  .map((id) => rawById.get(id))
  .filter((s): s is Song => Boolean(s));
const newExtras = rawShortcutSongs.filter(
  (s) => !stableShortcutsRef.current.ids.includes(s.videoId)
);
const shortcutSongs = [...orderedFromExisting, ...newExtras].slice(0, 8);
if (shortcutSongs.length > 0 && stableShortcutsRef.current.ids.length < 8) {
  stableShortcutsRef.current.ids = shortcutSongs.map((s) => s.videoId);
}

// Build four "Made for you" mixes from existing feed data without extra API calls.
const mixPool = filterCleanSongs(sections.flatMap((section) => section.items || []))
.filter((song, index, list) => list.findIndex((entry) => entry.videoId === song.videoId) === index);
const mixAccents = ['#1ed760', '#7c5cff', '#ff7a45', '#3d9bff'];
const madeForYouMixes = [0, 1, 2, 3].map((slot) => {
const items = mixPool.filter((_, index) => index % 4 === slot).slice(0, 4);
return {
title: ['Daily Mix 1', 'Daily Mix 2', 'Fresh Finds', 'Heavy Rotation'][slot],
subtitle: ['Made for you', 'Your favourites, together', 'New sounds picked for you', 'The tracks you keep coming back to'][slot],
color: mixAccents[slot],
items
};
}).filter((mix) => mix.items.length > 0);

  const moods = [
    { label: 'All', icon: Sparkles },
    { label: 'Popular & Charts', icon: Flame },
    { label: 'Languages', icon: Music2 },
    { label: 'Moods & Vibes', icon: Heart },
    { label: 'Genres', icon: Radio },
    { label: 'Podcasts', icon: Headphones }
  ];

  // Fetch search recommendations strictly linked to the active Google account's searches
  const loadRecentSearchShelf = async () => {
    try {
      const history = userData.searchHistory || [];
      if (history.length === 0) {
        setRecentSearchSongs(null);
        return;
      }
      const latest = history[0];
      if (recentSearchSongs && recentSearchSongs.query.toLowerCase() === latest.toLowerCase()) {
        return;
      }
      const res = await fetch(apiUrl(`/api/search?q=${encodeURIComponent(latest)}`));
      const data = await res.json();
      if (data && data.songs && data.songs.length > 0) {
        const cleanResults = filterCleanSongs(data.songs);
        if (cleanResults.length > 0) {
          setRecentSearchSongs({
            query: latest,
            items: cleanResults.slice(0, 8)
          });
        }
      }
    } catch (e) {
      console.warn('Recent search shelf notice:', e);
    }
  };

  // Re-load search recommendations whenever the Google account search history updates
  useEffect(() => {
    loadRecentSearchShelf();
  }, [userData.searchHistory, user?.uid]);

  // When switching accounts, moods, or listening behavior updates, immediately render cached data if available (0ms instant switch)
  useEffect(() => {
    const key = getCacheKey(activeMood, tasteArtists);
    const cached = localStorage.getItem(key);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        const cleaned = cleanSections(parsed);
        if (cleaned && cleaned.length > 0) {
          setSections(cleaned);
          setLoading(false);
        } else {
          setSections([]);
          setLoading(true);
        }
      } catch {
        setSections([]);
        setLoading(true);
      }
    } else {
      setSections([]);
      setLoading(true);
    }
    fetchFeed();
  }, [user?.uid, activeMood, userData.preferences, userData.history?.length, userData.likedSongs?.length]);

  // Background prefetch for popular mood tabs after app load (bypassed if Data Saver is ON)
  useEffect(() => {
    if (isDataSaver()) return;
    const prefetchMoods = async () => {
      const popularMoods = ['Popular & Charts', 'Languages', 'Moods & Vibes', 'Genres', 'Podcasts'];
      for (const m of popularMoods) {
        const key = `ytify_feed_mood_${m}`;
        if (!localStorage.getItem(key)) {
          try {
            const res = await fetch(apiUrl(`/api/feed?mood=${encodeURIComponent(m)}`));
            if (res.ok) {
              const data = await res.json();
              if (data && data.sections && data.sections.length > 0) {
                const cleaned = cleanSections(data.sections);
                localStorage.setItem(key, JSON.stringify(cleaned));
              }
            }
          } catch {}
        }
      }
    };
    const timer = setTimeout(prefetchMoods, 2500);
    return () => clearTimeout(timer);
  }, []);

  const fetchFeed = async () => {
    const cacheKey = getCacheKey(activeMood, tasteArtists);
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        const cleaned = cleanSections(parsed);
        if (cleaned && cleaned.length > 0) {
          setSections(cleaned);
          setLoading(false);
        }
      } catch {}
    } else {
      setLoading(true);
    }

    try {
      const params = new URLSearchParams();
      if (activeMood !== 'All') {
        params.set('mood', activeMood);
      } else if (tasteArtists.length > 0) {
        params.set('artists', tasteArtists.join(','));
      }

      const res = await fetch(apiUrl(`/api/feed?${params.toString()}`));
      if (res.ok) {
        const data = await res.json();
        if (data && data.sections && data.sections.length > 0) {
          const cleaned = cleanSections(data.sections);
          setSections(cleaned);
          try {
            localStorage.setItem(cacheKey, JSON.stringify(cleaned));
          } catch {}
        }
      }
    } catch (err) {
      console.error('Failed to load feed:', err);
    } finally {
      setLoading(false);
    }
  };

  const getArtistName = (song: Song) => {
    if (typeof song.artist === 'string') return song.artist;
    if (song.artist && song.artist.name) return song.artist.name;
    if (song.artists && song.artists.length > 0) return song.artists.map((a) => a.name).join(', ');
    return 'Artist';
  };

  const getThumbnail = (song: Song) => getHighResThumbnail(song);

  // Desktop mouse drag-to-scroll support for all carousels
  useEffect(() => {
    const sliders = document.querySelectorAll<HTMLElement>('[data-carousel="true"]');
    const cleanups: Array<() => void> = [];

    sliders.forEach((slider) => {
      let isDown = false;
      let startX = 0;
      let scrollLeft = 0;
      let hasDragged = false;

      const handleMouseDown = (e: MouseEvent) => {
        if (e.button !== 0) return;
        isDown = true;
        startX = e.pageX - slider.offsetLeft;
        scrollLeft = slider.scrollLeft;
        hasDragged = false;
      };

      const handleMouseMove = (e: MouseEvent) => {
        if (!isDown) return;
        const x = e.pageX - slider.offsetLeft;
        const walk = (x - startX);
        if (Math.abs(walk) > 4) {
          hasDragged = true;
          slider.scrollLeft = scrollLeft - walk;
        }
      };

      const handleMouseUp = () => {
        if (!isDown) return;
        isDown = false;
        if (hasDragged) {
          const preventClick = (clickEvent: MouseEvent) => {
            clickEvent.preventDefault();
            clickEvent.stopPropagation();
          };
          slider.addEventListener('click', preventClick, { capture: true, once: true });
        }
      };

      const handleMouseLeave = () => {
        isDown = false;
      };

      slider.addEventListener('mousedown', handleMouseDown);
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      slider.addEventListener('mouseleave', handleMouseLeave);

      cleanups.push(() => {
        slider.removeEventListener('mousedown', handleMouseDown);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        slider.removeEventListener('mouseleave', handleMouseLeave);
      });
    });

    return () => {
      cleanups.forEach((c) => c());
    };
  }, [userData.history, userData.likedSongs, recentSearchSongs, sections, activeMood]);

  return (
    <div className="sp-home pb-48 px-2 sm:px-4 pt-3 w-full max-w-7xl mx-auto relative">
{/* Spotify-inspired greeting */}
{activeMood !== 'All' && (
<div className="flex justify-between items-center px-1 pt-2 mb-5">
<span className="text-sm font-bold text-white/70">{activeMood}</span>
<button type="button" onClick={() => setActiveMood('All')} className="text-xs font-bold uppercase tracking-widest text-white/60 border border-white/20 rounded-full px-3 py-1.5">Back to All</button>
</div>
)}

{/* Jump back in — dense recent shortcut grid */}
{activeMood === 'All' && shortcutSongs.length > 0 && (
<section className="sp-jump">
<div className="sp-section-head">
<div>
<h2 className="sp-section-title">Jump back in</h2>
<p className="sp-section-sub">Pick up where you left off</p>
</div>
</div>
<div className="sp-jump-grid">
{shortcutSongs.map((song) => {
const isPlayingThis = currentSong?.videoId === song.videoId && isPlaying;
return (
<div key={`jump-${song.videoId}`} className="sp-jump-card" onClick={() => onPlaySong(song)}>
<div className="sp-jump-art">
<img src={getThumbnail(song)} alt={song.name} loading="lazy" />
{isPlayingThis && (
<div className="sp-jump-eq">
<span /><span /><span /><span />
</div>
)}
</div>
<div className="sp-jump-copy">
<p>{song.name}</p>
</div>
</div>
);
})}
</div>
</section>
)}

{/* Made for you — editorial mix cards built from the live feed */}
{activeMood === 'All' && madeForYouMixes.length > 0 && (
<section className="sp-mixes">
<div className="sp-section-head">
<div>
<h2 className="sp-section-title">Made for you</h2>
<p className="sp-section-sub">Fresh mixes based on your listening</p>
</div>
<span className="sp-section-link">Your mixes</span>
</div>
<div className="sp-mix-row" data-carousel="true" data-no-swipe="true">
{madeForYouMixes.map((mix, idx) => (
<article
key={mix.title}
className="sp-mix-card"
onClick={() => mix.items[0] && onPlaySong(mix.items[0])}
style={{ '--sp-mix': mix.color } as React.CSSProperties}
>
<div className="sp-mix-art">
{mix.items.slice(0, 4).map((song, artIdx) => (
<img key={`${song.videoId}-${artIdx}`} src={getThumbnail(song)} alt="" loading="lazy" />
))}
<div className="sp-mix-wash" />
<button
type="button"
className="sp-mix-play"
aria-label={`Play ${mix.title}`}
onClick={(event) => { event.stopPropagation(); mix.items[0] && onPlaySong(mix.items[0]); }}
>
<Play size={19} fill="currentColor" />
</button>
</div>
<div className="sp-mix-copy">
<h3>{mix.title}</h3>
<p>{mix.subtitle}</p>
</div>
<span className="sp-mix-index">0{idx + 1}</span>
</article>
))}
</div>
</section>
)}


{/* Browse all — colourful genre shortcuts */}
{activeMood === 'All' && (
<section className="sp-browse">
<div className="sp-section-head">
<div>
<h2 className="sp-section-title">Browse all</h2>
<p className="sp-section-sub">Find your next obsession</p>
</div>
<span className="sp-section-link">Explore</span>
</div>
<div className="sp-browse-grid">
{moods.filter((entry) => entry.label !== 'All').map((entry, idx) => {
const Icon = entry.icon;
const colors = ['#1f6b45', '#8c4b1f', '#4b2a7b', '#7b2430', '#175a66'];
return (
<button key={entry.label} type="button" className="sp-browse-card" style={{ background: colors[idx % colors.length] }} onClick={() => { setActiveMood(entry.label); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
<div>
<h3>{entry.label}</h3>
<p>Tap to explore</p>
</div>
<Icon size={42} strokeWidth={1.55} />
<ChevronRight size={16} className="sp-browse-arrow" />
</button>
);
})}
</div>
</section>
)}


 {/* 3. Feed Shelves (Quick Picks, Artist Highlights, Moods) */}
      {activeMood !== 'All' && (loading && sections.length === 0 ? (
        <div className="animate-in fade-in duration-300">
          <div className="flex items-center gap-2.5 px-1 mb-3">
            <div className="w-8 h-8 rounded-full border-2 border-black/10 dark:border-white/15 border-t-black dark:border-t-white animate-spin" />
            <p className="text-xs tracking-wider uppercase text-neutral-500 dark:text-white/50 font-semibold">Curating your mix...</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="liquid-glass-card rounded-xl p-2 flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl skeleton-shimmer flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-4/5 rounded-full skeleton-shimmer" />
                  <div className="h-2.5 w-1/2 rounded-full skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-7 animate-in fade-in duration-200 reveal-list">

          {/* 3. Personalized Quick Picks 2x2 Grid */}
          {sections.length > 0 && sections[0] && sections[0].items && sections[0].items.length > 0 && (
            <div data-reveal="up-sm">
              <div className="flex items-center justify-between mb-2.5 px-1">
                <div>
                  <span className="text-xs uppercase font-bold tracking-wider text-neutral-500 dark:text-white/50">
                    {user?.name ? user.name.toUpperCase() : 'FOR YOU'}
                  </span>
                  <h3 className="section-heading text-base font-black tracking-tight text-neutral-900 dark:text-white flex items-center gap-1.5">
                    {sections[0].title}
                  </h3>
                </div>
              </div>
              <div className="sp-quick-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-6 gap-3 sm:gap-4 stagger-reveal">
                {sections[0].items.slice(0, activeMood === 'All' ? 12 : 18).map((song) => {
                  const isPlayingThis = currentSong?.videoId === song.videoId;
                  return (
                    <div
                      key={song.videoId}
                      onClick={() => onPlaySong(song)}
                      className={`hover-sheen flex items-center gap-3 liquid-glass-card rounded-xl overflow-hidden cursor-pointer p-2 transition-all duration-300 hover:scale-[1.02] active:scale-95 group border border-black/5 dark:border-white/10 ${
                        isPlayingThis ? 'border-emerald-500/50 bg-emerald-500/10 shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <div className="relative w-12 h-12 sm:w-14 sm:h-14 aspect-square rounded-xl overflow-hidden flex-shrink-0 shadow-md border border-black/5 dark:border-white/10 bg-neutral-900 flex items-center justify-center">
                        <img
                          src={getThumbnail(song)}
                          alt={song.name}
                          className="w-full h-full object-cover object-center block"
                          loading="lazy"
                        />
                        <div className={`absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity duration-200 ${isPlayingThis ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                          <Play size={16} fill="white" className="text-white ml-0.5" />
                        </div>
                      </div>
                      <div className="overflow-hidden flex-1 pr-1">
                        <p className={`text-xs sm:text-sm font-bold truncate leading-tight ${isPlayingThis ? 'text-neutral-900 dark:text-white font-extrabold' : 'text-neutral-900 dark:text-white/90'}`}>
                          {song.name}
                        </p>
                        <p className="text-xs sm:text-sm text-neutral-500 dark:text-white/50 truncate mt-1 font-medium">
                          {getArtistName(song)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. All Curated & Personalized Shelves */}
          {sections.map((section, sIdx) => {
            if (sIdx === 0) return null;
            if (!section || !section.items || section.items.length === 0) return null;
            return (
              <div key={sIdx} data-reveal="up-sm">
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <h3 className="section-heading text-lg font-black tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
                    {section.title}
                  </h3>
                </div>

                {/* Responsive Horizontal Scroll Carousel with Rich Desktop Sizing */}
                <div 
                  data-carousel="true"
                  data-no-swipe="true"
                  className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar -mx-2 sm:-mx-4 px-2 sm:px-4 pb-3 pt-1 stagger-reveal"
                >
                  {section.items.map((song) => {
                    const isSelectedThis = currentSong?.videoId === song.videoId;
                    const isPlayingThis = isPlaying && isSelectedThis;
                    return (
                      <div
                        key={song.videoId}
                        onClick={() => onPlaySong(song)}
                        className="w-36 sm:w-44 md:w-48 lg:w-52 flex-shrink-0 cursor-pointer group select-none ios-touch hover:-translate-y-1.5"
                      >
                        <div className="hover-sheen relative aspect-square rounded-xl overflow-hidden bg-neutral-900 border border-black/5 dark:border-white/10 group-hover:border-black/20 dark:group-hover:border-white/25 shadow-md mb-2.5 transition-all duration-300 flex items-center justify-center">
                          <img
                            src={getThumbnail(song)}
                            alt={song.name}
                            loading="lazy"
                            draggable={false}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 pointer-events-none select-none"
                          />
                          <div className="absolute inset-0 z-20 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-60 group-hover:opacity-40 transition-opacity pointer-events-none" />

                          <div
                            className={`absolute bottom-3 right-3 transition-all duration-300 ${
                              isPlayingThis
                                ? 'opacity-100 scale-100'
                                : 'opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100'
                            }`}
                          >
                            <div className="w-10 h-10 rounded-full ios-btn-primary flex items-center justify-center shadow-lg border border-white/20 transition-transform">
                              {isPlayingThis ? (
                                <div className="flex items-end gap-[2.5px] h-5 sm:h-6">
                                  <div className="w-[2.5px] sm:w-[3px] bg-black rounded-full animate-eq-1" />
                                  <div className="w-[2.5px] sm:w-[3px] bg-black rounded-full animate-eq-2" />
                                  <div className="w-[2.5px] sm:w-[3px] bg-black rounded-full animate-eq-3" />
                                  <div className="w-[2.5px] sm:w-[3px] bg-black rounded-full animate-eq-4" />
                                </div>
                              ) : (
                                <Play size={17} fill="currentColor" className="ml-0.5 text-black" />
                              )}
                            </div>
                          </div>
                        </div>

                        <h4
                          className={`text-xs sm:text-sm font-semibold line-clamp-2 leading-tight transition-colors ${
                            isPlayingThis ? 'text-neutral-900 dark:text-white font-extrabold' : 'text-neutral-900 dark:text-white/85 group-hover:text-black dark:group-hover:text-white'
                          }`}
                        >
                          {song.name}
                        </h4>
                        <p className="text-xs sm:text-sm text-neutral-500 dark:text-white/50 truncate mt-1 font-medium">
                          {getArtistName(song)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};
