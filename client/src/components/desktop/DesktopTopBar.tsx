import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Bell,
  Users,
  MoreHorizontal,
  X,
  Settings,
  BarChart3,
  History,
  Crown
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
  const userName = user?.name ? user.name.split(' ')[0] : 'Guest';
  const initial = isGuest ? 'G' : userName.charAt(0).toUpperCase();
  const userPhoto = user?.photoURL;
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
    <header className="h-16 px-4 bg-[#000000] flex items-center justify-between gap-4 flex-shrink-0 select-none z-40">
      {/* Left: Menu dots & Back / Forward arrows */}
      <div className="flex items-center gap-2 min-w-[160px]">
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
            title="Menu"
          >
            <MoreHorizontal size={22} />
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-11 w-52 rounded-lg bg-[#282828] border border-white/10 shadow-[0_16px_36px_rgba(0,0,0,0.75)] py-1.5 z-50 text-[13px] font-medium text-white/90">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onGoHome();
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
              >
                <span>Home</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenStats();
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
              >
                <BarChart3 size={15} className="text-[#b3b3b3]" />
                <span>Listening Stats</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenHistory();
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
              >
                <History size={15} className="text-[#b3b3b3]" />
                <span>Listening History</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateTab('premium');
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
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
                className="w-full px-3.5 py-2.5 text-left hover:bg-[#3e3e3e] flex items-center gap-2.5 cursor-pointer"
              >
                <Settings size={15} className="text-[#b3b3b3]" />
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
          className="w-8 h-8 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
          title="Go back"
        >
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              window.history.forward();
            } catch {}
          }}
          className="w-8 h-8 rounded-full flex items-center justify-center text-[#7a7a7a] hover:text-white transition-colors cursor-pointer"
          title="Go forward"
        >
          <ChevronRight size={22} strokeWidth={2} />
        </button>
      </div>

      {/* Center: Circular Home button + Pill Search bar ("What do you want to play?") */}
      <div className="flex items-center justify-center gap-2 flex-1 max-w-[546px]">
        <button
          type="button"
          onClick={onGoHome}
          className="w-12 h-12 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] hover:scale-105 active:scale-95 flex items-center justify-center transition-all flex-shrink-0 cursor-pointer"
          title="Home"
        >
          {isHomeActive ? (
            <svg viewBox="0 0 24 24" className="w-6 h-6 fill-white">
              <path d="M12.5 3.247a1 1 0 0 0-1 0L4 7.577V20h4.5v-6a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v6H20V7.577l-7.5-4.33zm-2-1.732a3 3 0 0 1 3 0l7.5 4.33a2 2 0 0 1 1 1.732V21a1 1 0 0 1-1 1h-6.5a1 1 0 0 1-1-1v-6h-3v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.577a2 2 0 0 1 1-1.732l7.5-4.33z" />
              <path d="M12 3.8 4 8.4V20h5v-6.5h6V20h5V8.4L12 3.8z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-6 h-6 fill-[#b3b3b3] hover:fill-white transition-colors">
              <path d="M12.5 3.247a1 1 0 0 0-1 0L4 7.577V20h4.5v-6a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v6H20V7.577l-7.5-4.33zm-2-1.732a3 3 0 0 1 3 0l7.5 4.33a2 2 0 0 1 1 1.732V21a1 1 0 0 1-1 1h-6.5a1 1 0 0 1-1-1v-6h-3v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.577a2 2 0 0 1 1-1.732l7.5-4.33z" />
            </svg>
          )}
        </button>

        <div
          onClick={() => {
            searchInputRef.current?.focus();
            onSearchFocus();
          }}
          className="flex-1 h-12 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] focus-within:bg-[#242424] focus-within:ring-2 focus-within:ring-white flex items-center px-3.5 gap-3 transition-all cursor-text group"
        >
          <Search
            size={20}
            className={`flex-shrink-0 transition-colors ${
              isSearchActive ? 'text-white' : 'text-[#b3b3b3] group-hover:text-white'
            }`}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={onSearchFocus}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="What do you want to play?"
            className="flex-1 bg-transparent text-[15px] font-normal text-white placeholder:text-[#b3b3b3] outline-none border-0 min-w-0"
          />

          {searchQuery && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSearchChange('');
                searchInputRef.current?.focus();
              }}
              className="text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
              title="Clear search"
            >
              <X size={18} />
            </button>
          )}

          <div className="h-6 w-px bg-white/15 flex-shrink-0" />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSearchFocus();
            }}
            className={`flex-shrink-0 transition-colors cursor-pointer ${
              isSearchActive ? 'text-white' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title="Browse"
          >
            {/* Browse crate icon matching Spotify Desktop search bar */}
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
              <path d="M15 15.5c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2z" />
              <path d="M1.513 9.37A1 1 0 0 1 2.291 9h19.418a1 1 0 0 1 .979 1.208l-2.339 11a1 1 0 0 1-.978.792H4.63a1 1 0 0 1-.978-.792l-2.339-11a1 1 0 0 1 .2-.838zM3.525 11l1.913 9h13.123l1.913-9H3.525zM4 2a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v4H4V2zm2 1v2h12V3H6z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Right: What's New / Stats, Activity / History, Profile Avatar */}
      <div className="flex items-center justify-end gap-2 min-w-[160px]">
        <button
          type="button"
          onClick={onOpenStats}
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white hover:scale-105 transition-all cursor-pointer"
          title="Listening Stats"
        >
          <Bell size={18} />
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white hover:scale-105 transition-all cursor-pointer"
          title="Listening History"
        >
          <Users size={18} />
        </button>

        <button
          type="button"
          onClick={isGuest ? onOpenAuth : onOpenProfile}
          className="w-11 h-11 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] hover:scale-105 active:scale-95 p-1.5 flex items-center justify-center transition-all cursor-pointer relative"
          title={isGuest ? 'Sign in' : user?.name || 'Profile'}
        >
          <div className="w-8 h-8 rounded-full overflow-hidden bg-[#333333] flex items-center justify-center">
            {userPhoto ? (
              <img src={userPhoto} alt={userName} className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs font-bold text-white">{initial}</span>
            )}
          </div>
          {!isGuest && (
            <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#3d91f4] ring-2 ring-[#1f1f1f]" />
          )}
        </button>
      </div>
    </header>
  );
};
