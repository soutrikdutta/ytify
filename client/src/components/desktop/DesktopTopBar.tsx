import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Home,
  Search,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  X,
  Settings,
  BarChart3,
  History,
  Crown,
  User
} from 'lucide-react';

interface DesktopTopBarProps {
  currentTab: string;
  hasCollectionOpen: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchFocus: () => void;
  onGoHome: () => void;
  onNavigateTab: (tab: string) => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
  onOpenStats: () => void;
  onOpenHistory: () => void;
  user: any;
}

export const DesktopTopBar: React.FC<DesktopTopBarProps> = ({
  currentTab,
  hasCollectionOpen,
  searchQuery,
  onSearchChange,
  onSearchFocus,
  onGoHome,
  onNavigateTab,
  onOpenProfile,
  onOpenAuth,
  onOpenStats,
  onOpenHistory,
  user
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 56, left: 16 });
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const menuPopupRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isGuest = user?.isGuest || user?.name === 'Guest Listener' || !user;
  const isHomeActive = currentTab === 'home' && !hasCollectionOpen;
  const isSearchActive = currentTab === 'search' && !hasCollectionOpen;

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuPopupRef.current &&
        !menuPopupRef.current.contains(target) &&
        menuBtnRef.current &&
        !menuBtnRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', () => setMenuOpen(false));
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const toggleMenu = () => {
    if (!menuOpen && menuBtnRef.current) {
      const rect = menuBtnRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 8, left: Math.max(12, rect.left) });
    }
    setMenuOpen((v) => !v);
  };

  return (
    <header className="dt-topbar-enter h-16 px-4 bg-transparent flex items-center justify-between gap-4 flex-shrink-0 select-none z-40">
      {/* Left: Menu dots & Back / Forward arrows */}
      <div className="flex items-center gap-2 min-w-[140px]">
        <div className="relative">
          <button
            ref={menuBtnRef}
            type="button"
            onClick={toggleMenu}
            className="ytify-glass-pill dt-icon-btn w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
            title="Menu"
          >
            <MoreHorizontal size={20} />
          </button>

          {menuOpen &&
            createPortal(
              <div
                ref={menuPopupRef}
                style={{ top: menuPos.top, left: menuPos.left }}
                className="ytify-glass-menu dt-menu-pop fixed w-56 rounded-2xl py-2 z-[260] text-[13px] font-medium text-white select-none"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onGoHome();
                  }}
                  className="dt-menu-item w-full px-4 py-2.5 text-left flex items-center gap-3 cursor-pointer"
                >
                  <Home size={15} className="text-white/75 flex-shrink-0" />
                  <span>Home</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (isGuest) onOpenAuth();
                    else onOpenProfile();
                  }}
                  className="dt-menu-item w-full px-4 py-2.5 text-left flex items-center gap-3 cursor-pointer"
                >
                  <User size={15} className="text-white/75 flex-shrink-0" />
                  <span>{isGuest ? 'Sign in' : 'Profile'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenStats();
                  }}
                  className="dt-menu-item w-full px-4 py-2.5 text-left flex items-center gap-3 cursor-pointer"
                >
                  <BarChart3 size={15} className="text-white/75 flex-shrink-0" />
                  <span>Listening Stats</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenHistory();
                  }}
                  className="dt-menu-item w-full px-4 py-2.5 text-left flex items-center gap-3 cursor-pointer"
                >
                  <History size={15} className="text-white/75 flex-shrink-0" />
                  <span>Listening History</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onNavigateTab('premium');
                  }}
                  className="dt-menu-item w-full px-4 py-2.5 text-left flex items-center gap-3 cursor-pointer"
                >
                  <Crown size={15} className="text-[#1ed760] flex-shrink-0" />
                  <span>Ytify Premium</span>
                </button>
                <div className="my-1.5 mx-3 h-px bg-white/10" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onNavigateTab('settings');
                  }}
                  className="dt-menu-item w-full px-4 py-2.5 text-left flex items-center gap-3 cursor-pointer"
                >
                  <Settings size={15} className="text-white/75 flex-shrink-0" />
                  <span>Settings</span>
                </button>
              </div>,
              document.body
            )}
        </div>

        <button
          type="button"
          onClick={() => {
            try {
              window.history.back();
            } catch {}
          }}
          className="ytify-glass-pill dt-icon-btn w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
          title="Go back"
        >
          <ChevronLeft size={19} strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              window.history.forward();
            } catch {}
          }}
          className="ytify-glass-pill dt-icon-btn w-8 h-8 rounded-full flex items-center justify-center text-white/55 hover:text-white cursor-pointer"
          title="Go forward"
        >
          <ChevronRight size={19} strokeWidth={2} />
        </button>
      </div>

      {/* Center: Circular Home button + Liquid Glass Pill Search bar */}
      <div className="flex items-center justify-center gap-2.5 flex-1 max-w-[546px]">
        <button
          type="button"
          onClick={onGoHome}
          className="ytify-glass-pill dt-icon-btn w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 cursor-pointer"
          title="Home"
        >
          {isHomeActive ? (
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white">
              <path d="M12.5 3.247a1 1 0 0 0-1 0L4 7.577V20h4.5v-6a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v6H20V7.577l-7.5-4.33zm-2-1.732a3 3 0 0 1 3 0l7.5 4.33a2 2 0 0 1 1 1.732V21a1 1 0 0 1-1 1h-6.5a1 1 0 0 1-1-1v-6h-3v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.577a2 2 0 0 1 1-1.732l7.5-4.33z" />
              <path d="M12 3.8 4 8.4V20h5v-6.5h6V20h5V8.4L12 3.8z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white/75 hover:fill-white transition-colors">
              <path d="M12.5 3.247a1 1 0 0 0-1 0L4 7.577V20h4.5v-6a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v6H20V7.577l-7.5-4.33zm-2-1.732a3 3 0 0 1 3 0l7.5 4.33a2 2 0 0 1 1 1.732V21a1 1 0 0 1-1 1h-6.5a1 1 0 0 1-1-1v-6h-3v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.577a2 2 0 0 1 1-1.732l7.5-4.33z" />
            </svg>
          )}
        </button>

        <div
          onClick={() => {
            searchInputRef.current?.focus();
            onSearchFocus();
          }}
          className="ytify-glass-pill dt-search-pill flex-1 h-11 rounded-full flex items-center px-4 gap-3 cursor-text group"
        >
          <Search
            size={19}
            className={`flex-shrink-0 transition-colors ${
              isSearchActive ? 'text-white' : 'text-white/65 group-hover:text-white'
            }`}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={onSearchFocus}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="What do you want to play?"
            className="flex-1 bg-transparent text-[14px] font-normal text-white placeholder:text-white/55 outline-none border-0 min-w-0"
          />

          {searchQuery && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSearchChange('');
                searchInputRef.current?.focus();
              }}
              className="text-white/65 hover:text-white transition-colors cursor-pointer"
              title="Clear search"
            >
              <X size={17} />
            </button>
          )}
        </div>
      </div>

      {/* Right spacer to keep center search bar balanced (removed bell, users, and G avatar) */}
      <div className="min-w-[140px]" aria-hidden="true" />
    </header>
  );
};
