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
  Maximize2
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
    <aside className="ytify-glass-panel hidden lg:flex flex-col w-[290px] xl:w-[335px] flex-shrink-0 rounded-2xl overflow-y-auto select-none">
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
          <div className="px-4">
            <div
              onClick={() => {
                if (!currentSong) onPlaySong(activeSong);
              }}
              className="relative aspect-square w-full rounded-[8px] overflow-hidden bg-[#1f1f1f] shadow-[0_12px_32px_rgba(0,0,0,0.55)] group cursor-pointer"
            >
              <img
                src={getHighResThumbnail(activeSong)}
                alt={activeSong.name}
                className="w-full h-full object-cover"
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
            className="mx-4 mt-2 rounded-2xl p-4 relative overflow-hidden group border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_12px_30px_rgba(0,0,0,0.35)] backdrop-blur-2xl"
            style={{ backgroundColor: lyricsCardColor }}
          >
            <div className="flex items-center justify-between mb-2">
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

            <div className="h-44 overflow-hidden relative">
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
                    className="w-full flex items-center gap-2.5 p-1.5 rounded-[6px] hover:bg-white/10 text-left transition-colors cursor-pointer group"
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
  const artistName =
    typeof song.artist === 'string'
      ? song.artist
      : song.artist?.name || song.artists?.map((a) => a.name).join(', ') || 'Artist';

  return (
    <div
      className="absolute inset-0 z-30 rounded-[8px] flex flex-col overflow-hidden"
      style={{
        background:
          'linear-gradient(180deg, rgba(110, 20, 28, 0.96) 0%, rgba(42, 12, 18, 0.98) 70%, #121212 100%)'
      }}
    >
      <div className="px-6 pt-4 pb-2 flex items-center justify-between flex-shrink-0">
        <div>
          <p className="text-sm font-bold text-white">{song.name}</p>
          <p className="text-xs text-white/70">{artistName}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors cursor-pointer"
          title="Close lyrics"
        >
          <X size={18} />
        </button>
      </div>
      <div className="flex-1 min-h-0 px-6 pb-6">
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
  );
};
