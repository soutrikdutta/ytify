import React, { useState, useEffect } from 'react';
import type { Song } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { getHighResThumbnail } from '../../api';
import { usePlaybackTime } from '../../utils/playbackTimeStore';
import { LyricsView } from '../LyricsView';
import {
  CheckCircle2,
  PlusCircle,
  X,
  Music2,
  Play,
  Maximize2,
  Minimize2
} from 'lucide-react';

interface DesktopRightPanelProps {
  currentSong: Song | null;
  isPlaying: boolean;
  duration: number;
  queue: Song[];
  onPlaySong: (song: Song) => void;
  onSeek: (time: number) => void;
  onClosePanel: () => void;
  onOpenCenterLyrics: () => void;
}

export const DesktopRightPanel: React.FC<DesktopRightPanelProps> = ({
  currentSong,
  isPlaying,
  duration,
  queue,
  onPlaySong,
  onSeek,
  onClosePanel,
  onOpenCenterLyrics
}) => {
  const currentTime = usePlaybackTime();
  const { isLiked, toggleLike, userData } = useAuth();
  const [lyricsCardColor, setLyricsCardColor] = useState('rgb(110, 18, 24)');

  const activeSong = currentSong || userData.history?.[0] || userData.likedSongs?.[0] || null;

  const getArtistName = (song: Song) => {
    if (typeof song.artist === 'string') return song.artist;
    if (song.artist && song.artist.name) return song.artist.name;
    if (song.artists && song.artists.length > 0) return song.artists.map((a) => a.name).join(', ');
    return 'Artist';
  };

  useEffect(() => {
    if (!activeSong) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = getHighResThumbnail(activeSong);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (lum > 24 && lum < 220) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            count++;
          }
        }
        if (count > 0) {
          r = Math.round((r / count) * 0.65);
          g = Math.round((g / count) * 0.55);
          b = Math.round((b / count) * 0.55);
          setLyricsCardColor(`rgb(${Math.max(45, r)}, ${Math.max(18, g)}, ${Math.max(22, b)})`);
        }
      } catch {}
    };
  }, [activeSong?.videoId]);

  const upNext = queue
    .filter((s) => !activeSong || s.videoId !== activeSong.videoId)
    .filter((s, idx, arr) => arr.findIndex((x) => x.videoId === s.videoId) === idx)
    .slice(0, 4);

  return (
    <aside className="ytify-glass-panel dt-right-panel-enter hidden lg:flex flex-col w-[290px] xl:w-[335px] flex-shrink-0 rounded-2xl overflow-y-auto select-none">
      {!activeSong ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 text-[#b3b3b3]">
          <div className="w-14 h-14 rounded-full bg-[#1f1f1f] flex items-center justify-center mb-3 text-white/60">
            <Music2 size={24} />
          </div>
          <p className="text-sm font-bold text-white">Now Playing View</p>
          <p className="text-xs text-[#b3b3b3] mt-1 leading-relaxed">
            Play any song to see artwork, live synced lyrics, and upcoming tracks here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col pb-5">
          {/* Sticky Top Header */}
          <div className="sticky top-0 z-20 bg-black/25 backdrop-blur-xl px-4 pt-3.5 pb-3 flex items-center justify-between gap-2 border-b border-white/[0.06]">
            <span className="text-[15px] font-bold text-white truncate">
              {activeSong.name}
            </span>
            <button
              type="button"
              onClick={onClosePanel}
              className="w-8 h-8 rounded-full hover:bg-[#1f1f1f] text-[#b3b3b3] hover:text-white flex items-center justify-center transition-colors cursor-pointer flex-shrink-0"
              title="Hide Now Playing view"
            >
              <X size={17} />
            </button>
          </div>

          {/* Large Square Album Art */}
          <div key={activeSong.videoId} className="px-4 pt-1 dt-track-swap">
            <div
              onClick={() => {
                if (!currentSong) onPlaySong(activeSong);
              }}
              className={`dt-hero-art relative aspect-square w-full rounded-2xl overflow-hidden bg-white/5 group cursor-pointer ${
                isPlaying && currentSong?.videoId === activeSong.videoId ? 'is-playing' : ''
              }`}
              style={{
                boxShadow:
                  isPlaying && currentSong?.videoId === activeSong.videoId
                    ? `0 22px 50px -10px ${lyricsCardColor}, 0 12px 30px rgba(0,0,0,0.6)`
                    : '0 14px 34px rgba(0,0,0,0.5)'
              }}
            >
              <img
                src={getHighResThumbnail(activeSong)}
                alt={activeSong.name}
                className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              {!currentSong && (
                <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <div className="w-12 h-12 rounded-full bg-[#1ed760] text-black flex items-center justify-center shadow-xl">
                    <Play size={22} fill="currentColor" className="ml-0.5" />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Song Title, Artist & Liked Checkmark */}
          <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-[20px] font-extrabold text-white leading-tight line-clamp-2">
                {activeSong.name}
              </h2>
              <p className="text-[14px] font-medium text-[#b3b3b3] truncate mt-1">
                {getArtistName(activeSong)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => toggleLike(activeSong)}
              className="flex-shrink-0 transition-transform active:scale-90 cursor-pointer"
              title={isLiked(activeSong.videoId) ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
            >
              {isLiked(activeSong.videoId) ? (
                <CheckCircle2 size={24} className="text-black fill-[#1ed760]" />
              ) : (
                <PlusCircle size={23} className="text-[#b3b3b3] hover:text-white" />
              )}
            </button>
          </div>

          {/* Lyrics Preview Card (uses existing LyricsView engine) */}
          <div
            className="dt-sheen-card mx-4 mt-2 rounded-2xl p-4 relative overflow-hidden group border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_14px_34px_rgba(0,0,0,0.4)]"
            style={{
              background: `linear-gradient(160deg, ${lyricsCardColor} 0%, rgba(12, 14, 20, 0.85) 100%)`
            }}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[15px] font-bold text-white">Lyrics preview</span>
              {currentSong && (
                <button
                  type="button"
                  onClick={onOpenCenterLyrics}
                  className="px-2.5 py-1 rounded-full bg-black/35 hover:bg-black/55 text-[11px] font-bold text-white flex items-center gap-1 transition-colors cursor-pointer"
                  title="Expand lyrics"
                >
                  <Maximize2 size={11} />
                  <span>Show lyrics</span>
                </button>
              )}
            </div>

            <div className="h-44 overflow-hidden relative pt-0">
              <LyricsView
                videoId={activeSong.videoId}
                title={activeSong.name}
                artist={getArtistName(activeSong)}
                duration={duration || 180}
                currentTime={currentSong?.videoId === activeSong.videoId ? currentTime : 0}
                isPlaying={Boolean(currentSong?.videoId === activeSong.videoId && isPlaying)}
                onSeek={currentSong?.videoId === activeSong.videoId ? onSeek : undefined}
                compact={true}
                className="h-full"
              />
            </div>
          </div>

          {/* Next in Queue Card */}
          {upNext.length > 0 && (
            <div className="ytify-glass-card mx-4 mt-3.5 rounded-2xl p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[14px] font-bold text-white">Next in queue</span>
              </div>
              <div className="space-y-1.5">
                {upNext.map((item) => (
                  <button
                    key={`rp-q-${item.videoId}`}
                    type="button"
                    onClick={() => onPlaySong(item)}
                    className="dt-row-glide w-full flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-white/[0.07] text-left cursor-pointer group"
                  >
                    <img
                      src={getHighResThumbnail(item)}
                      alt={item.name}
                      className="w-10 h-10 rounded-[4px] object-cover flex-shrink-0 bg-[#282828]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-white truncate group-hover:text-[#1ed760] transition-colors">
                        {item.name}
                      </p>
                      <p className="text-[12px] text-[#b3b3b3] truncate">
                        {getArtistName(item)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

export const DesktopCenterLyrics: React.FC<{
  song: Song;
  isPlaying: boolean;
  duration: number;
  onSeek: (time: number) => void;
  onClose: () => void;
}> = ({ song, isPlaying, duration, onSeek, onClose }) => {
  const currentTime = usePlaybackTime();
  const { isLiked, toggleLike } = useAuth();
  const [accentRgb, setAccentRgb] = useState('72, 24, 38');

  const artistName =
    typeof song.artist === 'string'
      ? song.artist
      : song.artist?.name || song.artists?.map((a) => a.name).join(', ') || 'Artist';

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = getHighResThumbnail(song);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (lum > 24 && lum < 220) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            count++;
          }
        }
        if (count > 0) {
          setAccentRgb(
            `${Math.max(28, Math.round((r / count) * 0.6))}, ${Math.max(20, Math.round((g / count) * 0.55))}, ${Math.max(32, Math.round((b / count) * 0.65))}`
          );
        }
      } catch {}
    };
  }, [song.videoId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const liked = isLiked(song.videoId);

  return (
    <div
      className="fixed inset-x-2 top-2 bottom-[102px] z-[60] rounded-3xl flex flex-col overflow-hidden border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_28px_80px_rgba(0,0,0,0.72)] backdrop-blur-3xl animate-in fade-in zoom-in-95 duration-200"
      style={{
        background: `radial-gradient(75% 65% at 22% 30%, rgba(${accentRgb}, 0.92), transparent 72%), linear-gradient(180deg, rgba(${accentRgb}, 0.86) 0%, rgba(12, 13, 18, 0.95) 100%)`
      }}
    >
      {/* Header */}
      <div className="px-7 pt-5 pb-3 flex items-center justify-between flex-shrink-0">
        <span className="text-xs uppercase tracking-[0.18em] font-bold text-white/60">
          Now Playing
        </span>
        <button
          type="button"
          onClick={onClose}
          className="ytify-glass-pill w-9 h-9 rounded-full text-white/85 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          title="Minimize player"
        >
          <Minimize2 size={17} />
        </button>
      </div>

      {/* Side-by-side Artwork + Live Synced Lyrics */}
      <div className="flex-1 min-h-0 px-7 pb-7 grid grid-cols-1 md:grid-cols-[minmax(260px,380px)_1fr] gap-8 lg:gap-12 items-center overflow-hidden">
        {/* Left: Artwork + Title + Artist + Like */}
        <div className="flex flex-col items-center md:items-start justify-center min-w-0">
          <div className="w-full max-w-[340px] aspect-square rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.58)] border border-white/15 bg-black/30">
            <img
              src={getHighResThumbnail(song)}
              alt={song.name}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="mt-5 w-full max-w-[340px] flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl font-black text-white leading-tight line-clamp-2">
                {song.name}
              </h2>
              <p className="text-sm font-medium text-white/70 truncate mt-1">
                {artistName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleLike(song)}
              className="flex-shrink-0 transition-transform active:scale-90 cursor-pointer"
              title={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
            >
              {liked ? (
                <CheckCircle2 size={26} className="text-black fill-[#1ed760]" />
              ) : (
                <PlusCircle size={25} className="text-white/70 hover:text-white" />
              )}
            </button>
          </div>
        </div>

        {/* Right: Lyrics glass card */}
        <div className="h-full min-h-0 flex flex-col rounded-3xl bg-black/22 border border-white/12 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] overflow-hidden">
          <div className="flex items-center justify-between mb-2 flex-shrink-0">
            <span className="text-sm font-bold text-white/85">Lyrics</span>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            <LyricsView
              videoId={song.videoId}
              title={song.name}
              artist={artistName}
              duration={duration || 180}
              currentTime={currentTime}
              isPlaying={isPlaying}
              onSeek={onSeek}
              className="h-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
