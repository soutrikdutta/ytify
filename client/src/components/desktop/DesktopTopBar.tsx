import React, { useState, useRef, useEffect } from 'react';
import {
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
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isGuest = user?.isGuest || user?.name === 'Guest Listener' || !user;
  const isHomeActive = currentTab === 'home' && !hasCollectionOpen;
  const isSearchActive = currentTab === 'search' && !hasCollectionOpen;

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <header className="ytify-glass-bar h-16 px-4 flex items-center justify-between gap-4 flex-shrink-0 select-none z-40">
      {/* Left: Menu dots & Back / Forward arrows */}
      <div className="flex items-center gap-2 min-w-[140px]">
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="ytify-glass-pill w-9 h-9 rounded-full flex items-center justify-center text-white/75 hover:text-white transition-all cursor-pointer"
            title="Menu"
          >
            <MoreHorizontal size={20} />
          </button>

          {menuOpen && (
            <div className="ytify-glass-menu absolute left-0 top-11 w-52 rounded-2xl py-1.5 z-50 text-[13px] font-medium text-white/90">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onGoHome();
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <span>Home</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (isGuest) onOpenAuth();
                  else onOpenProfile();
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <User size={15} className="text-white/70" />
                <span>{isGuest ? 'Sign in' : 'Profile'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenStats();
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <BarChart3 size={15} className="text-white/70" />
                <span>Listening Stats</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenHistory();
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <History size={15} className="text-white/70" />
                <span>Listening History</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateTab('premium');
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Crown size={15} className="text-[#1ed760]" />
                <span>Ytify Premium</span>
              </button>
              <div className="my-1 h-px bg-white/10" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateTab('settings');
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Settings size={15} className="text-white/70" />
                <span>Settings</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            try {
              window.history.back();
            } catch {}
          }}
          className="ytify-glass-pill w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white transition-all cursor-pointer"
          title="Go back"
        >
          <ChevronLeft size={20} strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              window.history.forward();
            } catch {}
          }}
          className="ytify-glass-pill w-8 h-8 rounded-full flex items-center justify-center text-white/55 hover:text-white transition-all cursor-pointer"
          title="Go forward"
        >
          <ChevronRight size={20} strokeWidth={2} />
        </button>
      </div>

      {/* Center: Circular Home button + Liquid Glass Pill Search bar */}
      <div className="flex items-center justify-center gap-2.5 flex-1 max-w-[546px]">
        <button
          type="button"
          onClick={onGoHome}
          className="ytify-glass-pill w-11 h-11 rounded-full hover:scale-105 active:scale-95 flex items-center justify-center transition-all flex-shrink-0 cursor-pointer"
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
          className="ytify-glass-pill flex-1 h-11 rounded-full focus-within:ring-1 focus-within:ring-white/40 flex items-center px-3.5 gap-3 transition-all cursor-text group"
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

          <div className="h-5 w-px bg-white/15 flex-shrink-0" />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSearchFocus();
            }}
            className={`flex-shrink-0 transition-colors cursor-pointer ${
              isSearchActive ? 'text-white' : 'text-white/65 hover:text-white'
            }`}
            title="Browse"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
              <path d="M15 15.5c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2z" />
              <path d="M1.513 9.37A1 1 0 0 1 2.291 9h19.418a1 1 0 0 1 .979 1.208l-2.339 11a1 1 0 0 1-.978.792H4.63a1 1 0 0 1-.978-.792l-2.339-11a1 1 0 0 1 .2-.838zM3.525 11l1.913 9h13.123l1.913-9H3.525zM4 2a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v4H4V2zm2 1v2h12V3H6z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Right spacer to keep center search bar balanced (removed bell, users, and G avatar) */}
      <div className="min-w-[140px]" aria-hidden="true" />
    </header>
  );
};
