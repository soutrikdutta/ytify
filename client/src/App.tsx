import { useState, useEffect, useLayoutEffect, useRef, useCallback, memo, lazy, Suspense } from 'react';
import type { Song } from './types';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PWAProvider } from './context/PWAContext';
import { Home } from './components/Home';
import { Search } from './components/Search';
import { Player } from './components/Player';
import { BottomNav } from './components/BottomNav';
import { Library } from './components/Library';
import { TopBar } from './components/TopBar';
import { ProfileModal } from './components/ProfileModal';
import { DesktopTopBar } from './components/desktop/DesktopTopBar';
import { DesktopLibraryPanel, type DesktopCollectionSelection } from './components/desktop/DesktopLibraryPanel';
import { DesktopRightPanel, DesktopCenterLyrics } from './components/desktop/DesktopRightPanel';
import { DesktopPlayerBar } from './components/desktop/DesktopPlayerBar';

const Settings = lazy(() => import('./components/Settings').then(m => ({ default: m.Settings })));
const Premium = lazy(() => import('./components/Premium').then(m => ({ default: m.Premium })));
const AuthModal = lazy(() => import('./components/AuthModal').then(m => ({ default: m.AuthModal })));
const TasteOnboardingModal = lazy(() => import('./components/TasteOnboardingModal').then(m => ({ default: m.TasteOnboardingModal })));
const ListeningHistoryModal = lazy(() => import('./components/ListeningHistoryModal').then(m => ({ default: m.ListeningHistoryModal })));
const ListeningStatsModal = lazy(() => import('./components/ListeningStatsModal').then(m => ({ default: m.ListeningStatsModal })));
const LandingPage = lazy(() => import('./components/LandingPage').then(m => ({ default: m.LandingPage })));

const MemoHome = memo(Home);
const MemoSearch = memo(Search);
const MemoLibrary = memo(Library);
const MemoBottomNav = memo(BottomNav);
const MemoTopBar = memo(TopBar);
const MemoPlayer = memo(Player);
import { apiUrl, isAndroidApp, isDataSaver } from './api';
import { getMusicSource } from './utils/musicSource';
import { getOfflineTrackAudio } from './utils/offlineAudioCache';
import { filterCleanSongs, extractUserTasteArtists } from './utils/musicFilter';
import { useScrollReveal } from './hooks/useScrollReveal';
import { getPlaybackTime, setPlaybackTime, subscribePlaybackTime } from './utils/playbackTimeStore';

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
    YT?: any;
    __IS_OFFLINE__?: boolean;
  }
}

const OfflineScreen: React.FC<{ onGoToLibrary: () => void }> = ({ onGoToLibrary }) => (
  <div className="flex flex-col items-center justify-center min-h-[65vh] px-6 text-center select-none py-12 animate-in fade-in duration-300">
    <div className="w-44 h-44 mb-4 relative flex items-center justify-center">
      <img
        src="/offline-sticker.webp"
        alt="No Internet"
        className="w-full h-full object-contain filter drop-shadow-[0_12px_30px_rgba(0,0,0,0.6)] animate-bounce-subtle"
      />
    </div>
    <h2 className="text-2xl font-black text-white tracking-tight mb-2">
      No internet connection
    </h2>
    <p className="text-sm text-white/60 mb-6 max-w-xs leading-relaxed font-medium">
      Please try again later! You can still enjoy all your downloaded tracks and playlists in your library.
    </p>
    <button
      type="button"
      onClick={onGoToLibrary}
      className="py-3.5 px-7 rounded-2xl bg-white text-black font-extrabold text-sm hover:bg-neutral-200 active:scale-95 transition-all shadow-[0_8px_25px_rgba(255,255,255,0.25)] cursor-pointer"
    >
      Listen to Downloaded Music
    </button>
  </div>
);

