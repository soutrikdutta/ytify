import React, { useState, useRef } from 'react';
import type { Song } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { getHighResThumbnail } from '../../api';
import { usePlaybackTime } from '../../utils/playbackTimeStore';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Mic2,
  ListMusic,
  Volume2,
  Volume1,
  VolumeX,
  PanelRight,
  Maximize2,
  Minimize2,
  CheckCircle2,
  PlusCircle
} from 'lucide-react';

interface DesktopPlayerBarProps {
  currentSong: Song | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  duration: number;
  volume: number;
  isShuffle: boolean;
  showRightPanel: boolean;
  showCenterLyrics: boolean;
  onPlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleShuffle: () => void;
  onToggleRightPanel: () => void;
  onToggleCenterLyrics: () => void;
}

export const DesktopPlayerBar: React.FC<DesktopPlayerBarProps> = ({
  currentSong,
  isPlaying,
  isBuffering = false,
  duration,
  volume,
  isShuffle,
  showRightPanel,
  showCenterLyrics,
  onPlayPause,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onToggleRightPanel,
  onToggleCenterLyrics
}) => {
  const currentTime = usePlaybackTime();
  const { isLiked, toggleLike } = useAuth();
  const [isRepeat, setIsRepeat] = useState(false);
  const [prevVol, setPrevVol] = useState(volume || 80);
  const [isDragging, setIsDragging] = useState(false);
  const [dragRatio, setDragRatio] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);

  const getArtistName = (song: Song) => {
    if (typeof song.artist === 'string') return song.artist;
    if (song.artist && song.artist.name) return song.artist.name;
    if (song.artists && song.artists.length > 0) return song.artists.map((a) => a.name).join(', ');
    return 'Artist';
  };

  const parseDuration = (d?: string | number | null): number => {
    if (!d) return 0;
    if (typeof d === 'number') return d;
    const parts = String(d).split(':').map(Number);
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) return parts[0] * 60 + parts[1];
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 0;
  };

  const effectiveDuration = duration > 0 ? duration : (currentSong ? parseDuration(currentSong.duration) || 180 : 0);
  const ratio = isDragging
    ? dragRatio
    : effectiveDuration > 0
    ? Math.min(1, Math.max(0, currentTime / effectiveDuration))
    : 0;
  const shownTime = isDragging ? dragRatio * effectiveDuration : currentTime;

  const formatTime = (t: number) => {
    if (!t || isNaN(t) || t < 0) return '0:00';
    const sec = Math.floor(t);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const calcRatio = (clientX: number) => {
    if (!barRef.current) return 0;
    const rect = barRef.current.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const toggleMute = () => {
    if (volume > 0) {
      setPrevVol(volume);
      onVolumeChange(0);
    } else {
      onVolumeChange(prevVol || 80);
    }
  };

  const liked = currentSong ? isLiked(currentSong.videoId) : false;

  return (
    <footer className="dt-player-enter h-[86px] px-6 bg-transparent flex items-center justify-between gap-4 flex-shrink-0 select-none z-40 relative">
      {/* Left: Currently playing track info */}
      <div className="flex items-center gap-3.5 w-[30%] min-w-[200px]">
        {currentSong ? (
          <div key={currentSong.videoId} className="dt-track-swap flex items-center gap-3.5 min-w-0">
            <div
              onClick={onToggleRightPanel}
              className={`dt-player-art relative w-14 h-14 rounded-xl overflow-hidden flex-shrink-0 bg-white/5 cursor-pointer ${
                isPlaying ? 'is-playing' : ''
              }`}
            >
              <img
                src={getHighResThumbnail(currentSong)}
                alt={currentSong.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 max-w-[220px]">
              <p
                onClick={onToggleRightPanel}
                className="text-[14px] font-semibold text-white truncate hover:underline cursor-pointer"
                title={currentSong.name}
              >
                {currentSong.name}
              </p>
              <p className="text-[12px] text-white/55 truncate mt-0.5">
                {getArtistName(currentSong)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleLike(currentSong)}
              className="dt-icon-btn ml-1 flex-shrink-0 cursor-pointer"
              title={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
            >
              {liked ? (
                <CheckCircle2 size={19} className="text-black fill-[#1ed760] dt-like-pop" />
              ) : (
                <PlusCircle size={18} className="text-white/55 hover:text-white" />
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 text-white/50">
            <div className="w-14 h-14 rounded-xl bg-white/[0.04] border border-white/[0.06]" />
            <div>
              <p className="text-[13px] font-semibold text-white/70">Ready to play</p>
              <p className="text-[11px] text-white/40">Pick any track</p>
            </div>
          </div>
        )}
      </div>

      {/* Center: Transport controls & progress bar */}
      <div className="flex flex-col items-center justify-center flex-1 max-w-[600px] gap-1.5">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={onToggleShuffle}
            disabled={!currentSong}
            className={`relative p-1 transition-colors cursor-pointer disabled:opacity-40 ${
              isShuffle ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title={isShuffle ? 'Disable shuffle' : 'Enable shuffle'}
          >
            <Shuffle size={16} />
            {isShuffle && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1ed760]" />
            )}
          </button>

          <button
            type="button"
            onClick={onPrev}
            disabled={!currentSong}
            className="p-1 text-[#b3b3b3] hover:text-white transition-colors active:scale-90 cursor-pointer disabled:opacity-40"
            title="Previous"
          >
            <SkipBack size={19} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={onPlayPause}
            disabled={!currentSong}
            className={`dt-play-fab w-9 h-9 rounded-full bg-white text-black flex items-center justify-center cursor-pointer disabled:opacity-40 ${
              isPlaying ? 'is-playing' : ''
            }`}
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isBuffering && isPlaying ? (
              <div className="w-4 h-4 border-2 border-black/25 border-t-black rounded-full animate-spin" />
            ) : isPlaying ? (
              <Pause size={16} className="text-black fill-black" />
            ) : (
              <Play size={16} className="text-black fill-black ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!currentSong}
            className="p-1 text-[#b3b3b3] hover:text-white transition-colors active:scale-90 cursor-pointer disabled:opacity-40"
            title="Next"
          >
            <SkipForward size={19} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={() => setIsRepeat((r) => !r)}
            disabled={!currentSong}
            className={`relative p-1 transition-colors cursor-pointer disabled:opacity-40 ${
              isRepeat ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title={isRepeat ? 'Disable repeat' : 'Enable repeat'}
          >
            <Repeat size={16} />
            {isRepeat && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1ed760]" />
            )}
          </button>
        </div>

        {/* Scrubber */}
        <div className="w-full flex items-center gap-2">
          <span className="text-[11px] text-[#a7a7a7] tabular-nums w-9 text-right">
            {currentSong ? formatTime(shownTime) : '0:00'}
          </span>

          <div
            ref={barRef}
            onPointerDown={(e) => {
              if (!currentSong || !effectiveDuration) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setIsDragging(true);
              setDragRatio(calcRatio(e.clientX));
            }}
            onPointerMove={(e) => {
              if (!isDragging) return;
              setDragRatio(calcRatio(e.clientX));
            }}
            onPointerUp={(e) => {
              if (!isDragging) return;
              e.currentTarget.releasePointerCapture(e.pointerId);
              const r = calcRatio(e.clientX);
              setIsDragging(false);
              if (effectiveDuration > 0) onSeek(r * effectiveDuration);
            }}
            className="flex-1 h-3 flex items-center cursor-pointer group/scrub"
          >
            <div className="w-full h-1 rounded-full bg-white/15 relative overflow-visible">
              <div
                className={`dt-progress-fill h-full rounded-full bg-white group-hover/scrub:bg-[#1ed760] relative ${
                  isPlaying ? 'is-playing' : ''
                }`}
                style={{ width: `${ratio * 100}%` }}
              >
                {currentSong && (
                  <span className="dt-progress-comet absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3 h-3 rounded-full bg-white shadow opacity-0 group-hover/scrub:opacity-100 transition-opacity" />
                )}
              </div>
            </div>
          </div>

          <span className="text-[11px] text-[#a7a7a7] tabular-nums w-9 text-left">
            {currentSong ? formatTime(effectiveDuration) : '0:00'}
          </span>
        </div>
      </div>

      {/* Right: Lyrics, Queue, Device, Volume, Now Playing toggle, Fullscreen */}
      <div className="flex items-center justify-end gap-3 w-[30%] min-w-[210px] text-[#b3b3b3]">
        <button
          type="button"
          onClick={onToggleCenterLyrics}
          disabled={!currentSong}
          className={`relative p-1 transition-colors cursor-pointer disabled:opacity-40 ${
            showCenterLyrics ? 'text-[#1ed760]' : 'hover:text-white'
          }`}
          title="Lyrics"
        >
          <Mic2 size={17} />
          {showCenterLyrics && (
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1ed760]" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleRightPanel}
          className="p-1 hover:text-white transition-colors cursor-pointer"
          title="Queue & Now Playing"
        >
          <ListMusic size={17} />
        </button>

        <div className="flex items-center gap-2 group/vol">
          <button
            type="button"
            onClick={toggleMute}
            className="p-1 hover:text-white transition-colors cursor-pointer"
            title={volume === 0 ? 'Unmute' : 'Mute'}
          >
            {volume === 0 ? (
              <VolumeX size={17} />
            ) : volume < 50 ? (
              <Volume1 size={17} />
            ) : (
              <Volume2 size={17} />
            )}
          </button>

          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = Math.round(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * 100);
              onVolumeChange(pct);
            }}
            className="w-24 h-3 flex items-center cursor-pointer"
          >
            <div className="w-full h-1 rounded-full bg-white/25 relative">
              <div
                className="h-full rounded-full bg-white group-hover/vol:bg-[#1ed760] relative"
                style={{ width: `${Math.min(100, Math.max(0, volume))}%` }}
              >
                <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3 h-3 rounded-full bg-white shadow opacity-0 group-hover/vol:opacity-100 transition-opacity" />
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleRightPanel}
          className={`relative p-1 transition-colors cursor-pointer hidden lg:inline-flex ${
            showRightPanel ? 'text-[#1ed760]' : 'hover:text-white'
          }`}
          title="Now Playing view"
        >
          <PanelRight size={17} />
          {showRightPanel && (
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1ed760]" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleCenterLyrics}
          disabled={!currentSong}
          className={`p-1 transition-colors cursor-pointer disabled:opacity-40 ${
            showCenterLyrics ? 'text-[#1ed760]' : 'hover:text-white'
          }`}
          title={showCenterLyrics ? 'Minimize now playing' : 'Maximize now playing & lyrics'}
        >
          {showCenterLyrics ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
    </footer>
  );
};
