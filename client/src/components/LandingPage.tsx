import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePWA } from '../context/PWAContext';
import { isAndroidApp } from '../api';
import {
  Headphones,
  ShieldCheck,
  Zap,
  Smartphone,
  MonitorDown,
  ArrowRight,
  CheckCircle2,
  Download,
  X
} from 'lucide-react';
import { LoginTransition } from './LoginTransition';
import { AuthModal } from './AuthModal';

const CURRENT_YEAR = new Date().getFullYear();

export const LandingPage: React.FC = () => {
  const { signInWithGoogle } = useAuth();
  const { promptInstall, showInstallGuide, setShowInstallGuide } = usePWA();
  const isApk = isAndroidApp();
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [showTransition, setShowTransition] = useState(false);
  const [transitionStatus, setTransitionStatus] = useState<string | undefined>(undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activePreviewImg, setActivePreviewImg] = useState<string | null>(null);

  const previewScreenshots = [
    { src: '/preview/preview-home.jpg', alt: 'Ytify Home Feed' },
    { src: '/preview/preview-player.jpg', alt: 'Ytify Now Playing & Lyrics' },
    { src: '/preview/preview-search.jpg', alt: 'Ytify Search' },
    { src: '/preview/preview-library.jpg', alt: 'Ytify Library' },
    { src: '/preview/preview-premium.jpg', alt: 'Ytify Premium' }
  ];

  useEffect(() => {
    const handleNativeCancel = () => {
      setIsAuthorizing(false);
      setShowTransition(false);
    };
    window.addEventListener('ytify_native_google_cancel', handleNativeCancel);
    return () => {
      window.removeEventListener('ytify_native_google_cancel', handleNativeCancel);
    };
  }, []);

  const handleAddToDesktop = async () => {
    await promptInstall();
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setIsAuthorizing(true);

    const hasNativeBridge =
      ((window as any).AndroidBridge && typeof (window as any).AndroidBridge.requestGoogleSignIn === 'function') ||
      ((window as any).YtifyAndroid && typeof (window as any).YtifyAndroid.requestGoogleSignIn === 'function');

    if (hasNativeBridge) {
      try {
        if ((window as any).AndroidBridge?.requestGoogleSignIn) {
          (window as any).AndroidBridge.requestGoogleSignIn();
        } else {
          (window as any).YtifyAndroid.requestGoogleSignIn();
        }
        setTimeout(() => setIsAuthorizing(false), 4000);
        return;
      } catch (nativeErr) {
        console.warn('Native Google Sign-In call failed, falling back to web popup:', nativeErr);
      }
    }

    try {
      await signInWithGoogle();
      setTransitionStatus('Welcome to Ytify');
      setShowTransition(true);
      setTimeout(() => {
        setIsAuthorizing(false);
        setShowTransition(false);
      }, 1500);
    } catch (err: any) {
      setIsAuthorizing(false);
      setShowTransition(false);
      console.error('Google Sign-In Error:', err);
      if (err.code === 'auth/unauthorized-domain') {
        setErrorMessage('Please ensure soutrik-ytify.vercel.app is authorized in Firebase Console.');
      } else if (err.code === 'auth/popup-blocked') {
        setErrorMessage('Popup blocked by browser. Please enable popups or continue as guest.');
        setIsAuthModalOpen(true);
      } else if (err.code !== 'auth/popup-closed-by-user') {
        setIsAuthModalOpen(true);
      }
    }
  };

  const GoogleIcon = () => (
    <svg className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.03 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
    </svg>
  );

  return (
    <>
      {showTransition && (
        <LoginTransition
          isActive={showTransition}
          statusText={transitionStatus}
          onComplete={() => setShowTransition(false)}
        />
      )}

      {isApk ? (
        /* NATIVE APK LOGIN SCREEN (Unchanged) */
        <div className="relative min-h-[100dvh] w-full bg-[#000000] text-white flex flex-col justify-between items-center px-6 py-10 sm:py-14 select-none overflow-hidden font-sans">
          <div className="w-full flex justify-center pt-2 z-10">
            <span className="text-xs uppercase tracking-[0.25em] font-semibold text-white/40">
              Ytify Music
            </span>
          </div>

          <div className="flex flex-col items-center justify-center text-center my-auto px-4 z-10 max-w-sm">
            <div className="relative mb-7">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-neutral-900 border border-white/15 p-4 flex items-center justify-center relative overflow-hidden">
                <img
                  src="/ytify-icon.png"
                  alt="Ytify"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>

            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-tight mb-3">
              Millions of songs.
              <br />
              <span className="text-white">Free on Ytify.</span>
            </h1>

            <p className="text-sm text-neutral-400 max-w-xs font-normal">
              Stream all your favorites, discover new tracks, and build your library in crystal clear audio.
            </p>

            {errorMessage && (
              <div className="mt-4 px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs text-center">
                {errorMessage}
              </div>
            )}
          </div>

          <div className="w-full max-w-sm flex flex-col gap-4 z-10 pb-6">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isAuthorizing}
              className="w-full h-13 py-3.5 px-6 rounded-full bg-white text-black font-bold text-sm sm:text-base flex items-center justify-center gap-3 hover:bg-neutral-100 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
            >
              <GoogleIcon />
              <span>{isAuthorizing ? 'Signing in with Google...' : 'Continue with Google'}</span>
            </button>
            <p className="text-[11px] text-neutral-500 text-center leading-relaxed px-4 pt-1">
              By continuing, you agree to Ytify's Terms of Service and Privacy Policy.
            </p>
          </div>
        </div>
      ) : (
        /* REDESIGNED BROWSER LANDING PAGE: Play Store-style Mobile + Clean Desktop */
        <>
          {/* MOBILE VIEW (md:hidden): Google Play Store-style app page */}
          <div
            className="md:hidden relative min-h-[100dvh] w-full text-white font-sans antialiased overflow-x-hidden pb-12 px-5 pt-10 select-none"
            style={{
              background:
                'radial-gradient(95% 50% at 50% -8%, rgba(30, 215, 96, 0.22), transparent 65%), radial-gradient(70% 45% at 85% 65%, rgba(16, 145, 72, 0.12), transparent 70%), linear-gradient(180deg, #071911 0%, #050a08 42%, #000000 100%)'
            }}
          >
            {/* App Icon + Title + Developer */}
            <div className="flex items-start gap-5">
              <div className="w-[74px] h-[74px] rounded-[18px] bg-[#1e1e1e] border border-white/10 p-2.5 flex items-center justify-center flex-shrink-0 shadow-lg overflow-hidden">
                <img
                  src="/ytify-icon.png"
                  alt="Ytify"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <h1 className="text-[24px] font-semibold leading-[1.18] tracking-tight text-white">
                  Ytify - Music
                </h1>
                <p className="text-[14px] font-medium text-[#a8c7fa] mt-1">
                  built by :- SOUTRIK
                </p>
                <p className="text-[12px] text-[#b3b3b3] mt-0.5">
                  Ad-free • High quality audio
                </p>
              </div>
            </div>

            {/* Stats Row (Rating | Size/Version) */}
            <div className="mt-7 flex items-center justify-around py-2">
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1 text-[15px] font-semibold text-white">
                  <span>100M+</span>
                </div>
                <span className="text-[12px] text-[#b3b3b3] mt-0.5">
                  Songs
                </span>
              </div>

              <div className="h-7 w-px bg-white/15" />

              <div className="flex flex-col items-center">
                <Download size={16} className="text-white/90" />
                <span className="text-[12px] text-[#b3b3b3] mt-1">
                  6.9 MB
                </span>
              </div>
            </div>

            {/* Full-width glossy blue/cyan liquid glass Download APK button */}
            <div className="mt-5">
              <a
                href="/ytify-v3.4.3.apk"
                download="ytify-v3.4.3.apk"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(168, 224, 255, 0.36) 0%, rgba(28, 128, 198, 0.62) 48%, rgba(8, 72, 128, 0.88) 100%)',
                  boxShadow:
                    'inset 0 1.5px 1px rgba(255, 255, 255, 0.65), inset 0 -2px 6px rgba(56, 189, 248, 0.5), 0 8px 24px rgba(14, 165, 233, 0.32)'
                }}
                className="w-full h-12 rounded-full border border-sky-200/45 text-white text-[15px] font-medium flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
              >
                <Smartphone size={16} />
                <span>Download APK</span>
              </a>
            </div>

            {/* Horizontal Preview Screenshots Carousel */}
            <div className="mt-6 -mx-5 px-5 flex gap-3 overflow-x-auto no-scrollbar pb-2">
              {previewScreenshots.map((shot) => (
                <button
                  key={shot.src}
                  type="button"
                  onClick={() => setActivePreviewImg(shot.src)}
                  className="w-[146px] flex-shrink-0 rounded-[14px] overflow-hidden border border-white/10 bg-[#1a1a1a] shadow-lg active:scale-[0.97] transition-transform cursor-pointer"
                >
                  <img
                    src={shot.src}
                    alt={shot.alt}
                    className="w-full h-[310px] object-cover object-top block"
                    loading="eager"
                  />
                </button>
              ))}
            </div>

            {/* About this app */}
            <div className="mt-7">
              <div className="flex items-center justify-between">
                <h2 className="text-[19px] font-semibold text-white tracking-tight">
                  About this app
                </h2>
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-white/75">
                  <ArrowRight size={20} />
                </div>
              </div>
              <p className="mt-2.5 text-[14px] leading-relaxed text-[#b3b3b3]">
                Stream millions of official studio tracks with synced lyrics, instant playlist imports from Spotify &amp; YouTube Music, and smooth background playback.
              </p>

              {/* Category Pill Tags */}
              <div className="mt-5 flex flex-wrap gap-2.5">
                {['Streaming', 'Synced Lyrics', 'Offline Mode'].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="px-3.5 py-1.5 rounded-[8px] border border-white/25 text-[13px] font-medium text-white/90"
                    >
                      {tag}
                    </span>
                  )
                )}
              </div>
            </div>

            {/* Tap-to-zoom screenshot modal */}
            {activePreviewImg && (
              <div
                onClick={() => setActivePreviewImg(null)}
                className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
              >
                <button
                  type="button"
                  onClick={() => setActivePreviewImg(null)}
                  className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
                  aria-label="Close preview"
                >
                  <X size={20} />
                </button>
                <img
                  src={activePreviewImg}
                  alt="App Preview"
                  className="max-h-[86vh] w-auto rounded-2xl border border-white/15 shadow-2xl"
                />
              </div>
            )}
          </div>

          {/* DESKTOP VIEW (hidden md:block): Unchanged */}
          <div
            className="hidden md:block relative min-h-[100dvh] w-full overflow-x-hidden text-white font-sans antialiased"
            style={{
              background:
                'radial-gradient(90% 55% at 50% -10%, rgba(30, 215, 96, 0.18), transparent 65%), linear-gradient(180deg, #071911 0%, #050a08 38%, #000000 100%)'
            }}
          >
          {/* FLOATING GLASS HEADER */}
          <header className="sticky top-0 z-40 w-full border-b border-white/[0.06] bg-black/45 backdrop-blur-xl">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
              <a href="#" className="flex items-center gap-2.5 group">
                <img
                  src="/ytify-icon.png"
                  alt="Ytify"
                  className="h-8 w-8 rounded-full object-cover ring-1 ring-white/15"
                />
                <span className="text-lg font-black tracking-tight text-white">
                  Ytify
                </span>
              </a>
            </div>
          </header>

          {/* HERO SECTION */}
          <main className="mx-auto max-w-6xl px-5 sm:px-8 pt-16 sm:pt-24 pb-20">
            <section className="max-w-3xl mx-auto text-center">
              <h1 className="text-[clamp(2.5rem,6.5vw,4.5rem)] font-black leading-[1.03] tracking-[-0.04em] text-white">
                Music, stripped of
                <br />
                <span className="text-[#1ed760]">all the noise.</span>
              </h1>

              <p className="mt-5 max-w-xl mx-auto text-[15px] sm:text-[17px] leading-relaxed text-white/65">
                Stream millions of official studio tracks with synced lyrics, instant playlist imports from Spotify &amp; YouTube Music, and smooth background playback.
              </p>

              {errorMessage && (
                <div className="mt-5 max-w-md mx-auto rounded-xl border border-rose-500/30 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
                  {errorMessage}
                </div>
              )}

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                {/* Desktop only: Continue with Google */}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isAuthorizing}
                  className="hidden md:flex w-full sm:w-auto h-12 px-6 rounded-full bg-white hover:bg-neutral-200 text-black text-[14px] font-bold items-center justify-center gap-2.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-60"
                >
                  <GoogleIcon />
                  <span>{isAuthorizing ? 'Signing in...' : 'Continue with Google'}</span>
                  <ArrowRight size={15} className="ml-0.5 opacity-70" />
                </button>

                {/* Desktop only: Add to Desktop (triggers browser shortcut/install prompt) */}
                <button
                  type="button"
                  onClick={handleAddToDesktop}
                  style={{
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.09) 100%)',
                    backdropFilter: 'blur(24px) saturate(180%)',
                    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -1px 0 rgba(255,255,255,0.12), 0 12px 32px rgba(0,0,0,0.35)'
                  }}
                  className="hidden md:flex w-full sm:w-auto h-12 px-7 rounded-full border border-white/35 hover:border-white/50 text-white text-[14px] font-semibold items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                >
                  <MonitorDown size={16} />
                  <span>Add to Desktop</span>
                </button>

                {/* Mobile only: iOS clear white liquid glass Download APK button */}
                <a
                  href="/ytify-v3.4.3.apk"
                  download="ytify-v3.4.3.apk"
                  style={{
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.09) 100%)',
                    backdropFilter: 'blur(24px) saturate(180%)',
                    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -1px 0 rgba(255,255,255,0.12), 0 12px 32px rgba(0,0,0,0.35)'
                  }}
                  className="flex md:hidden w-full sm:w-auto h-12 px-7 rounded-full border border-white/35 hover:border-white/50 text-white text-[14px] font-semibold items-center justify-center gap-2 transition-all active:scale-95"
                >
                  <Smartphone size={16} />
                  <span>Download APK (v3.4.3)</span>
                </a>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12px] font-medium text-white/45">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-[#1ed760]" /> Zero ads
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-[#1ed760]" /> Synced lyrics
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-[#1ed760]" /> Cloud-synced library
                </span>
              </div>
            </section>

            {/* FEATURES GRID */}
            <section id="features" className="mt-24 sm:mt-28">
              <div className="text-center max-w-2xl mx-auto mb-12">
                <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                  Everything you expect from a modern player.
                </h2>
                <p className="mt-3 text-sm sm:text-base text-white/55">
                  Fast, clean, and thoughtfully designed for listeners who care about sound and speed.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 sm:p-7">
                  <div className="h-11 w-11 rounded-2xl bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center mb-5">
                    <Headphones size={21} />
                  </div>
                  <h3 className="text-lg font-bold text-white">Studio-Grade Audio</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/55">
                    YouTube Music is set as the default source so official studio tracks rank first with rich, balanced audio.
                  </p>
                </div>

                <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 sm:p-7">
                  <div className="h-11 w-11 rounded-2xl bg-sky-400/15 text-sky-300 flex items-center justify-center mb-5">
                    <Zap size={21} />
                  </div>
                  <h3 className="text-lg font-bold text-white">Full Playlist Imports</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/55">
                    Paste any Spotify or YouTube Music playlist link and bring over every single track — even 250+ song playlists.
                  </p>
                </div>

                <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 sm:p-7">
                  <div className="h-11 w-11 rounded-2xl bg-purple-400/15 text-purple-300 flex items-center justify-center mb-5">
                    <ShieldCheck size={21} />
                  </div>
                  <h3 className="text-lg font-bold text-white">Synced Across Devices</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/55">
                    Sign in with Google to keep your liked songs, playlists, listening stats, and history synced seamlessly.
                  </p>
                </div>
              </div>
            </section>
          </main>

          {/* FOOTER */}
          <footer className="border-t border-white/[0.07] py-8 px-5 sm:px-8">
            <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/45">
              <div className="flex items-center gap-2">
                <img src="/ytify-icon.png" alt="" className="h-5 w-5 rounded-full object-cover" />
                <span>&copy; {CURRENT_YEAR} Ytify. Built by Soutrik.</span>
              </div>
              <div className="flex items-center gap-6">
                <a href="#features" className="hover:text-white transition-colors">Features</a>
                <a
                  href="https://soutrik.xyz"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  soutrik.xyz
                </a>
              </div>
            </div>
          </footer>
        </div>
        </>
      )}

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />

      {showInstallGuide && (
        <div
          className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowInstallGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#181818] border border-white/15 p-6 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold">Add Ytify to Desktop</h3>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-white/70 leading-relaxed mb-4">
              Your browser blocks websites from opening the shortcut popup directly. To create the desktop shortcut:
            </p>
            <ol className="space-y-2.5 text-sm text-white/90 list-decimal list-inside mb-5">
              <li>
                Open your browser menu (<span className="font-semibold">⋮</span> or <span className="font-semibold">≡</span>) at the top right.
              </li>
              <li>
                Go to <span className="font-semibold">Save and share</span> → <span className="font-semibold">Create shortcut…</span> (or <span className="font-semibold">Install Ytify</span>).
              </li>
              <li>
                Click <span className="font-semibold">Create</span> to pin Ytify to your desktop.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="w-full h-10 rounded-full bg-white hover:bg-neutral-200 text-black text-sm font-bold transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
