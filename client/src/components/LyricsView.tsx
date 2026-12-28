import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Music2, Minus, Plus, RotateCw } from 'lucide-react';
import {
  fetchLyrics,
  findActiveLine,
  lineProgress,
  type LyricLine,
} from '../utils/lyrics';

interface LyricsViewProps {
  videoId: string;
  title: string;
  artist?: string;
  album?: string;
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  onSeek?: (time: number) => void;
  className?: string;
  compact?: boolean;
}

type Status = 'loading' | 'ready' | 'empty' | 'error';

export const LyricsView: React.FC<LyricsViewProps> = ({
  videoId,
  title,
  artist,
  album,
  duration,
  currentTime,
  isPlaying,
  onSeek,
  className = '',
  compact = false,
}) => {
  const [status, setStatus] = useState<Status>('loading');
  const [lines, setLines] = useState<LyricLine[]>([]);
  const [synced, setSynced] = useState(false);
  const [instrumental, setInstrumental] = useState(false);
  const [active, setActive] = useState(-1);
  const [offset, setOffset] = useState(0);
  const [retryKey, setRetryKey] = useState(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lineEls = useRef<(HTMLButtonElement | null)[]>([]);

  // Interpolated playback clock: `currentTime` only ticks ~4x/sec, so we
  // extrapolate with rAF to get buttery line + word fill motion at 60fps.
  const clock = useRef({ time: 0, at: 0, playing: false });
  useEffect(() => {
    clock.current = { time: currentTime, at: performance.now(), playing: isPlaying };
  }, [currentTime, isPlaying]);

  useEffect(() => {
    if (!videoId) return;
    const ctrl = new AbortController();
    let alive = true;

    setStatus('loading');
    setLines([]);
    setActive(-1);
    setOffset(0);
    setInstrumental(false);
    lineEls.current = [];

    fetchLyrics({ videoId, title, artist, album, duration }, ctrl.signal)
      .then((parsed) => {
        if (!alive) return;
        setLines(parsed.lines);
        setSynced(parsed.synced);
        setInstrumental(parsed.instrumental);
        setStatus(parsed.lines.length ? 'ready' : 'empty');
      })
      .catch(() => {
        if (!alive || ctrl.signal.aborted) return;
        setStatus('error');
      });

    return () => {
      alive = false;
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, retryKey]);

  // Single rAF loop drives highlight + karaoke fill without re-rendering.
  useEffect(() => {
    if (!lines.length || !synced) return;
    let raf = 0;
    let lastIdx = -2;
    let lastEl: HTMLElement | null = null;

    const tick = () => {
      const c = clock.current;
      const elapsed = c.playing ? (performance.now() - c.at) / 1000 : 0;
      const time = c.time + elapsed + offset;
      const idx = findActiveLine(lines, time);

      if (idx !== lastIdx) {
        lastIdx = idx;
        setActive(idx);
      }

      const el = idx >= 0 ? lineEls.current[idx] : null;
      if (el) {
        if (lastEl && lastEl !== el) lastEl.style.setProperty('--p', '0');
        el.style.setProperty('--p', lineProgress(lines[idx], time).toFixed(4));
        lastEl = el;
      } else if (lastEl) {
        lastEl.style.setProperty('--p', '0');
        lastEl = null;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lines, synced, offset]);

  // Keep the active line parked in the middle of the viewport.
  useEffect(() => {
    const box = scrollRef.current;
    const el = active >= 0 ? lineEls.current[active] : null;
    if (!box || !el) return;
    const top = el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2;
    box.scrollTop = Math.max(0, top);
  }, [active]);

  const nudge = useCallback((delta: number) => {
    setOffset((prev) => Math.round((prev + delta) * 10) / 10);
  }, []);

  const seekToLine = useCallback(
    (line: LyricLine) => {
      if (!synced || line.t < 0 || !onSeek) return;
      onSeek(Math.max(0, line.t - offset));
      setActive(findActiveLine(lines, line.t));
    },
    [synced, onSeek, offset, lines]
  );

  const showOffset = synced && status === 'ready';

  return (
    <div className={`relative flex min-h-0 flex-col select-none ${compact ? 'lyrics-preview' : ''} ${className}`}>
      {/* Optional sync offset nudge */}
        {!compact && showOffset && (
 <div className="flex shrink-0 items-center justify-end px-1 pb-1.5">
 <div className="lyrics-offset flex items-center gap-0.5">
 <button
 type="button"
 onClick={() => nudge(-0.5)}
 className="flex h-6 w-6 items-center justify-center rounded-full text-white/35 transition-all duration-200 hover:bg-white/10 hover:text-white active:scale-90"
 title="Lyrics 0.5s earlier"
 >
 <Minus size={11} />
 </button>
 <span className="w-10 text-center font-mono text-[10px] tabular-nums text-white/40">
 {offset > 0 ? '+' : ''}{offset.toFixed(1)}s
 </span>
 <button
 type="button"
 onClick={() => nudge(0.5)}
 className="flex h-6 w-6 items-center justify-center rounded-full text-white/35 transition-all duration-200 hover:bg-white/10 hover:text-white active:scale-90"
 title="Lyrics 0.5s later"
 >
 <Plus size={11} />
 </button>
 </div>
 </div>
 )}

{/* Scrollable lyric field */}
      <div
        ref={scrollRef}
        className={`lyrics-scroll relative min-h-0 flex-1 ${compact ? 'lyrics-scroll-compact overflow-hidden px-0' : 'overflow-y-auto overflow-x-hidden px-1'}`}
        style={compact ? { paddingTop: '0px', paddingBottom: '0.5rem' } : { paddingTop: '2.5rem', paddingBottom: '4rem' }}
      >
        {status === 'loading' && (
          <div className="space-y-3 py-2">
            {[82, 64, 91, 55, 73, 60].map((w, i) => (
              <div
                key={i}
                className="lyrics-skeleton h-[1.15rem] rounded-full"
                style={{ width: `${w}%`, animationDelay: `${i * 90}ms` }}
              />
            ))}
          </div>
        )}

        {(status === 'empty' || status === 'error') && (
          <div className="lyrics-empty flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
            <Music2 size={22} className="text-white/20" />
            <p className="text-[13px] font-semibold text-white/45">
              {instrumental ? 'Instrumental track' : status === 'error' ? 'Could not load lyrics' : 'No lyrics for this track'}
            </p>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="mt-1 flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-white/40 transition-all duration-200 hover:bg-white/10 hover:text-white active:scale-95"
            >
              <RotateCw size={11} /> Try again
            </button>
          </div>
        )}

        {status === 'ready' && (
          <div
            key={`${videoId}-${synced ? 's' : 'p'}`}
            className={synced ? 'lyrics-synced' : 'lyrics-plain'}
          >
            {lines.map((line, i) => (
              <button
                key={`${i}-${line.t}-${line.text.slice(0, 12)}`}
                ref={(el) => { lineEls.current[i] = el; }}
                type="button"
                onClick={() => seekToLine(line)}
                className={`lyric-line block w-full text-left font-black leading-[1.35] tracking-tight ${
                  i === active ? 'is-active' : ''
                } ${synced ? 'is-synced' : 'is-static'}`}
                style={{
                  fontSize: compact ? '0.98rem' : 'clamp(1.15rem, 2.2vw, 1.85rem)',
                  animationDelay: `${Math.min(i * 22, 320)}ms`,
                }}
              >
                {line.text}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default LyricsView;