function MainApp() {
  const { user, userData, loading, addToHistory, toggleLike, continueAsGuest } = useAuth();

  // ?landing=1 previews the marketing landing page even while signed in
  const forceLanding = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('landing');

  // Reveal sections/cards as they enter the viewport
  useScrollReveal();

  // Auto-enter dashboard view on localhost or when ?preview=1 or ?dashboard=1 is present
  useEffect(() => {
    if (typeof window !== 'undefined' && !user && !loading) {
      const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const searchParams = new URLSearchParams(window.location.search);
      const hasPreviewParam = searchParams.has('preview') || searchParams.has('dashboard');
      if (!forceLanding && (isLocalhost || hasPreviewParam)) {
        continueAsGuest();
      }
    }
  }, [user, loading, continueAsGuest]);
  useEffect(() => {
    if (!isAndroidApp()) return;

    // Check for App Updates: only trigger native notification for explicitly outdated versions
    try {
      const currentVersion = 'v3.4.3';
      const installed = localStorage.getItem('ytify_installed_version') || 'v3.4.3';
      const isOutdated = installed !== 'v3.4.3' && installed !== '3.4.3';
      if (isOutdated && (window as any).AndroidBridge && typeof (window as any).AndroidBridge.triggerUpdateNotification === 'function') {
        setTimeout(() => {
          try {
            (window as any).AndroidBridge.triggerUpdateNotification(
              currentVersion,
              'https://soutrik-ytify.vercel.app/ytify-v3.4.3.apk'
            );
          } catch (err) {}
        }, 3500);
      }
    } catch {}
  }, []);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showTasteModal, setShowTasteModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);

  // Desktop 3-pane shell detection (True only on desktop/laptop browsers >= 768px; never on mobile phones or Android APK)
  const computeIsDesktopShell = () => {
    if (typeof window === 'undefined') return false;
    if (isAndroidApp()) return false;
    if (/Android|iPhone|iPod|Mobile/i.test(navigator.userAgent)) return false;
    if (document.documentElement.classList.contains('mobile-in-desktop-mode')) return false;
    return window.innerWidth >= 768;
  };
  const [isDesktopShell, setIsDesktopShell] = useState<boolean>(computeIsDesktopShell);
  const [isDesktopLibCollapsed, setIsDesktopLibCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ytify_desktop_lib_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [showDesktopRightPanel, setShowDesktopRightPanel] = useState<boolean>(true);
  const [showDesktopCenterLyrics, setShowDesktopCenterLyrics] = useState<boolean>(false);
  const [desktopSearchQuery, setDesktopSearchQuery] = useState<string>('');
  const [desktopCollection, setDesktopCollection] = useState<DesktopCollectionSelection | null>(null);
  const desktopCenterScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const syncLayout = () => setIsDesktopShell(computeIsDesktopShell());
    window.addEventListener('resize', syncLayout);
    return () => window.removeEventListener('resize', syncLayout);
  }, []);

  // Reset desktop search input & active collection when switching accounts
  useEffect(() => {
    setDesktopSearchQuery('');
    setDesktopCollection(null);
    setShowDesktopCenterLyrics(false);
  }, [user?.uid, user?.email]);

  useEffect(() => {
    const handleOpenHistory = () => setShowHistoryModal(true);
    const handleOpenStats = () => setShowStatsModal(true);
    window.addEventListener('ytify_open_history', handleOpenHistory);
    window.addEventListener('ytify_open_stats', handleOpenStats);
    return () => {
      window.removeEventListener('ytify_open_history', handleOpenHistory);
      window.removeEventListener('ytify_open_stats', handleOpenStats);
    };
  }, []);
  const [currentTab, setCurrentTab] = useState('home');
  const [transitionDirection, setTransitionDirection] = useState<'forward' | 'backward'>('forward');
  const [isBuffering, setIsBuffering] = useState(false);
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine);
  const offlineAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Visible tabs for gesture swipe navigation (Settings is accessed exclusively via Profile menu)
  const navSwipeTabs = ['home', 'search', 'library', 'premium'];
  const tabOrder = ['home', 'search', 'library', 'premium', 'settings'];
  const handleTabChange = (newTab: string) => {
    try {
      window.dispatchEvent(new CustomEvent('ytify_close_overlays'));
    } catch {}
    if (newTab === currentTab) return;
    const prevIdx = tabOrder.indexOf(currentTab);
    const newIdx = tabOrder.indexOf(newTab);
    setTransitionDirection(newIdx >= prevIdx ? 'forward' : 'backward');
    setCurrentTab(newTab);
    // Start every newly opened tab at its natural top edge.
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    } catch {}
    try {
      window.history.pushState({ tab: newTab }, '');
    } catch {}
  };

  // Page-change animation: always restarts, even though every pane stays mounted.
  const firstTabRender = useRef(true);
  useLayoutEffect(() => {
    if (firstTabRender.current) {
      firstTabRender.current = false;
      return;
    }
    const pane = document.querySelector(`[data-tab-pane="${currentTab}"]`) as HTMLElement | null;
    if (!pane) return;
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {}
    const forward = transitionDirection === 'forward';
    const coarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    const blur = coarse ? 0 : 10;
    const shift = coarse ? 22 : 34;
    pane.getAnimations().forEach((a) => a.cancel());

    // Reduced motion still gets a quiet cross-fade, just no travel or blur.
    if (reduce) {
      const fade = pane.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { duration: 200, easing: 'ease-out', fill: 'backwards' }
      );
      return () => fade.cancel();
    }

    const anim = pane.animate(
      [
        {
          opacity: 0,
          filter: coarse ? 'none' : `blur(${blur}px)`,
          transform: `translate3d(${forward ? shift : -shift}px, ${coarse ? 8 : 14}px, 0) scale(0.986)`,
        },
        {
          opacity: 1,
          filter: coarse ? 'none' : 'blur(0px)',
          transform: 'translate3d(0, 0, 0) scale(1)',
        },
      ],
      { duration: coarse ? 460 : 540, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'backwards' }
    );

    // A short cascade on the top-level blocks so switching tabs feels layered
    // rather than one flat cross-fade. Compositor-only, capped for cheapness.
    const childAnims: Animation[] = [];
    const lowEnd = document.documentElement.getAttribute('data-perf') === 'low';
    if (!lowEnd) {
      const stage =
        pane.children.length === 1 && pane.firstElementChild instanceof HTMLElement
          ? pane.firstElementChild
          : pane;
      const blocks = Array.from(stage.children).slice(0, 7) as HTMLElement[];
      blocks.forEach((block, index) => {
        if (!(block instanceof HTMLElement)) return;
        if (block.getBoundingClientRect().height < 8) return;
        const childAnim = block.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 10px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: 340,
            delay: 40 + index * 34,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards',
          }
        );
        childAnims.push(childAnim);
      });
    }

    return () => {
      anim.cancel();
      childAnims.forEach((a) => a.cancel());
    };
  }, [currentTab, transitionDirection]);

  const handleOpenAuth = () => {
    setShowAuthModal(true);
    try {
      window.history.pushState({ modal: 'auth' }, '');
    } catch {}
  };

  const handleOpenTaste = () => {
    setShowTasteModal(true);
    try {
      window.history.pushState({ modal: 'taste' }, '');
    } catch {}
  };

  const handleOpenProfile = () => {
    setShowProfileModal(true);
    try {
      window.history.pushState({ modal: 'profile' }, '');
    } catch {}
  };

  // Hardware Back Button & Mobile Popstate Navigation Handler
  useEffect(() => {
    try {
      if (!window.history.state) {
        window.history.replaceState({ tab: 'home' }, '');
      }
    } catch {}

    const handlePopState = (e: PopStateEvent) => {
      // 1. Close any open dialogs/modals
      if (showProfileModal) {
        setShowProfileModal(false);
        return;
      }
      if (showStatsModal) {
        setShowStatsModal(false);
        return;
      }
      if (showHistoryModal) {
        setShowHistoryModal(false);
        return;
      }
      if (showTasteModal) {
        setShowTasteModal(false);
        return;
      }
      if (showAuthModal) {
        setShowAuthModal(false);
        return;
      }

      // 2. Close full-screen music player if expanded
      window.dispatchEvent(new CustomEvent('ytify_close_expanded_player'));

      // 3. Tab back-navigation
      const targetTab = e.state?.tab;
      if (targetTab && tabOrder.includes(targetTab)) {
        const prevIdx = tabOrder.indexOf(currentTab);
        const newIdx = tabOrder.indexOf(targetTab);
        setTransitionDirection(newIdx >= prevIdx ? 'forward' : 'backward');
        setCurrentTab(targetTab);
      } else if (currentTab !== 'home') {
        setTransitionDirection('backward');
        setCurrentTab('home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [showProfileModal, showHistoryModal, showStatsModal, showTasteModal, showAuthModal, currentTab]);

  // Horizontal Empty Space Slide / Swipe Gesture for Tab Navigation
  // Only navigates when swiping on blank background empty space, NEVER on content sections/carousels/cards
  useEffect(() => {
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let isTrackingGesture = false;

    const isInteractiveOrScrollable = (el: HTMLElement | null): boolean => {
      let curr: HTMLElement | null = el;
      while (curr && curr !== document.body && curr !== document.documentElement) {
        // Any explicitly non-swipeable element or carousel
        if (
          curr.getAttribute('data-no-swipe') === 'true' ||
          curr.getAttribute('data-carousel') === 'true' ||
          curr.getAttribute('role') === 'slider' ||
          curr.getAttribute('role') === 'dialog'
        ) {
          return true;
        }

        // Any form controls, media, or clickable interactive elements
        const tag = curr.tagName.toLowerCase();
        if (['input', 'textarea', 'button', 'a', 'select', 'audio', 'video', 'img', 'svg'].includes(tag)) {
          return true;
        }

        // Any element with cursor pointer, group (song cards, action cards, chips)
        if (
          curr.classList.contains('cursor-pointer') ||
          curr.classList.contains('group') ||
          curr.classList.contains('liquid-glass-card') ||
          curr.classList.contains('stagger-reveal') ||
          curr.classList.contains('anim-rise') ||
          curr.hasAttribute('onclick') ||
          curr.getAttribute('role') === 'button'
        ) {
          return true;
        }

        // Any modal, sheet, topbar, bottom nav, or player
        if (
          curr.classList.contains('dock-shell') ||
          curr.classList.contains('mini-player') ||
          curr.classList.contains('app-glass-bar') ||
          curr.classList.contains('modal-full-screen-sheet') ||
          curr.closest('[role="dialog"]') ||
          curr.closest('.fixed.inset-0')
        ) {
          return true;
        }

        // Any horizontally or vertically scrollable element
        if (
          curr.classList.contains('overflow-x-auto') ||
          curr.classList.contains('overflow-y-auto') ||
          curr.classList.contains('overflow-auto') ||
          curr.classList.contains('no-scrollbar')
        ) {
          return true;
        }

        const style = window.getComputedStyle(curr);
        const ox = style.overflowX;
        const oy = style.overflowY;
        if (ox === 'auto' || ox === 'scroll' || oy === 'auto' || oy === 'scroll') {
          return true;
        }

        curr = curr.parentElement;
      }
      return false;
    };

    const handleScroll = () => {
      // Any scroll action in any element immediately cancels tab-switch gesture
      isTrackingGesture = false;
      isMouseDown = false;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement;
      if (isInteractiveOrScrollable(target)) {
        isTrackingGesture = false;
        return;
      }
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
      isTrackingGesture = true;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isTrackingGesture || e.touches.length !== 1) return;
      const curY = e.touches[0].clientY;
      const curX = e.touches[0].clientX;
      const deltaX = curX - touchStartX;
      const deltaY = curY - touchStartY;
      // If predominantly vertical movement, cancel tab swipe
      if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) > 10) {
        isTrackingGesture = false;
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!isTrackingGesture || e.changedTouches.length !== 1) {
        isTrackingGesture = false;
        return;
      }
      isTrackingGesture = false;

      const deltaX = e.changedTouches[0].clientX - touchStartX;
      const deltaY = e.changedTouches[0].clientY - touchStartY;
      const deltaTime = Date.now() - touchStartTime;

      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      // Must be predominantly horizontal gesture on empty space (> 60px) and fast (< 600ms)
      if (absX > 60 && absY < absX * 0.6 && deltaTime < 600) {
        const currentIdx = navSwipeTabs.indexOf(currentTab);
        if (currentIdx === -1) return;

        // User direction: swipe towards left = NEXT, swipe towards right = PREVIOUS
        if (deltaX < 0) {
          // Swipe towards left -> next tab (e.g. Home -> Search -> Library -> Premium; stops at Premium)
          if (currentIdx < navSwipeTabs.length - 1) {
            handleTabChange(navSwipeTabs[currentIdx + 1]);
          }
        } else if (deltaX > 0) {
          // Swipe towards right -> previous tab (e.g. Search -> Home)
          if (currentIdx > 0) {
            handleTabChange(navSwipeTabs[currentIdx - 1]);
          }
        }
      }
    };

    // Also support mouse drag on empty space for desktop
    let mouseStartX = 0;
    let mouseStartY = 0;
    let isMouseDown = false;

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      if (isInteractiveOrScrollable(target)) {
        isMouseDown = false;
        return;
      }
      mouseStartX = e.clientX;
      mouseStartY = e.clientY;
      isMouseDown = true;
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (!isMouseDown) return;
      isMouseDown = false;

      const deltaX = e.clientX - mouseStartX;
      const deltaY = e.clientY - mouseStartY;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      if (absX > 75 && absY < absX * 0.5) {
        const currentIdx = navSwipeTabs.indexOf(currentTab);
        if (currentIdx === -1) return;

        if (deltaX < 0) {
          // Drag towards left -> next tab
          if (currentIdx < navSwipeTabs.length - 1) {
            handleTabChange(navSwipeTabs[currentIdx + 1]);
          }
        } else if (deltaX > 0) {
          // Drag towards right -> previous tab
          if (currentIdx > 0) {
            handleTabChange(navSwipeTabs[currentIdx - 1]);
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('mousedown', handleMouseDown, { passive: true });
    window.addEventListener('mouseup', handleMouseUp, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [currentTab]);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    // Detect mobile virtual keyboard via visualViewport + focusin/focusout listeners
    let inputFocused = false;

    const checkKeyboardState = () => {
      let isKeyboard = false;
      if (window.visualViewport) {
        // Any noticeable viewport shrink indicates keyboard is up
        isKeyboard = window.visualViewport.height < window.innerHeight - 100 || window.visualViewport.height < window.innerHeight * 0.85;
      }
      setIsKeyboardOpen(isKeyboard || inputFocused);
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        inputFocused = true;
        setIsKeyboardOpen(true);
      }
    };

    const handleFocusOut = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        inputFocused = false;
        // Delay check slightly to let visualViewport animate back
        setTimeout(checkKeyboardState, 150);
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', checkKeyboardState);
      window.visualViewport.addEventListener('scroll', checkKeyboardState);
    }
    window.addEventListener('focusin', handleFocusIn);
    window.addEventListener('focusout', handleFocusOut);

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', checkKeyboardState);
        window.visualViewport.removeEventListener('scroll', checkKeyboardState);
      }
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const durationRef = useRef(0);
  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);
  const [volume, setVolume] = useState(100);
  const getPreferredYtQuality = () => {
    if (isDataSaver()) return 'small';
    return getMusicSource() === 'ytmusic' ? 'hd1080' : 'hd720';
  };
  const enforceHighAudioQuality = (player: any) => {
    if (!player || isDataSaver()) return;
    const q = getPreferredYtQuality();
    try {
      player.setPlaybackQualityRange?.(q, 'hd1080');
    } catch {}
    try {
      player.setPlaybackQuality?.(q);
    } catch {}
  };
  const [queue, setQueue] = useState<Song[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const queueRef = useRef<Song[]>([]);
  const queueIndexRef = useRef<number>(-1);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    queueIndexRef.current = queueIndex;
  }, [queueIndex]);

  const handleNextRef = useRef<() => void>(() => {});
  const handlePlayPauseRef = useRef<() => void>(() => {});
  const handlePlayRef = useRef<() => void>(() => {});
  const handlePauseRef = useRef<() => void>(() => {});
  const handlePrevRef = useRef<() => void>(() => {});
  const handleSeekRef = useRef<(time: number) => void>(() => {});

  useEffect(() => {
    handleNextRef.current = handleNext;
    handlePlayPauseRef.current = handlePlayPause;
    handlePlayRef.current = handlePlay;
    handlePauseRef.current = handlePause;
    handlePrevRef.current = handlePrev;
    handleSeekRef.current = handleSeek;
  });
  const [autoExpandPlayer, setAutoExpandPlayer] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const originalQueueRef = useRef<Song[]>([]);
  const isFetchingRelatedRef = useRef<boolean>(false);
  const lastFetchedRelatedForRef = useRef<string>('');

  // YouTube Iframe Player Engine (Official, 100% reliable Google engine)
  const ytPlayerRef = useRef<any>(null);
  const isPlayerReadyRef = useRef<boolean>(false);
  const pendingSongRef = useRef<Song | null>(null);
  const currentSongRef = useRef<Song | null>(null);

  // User explicit pause tracker for resilient lock-screen and background continuation
  const userExplicitlyPausedRef = useRef<boolean>(false);

  // Dedicated account-switch & signout reset: stops audio immediately and clears player state
  const prevUserUidRef = useRef<string | undefined>(user?.uid);
  useEffect(() => {
    const handleResetAudio = () => {
      try {
        if (ytPlayerRef.current?.stopVideo) {
          ytPlayerRef.current.stopVideo();
        }
      } catch {}
      setIsPlaying(false);
      setCurrentSong(null);
      currentSongRef.current = null;
      setPlaybackTime(0);
      setQueue([]);
      setQueueIndex(-1);
    };

    window.addEventListener('ytify_signout', handleResetAudio);

    if (prevUserUidRef.current !== undefined && prevUserUidRef.current !== user?.uid) {
      handleResetAudio();
    }
    prevUserUidRef.current = user?.uid;

    return () => {
      window.removeEventListener('ytify_signout', handleResetAudio);
    };
  }, [user?.uid]);

  // Dolby Atmos Live State
  const [dolbyEnabled, setDolbyEnabled] = useState(() => {
    const s = localStorage.getItem('ytify_dolby_enabled');
    return s !== null ? s === 'true' : true;
  });
  const [dolbyProfile, setDolbyProfile] = useState(() => {
    return localStorage.getItem('ytify_dolby_profile') || 'music';
  });

  // Listen to Dolby Atmos changes from Settings
  useEffect(() => {
    const handleDolbyUpdate = () => {
      const s = localStorage.getItem('ytify_dolby_enabled');
      setDolbyEnabled(s !== null ? s === 'true' : true);
      setDolbyProfile(localStorage.getItem('ytify_dolby_profile') || 'music');
    };
    window.addEventListener('ytify_dolby_updated', handleDolbyUpdate);
  return () => window.removeEventListener('ytify_dolby_updated', handleDolbyUpdate);
  }, []);

  // Shared Link Receiver: /?v=<videoId>&play=1 -> loads, plays & opens full screen player
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sharedVid = params.get('v');
      const shouldPlay = params.get('play');
      if (sharedVid && sharedVid.length === 11) {
        fetch(apiUrl(`/api/search?q=${encodeURIComponent(sharedVid)}`))
          .then(r => r.json())
          .then(data => {
            const track = data.songs?.[0] || {
              type: 'SONG',
              videoId: sharedVid,
              name: 'Shared Track',
              artist: { name: 'ytify' },
              thumbnails: [{ url: `https://i.ytimg.com/vi/${sharedVid}/hqdefault.jpg` }]
            };
            handlePlaySong(track);
            if (shouldPlay === '1') {
              setAutoExpandPlayer(true);
            }
          })
          .catch(() => {
            const fallbackSong: Song = {
              videoId: sharedVid,
              name: 'Shared Track',
              artist: { name: 'ytify' },
              thumbnails: [{ url: `https://i.ytimg.com/vi/${sharedVid}/hqdefault.jpg` }]
            };
            handlePlaySong(fallbackSong);
            if (shouldPlay === '1') {
              setAutoExpandPlayer(true);
            }
          });
      }
    } catch (e) {
      console.warn('Shared link error:', e);
    }
  }, []);

  // Professional Queue Shuffle Toggle (Fisher-Yates with Original Queue Snapshot & Restoration)
  const handleToggleShuffle = () => {
    const nextState = !isShuffle;
    setIsShuffle(nextState);

    if (nextState) {
      if (queue.length > 1) {
        originalQueueRef.current = [...queue];
        const current = currentSong || queue[queueIndex] || queue[0];
        const others = queue.filter(s => s.videoId !== current?.videoId);
        for (let i = others.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [others[i], others[j]] = [others[j], others[i]];
        }
        setQueue([current, ...others]);
        setQueueIndex(0);
      }
    } else {
      if (originalQueueRef.current.length > 0) {
        const restored = [...originalQueueRef.current];
        const current = currentSong || queue[queueIndex];
        const newIdx = current ? restored.findIndex(s => s.videoId === current.videoId) : 0;
        setQueue(restored);
        setQueueIndex(newIdx >= 0 ? newIdx : 0);
        originalQueueRef.current = [];
      }
    }
  };

  const isBackgroundPlayBlocked = () => {
    // Background playback enabled with seamless notification panel control
    return false;
  };

  const getCleanSongTitle = (title: string): string => {
    return (title || '')
      .toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, '')
      .replace(/ft\..*|feat\..*|ft\b.*|feat\b.*/g, '')
      .replace(/official|music|video|audio|lyrics|slowed|reverb|remix|acoustic|live|extended|version|edit/g, '')
      .replace(/[^a-z0-9]/g, '')
      .trim();
  };

  const getArtistName = (song: Song | null): string => {
    if (!song) return '';
    if (typeof song.artist === 'string') return song.artist;
    if (song.artist && song.artist.name) return song.artist.name;
    if (song.artists && song.artists.length > 0) return song.artists[0].name;
    return '';
  };

  // Adaptive Auto-Play & Next Song Recommendation Engine:
  // Fuses related YouTube tracks with the user's personal taste and strictly filters out long video mixes, full albums, podcasts, and talk shows.
  const fetchRelatedSongs = async (videoId: string, playNextImmediately: boolean = false) => {
    if (!videoId || isFetchingRelatedRef.current) return;
    if (lastFetchedRelatedForRef.current === videoId && !playNextImmediately) return;

    isFetchingRelatedRef.current = true;
    lastFetchedRelatedForRef.current = videoId;
    try {
      const currentTrack = currentSongRef.current;
      const currentArtist = getArtistName(currentTrack);
      const currClean = currentTrack ? getCleanSongTitle(currentTrack.name) : '';

      // 1. Extract adaptive user taste (from liked songs, listening history, and selected preferences)
      const tasteArtists = extractUserTasteArtists(
        userData.history || [],
        userData.likedSongs || [],
        userData.preferences?.artists || []
      );

      // Select a complementary favorite artist from user's taste profile
      const otherTasteArtists = tasteArtists.filter(
        a => a.toLowerCase() !== currentArtist.toLowerCase()
      );
      const tasteArtistToQuery = otherTasteArtists.length > 0
        ? otherTasteArtists[Math.floor(Math.random() * otherTasteArtists.length)]
        : null;

      // 2. Fetch candidates from multiple sources in parallel:
      // - Source A: Direct related tracks for videoId
      // - Source B: Artist tracks for continuous musical flow
      // - Source C: User taste track query for personalized discovery
      const fetchPromises: Promise<any>[] = [
        fetch(apiUrl(`/api/related?videoId=${encodeURIComponent(videoId)}`))
          .then(r => r.ok ? r.json() : { songs: [] })
          .catch(() => ({ songs: [] }))
      ];

      if (currentArtist && currentArtist.length > 1 && currentArtist !== 'Artist') {
        fetchPromises.push(
          fetch(apiUrl(`/api/search?q=${encodeURIComponent(currentArtist + ' songs')}`))
            .then(r => r.ok ? r.json() : { songs: [] })
            .catch(() => ({ songs: [] }))
        );
      }

      if (tasteArtistToQuery) {
        fetchPromises.push(
          fetch(apiUrl(`/api/search?q=${encodeURIComponent(tasteArtistToQuery + ' songs')}`))
            .then(r => r.ok ? r.json() : { songs: [] })
            .catch(() => ({ songs: [] }))
        );
      }

      const results = await Promise.all(fetchPromises);
      const relatedRaw: Song[] = results[0]?.songs || [];
      const artistRaw: Song[] = results[1]?.songs || [];
      const tasteRaw: Song[] = results[2]?.songs || [];

      // 3. Strict Music Purity Filter: Discard long video mixes (>9m), jukeboxes, albums, podcasts, news
      const cleanRelated = filterCleanSongs(relatedRaw);
      const cleanArtist = filterCleanSongs(artistRaw);
      const cleanTaste = filterCleanSongs(tasteRaw);

      // 4. Interleave candidates: prioritize YTM Radio similar songs (cleanRelated) & taste discovery over same-artist repeats
      const combinedCandidates: Song[] = [];
      const maxCandidateLen = Math.max(cleanRelated.length, cleanArtist.length, cleanTaste.length);
      for (let i = 0; i < maxCandidateLen; i++) {
        if (i < cleanRelated.length) combinedCandidates.push(cleanRelated[i]);
        if (i < cleanTaste.length && i % 2 === 0) combinedCandidates.push(cleanTaste[i]);
        if (i < cleanArtist.length && i % 3 === 1) combinedCandidates.push(cleanArtist[i]);
      }

      // 5. Deduplicate and ensure no repeats
      let nextToPlay: Song | null = null;
      setQueue(prevQueue => {
        const existingIds = new Set(prevQueue.map(s => s.videoId));
        const recentHistoryIds = new Set((userData.history || []).slice(0, 30).map(s => s.videoId));

        let newTracks = combinedCandidates.filter(s => {
          if (!s.videoId || s.videoId.length !== 11 || existingIds.has(s.videoId)) return false;
          // Avoid re-playing any of the last 30 history items if we have other choices
          if (recentHistoryIds.has(s.videoId) && combinedCandidates.length > 5) return false;
          // Avoid duplicate versions (slowed, reverb, covers) of the current song
          if (currClean && currClean.length >= 3) {
            const sClean = getCleanSongTitle(s.name);
            if (sClean === currClean || (sClean.includes(currClean) && sClean.length <= currClean.length + 4)) {
              return false;
            }
          }
          return true;
        });

        // Fallback: If strict deduplication left nothing, take any clean single song not currently in queue
        if (newTracks.length === 0) {
          newTracks = combinedCandidates.filter(s => s.videoId && s.videoId.length === 11 && !existingIds.has(s.videoId));
        }

        if (newTracks.length === 0) return prevQueue;

        let tracksToAdd = newTracks.slice(0, 15);
        if (isShuffle) {
          tracksToAdd = [...tracksToAdd].sort(() => Math.random() - 0.5);
        }
        if (playNextImmediately && tracksToAdd.length > 0) {
          nextToPlay = tracksToAdd[0];
        }
        if (originalQueueRef.current.length > 0) {
          originalQueueRef.current = [...originalQueueRef.current, ...tracksToAdd];
        }
        return [...prevQueue, ...tracksToAdd];
      });

      if (playNextImmediately && nextToPlay) {
        if (!userExplicitlyPausedRef.current) {
          handlePlaySong(nextToPlay);
        }
      }
    } catch (e) {
      console.warn('Adaptive auto-play recommendation error:', e);
    } finally {
      isFetchingRelatedRef.current = false;
    }
  };

  // Initialize YouTube Iframe Engine (Enhanced for 100% Instant Desktop & Mobile Web Playback)
  const initPlayer = () => {
    const el = document.getElementById('yt-audio-player');
    if (!el || ytPlayerRef.current) return;

    if (!window.YT) {
      // Register before the async script arrives so the callback can create
      // the player even if the request finishes after the first tap.
      window.onYouTubeIframeAPIReady = initPlayer;
      if (!document.getElementById('yt-iframe-api-tag')) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api-tag';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
      return;
    }

    if (window.YT && window.YT.Player && !ytPlayerRef.current) {
      try {
        ytPlayerRef.current = new window.YT.Player('yt-audio-player', {
          height: '720',
          width: '1280',
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            vq: 'hd1080',
            enablejsapi: 1,
            origin: window.location.origin,
            widget_referrer: window.location.href
          },
          events: {
            onReady: () => {
              isPlayerReadyRef.current = true;
              try {
                const iframe = document.querySelector('#yt-audio-player') as HTMLIFrameElement;
                if (iframe) {
                  iframe.setAttribute('allow', 'autoplay; encrypted-media; gyroscope; picture-in-picture');
                }
                ytPlayerRef.current.unMute?.();
                ytPlayerRef.current.setVolume?.(volume || 100);
              } catch {}
              if (pendingSongRef.current) {
                const s = pendingSongRef.current;
                pendingSongRef.current = null;
                try {
                  ytPlayerRef.current.unMute?.();
                  ytPlayerRef.current.setVolume?.(volume || 100);
                  ytPlayerRef.current.loadVideoById({
                    videoId: s.videoId,
                    startSeconds: 0,
                    suggestedQuality: getPreferredYtQuality()
                  });
                  enforceHighAudioQuality(ytPlayerRef.current);
                  ytPlayerRef.current.unMute?.();
                  ytPlayerRef.current.playVideo?.();
                  setIsPlaying(true);
                } catch (e) {
                  console.error('onReady play error:', e);
                }
              }
            },
            onStateChange: (event: any) => {
              // States: -1 (unstarted), 1 (playing), 2 (paused), 3 (buffering), 5 (cued)
              if (event.data === 1 || event.data === 3 || event.data === 5 || event.data === -1) {
                try {
                  enforceHighAudioQuality(ytPlayerRef.current);
                  ytPlayerRef.current?.unMute?.();
                  ytPlayerRef.current?.setVolume?.(volume || 100);
                  if (ytPlayerRef.current?.isMuted && ytPlayerRef.current.isMuted()) {
                    ytPlayerRef.current.unMute();
                  }
                } catch (e) {}
              }
              if (event.data === 1) {
                // YT.PlayerState.PLAYING
                if (isBackgroundPlayBlocked()) {
                  // Non-premium user in background: Force pause immediately!
                  try {
                    ytPlayerRef.current?.pauseVideo?.();
                  } catch {}
                  setIsPlaying(false);
                  if ('mediaSession' in navigator) {
                    try {
                      navigator.mediaSession.playbackState = 'paused';
                    } catch {}
                  }
                  return;
                }
                setIsBuffering(false);
                setIsPlaying(true);
                userExplicitlyPausedRef.current = false;
                try {
                  ytPlayerRef.current?.unMute?.();
                  ytPlayerRef.current?.setVolume?.(volume || 100);
                } catch {}
                if (ytPlayerRef.current?.getDuration) {
                  setDuration(ytPlayerRef.current.getDuration() || 0);
                }
                if ('mediaSession' in navigator) {
                  navigator.mediaSession.playbackState = 'playing';
                }
              } else if (event.data === 2) {
                // YT.PlayerState.PAUSED
                setIsBuffering(false);
                userExplicitlyPausedRef.current = true;
                setIsPlaying(false);
                if ('mediaSession' in navigator) {
                  navigator.mediaSession.playbackState = 'paused';
                }
              } else if (event.data === 3) {
                // YT.PlayerState.BUFFERING
                setIsBuffering(true);
              } else if (event.data === 0) {
                // YT.PlayerState.ENDED
                setIsBuffering(false);
                // Do not auto-advance if user explicitly paused or stopped
                if (!userExplicitlyPausedRef.current) {
                  handleNextRef.current();
                } else {
                  setIsPlaying(false);
                }
              }
            },
            onError: async (event: any) => {
              console.warn('YouTube Player error code:', event.data);
              // Errors 150 / 101 (embed restricted on 3rd party domain), 100 (private/removed), 2 (invalid id)
              if (event.data === 150 || event.data === 101 || event.data === 100 || event.data === 2) {
                const s = currentSongRef.current;
                if (s && !(s as any)._triedAlt) {
                  (s as any)._triedAlt = true;
                  try {
                    const artist = typeof s.artist === 'string' ? s.artist : s.artist?.name || '';
                    const searchSuffix = getMusicSource() === 'ytmusic' ? 'official audio' : 'audio';
                    const altRes = await fetch(apiUrl(`/api/search?q=${encodeURIComponent(`${s.name} ${artist} ${searchSuffix}`)}`));
                    const altData = await altRes.json();
                    const alt = altData.songs?.find((item: Song) => item.videoId && item.videoId !== s.videoId && item.videoId.length === 11);
                    if (alt && alt.videoId) {
                      console.log('Switching to non-restricted audio version:', alt.videoId);
                      if (ytPlayerRef.current?.loadVideoById) {
                        ytPlayerRef.current.loadVideoById({
                          videoId: alt.videoId,
                          startSeconds: 0,
                          suggestedQuality: getPreferredYtQuality()
                        });
                        enforceHighAudioQuality(ytPlayerRef.current);
                        ytPlayerRef.current.unMute?.();
                        ytPlayerRef.current.playVideo?.();
                        setIsPlaying(true);
                        return;
                      }
                    }
                  } catch (e) {
                    console.warn('Alternative search error:', e);
                  }
                }
                handleNextRef.current();
              }
            }
          }
        });
      } catch (e) {
        console.warn('YT player init error:', e);
      }
    }
  };

  useEffect(() => {
    // Defer the heavy hidden YouTube iframe until the app has painted and the
    // entrance motion has settled. A first tap still initializes immediately
    // from handlePlaySong(), so playback is never gated on this timer.
    window.onYouTubeIframeAPIReady = initPlayer;
    let cancelled = false;
    const warm = () => {
      if (!cancelled && !ytPlayerRef.current) initPlayer();
    };
    const lowEnd = document.documentElement.getAttribute('data-perf') === 'low';
    const timer = window.setTimeout(warm, lowEnd ? 2200 : 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Global user gesture audio unblocker: un-mutes and restores volume on user click/interaction
  useEffect(() => {
    const unlockSound = () => {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.unMute?.();
          ytPlayerRef.current.setVolume?.(volume || 100);
        } catch {}
      }
    };
    window.addEventListener('click', unlockSound, { passive: true });
    window.addEventListener('touchstart', unlockSound, { passive: true });
    window.addEventListener('keydown', unlockSound, { passive: true });
    return () => {
      window.removeEventListener('click', unlockSound);
      window.removeEventListener('touchstart', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
  }, [volume]);

  // Progress time loop for YouTube Player
  useEffect(() => {
    let interval: any = null;
    if (isPlaying) {
      interval = setInterval(() => {
        if (ytPlayerRef.current && ytPlayerRef.current.getCurrentTime) {
          const t = ytPlayerRef.current.getCurrentTime();
          const d = ytPlayerRef.current.getDuration();
          if (t && !isNaN(t)) setPlaybackTime(t);
          if (d && !isNaN(d) && Math.abs(d - durationRef.current) > 0.5) {
            durationRef.current = d;
            setDuration(d);
          }
        }
      }, 200);
    }
  return () => clearInterval(interval);
  }, [isPlaying]);



  // Prompt YouTube Music Taste Onboarding only once ever across sessions
  useEffect(() => {
    try {
      const hasCompletedTaste = localStorage.getItem('ytify_taste_completed');
      if (!hasCompletedTaste && user && (!userData.preferences || userData.preferences.artists.length === 0)) {
        setShowTasteModal(true);
        localStorage.setItem('ytify_taste_completed', 'true');
      }
    } catch {}
  }, [user, userData.preferences]);

  // Synchronous, instant playback trigger (guarantees browser user-activation is never lost)
  const handlePlaySong = (song: Song, preserveQueue: boolean = false) => {
    userExplicitlyPausedRef.current = false;
    setCurrentSong(song);
    currentSongRef.current = song;
    addToHistory(song);
    setPlaybackTime(0);
    setIsBuffering(true);

    // 0. Offline Check: If device is offline, play cached audio via HTML5 Audio
    if (!navigator.onLine) {
      getOfflineTrackAudio(song.videoId).then((cachedBlob) => {
        if (cachedBlob) {
          if (!offlineAudioRef.current) {
            offlineAudioRef.current = new Audio();
          }
          const audio = offlineAudioRef.current;
          audio.src = URL.createObjectURL(cachedBlob);
          audio.currentTime = 0;
          audio.volume = (volume || 100) / 100;
          audio.play().then(() => {
            setIsPlaying(true);
            setIsBuffering(false);
          }).catch(() => {});

          audio.ontimeupdate = () => {
            setPlaybackTime(audio.currentTime);
            if (audio.duration && !isNaN(audio.duration) && Math.abs(audio.duration - durationRef.current) > 0.5) {
              durationRef.current = audio.duration;
              setDuration(audio.duration);
            }
          };
          audio.onended = () => {
            handleNextRef.current();
          };
        }
      }).catch(() => {});
      return;
    }

    if (!preserveQueue) {
      setQueue((prev) => {
        const existingIdx = prev.findIndex((s) => s.videoId === song.videoId);
        if (existingIdx !== -1) {
          setQueueIndex(existingIdx);
          return prev;
        }
        const updated = [...prev, song];
        setQueueIndex(prev.length);
        return updated;
      });

      // Proactively fetch related songs ahead of time if queue is small so continuous playback never stops
      if (song.videoId && song.videoId.length === 11) {
        setTimeout(() => {
          setQueue((currentQ) => {
            if (currentQ.length <= 4) {
              fetchRelatedSongs(song.videoId);
            }
            return currentQ;
          });
        }, 1200);
      }
    }

    const playVideoId = (vid: string) => {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === 'function') {
        try {
          ytPlayerRef.current.unMute?.();
          ytPlayerRef.current.setVolume?.(volume || 100);
          ytPlayerRef.current.loadVideoById({
            videoId: vid,
            startSeconds: 0,
            suggestedQuality: getPreferredYtQuality()
          });
          enforceHighAudioQuality(ytPlayerRef.current);
          ytPlayerRef.current.unMute?.();
          ytPlayerRef.current.playVideo?.();
          setIsPlaying(true);
          return;
        } catch (err) {
          console.warn('Direct playback call error:', err);
        }
      }

      // Queue the song first, then initialise. onReady() will pick it up even
      // when the iframe API is still loading on a slow connection.
      pendingSongRef.current = { ...song, videoId: vid };
      initPlayer();
      let attempts = 0;
      const pollTimer = setInterval(() => {
        attempts++;
        if (!ytPlayerRef.current) {
          initPlayer();
        }
        if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === 'function') {
          clearInterval(pollTimer);
          try {
            ytPlayerRef.current.unMute?.();
            ytPlayerRef.current.setVolume?.(volume || 100);
            ytPlayerRef.current.loadVideoById({
              videoId: vid,
              startSeconds: 0,
              suggestedQuality: getPreferredYtQuality()
            });
            enforceHighAudioQuality(ytPlayerRef.current);
            ytPlayerRef.current.unMute?.();
            ytPlayerRef.current.playVideo?.();
            setIsPlaying(true);
            pendingSongRef.current = null;
          } catch (e) {
            console.warn('Deferred playback error:', e);
          }
        } else if (attempts > 80) {
          clearInterval(pollTimer);
        }
      }, 50);
    };

    // If already a valid 11-character YouTube videoId, play immediately
    if (
      song.videoId &&
      song.videoId.length === 11 &&
      !song.videoId.includes('itunes') &&
      !song.videoId.startsWith('sp_')
    ) {
      playVideoId(song.videoId);
    } else {
      // Resolve valid 11-char YouTube ID for Spotify-imported or external tracks
      const artistStr = typeof song.artist === 'string' ? song.artist : song.artist?.name || '';
      const searchEndpoint = getMusicSource() === 'ytmusic' ? '/api/ytmusic/search' : '/api/search';
      fetch(apiUrl(`${searchEndpoint}?q=${encodeURIComponent(`${song.name} ${artistStr}`.trim())}`))
        .then(r => r.json())
        .then(data => {
          if (data.songs?.[0]?.videoId && data.songs[0].videoId.length === 11) {
            playVideoId(data.songs[0].videoId);
          }
        })
        .catch(console.error);
    }
  };

  const handlePlayPlaylist = (playlistSongs: Song[], startIndex: number = 0) => {
    if (!playlistSongs || playlistSongs.length === 0) return;
    originalQueueRef.current = [...playlistSongs];
    let finalQueue = [...playlistSongs];
    let startIdx = startIndex >= 0 && startIndex < playlistSongs.length ? startIndex : 0;

    if (isShuffle) {
      const selected = playlistSongs[startIdx];
      const others = playlistSongs.filter((_, idx) => idx !== startIdx);
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      finalQueue = [selected, ...others];
      startIdx = 0;
    }

    setQueue(finalQueue);
    setQueueIndex(startIdx);
    handlePlaySong(finalQueue[startIdx], true);
  };

  const handleClosePlayer = () => {
    userExplicitlyPausedRef.current = true;
    try {
      if (offlineAudioRef.current) {
        offlineAudioRef.current.pause();
      }
      if (ytPlayerRef.current) {
        ytPlayerRef.current.pauseVideo?.();
        ytPlayerRef.current.stopVideo?.();
      }
    } catch (e) {}
    setIsPlaying(false);
    setCurrentSong(null);
  };

  const handlePlay = () => {
    if (isBackgroundPlayBlocked()) {
      // Non-premium background playback blocked: instantly re-pause
      handlePause();
      return;
    }
    // The iframe warm-up is deferred; if the first tap lands before it, start
    // the track through the normal path (which queues until the API is ready).
    if (!ytPlayerRef.current && currentSong && !pendingSongRef.current) {
      handlePlaySong(currentSong, true);
      return;
    }
    userExplicitlyPausedRef.current = false;
    setIsPlaying(true);
    if (offlineAudioRef.current && (!navigator.onLine || offlineAudioRef.current.src)) {
      offlineAudioRef.current.play().catch(() => {});
    }
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.unMute?.();
        ytPlayerRef.current.setVolume?.(volume || 100);
        ytPlayerRef.current.playVideo?.();
      } catch (e) {
        console.warn('Play error:', e);
      }
    }
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'playing';
      } catch {}
    }
  };

  const handlePause = () => {
    userExplicitlyPausedRef.current = true;
    setIsPlaying(false);
    if (offlineAudioRef.current) {
      offlineAudioRef.current.pause();
    }
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.pauseVideo?.();
      } catch (e) {
        console.warn('Pause error:', e);
      }
    }
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'paused';
      } catch {}
    }
  };

  const handlePlayPause = () => {
    if (isPlaying) {
      handlePause();
    } else {
      handlePlay();
    }
  };

  const handleNext = () => {
    const currentQ = queueRef.current;
    const currentIdx = queueIndexRef.current;
    if (currentQ.length === 0) return;

    if (currentIdx + 1 < currentQ.length) {
      const nextIdx = currentIdx + 1;
      setQueueIndex(nextIdx);
      const nextSong = currentQ[nextIdx];
      if (nextSong) {
        handlePlaySong(nextSong, true);
      }
      // If only 2 or fewer songs are remaining in the queue, proactively replenish with related songs
      if (currentQ.length - nextIdx <= 2 && nextSong?.videoId) {
        fetchRelatedSongs(nextSong.videoId);
      }
    } else {
      // Reached the end of queue! Automatically fetch and play related songs without interruptions!
      const lastSong = currentSongRef.current || currentQ[currentIdx];
      if (lastSong?.videoId) {
        fetchRelatedSongs(lastSong.videoId, true);
      }
    }
  };

  const handlePrev = () => {
    const currentQ = queueRef.current;
    const currentIdx = queueIndexRef.current;
    if (currentQ.length === 0) return;
    const prevIdx = currentIdx - 1 < 0 ? currentQ.length - 1 : currentIdx - 1;
    setQueueIndex(prevIdx);
    const prevSong = currentQ[prevIdx];
    if (prevSong) {
      handlePlaySong(prevSong, true);
    }
  };

  const handleSeek = (time: number) => {
    if (offlineAudioRef.current && !navigator.onLine) {
      offlineAudioRef.current.currentTime = time;
      setPlaybackTime(time);
      return;
    }
    if (ytPlayerRef.current?.seekTo) {
      ytPlayerRef.current.seekTo(time, true);
      setPlaybackTime(time);
    }
  };

  const handleVolumeChange = (vol: number) => {
    setVolume(vol);
    if (offlineAudioRef.current) {
      offlineAudioRef.current.volume = vol / 100;
    }
    if (ytPlayerRef.current) {
      try {
        if (vol > 0) {
          ytPlayerRef.current.unMute?.();
        }
        ytPlayerRef.current.setVolume?.(vol);
      } catch (e) {}
    }
  };

  // MediaSession API Integration for Android & iOS Lock Screen & System Control
  useEffect(() => {
    if (!currentSong) return;

    const artistStr = typeof currentSong.artist === 'string'
      ? currentSong.artist
      : currentSong.artist?.name || 'ytify';
    const origin = window.location.origin;
    const albumArtUrl = (currentSong.thumbnails && currentSong.thumbnails.length > 0)
      ? currentSong.thumbnails[currentSong.thumbnails.length - 1].url
      : `${origin}/ytify-icon.png`;
    const durMs = Math.round((duration || 0) * 1000);
    const isSongLiked = !!(currentSong && userData?.likedSongs?.some(s => s.videoId === currentSong.videoId));

    // 1. Notify Android Native Bridge if running inside native APK (always run)
    try {
      if ((window as any).AndroidBridge && typeof (window as any).AndroidBridge.updateMetadataWithLike === 'function') {
        (window as any).AndroidBridge.updateMetadataWithLike(currentSong.name, artistStr, albumArtUrl, durMs, isSongLiked);
      } else if ((window as any).AndroidBridge && typeof (window as any).AndroidBridge.updateMetadata === 'function') {
        (window as any).AndroidBridge.updateMetadata(currentSong.name, artistStr, albumArtUrl, durMs);
      } else if ((window as any).YtifyAndroid && typeof (window as any).YtifyAndroid.notifyMetadata === 'function') {
        (window as any).YtifyAndroid.notifyMetadata(currentSong.name, artistStr, albumArtUrl, durMs, isSongLiked);
      }
    } catch (e) {
      console.warn('Native metadata notify error:', e);
    }

    // 2. Web MediaSession API (if supported)
    if ('mediaSession' in navigator) {
      const artwork = (currentSong.thumbnails && currentSong.thumbnails.length > 0)
        ? currentSong.thumbnails.map(t => ({
            src: t.url.startsWith('//') ? `https:${t.url}` : t.url,
            sizes: '512x512',
            type: 'image/jpeg'
          }))
        : [
            { src: `${origin}/ytify-icon.png`, sizes: '512x512', type: 'image/png' },
            { src: `${origin}/icon-192.png`, sizes: '192x192', type: 'image/png' },
            { src: `${origin}/icon-512.png`, sizes: '512x512', type: 'image/png' }
          ];

      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentSong.name,
          artist: artistStr,
          album: 'ytify Music',
          artwork
        });
      } catch (e) {
        console.warn('MediaSession metadata error:', e);
      }
    }
  }, [currentSong, duration, userData?.likedSongs]);

  const isPremiumActive = Boolean(userData?.premiumExpiresAt && userData.premiumExpiresAt > Date.now());

  // Notify Android Native Bridge about Premium Status (controls background playback permission)
  useEffect(() => {
    try {
      if ((window as any).AndroidBridge && typeof (window as any).AndroidBridge.updatePremiumStatus === 'function') {
        (window as any).AndroidBridge.updatePremiumStatus(isPremiumActive);
      } else if ((window as any).YtifyAndroid && typeof (window as any).YtifyAndroid.notifyPremium === 'function') {
        (window as any).YtifyAndroid.notifyPremium(isPremiumActive);
      }
    } catch (e) {
      console.warn('Native premium notify error:', e);
    }
  }, [isPremiumActive]);

  // Restrict background playback: if user is not Premium and leaves the app/screen, pause audio
  useEffect(() => {
    const handleVisibility = () => {
      if (isBackgroundPlayBlocked()) {
        handlePauseRef.current();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('ytify_app_state', handleVisibility);
    window.addEventListener('blur', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('ytify_app_state', handleVisibility);
      window.removeEventListener('blur', handleVisibility);
    };
  }, [isPremiumActive]);

  useEffect(() => {
    // 1. Notify Android Native Bridge about play/pause state (always run)
    try {
      if ((window as any).AndroidBridge && typeof (window as any).AndroidBridge.updatePlaybackState === 'function') {
        (window as any).AndroidBridge.updatePlaybackState(isPlaying);
      } else if ((window as any).YtifyAndroid && typeof (window as any).YtifyAndroid.notifyPlayback === 'function') {
        (window as any).YtifyAndroid.notifyPlayback(isPlaying);
      }
    } catch (e) {
      console.warn('Native playback notify error:', e);
    }

    // 2. Web MediaSession API (if supported)
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      } catch {}
    }
  }, [isPlaying]);

  // Synchronize live seekbar progress for Android lockscreen/notification widget & Web MediaSession (without App re-renders)
  useEffect(() => {
    let lastSecond = -1;
    const syncPosition = () => {
      const t = getPlaybackTime();
      const sec = Math.floor(t);
      if (sec === lastSecond) return;
      lastSecond = sec;

      try {
        if ((window as any).AndroidBridge && typeof (window as any).AndroidBridge.updateProgress === 'function') {
          (window as any).AndroidBridge.updateProgress(
            Math.round((t || 0) * 1000),
            Math.round((duration || 0) * 1000)
          );
        }
      } catch {}

      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
        try {
          if (duration > 0 && t >= 0 && t <= duration) {
            (navigator.mediaSession as any).setPositionState({
              duration: Math.max(1, duration),
              playbackRate: 1,
              position: Math.min(t, duration)
            });
          }
        } catch {}
      }
    };

    syncPosition();
    return subscribePlaybackTime(syncPosition);
  }, [duration]);

  // Listen for native Android notification & lock screen control events
  useEffect(() => {
    const handleNativeControl = (e: any) => {
      const action = (e && e.detail && e.detail.action) || (typeof e === 'string' ? e : null);
      if (!action) return;
      if (action === 'play') {
        if (isBackgroundPlayBlocked()) {
          handlePauseRef.current();
          return;
        }
        handlePlayRef.current();
      } else if (action === 'pause') {
        handlePauseRef.current();
      } else if (action === 'play_pause') {
        if (isPlaying) {
          handlePauseRef.current();
        } else {
          if (isBackgroundPlayBlocked()) {
            handlePauseRef.current();
            return;
          }
          handlePlayRef.current();
        }
      } else if (action === 'next' || action === 'forward' || action === 'fast_forward' || action === 'ACTION_FORWARD') {
        handleNextRef.current();
      } else if (action === 'prev' || action === 'backward' || action === 'rewind' || action === 'ACTION_BACKWARD') {
        handlePrevRef.current();
      } else if (action === 'seekforward') {
        if (offlineAudioRef.current && offlineAudioRef.current.src) {
          offlineAudioRef.current.currentTime = Math.min(offlineAudioRef.current.duration || 0, offlineAudioRef.current.currentTime + 10);
        } else if (ytPlayerRef.current?.getCurrentTime && ytPlayerRef.current?.getDuration) {
          const cur = ytPlayerRef.current.getCurrentTime() || 0;
          const dur = ytPlayerRef.current.getDuration() || 0;
          handleSeekRef.current(Math.min(dur, cur + 10));
        }
      } else if (action === 'seekbackward') {
        if (offlineAudioRef.current && offlineAudioRef.current.src) {
          offlineAudioRef.current.currentTime = Math.max(0, offlineAudioRef.current.currentTime - 10);
        } else if (ytPlayerRef.current?.getCurrentTime) {
          const cur = ytPlayerRef.current.getCurrentTime() || 0;
          handleSeekRef.current(Math.max(0, cur - 10));
        }
      } else if (action === 'like') {
        if (currentSong) {
          toggleLike(currentSong);
        }
      } else if (action.startsWith('seek:')) {
        const posMs = parseInt(action.substring(5), 10);
        if (!isNaN(posMs)) {
          handleSeekRef.current(posMs / 1000);
        }
      }
    };

    (window as any).handleYtifyNativeControl = (act: string) => {
      handleNativeControl({ detail: { action: act } });
    };
    (window as any).dispatchYtifyNativeEvent = (act: string) => {
      handleNativeControl({ detail: { action: act } });
    };

    document.addEventListener('ytify_native_control', handleNativeControl);
    window.addEventListener('ytify_native_control', handleNativeControl);
    return () => {
      document.removeEventListener('ytify_native_control', handleNativeControl);
      window.removeEventListener('ytify_native_control', handleNativeControl);
    };
  }, [isPlaying, currentSong]);



  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const setHandler = (action: any, handler: any) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {}
    };

    setHandler('play', () => {
      if (isBackgroundPlayBlocked()) {
        handlePauseRef.current();
        return;
      }
      handlePlayRef.current();
    });
    setHandler('pause', () => handlePauseRef.current());
    setHandler('stop', () => handlePauseRef.current());
    setHandler('previoustrack', () => handlePrevRef.current());
    setHandler('nexttrack', () => handleNextRef.current());
    setHandler('seekto', (details: any) => {
      if (details?.seekTime !== undefined && details?.seekTime !== null) {
        handleSeekRef.current(details.seekTime);
      }
    });
    setHandler('seekbackward', (details: any) => {
      const offset = details?.seekOffset || 10;
      if (offlineAudioRef.current && offlineAudioRef.current.src) {
        offlineAudioRef.current.currentTime = Math.max(0, offlineAudioRef.current.currentTime - offset);
      } else if (ytPlayerRef.current?.getCurrentTime) {
        const cur = ytPlayerRef.current.getCurrentTime() || 0;
        handleSeekRef.current(Math.max(0, cur - offset));
      }
    });
    setHandler('seekforward', (details: any) => {
      const offset = details?.seekOffset || 10;
      if (offlineAudioRef.current && offlineAudioRef.current.src) {
        offlineAudioRef.current.currentTime = Math.min(offlineAudioRef.current.duration || 0, offlineAudioRef.current.currentTime + offset);
      } else if (ytPlayerRef.current?.getCurrentTime && ytPlayerRef.current?.getDuration) {
        const cur = ytPlayerRef.current.getCurrentTime() || 0;
        const dur = ytPlayerRef.current.getDuration() || 0;
        handleSeekRef.current(Math.min(dur, cur + offset));
      }
    });
  }, []);

  // Resilient Background Audio & Sleep Lock Handler (Prevents mobile browsers from killing playback)
  useEffect(() => {
    let wakeLock: any = null;

    const requestScreenWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && isPlaying) {
          wakeLock = await (navigator as any).wakeLock.request('screen');
        }
      } catch (e) {}
    };

    if (isPlaying) {
      requestScreenWakeLock();
    }

    const handleVisibilityChange = () => {
      const isPremiumUser = Boolean(user && !user.isGuest && userData.premiumExpiresAt && userData.premiumExpiresAt > Date.now());
      if (document.hidden) {
        if (!isPremiumUser && isPlaying) {
          // Free tier does not have background play: Automatically pause playback
          handlePause();
        }
      } else {
        if (isPlaying) {
          requestScreenWakeLock();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleVisibilityChange);
    window.addEventListener('focus', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleVisibilityChange);
      window.removeEventListener('focus', handleVisibilityChange);
      try {
        if (wakeLock) wakeLock.release();
      } catch {}
    };
  }, [isPlaying]);

  const stableActionsRef = useRef({
    handlePlaySong,
    handlePlayPlaylist,
    handlePlayPause,
    handleNext,
    handlePrev,
    handleSeek,
    handleVolumeChange,
    handleToggleShuffle,
    handleClosePlayer,
    handleTabChange,
    handleOpenAuth,
    handleOpenTaste,
    handleOpenProfile,
  });
  stableActionsRef.current = {
    handlePlaySong,
    handlePlayPlaylist,
    handlePlayPause,
    handleNext,
    handlePrev,
    handleSeek,
    handleVolumeChange,
    handleToggleShuffle,
    handleClosePlayer,
    handleTabChange,
    handleOpenAuth,
    handleOpenTaste,
    handleOpenProfile,
  };

  const onPlaySongStable = useCallback((song: Song, preserveQueue?: boolean) => stableActionsRef.current.handlePlaySong(song, preserveQueue), []);
  const onPlayPlaylistStable = useCallback((songs: Song[], startIndex?: number) => stableActionsRef.current.handlePlayPlaylist(songs, startIndex), []);
  const onPlayPauseStable = useCallback(() => stableActionsRef.current.handlePlayPause(), []);
  const onNextStable = useCallback(() => stableActionsRef.current.handleNext(), []);
  const onPrevStable = useCallback(() => stableActionsRef.current.handlePrev(), []);
  const onSeekStable = useCallback((t: number) => stableActionsRef.current.handleSeek(t), []);
  const onVolumeChangeStable = useCallback((v: number) => stableActionsRef.current.handleVolumeChange(v), []);
  const onToggleShuffleStable = useCallback(() => stableActionsRef.current.handleToggleShuffle(), []);
  const onClosePlayerStable = useCallback(() => stableActionsRef.current.handleClosePlayer(), []);
  const onTabChangeStable = useCallback((tab: string) => stableActionsRef.current.handleTabChange(tab), []);
  const onOpenAuthStable = useCallback(() => stableActionsRef.current.handleOpenAuth(), []);
  const onOpenTasteStable = useCallback(() => stableActionsRef.current.handleOpenTaste(), []);
  const onOpenProfileStable = useCallback(() => stableActionsRef.current.handleOpenProfile(), []);
  const onGoToLibraryStable = useCallback(() => stableActionsRef.current.handleTabChange('library'), []);
  const onGoHomeStable = useCallback(() => stableActionsRef.current.handleTabChange('home'), []);
  const onCloseAuthStable = useCallback(() => setShowAuthModal(false), []);
  const onCloseTasteStable = useCallback(() => setShowTasteModal(false), []);
  const onCloseProfileStable = useCallback(() => setShowProfileModal(false), []);
  const onCloseHistoryStable = useCallback(() => setShowHistoryModal(false), []);
  const onCloseStatsStable = useCallback(() => setShowStatsModal(false), []);
  const onOpenStatsStable = useCallback(() => setShowStatsModal(true), []);
  const onOpenHistoryStable = useCallback(() => setShowHistoryModal(true), []);

  const toggleDesktopLibCollapse = useCallback(() => {
    setIsDesktopLibCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ytify_desktop_lib_collapsed', String(next));
      } catch {}
      return next;
    });
  }, []);

  const handleDesktopSelectCollection = useCallback((sel: DesktopCollectionSelection) => {
    setDesktopCollection(sel);
    setShowDesktopCenterLyrics(false);
    stableActionsRef.current.handleTabChange('library');
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('ytify_open_library_item', { detail: sel }));
    }, 0);
  }, []);

  const handleDesktopGoHome = useCallback(() => {
    setDesktopCollection(null);
    setShowDesktopCenterLyrics(false);
    try {
      window.dispatchEvent(new CustomEvent('ytify_close_overlays'));
    } catch {}
    stableActionsRef.current.handleTabChange('home');
    desktopCenterScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const tabPanesContent = (
    <>
      <div
        data-tab-pane="home"
        className={currentTab === 'home' ? 'block' : 'hidden'}
      >
        {isOffline ? (
          <OfflineScreen onGoToLibrary={() => handleTabChange('library')} />
        ) : (
          <MemoHome
            onPlaySong={onPlaySongStable}
            currentSong={currentSong}
            isPlaying={isPlaying}
            onOpenAuth={onOpenAuthStable}
            onOpenTaste={onOpenTasteStable}
            onOpenProfile={onOpenProfileStable}
          />
        )}
      </div>
      <div
        data-tab-pane="search"
        className={currentTab === 'search' ? 'block' : 'hidden'}
      >
        {isOffline ? (
          <OfflineScreen onGoToLibrary={() => handleTabChange('library')} />
        ) : (
          <MemoSearch
            onPlaySong={onPlaySongStable}
            onPlayPlaylist={onPlayPlaylistStable}
            currentSong={currentSong}
            isPlaying={isPlaying}
            onPlayPause={onPlayPauseStable}
            isShuffle={isShuffle}
            onToggleShuffle={onToggleShuffleStable}
            externalQuery={isDesktopShell ? desktopSearchQuery : undefined}
            hideInputBar={isDesktopShell}
          />
        )}
      </div>
      <div
        data-tab-pane="library"
        className={currentTab === 'library' ? 'block' : 'hidden'}
      >
        <MemoLibrary
          onPlaySong={onPlaySongStable}
          onPlayPlaylist={onPlayPlaylistStable}
          currentSong={currentSong}
          isPlaying={isPlaying}
          onPlayPause={onPlayPauseStable}
          isOffline={isOffline}
          isShuffle={isShuffle}
          onToggleShuffle={onToggleShuffleStable}
        />
      </div>
      {currentTab === 'premium' && (
        <div data-tab-pane="premium" className="block">
          <Suspense fallback={null}>
            <Premium
              onOpenAuth={onOpenAuthStable}
              onOpenTaste={onOpenTasteStable}
            />
          </Suspense>
        </div>
      )}
      {currentTab === 'settings' && (
        <div data-tab-pane="settings" className="block">
          {isOffline ? (
            <OfflineScreen onGoToLibrary={onGoToLibraryStable} />
          ) : (
            <Suspense fallback={null}>
              <Settings
                onOpenTaste={onOpenTasteStable}
                onGoBack={onGoHomeStable}
                isActive={true}
              />
            </Suspense>
          )}
        </div>
      )}
    </>
  );

  const sharedModals = (
    <>
      {showProfileModal && (
        <ProfileModal
          isOpen={showProfileModal}
          onClose={onCloseProfileStable}
          onOpenTaste={onOpenTasteStable}
          onNavigateTab={(tab) => {
            setDesktopCollection(null);
            setShowDesktopCenterLyrics(false);
            onTabChangeStable(tab);
          }}
          onOpenAuth={onOpenAuthStable}
          onOpenStats={onOpenStatsStable}
        />
      )}

      <Suspense fallback={null}>
        {showAuthModal && (
          <AuthModal isOpen={showAuthModal} onClose={onCloseAuthStable} />
        )}

        {showTasteModal && (
          <TasteOnboardingModal isOpen={showTasteModal} onClose={onCloseTasteStable} />
        )}

        {showHistoryModal && (
          <ListeningHistoryModal
            isOpen={showHistoryModal}
            onClose={onCloseHistoryStable}
            onPlaySong={onPlaySongStable}
            onPlayPlaylist={onPlayPlaylistStable}
            currentSong={currentSong}
            isPlaying={isPlaying}
          />
        )}

        {showStatsModal && (
          <ListeningStatsModal
            isOpen={showStatsModal}
            onClose={onCloseStatsStable}
            onPlaySong={onPlaySongStable}
          />
        )}
      </Suspense>
    </>
  );

  return (
    <>
      {/* Permanent YouTube Audio Engine Element (Hardware-accelerated active non-culled layer for uninterrupted background playback) */}
      <div
        id="yt-audio-player-container"
        aria-hidden="true"
        className="fixed bottom-0 right-0 pointer-events-none select-none overflow-hidden"
        style={{
          width: 1280,
          height: 720,
          opacity: 0.01,
          zIndex: -1,
          transform: 'translate3d(0, 0, 0) scale(0.004)',
          transformOrigin: 'bottom right',
          willChange: 'transform'
        }}
      >
        <div id="yt-audio-player" className="w-full h-full" />
      </div>

      {loading ? (
        <div className="fixed inset-0 z-[100] bg-[#030307] flex flex-col items-center justify-center select-none overflow-hidden animate-in fade-in duration-300">
          {/* Ambient luminous glow */}
          <div className="absolute w-80 h-80 rounded-full bg-emerald-500/15 blur-[120px] pointer-events-none animate-pulse-subtle" />
          <div className="absolute w-64 h-64 rounded-full bg-rose-500/10 blur-[100px] pointer-events-none -bottom-10" />

          {/* Logo with pulsing glass glow */}
          <div className="relative mb-6">
            <div className="w-24 h-24 rounded-3xl bg-white/[0.06] border border-white/15 backdrop-blur-2xl p-4 shadow-[0_12px_40px_rgba(0,0,0,0.8)] flex items-center justify-center relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-tr from-emerald-500/20 via-transparent to-rose-500/20 opacity-75" />
              <img
                src="/ytify-icon.png"
                alt="ytify"
                className="w-full h-full object-contain filter drop-shadow-[0_4px_16px_rgba(34,197,94,0.4)] animate-pulse-subtle"
              />
            </div>
          </div>

          {/* Brand Title */}
          <div className="flex items-center gap-1 text-2xl sm:text-3xl font-black tracking-tight mb-3">
            <span className="text-white">Yt</span>
            <span className="text-white/80">ify</span>
          </div>

          {/* Animated Equalizer Waveform */}
          <div className="flex items-end gap-1.5 h-7 mb-4">
            <span className="w-1 bg-white rounded-full animate-eq-1" />
            <span className="w-1 bg-white rounded-full animate-eq-2" />
            <span className="w-1 bg-white rounded-full animate-eq-3" />
            <span className="w-1 bg-white rounded-full animate-eq-4" />
            <span className="w-1 bg-white rounded-full animate-eq-2" />
          </div>

          <p className="text-xs sm:text-sm text-white/50 font-medium tracking-wide animate-pulse">
            Tuning your musical experience...
          </p>
        </div>
      ) : !user || forceLanding ? (
        <Suspense fallback={null}>
          <LandingPage />
        </Suspense>
      ) : isDesktopShell ? (
        /* DESKTOP 3-PANE SPOTIFY-INSPIRED SHELL (Reuses existing Home, Search, Library, Settings, Premium) */
        <div
          className="ytify-desktop-shell relative h-screen w-screen overflow-hidden text-white flex flex-col font-sans selection:bg-[#1ed760] selection:text-black"
          data-lib-collapsed={isDesktopLibCollapsed ? 'true' : 'false'}
          data-playing={isPlaying ? 'true' : 'false'}
        >
          {/* Living Ambient Liquid Aurora Orbs behind transparent glass panels */}
          <div className="dt-ambient-stage" aria-hidden="true">
            <span className="dt-aurora-orb dt-orb-1" />
            <span className="dt-aurora-orb dt-orb-2" />
            <span className="dt-aurora-orb dt-orb-3" />
          </div>
          <DesktopTopBar
            currentTab={currentTab}
            hasCollectionOpen={Boolean(desktopCollection || showDesktopCenterLyrics)}
            searchQuery={desktopSearchQuery}
            onSearchChange={(q) => {
              setDesktopSearchQuery(q);
              setDesktopCollection(null);
              setShowDesktopCenterLyrics(false);
              if (currentTab !== 'search') {
                onTabChangeStable('search');
              }
            }}
            onSearchFocus={() => {
              setDesktopCollection(null);
              setShowDesktopCenterLyrics(false);
              if (currentTab !== 'search') {
                onTabChangeStable('search');
              }
            }}
            onGoHome={handleDesktopGoHome}
            onNavigateTab={(tab) => {
              setDesktopCollection(null);
              setShowDesktopCenterLyrics(false);
              onTabChangeStable(tab);
            }}
            onOpenProfile={onOpenProfileStable}
            onOpenAuth={onOpenAuthStable}
            onOpenStats={onOpenStatsStable}
            onOpenHistory={onOpenHistoryStable}
            user={user}
          />

          <div className="flex-1 flex gap-2 px-2 min-h-0 overflow-hidden">
            {/* Left Collapsible "Your Library" Panel */}
            <DesktopLibraryPanel
              isCollapsed={isDesktopLibCollapsed}
              onToggleCollapse={toggleDesktopLibCollapse}
              selectedCollection={desktopCollection}
              onSelectCollection={handleDesktopSelectCollection}
              onOpenFullLibrary={() => {
                setDesktopCollection(null);
                setShowDesktopCenterLyrics(false);
                try {
                  window.dispatchEvent(new CustomEvent('ytify_close_overlays'));
                } catch {}
                onTabChangeStable('library');
              }}
              currentSong={currentSong}
              isPlaying={isPlaying}
              onPlaySong={onPlaySongStable}
            />

            {/* Center Main Panel (Renders existing views identically to mobile) */}
            <div
              id="desktop-center-portal"
              className="ytify-glass-panel dt-center-panel-enter relative flex-1 min-w-0 rounded-2xl overflow-hidden flex flex-col"
            >
              <main
                ref={desktopCenterScrollRef}
                className="ytify-desktop-center-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 xl:px-6 pt-3 pb-10 relative"
              >
                {tabPanesContent}
              </main>
            </div>

            {/* Right "Now Playing & Lyrics" Panel */}
            {showDesktopRightPanel && (
              <DesktopRightPanel
                currentSong={currentSong}
                isPlaying={isPlaying}
                duration={duration}
                queue={queue}
                onPlaySong={onPlaySongStable}
                onSeek={onSeekStable}
                onClosePanel={() => setShowDesktopRightPanel(false)}
                onOpenCenterLyrics={() => setShowDesktopCenterLyrics(true)}
              />
            )}
          </div>

          {showDesktopCenterLyrics && currentSong && (
            <DesktopCenterLyrics
              song={currentSong}
              isPlaying={isPlaying}
              duration={duration}
              onSeek={onSeekStable}
              onClose={() => setShowDesktopCenterLyrics(false)}
            />
          )}

          <DesktopPlayerBar
            currentSong={currentSong}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            duration={duration}
            volume={volume}
            isShuffle={isShuffle}
            showRightPanel={showDesktopRightPanel}
            showCenterLyrics={showDesktopCenterLyrics}
            onPlayPause={onPlayPauseStable}
            onNext={onNextStable}
            onPrev={onPrevStable}
            onSeek={onSeekStable}
            onVolumeChange={onVolumeChangeStable}
            onToggleShuffle={onToggleShuffleStable}
            onToggleRightPanel={() => setShowDesktopRightPanel((v) => !v)}
            onToggleCenterLyrics={() => {
              if (currentSong) setShowDesktopCenterLyrics((v) => !v);
            }}
          />

          {sharedModals}
        </div>
      ) : (
        <div className="sp-app min-h-screen bg-transparent text-white flex flex-col font-sans selection:bg-[#1ed760] selection:text-black relative overflow-hidden">
          {/* Animated Liquid Background Refraction Mesh */}
          <div className="liquid-mesh" />

          {/* Main Workspace Layout Area (Mobile & Android APK) */}
          <div className="flex-1 w-full flex flex-col min-h-screen">
            {/* Top Header */}
            <MemoTopBar
              onOpenProfile={onOpenProfileStable}
              onOpenAuth={onOpenAuthStable}
              user={user}
              currentTab={currentTab}
              onTabChange={onTabChangeStable}
            />

            {/* Main View Area */}
            <main className="flex-1 w-full max-w-[1600px] mx-auto relative z-10 px-3 sm:px-6 lg:px-8 overflow-x-hidden pt-3 pb-36">
              {tabPanesContent}
            </main>
          </div>

          {/* Floating Bottom Player & Navigation Dock (Mobile & Android APK) */}
          <div className="fixed bottom-0 inset-x-0 z-[50] flex flex-col items-center pointer-events-none pb-3 px-3.5 select-none">
            <div className="block bottom-scrim absolute inset-x-0 bottom-0 h-56 pointer-events-none -z-10" />

            {currentSong && (
              <div className="w-full pointer-events-auto max-w-md mb-2">
                <MemoPlayer
                  currentSong={currentSong}
                  isPlaying={isPlaying}
                  isBuffering={isBuffering}
                  duration={duration}
                  volume={volume}
                  onPlayPause={onPlayPauseStable}
                  onNext={onNextStable}
                  onPrev={onPrevStable}
                  onSeek={onSeekStable}
                  onVolumeChange={onVolumeChangeStable}
                  queue={queue}
                  onPlaySong={onPlaySongStable}
                  dolbyEnabled={dolbyEnabled}
                  dolbyProfile={dolbyProfile}
                  autoExpand={autoExpandPlayer}
                  isShuffle={isShuffle}
                  onToggleShuffle={onToggleShuffleStable}
                  onShuffleQueue={onToggleShuffleStable}
                  onClosePlayer={onClosePlayerStable}
                />
              </div>
            )}

            {!isKeyboardOpen && (
              <div className="w-full max-w-md pointer-events-auto block">
                <MemoBottomNav currentTab={currentTab} onTabChange={onTabChangeStable} />
              </div>
            )}
          </div>

          {sharedModals}
        </div>
      )}
</>
);
}

export function App() {
  return (
    <AuthProvider>
      <PWAProvider>
        <MainApp />
      </PWAProvider>
    </AuthProvider>
  );
}

export default App;
