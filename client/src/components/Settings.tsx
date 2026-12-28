import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Sliders, 
  Volume2, 
  Trash2, 
  LogIn, 
  User as UserIcon,
  Sparkles,
  Check,
  Smartphone,
  RefreshCw,
  Globe,
  Code2,
  X,
  Zap,
  ChevronRight,
  Copy,
  ShieldCheck,
  Clock,
  Gift,
  Receipt,
  Headphones,
  AlertCircle,
  CheckCircle2,
  Info,
  Battery,
  MonitorSmartphone,
  Lock,
  Download,
  ArrowLeft
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';
import { isNativePlatform, isMobileInDesktopMode } from '../api';
import { db, doc, setDoc } from '../firebase';
import { QR_CODE_DATA_URI } from '../qrCodeData';

interface SettingsProps {
  onOpenTaste?: () => void;
  onGoBack?: () => void;
  isActive?: boolean;
}

export const Settings: React.FC<SettingsProps> = ({ onOpenTaste: _onOpenTaste, onGoBack, isActive = false }) => {
  const { user, signOut, userData, redeemPromoCode } = useAuth();
  const [showModal, setShowModal] = useState(false);
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [justVerifiedPremium, setJustVerifiedPremium] = useState(false);
  const [showRedeemInput, setShowRedeemInput] = useState(false);
  const [redeemCode, setRedeemCode] = useState('');
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const redeemInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showRedeemInput) {
      const timer = setTimeout(() => {
        redeemInputRef.current?.focus();
        try {
          (window as any).YtifyAndroid?.showKeyboard?.();
        } catch {}
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [showRedeemInput]);
  const [backgroundPlayEnabled, setBackgroundPlayEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ytify_background_play');
      return saved !== 'false';
    } catch {
      return true;
    }
  });
  const [isUpdating, setIsUpdating] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showBackgroundMusicModal, setShowBackgroundMusicModal] = useState(false);
  const [activeBrandTab, setActiveBrandTab] = useState<'xiaomi' | 'samsung' | 'vivo_oppo' | 'ios' | 'general'>('xiaomi');
  const [isTestingAudio, setIsTestingAudio] = useState(false);
  const [isDesktopModeActive, setIsDesktopModeActive] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isMobileInDesktopMode() || document.documentElement.classList.contains('mobile-in-desktop-mode');
  });

  const handleEnableDesktopSiteFix = () => {
    try {
      const viewportMeta = document.querySelector('meta[name="viewport"]');
      if (viewportMeta) {
        viewportMeta.setAttribute('content', 'width=980, initial-scale=0.4, maximum-scale=5.0, user-scalable=yes');
      }

      document.documentElement.classList.add('mobile-in-desktop-mode');
      document.documentElement.classList.add('is-mobile-device');

      const minDim = Math.min(window.screen.width, window.screen.height) || 412;
      const curW = window.innerWidth || 980;
      const s = Math.max(1, curW / minDim);
      document.documentElement.style.setProperty('--mobile-scale', s.toFixed(3));
      document.documentElement.style.fontSize = (16 * s).toFixed(2) + 'px';

      localStorage.setItem('ytify_force_desktop', 'true');
      setIsDesktopModeActive(true);
      setShowBackgroundMusicModal(false);

      showToast('⚡ Switched to Desktop Site Mode!');
    } catch (e) {
      console.warn('Desktop site toggle error:', e);
    }
  };
  const [hasClickedCheck, setHasClickedCheck] = useState<boolean>(() => {
    try {
      const u = localStorage.getItem('ytify_current_user');
      if (u) {
        const parsed = JSON.parse(u);
        const saved = localStorage.getItem(`ytify_check_status_active_${parsed.uid}`);
        if (saved) {
          const data = JSON.parse(saved);
          if (data.active && (Date.now() - data.timestamp < 15 * 60 * 1000)) {
            return true;
          }
        }
      }
    } catch {}
    return false;
  });

  const [hasCheckedOnce, setHasCheckedOnce] = useState<boolean>(() => {
    try {
      const u = localStorage.getItem('ytify_current_user');
      if (u) {
        const parsed = JSON.parse(u);
        const saved = localStorage.getItem(`ytify_check_status_active_${parsed.uid}`);
        if (saved) {
          const data = JSON.parse(saved);
          if (data.active && (Date.now() - data.timestamp < 15 * 60 * 1000)) {
            return true;
          }
        }
      }
    } catch {}
    return false;
  });

  const [verificationStage, setVerificationStage] = useState<number>(() => {
    try {
      const u = localStorage.getItem('ytify_current_user');
      if (u) {
        const parsed = JSON.parse(u);
        const saved = localStorage.getItem(`ytify_check_status_active_${parsed.uid}`);
        if (saved) {
          const data = JSON.parse(saved);
          if (data.active && (Date.now() - data.timestamp < 15 * 60 * 1000)) {
            return 2;
          }
        }
      }
    } catch {}
    return 0;
  });
  const [checkCooldownSeconds, setCheckCooldownSeconds] = useState(0);

  // 2-minute countdown timer after clicking Check Status
  useEffect(() => {
    if (checkCooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCheckCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [checkCooldownSeconds]);

  // Auto-generate order tag and pending payment intent in Firestore when payment modal opens
  useEffect(() => {
    if (showPaymentModal && user && !user.isGuest) {
      const tag = 'YT' + Math.floor(1000 + Math.random() * 9000);
      try {
        const orderRef = doc(db, 'pending_payments', tag);
        setDoc(orderRef, {
          orderId: tag,
          uid: user.uid,
          email: user.email || '',
          name: user.name || 'User',
          createdAt: Date.now()
        }, { merge: true }).catch(() => {});
      } catch (e) {
        console.warn('Pending order sync notice:', e);
      }
    }
  }, [showPaymentModal, user]);

  // Real-time 1-second ticker for continuous live countdown timer
  const [nowTimestamp, setNowTimestamp] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Premium status is 100% strictly linked to THIS specific Google account in Firestore
  const accountPremiumExpiresAt = (user && !user.isGuest) ? (userData.premiumExpiresAt || 0) : 0;
  const isPremiumActive = accountPremiumExpiresAt > nowTimestamp;
  const remainingMs = Math.max(0, accountPremiumExpiresAt - nowTimestamp);

  const getCountdownParts = (ms: number) => {
    const totalSecs = Math.floor(ms / 1000);
    const days = Math.floor(totalSecs / 86400);
    const hours = Math.floor((totalSecs % 86400) / 3600);
    const minutes = Math.floor((totalSecs % 3600) / 60);
    const seconds = totalSecs % 60;
    return { days, hours, minutes, seconds };
  };

  const countdown = getCountdownParts(remainingMs);

  // Real-time synchronization when account is activated from background webhook or simultaneous verification
  useEffect(() => {
    if (isPremiumActive) {
      if (user?.uid) {
        try {
          localStorage.removeItem(`ytify_check_status_active_${user.uid}`);
        } catch {}
      }
      if (hasCheckedOnce && !justVerifiedPremium) {
        setVerificationStage(3);
        setJustVerifiedPremium(true);
      }
    }
  }, [isPremiumActive, user?.uid, hasCheckedOnce, justVerifiedPremium]);

  // Background poller when payment status verification is actively in-progress
  useEffect(() => {
    if (!hasCheckedOnce || isPremiumActive || !user || user.isGuest) return;

    let isMounted = true;
    let pollCount = 0;
    const maxPolls = 6;

    const poller = setInterval(async () => {
      pollCount++;
      if (pollCount > maxPolls) {
        clearInterval(poller);
        return;
      }
      try {
        const emailParam = encodeURIComponent(user.email || '');
        const res = await fetch(`/api/check-payment-status?action=check_status&uid=${user.uid}&email=${emailParam}`);
        if (res.ok && isMounted) {
          const data = await res.json();
          if (data.verified || data.isPremium) {
            setVerificationStage(3);
            setJustVerifiedPremium(true);
            showToast('🎉 Payment Processed! 2 Months Activated!');
            clearInterval(poller);
            if (user?.uid) {
              try {
                localStorage.removeItem(`ytify_check_status_active_${user.uid}`);
              } catch {}
            }
          }
        }
      } catch {
        // Background poller catch
      }
    }, 15000);

    return () => {
      isMounted = false;
      clearInterval(poller);
    };
  }, [hasCheckedOnce, isPremiumActive, user]);

  // Open Payment Modal (Resumes verification stage if already checked, otherwise fresh session)
  const handleOpenPaymentModal = async () => {
    if (isPremiumActive) {
      setShowPremiumModal(true);
      return;
    }
    if (!user || user.isGuest) {
      setShowModal(true);
      return;
    }

    setShowPremiumModal(false);

    // Check if user already clicked check payment status previously in this session
    let isAlreadyChecked = hasCheckedOnce;
    try {
      const savedStr = localStorage.getItem(`ytify_check_status_active_${user.uid}`);
      if (savedStr) {
        const parsed = JSON.parse(savedStr);
        if (parsed.active && (Date.now() - parsed.timestamp < 15 * 60 * 1000)) {
          isAlreadyChecked = true;
        }
      }
    } catch {}

    if (isAlreadyChecked) {
      // RESUME ACTIVE VERIFICATION: do NOT reset, keep button locked, show in-progress stage!
      setHasCheckedOnce(true);
      setHasClickedCheck(true);
      setVerificationStage((prev) => (prev >= 2 ? prev : 2));
      setShowPaymentModal(true);
      return;
    }

    // Fresh session: initialize state and immediately show modal with 0 latency
    setJustVerifiedPremium(false);
    setHasClickedCheck(false);
    setHasCheckedOnce(false);
    setVerificationStage(0);
    setShowPaymentModal(true);

    // Reset log on server in background without blocking modal popup
    try {
      const emailParam = encodeURIComponent(user.email || '');
      fetch(`/api/check-payment-status?action=reset&uid=${user.uid}&email=${emailParam}`).catch(() => {});
    } catch {}
  };

  // Reset handler if user explicitly wants to scan again
  const handleResetToScanAgain = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    // Instantly reset local UI states so QR code displays immediately
    setHasClickedCheck(false);
    setHasCheckedOnce(false);
    setVerificationStage(0);
    showToast('Session refreshed. You can scan the QR code again.');

    if (user?.uid) {
      try {
        localStorage.removeItem(`ytify_check_status_active_${user.uid}`);
        const emailParam = encodeURIComponent(user.email || '');
        fetch(`/api/check-payment-status?action=reset&uid=${user.uid}&email=${emailParam}`).catch(() => {});
      } catch (err) {
        console.warn('Payment log reset error:', err);
      }
    }
  };

  // One-time reset of any old global non-account-linked test purchases
  useEffect(() => {
    try {
      localStorage.removeItem('ytify_premium_expires_at');
      localStorage.removeItem('ytify_active_utr');
    } catch {}
  }, []);

  const handleCopyUpi = () => {
    try {
      navigator.clipboard?.writeText('8902281688@fam');
      setCopiedUpi(true);
      showToast('UPI ID copied: 8902281688@fam');
      setTimeout(() => setCopiedUpi(false), 2500);
    } catch {
      showToast('UPI ID: 8902281688@fam');
    }
  };

  const handleApplyRedeemCode = async () => {
    if (!redeemCode.trim()) {
      setRedeemError('Please enter a redeem code.');
      return;
    }
    setIsRedeeming(true);
    setRedeemError(null);
    try {
      const success = await redeemPromoCode(redeemCode);
      if (success) {
        setJustVerifiedPremium(true);
        setVerificationStage(3);
        showToast('🎉 Code redeemed! 2 Months Premium subscription activated.');
        setShowRedeemInput(false);
        setRedeemCode('');
      } else {
        setRedeemError('Invalid code. Subscription only activates with valid promo code.');
      }
    } catch (e: any) {
      setRedeemError(e.message || 'Failed to redeem code.');
    } finally {
      setIsRedeeming(false);
    }
  };

  // Instant Check Payment Button Handler (Triggered ONLY ONCE per payment session)
  const handleCheckPaymentStatus = async () => {
    if (!user || user.isGuest) {
      setShowPaymentModal(false);
      setShowModal(true);
      showToast('Please sign in with Google first.');
      return;
    }

    if (hasCheckedOnce) {
      showToast('Payment status check is strictly limited to once per session.');
      return;
    }

    // Strictly lock to single check and save active session in localStorage
    const now = Date.now();
    try {
      localStorage.setItem(`ytify_check_status_active_${user.uid}`, JSON.stringify({
        active: true,
        timestamp: now
      }));
    } catch {}

    setHasCheckedOnce(true);
    setHasClickedCheck(true);
    setIsCheckingPayment(true);
    setVerificationStage(1); // Stage 1: Connecting to UPI network & banking switch

    setTimeout(() => {
      setVerificationStage((prev) => (prev === 1 ? 2 : prev)); // Stage 2: Verifying payment authorization & FamPay ledger
    }, 1800);

    try {
      const emailParam = encodeURIComponent(user.email || '');
      const res = await fetch(`/api/check-payment-status?action=check_status&uid=${user.uid}&email=${emailParam}`);
      if (res.ok) {
        const data = await res.json();
        if (data.verified || data.isPremium) {
          setVerificationStage(3); // Stage 3: Confirmation received
          try {
            localStorage.removeItem(`ytify_check_status_active_${user.uid}`);
          } catch {}
          setTimeout(() => {
            setJustVerifiedPremium(true);
            showToast(isPremiumActive ? '🎉 Subscription Extended! +2 Months Added!' : '🎉 Payment Processed! 2 Months Activated!');
          }, 700);
        } else {
          setVerificationStage(2);
          showToast('⏳ Payment not received yet. Complete UPI transfer and try again.');
        }
      } else {
        setVerificationStage(2);
        showToast('Payment check service busy. Please try again.');
      }
    } catch {
      showToast('Checking payment status... please try again in a moment.');
    } finally {
      setIsCheckingPayment(false);
    }
  };

  const [streamQuality, setStreamQualityState] = useState<'normal' | 'high' | 'ultra'>(() => {
    try {
      const saved = localStorage.getItem('ytify_stream_quality');
      if (saved === 'normal' || saved === 'high' || saved === 'ultra') return saved;
      return 'ultra';
    } catch {
      return 'ultra';
    }
  });

  const setStreamQuality = (q: 'normal' | 'high' | 'ultra') => {
    setStreamQualityState(q);
    try {
      localStorage.setItem('ytify_stream_quality', q);
      window.dispatchEvent(new CustomEvent('ytify_stream_quality_changed', { detail: { quality: q } }));
    } catch {}
    showToast(`Audio quality set to ${q.toUpperCase()}`);
  };
  const [dataSaver, setDataSaver] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ytify_data_saver') === 'true';
    } catch {
      return false;
    }
  });
  const [normalizeVolume, setNormalizeVolume] = useState(true);
  const [gaplessPlayback, setGaplessPlayback] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleToggleDataSaver = () => {
    const nextVal = !dataSaver;
    setDataSaver(nextVal);
    try {
      localStorage.setItem('ytify_data_saver', String(nextVal));
      window.dispatchEvent(new CustomEvent('ytify_data_saver_changed', { detail: { enabled: nextVal } }));
    } catch {}
    showToast(nextVal ? '⚡ Data Saver ON: Bandwidth reduced with smooth playback' : 'Data Saver turned OFF');
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((c) => (c === msg ? null : c));
    }, 2800);
  };

  // Lock body scroll when modals are opened
  useEffect(() => {
    if (showPremiumModal || showPaymentModal || showBackgroundMusicModal) {
      const origOverflow = document.body.style.overflow;
      const origTouchAction = document.body.style.touchAction;
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
      return () => {
        document.body.style.overflow = origOverflow;
        document.body.style.touchAction = origTouchAction;
      };
    }
  }, [showPremiumModal, showPaymentModal, showBackgroundMusicModal]);

  // Spatial Audio State
  const [dolbyEnabled, setDolbyEnabled] = useState(() => {
    const saved = localStorage.getItem('ytify_dolby_enabled');
    return saved !== null ? saved === 'true' : true;
  });

  // Sync Spatial Audio settings to localStorage & dispatch event
  useEffect(() => {
    localStorage.setItem('ytify_dolby_enabled', String(dolbyEnabled));
    window.dispatchEvent(new CustomEvent('ytify_dolby_updated'));
  }, [dolbyEnabled]);

  const clearCache = () => {
    try {
      sessionStorage.clear();
      const keysToRemove = Object.keys(localStorage).filter(
        k => k.startsWith('ytify_feed_') || k.startsWith('ytify_explore_') || k === 'ytify_cached_search_shelf'
      );
      keysToRemove.forEach(k => localStorage.removeItem(k));
      showToast('Cache and temporary stream data cleared!');
    } catch {
      showToast('Cache cleared successfully.');
    }
  };

  // Opens the official Update Dialog with Changelog & One-Tap Install
  const handleCheckUpdates = () => {
    // If inside Android APK, post system update notification
    if ((window as any).AndroidBridge?.triggerUpdateNotification) {
      (window as any).AndroidBridge.triggerUpdateNotification('v3.4.3', 'https://soutrik-ytify.vercel.app/ytify-v3.4.3.apk');
    }
    setShowUpdateModal(true);
  };

  const handleDownloadApk = () => {
    showToast('Starting APK update download...');
    const apkUrl = 'https://soutrik-ytify.vercel.app/ytify-v3.4.3.apk';
    if ((window as any).AndroidBridge?.triggerUpdateNotification) {
      (window as any).AndroidBridge.triggerUpdateNotification('v3.4.3', apkUrl);
    }
    try {
      const a = document.createElement('a');
      a.href = apkUrl;
      a.download = 'ytify-v3.4.3.apk';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (document.body.contains(a)) document.body.removeChild(a);
      }, 500);
    } catch {}

    setTimeout(() => {
      window.location.href = apkUrl;
    }, 400);
  };

  // Flush and reload cache utility
  const handleFlushAndReload = async () => {
    setIsUpdating(true);
    showToast('Checking for updates & clearing stale cache...');

    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const reg of registrations) {
          await reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }

      if ('caches' in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      }

      const keysToRemove = Object.keys(localStorage).filter(
        k => k.startsWith('ytify_feed_') || 
             k.startsWith('ytify_explore_') || 
             k === 'ytify_cached_search_shelf' ||
             k.startsWith('workbox-')
      );
      keysToRemove.forEach(k => localStorage.removeItem(k));
      sessionStorage.clear();

      showToast('Updated to latest version! Reloading...');
      setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.set('v', Date.now().toString());
        window.location.replace(url.toString());
      }, 700);
    } catch (err) {
      console.warn('Update failed:', err);
      window.location.reload();
    }
  };

  void handleFlushAndReload;

  // Test Background Audio Tone (Plays a 3-second synthesis so user can turn off screen to test)
  const handleTestBackgroundAudio = () => {
    try {
      setIsTestingAudio(true);
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) {
        showToast('Web Audio not supported on this browser.');
        setIsTestingAudio(false);
        return;
      }
      const ctx = new AudioContextClass();
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 1.2);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 3);

      showToast('🔊 Playing test tone. Turn off your screen now to verify background audio!');
      setTimeout(() => {
        setIsTestingAudio(false);
        try { ctx.close(); } catch {}
      }, 3500);
    } catch (e) {
      setIsTestingAudio(false);
      showToast('Could not start test audio.');
    }
  };

  return (
    <div className={`pb-52 px-4 pt-4 max-w-3xl mx-auto w-full space-y-6 ${isActive ? 'anim-rise' : ''}`}>
      {/* Top Header */}
      <div className="px-1 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            {onGoBack && (
              <button
                type="button"
                onClick={onGoBack}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer"
                title="Back to Home"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Settings
            </h1>
          </div>
          <p className="text-xs text-white/50 mt-1">Preferences, audio configuration & privacy</p>
        </div>
      </div>

      {/* 1. Account Section */}
      <div data-reveal="up-sm">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-2 px-1 flex items-center gap-1.5">
          <UserIcon size={13} className="text-white/70" />
          Account
        </h3>

        <div className="liquid-glass-card rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          {user ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* User Info Group */}
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative flex-shrink-0">
                  {user.photoURL ? (
                    <img 
                      src={user.photoURL} 
                      alt={user.name} 
                      className="w-12 h-12 rounded-full object-cover border border-white/20" 
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-neutral-800 border border-white/20 flex items-center justify-center text-white font-bold text-lg">
                      {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                    {user.name || 'Account User'}
                  </h3>

                  <p className="text-xs text-white/60 mt-0.5 truncate">
                    {user.email || 'Google Account'}
                  </p>
                </div>
              </div>

              {/* Sign Out Action Button */}
              <div className="flex justify-end sm:justify-center">
                <button 
                  type="button"
                  onClick={signOut}
                  className="whitespace-nowrap px-4 py-1.5 rounded-full bg-white/5 hover:bg-rose-500/20 text-white/80 hover:text-rose-300 border border-white/10 text-xs font-medium transition-all active:scale-95 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-3">
              <div className="w-12 h-12 rounded-full bg-white/10 mx-auto mb-3 flex items-center justify-center">
                <UserIcon size={22} className="text-white/80" />
              </div>
              <h3 className="text-base font-bold text-white mb-1">Sign in to ytify</h3>
              <p className="text-xs text-white/50 max-w-xs mx-auto mb-4">
                Sync your liked songs, custom playlists, and listening history securely across all your devices.
              </p>
              <button
                onClick={() => setShowModal(true)}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-neutral-100 text-neutral-900 font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm active:scale-98 transition-all cursor-pointer"
              >
                <LogIn size={18} />
                <span>Sign in with Google</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Membership Section */}
      <div data-reveal="up-sm">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-2 px-1 flex items-center gap-1.5">
          <Sparkles size={13} className="text-white/70" />
          Membership
        </h3>

        {!isPremiumActive ? (
          <div 
            onClick={handleOpenPaymentModal}
            className="liquid-glass-card rounded-2xl p-5 cursor-pointer select-none"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/90 bg-white/10 border border-white/15 px-3 py-1 rounded-full flex items-center gap-1.5">
                <Sparkles size={12} className="text-white" />
                ytify Premium
              </span>
              <span className="text-xs font-bold text-white/50">PRO ACCESS</span>
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight mb-1">
              Upgrade to <span className="font-black text-white">ytify Premium</span>
            </h3>
            <p className="text-xs sm:text-sm text-white/70 mb-4 leading-relaxed">
              Continuous background playback, 100% ad-free & studio lossless audio.
            </p>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenPaymentModal();
              }}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-neutral-100 text-neutral-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-98"
            >
              <span>{(!user || user.isGuest) ? 'Sign in with Google & Get Premium' : 'Upgrade to Premium'}</span>
              <ChevronRight size={16} />
            </button>
          </div>
        ) : (
          <div 
            onClick={() => setShowPremiumModal(true)}
            className="liquid-glass-card rounded-2xl p-5 cursor-pointer select-none"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-white/20 bg-neutral-800 flex-shrink-0 flex items-center justify-center">
                  <img 
                    src="/ytify-white-icon.png" 
                    alt="Ytify" 
                    className="w-5 h-5 object-contain" 
                  />
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-base font-black tracking-tight text-white">
                    ytify
                  </span>
                  <span className="text-xs font-bold tracking-wider uppercase text-white/90 bg-white/10 border border-white/20 px-2 py-0.5 rounded-md">
                    PREMIUM
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs text-white/70 mb-3">
              Background Playing & Zero Ads active
            </p>

            <div className="p-4 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-white/50 uppercase tracking-wider">Remaining Access</p>
                <p className="text-2xl font-bold text-white mt-1 leading-none">
                  {countdown.days} <span className="text-sm font-medium text-white/70">Days Left</span>
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white/80 font-medium text-xs">
                Premium Plan
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 mt-3 border-t border-white/10 text-xs text-white/60">
              <span>Premium Subscription (Active)</span>
              <span className="text-white font-medium hover:underline">Tap for details →</span>
            </div>
          </div>
        )}
      </div>

      {/* Background Music Fix Card (Only on mobile browser — hidden on native APK & desktop site) */}
      {!isNativePlatform() && typeof navigator !== 'undefined' && /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent) && (
        <div>
          <div className="liquid-glass-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white shrink-0">
                <Headphones size={20} className="text-white/80" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white tracking-tight truncate">
                  Background Music
                </p>
                <p className="text-xs text-white/50 truncate mt-0.5">
                  {isDesktopModeActive ? 'Desktop Mode active • Screen-off enabled' : 'Turn on desktop site for screen-off play'}
                </p>
              </div>
            </div>
            {isDesktopModeActive ? (
              <div className="flex items-center gap-1.5 py-1.5 px-3 rounded-full bg-white/10 border border-white/20 text-white font-semibold text-xs shrink-0">
                <Check size={14} className="stroke-[2.5]" />
                <span>Fixed</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleEnableDesktopSiteFix}
                className="flex items-center gap-1.5 py-2 px-4 rounded-xl bg-white hover:bg-neutral-100 text-neutral-950 font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <Zap size={14} fill="currentColor" />
                <span>Fix</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Playback & Audio Quality */}
      <div data-reveal="up-sm">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-2 px-1 flex items-center gap-1.5">
          <Sliders size={13} className="text-white/70" />
          Playback & Audio Quality
        </h3>

        <div className="liquid-glass-card rounded-2xl overflow-hidden divide-y divide-white/5">
          {/* Audio Quality */}
          <div className="p-4">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-sm font-medium text-white">Audio Stream Quality</span>
              <span className="text-xs text-white/80 font-medium capitalize">{streamQuality}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['normal', 'high', 'ultra'] as const).map((q) => (
                <button
                  key={q}
                  onClick={() => setStreamQuality(q)}
                  className={`py-2 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                    streamQuality === q
                      ? 'bg-white text-neutral-950 font-bold shadow-sm'
                      : 'bg-white/5 text-white/70 hover:bg-white/10'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Spatial Sound Stage */}
          <div 
            className="p-4 flex items-center justify-between cursor-pointer" 
            onClick={() => setDolbyEnabled(!dolbyEnabled)}
          >
            <div className="pr-4">
              <p className="text-sm font-medium text-white">Spatial Sound Stage</p>
              <p className="text-xs text-white/50 mt-0.5">
                Virtualizes 3D spatial field, expands stereo width & enriches acoustic details
              </p>
            </div>
            <div className={`relative w-12 h-6 rounded-full transition-all duration-300 ease-out p-0.5 flex-shrink-0 ${dolbyEnabled ? 'bg-white border border-white' : 'bg-neutral-700/60 border border-white/10'}`}>
              <div className={`w-5 h-5 rounded-full shadow-md transform transition-transform duration-300 ease-out ${dolbyEnabled ? 'translate-x-6 bg-neutral-950' : 'translate-x-0 bg-white'}`} />
            </div>
          </div>

          {/* Background Play (PREMIUM ONLY) */}
          <div 
            className="p-4 flex items-center justify-between cursor-pointer"
            onClick={() => {
              if (!isPremiumActive) {
                showToast('🔒 Background play is a Ytify Premium feature. Activate Premium to enable!');
                handleOpenPaymentModal();
                return;
              }
              const nextState = !backgroundPlayEnabled;
              setBackgroundPlayEnabled(nextState);
              try {
                localStorage.setItem('ytify_background_play', String(nextState));
              } catch {}
              showToast(nextState ? 'Background Play Enabled' : 'Background Play Disabled');
            }}
          >
            <div className="pr-4">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-white">Background Play</p>
                {!isPremiumActive && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-white/80 border border-white/15 flex items-center gap-1">
                    <Lock size={10} />
                    PRO
                  </span>
                )}
              </div>
              <p className="text-xs text-white/50 mt-0.5">
                {isPremiumActive
                  ? 'Keep music streaming when your phone screen is locked or in other apps'
                  : 'Upgrade to Premium to stream with screen locked or app minimized'}
              </p>
            </div>
            <div className={`relative w-12 h-6 rounded-full transition-all duration-300 ease-out p-0.5 flex-shrink-0 ${isPremiumActive && backgroundPlayEnabled ? 'bg-white border border-white' : 'bg-neutral-700/60 border border-white/10'}`}>
              <div className={`w-5 h-5 rounded-full shadow-md flex items-center justify-center transform transition-transform duration-300 ease-out ${isPremiumActive && backgroundPlayEnabled ? 'translate-x-6 bg-neutral-950' : 'translate-x-0 bg-white'}`}>
                {!isPremiumActive && <Lock size={10} className="text-neutral-700" />}
              </div>
            </div>
          </div>

          {/* Gapless Playback */}
          <div className="p-4 flex items-center justify-between cursor-pointer" onClick={() => setGaplessPlayback(!gaplessPlayback)}>
            <div className="pr-4">
              <p className="text-sm font-medium text-white">Gapless Playback</p>
              <p className="text-xs text-white/50 mt-0.5">Continuous smooth playback without ads or gaps</p>
            </div>
            <div className={`relative w-12 h-6 rounded-full transition-all duration-300 ease-out p-0.5 flex-shrink-0 ${gaplessPlayback ? 'bg-white border border-white' : 'bg-neutral-700/60 border border-white/10'}`}>
              <div className={`w-5 h-5 rounded-full shadow-md transform transition-transform duration-300 ease-out ${gaplessPlayback ? 'translate-x-6 bg-neutral-950' : 'translate-x-0 bg-white'}`} />
            </div>
          </div>

          {/* Normalize Volume */}
          <div className="p-4 flex items-center justify-between cursor-pointer" onClick={() => setNormalizeVolume(!normalizeVolume)}>
            <div className="pr-4">
              <p className="text-sm font-medium text-white">Normalize Volume</p>
              <p className="text-xs text-white/50 mt-0.5">Balance loudness evenly across all tracks</p>
            </div>
            <div className={`relative w-12 h-6 rounded-full transition-all duration-300 ease-out p-0.5 flex-shrink-0 ${normalizeVolume ? 'bg-white border border-white' : 'bg-neutral-700/60 border border-white/10'}`}>
              <div className={`w-5 h-5 rounded-full shadow-md transform transition-transform duration-300 ease-out ${normalizeVolume ? 'translate-x-6 bg-neutral-950' : 'translate-x-0 bg-white'}`} />
            </div>
          </div>

          {/* Data Saver */}
          <div className="clickable-anim clickable-anim-2 touch-feedback p-4 flex items-center justify-between cursor-pointer" onClick={handleToggleDataSaver}>
            <div className="pr-4">
              <p className="text-sm font-medium text-white">Data Saver</p>
              <p className="text-xs text-white/50 mt-0.5">Optimize bandwidth while keeping audio crisp and smooth</p>
            </div>
            <div className={`relative w-12 h-6 rounded-full transition-all duration-300 ease-out p-0.5 flex-shrink-0 ${dataSaver ? 'bg-white border border-white' : 'bg-neutral-700/60 border border-white/10'}`}>
              <div className={`w-5 h-5 rounded-full shadow-md transform transition-transform duration-300 ease-out ${dataSaver ? 'translate-x-6 bg-neutral-950' : 'translate-x-0 bg-white'}`} />
            </div>
          </div>
        </div>
      </div>

      {/* 4. Preferences & Storage */}
      <div data-reveal="up-sm">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-2 px-1 flex items-center gap-1.5">
          <Volume2 size={13} className="text-white/70" />
          Preferences & Storage
        </h3>

        <div className="liquid-glass-card rounded-2xl overflow-hidden divide-y divide-white/5">
          {/* Clear Cache */}
          <div className="p-4 flex items-center justify-between">
            <div className="pr-3">
              <p className="text-sm font-medium text-white">Clear Cache & Temporary Data</p>
              <p className="text-xs text-white/50 mt-0.5">Free up browser storage and reset offline streams</p>
            </div>
            <button
              type="button"
              onClick={clearCache}
              className="clickable-anim clickable-anim-4 touch-feedback btn-spring flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-white/5 hover:bg-rose-500/15 text-white/70 hover:text-rose-400 font-medium text-xs border border-white/10 hover:border-rose-500/30 transition-all cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Clear</span>
            </button>
          </div>

          {/* System & Updates */}
          <div className="p-4 flex items-center justify-between">
            <div className="pr-3">
              <p className="text-sm font-medium text-white">Check for Updates</p>
              <p className="text-xs text-white/50 mt-0.5">Refresh to latest version & flush service worker cache</p>
            </div>
            <button
              type="button"
              onClick={handleCheckUpdates}
              disabled={isUpdating}
              className="clickable-anim clickable-anim-5 touch-feedback btn-spring flex items-center justify-center gap-1.5 py-1.5 px-3.5 rounded-xl bg-white text-neutral-950 font-semibold text-xs transition-all cursor-pointer flex-shrink-0 disabled:opacity-60"
            >
              <RefreshCw size={13} className={isUpdating ? 'animate-spin' : ''} />
              <span>{isUpdating ? 'Updating...' : 'Update'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 5. Developer & About */}
      <div data-reveal="up-sm">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-2 px-1 flex items-center gap-1.5">
          <Code2 size={13} className="text-white/70" />
          About
        </h3>

        <div className="liquid-glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white shrink-0">
                <Code2 size={20} />
              </div>
              <div>
                <h4 className="text-base font-bold text-white tracking-tight">
                  Developed by <span className="text-white font-extrabold">Soutrik</span>
                </h4>
                <p className="text-xs text-white/50 mt-0.5">
                  High-Fidelity Music Streaming Platform
                </p>
              </div>
            </div>

            <span className="text-xs font-mono text-white/60 px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
              v3.4.4
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10">
            <a
              href="https://soutrik.xyz"
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-medium flex items-center justify-center gap-2 transition-all"
            >
              <Globe size={14} className="text-white/80" />
              <span>Portfolio</span>
            </a>

            <a
              href="https://www.linkedin.com/in/soutrik-dutta-245b93372/"
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-medium flex items-center justify-center gap-2 transition-all"
            >
              <svg className="w-3.5 h-3.5 text-white/80" fill="currentColor" viewBox="0 0 24 24">
                <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
              </svg>
              <span>LinkedIn</span>
            </a>
          </div>
        </div>
      </div>

      <AuthModal isOpen={showModal} onClose={() => setShowModal(false)} />

      {/* SIMPLEST CLEAN TONE PREMIUM OVERVIEW MODAL */}
      {showPremiumModal && createPortal(
        <div 
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 touch-none overscroll-none"
          onClick={() => setShowPremiumModal(false)}
          onTouchMove={(e) => {
            if (e.target === e.currentTarget) e.preventDefault();
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#101115] border border-neutral-800 rounded-3xl p-6 sm:p-7 shadow-[0_25px_80px_rgba(0,0,0,0.85)] animate-in zoom-in-95 duration-200 relative overflow-hidden text-white"
          >
            {/* Close Button X */}
            <button 
              type="button" 
              onClick={() => setShowPremiumModal(false)} 
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer z-20"
              aria-label="Close"
            >
              <X size={20} className="w-5 h-5 shrink-0" strokeWidth={2.5} />
            </button>

            {/* Header: ytify Logo & Title */}
            <div className="flex flex-col items-center text-center mb-5">
              <div className="relative w-14 h-14 rounded-full overflow-hidden border border-white/20 bg-neutral-900 mb-3 flex items-center justify-center p-2.5">
                <img 
                  src="/ytify-white-icon.png" 
                  alt="ytify logo" 
                  className="w-full h-full object-contain" 
                />
              </div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-2xl font-black tracking-tight leading-none text-white">
                  ytify
                </span>
                <span className="text-xs font-black tracking-widest uppercase text-white bg-white/10 border border-white/20 px-2 py-0.5 rounded-md leading-none">
                  PREMIUM
                </span>
              </div>
              <span className="text-xs font-bold tracking-wider uppercase text-white/80 bg-white/10 border border-white/15 px-3 py-1 rounded-full mb-1">
                Full Premium Access
              </span>
              <p className="text-xs sm:text-sm text-white/60 mt-1 max-w-xs">
                Enjoy uninterrupted music with background playback and pure zero-ad listening.
              </p>
            </div>

            {/* Features Included */}
            <div className="space-y-2.5 mb-5">
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/5">
                <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0 text-white/80">
                  <Smartphone size={16} />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-white">Background Playing</h4>
                  <p className="text-xs text-white/60 mt-0.5">
                    Music continues playing even when your phone screen is locked or while using other apps.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/5">
                <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0 text-white/80">
                  <Zap size={16} />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-white">Zero Ads</h4>
                  <p className="text-xs text-white/60 mt-0.5">
                    Zero commercial interruptions, zero audio promotions. Pure uninterrupted music.
                  </p>
                </div>
              </div>
            </div>

            {isPremiumActive ? (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between my-3">
                  <div>
                    <p className="text-xs font-bold text-white/50 uppercase tracking-wider">Remaining Access</p>
                    <p className="text-2xl sm:text-3xl font-black text-white mt-1">
                      {countdown.days} <span className="text-base font-bold text-white/80">Days Left</span>
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
                    <ShieldCheck size={26} />
                  </div>
                </div>

                <div className="w-full py-3 px-4 rounded-xl bg-white/10 text-white font-bold text-sm border border-white/20 flex items-center justify-center gap-2">
                  <ShieldCheck size={16} className="text-white" />
                  <span>Membership Active • {user?.email || 'Google Account'}</span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleOpenPaymentModal}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-neutral-200 text-neutral-950 font-bold text-sm shadow cursor-pointer active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <span>{(!user || user.isGuest) ? 'Sign in with Google & Activate' : 'Activate Premium Membership'}</span>
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* DEDICATED UPI PAYMENT MODAL (WITH QR CODE & INSTANT STATUS CHECK) */}
      {showPaymentModal && createPortal(
        <div 
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setShowPaymentModal(false)}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm sm:max-w-md bg-[#0e0f14] border border-white/10 rounded-[32px] p-5 sm:p-6 shadow-[0_25px_80px_rgba(0,0,0,0.95)] animate-in zoom-in-95 duration-200 relative overflow-hidden text-white max-h-[92vh] overflow-y-auto no-scrollbar"
          >
            {/* 1. Header / Top Bar with Close Action */}
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.08]">
              <span className="text-xs font-bold uppercase tracking-wider text-white/80">
                {justVerifiedPremium ? 'Receipt & Confirmation' : 'Order Processing'}
              </span>
              <button 
                type="button" 
                onClick={() => setShowPaymentModal(false)} 
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer"
                aria-label="Close"
              >
                <X size={20} className="w-5 h-5 shrink-0" strokeWidth={2.5} />
              </button>
            </div>

            {/* 2. Transaction Summary Card */}
            <div className="rounded-2xl p-4 bg-white/[0.05] border border-white/10 mb-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-neutral-900 border border-white/20 p-2 flex-shrink-0 flex items-center justify-center">
                    <img 
                      src="/ytify-white-icon.png" 
                      alt="ytify logo" 
                      className="w-full h-full object-contain" 
                    />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-base font-bold text-white tracking-tight truncate">
                      ytify Premium Plan
                    </h4>
                    <p className="text-xs text-white/60 truncate mt-0.5 font-medium">
                      Unlimited Access • {user?.email || 'Active Account'}
                    </p>
                  </div>
                </div>

                <div className="text-right flex-shrink-0">
                  <span className="text-xs font-bold text-white bg-white/10 border border-white/20 px-3 py-1 rounded-full uppercase tracking-wider">VIP</span>
                </div>
              </div>
            </div>

            {/* 3. Dynamic Multi-Stage Flow: In-Progress / Success State Transition */}
            {justVerifiedPremium ? (
              /* Success State Transition (Celebratory Banner & Receipt Details) */
              <div className="py-2 text-center animate-in zoom-in-95 fade-in duration-300">
                <div className="relative w-16 h-16 mx-auto mb-3 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full bg-white/20 amazon-pay-pulse pointer-events-none" />
                  <div className="relative w-16 h-16 rounded-full bg-white text-black shadow-[0_0_35px_rgba(255,255,255,0.4)] flex items-center justify-center amazon-pay-circle">
                    <svg className="w-9 h-9" viewBox="0 0 52 52">
                      <path
                        className="amazon-pay-check"
                        fill="none"
                        stroke="#000000"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M14 27 l8 8 l16 -16"
                      />
                    </svg>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 mb-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  <span className="text-[10px] font-bold text-white tracking-wide uppercase">
                    Transaction Completed
                  </span>
                </div>

                <h3 className="text-lg font-black text-white tracking-tight">
                  Payment Verified Successfully
                </h3>
                <p className="text-xs text-white/60 mt-0.5 font-normal">
                  2 Months Unlimited Streaming is now live on your account.
                </p>

                {/* Real-time Live Continuous Countdown Card */}
                <div className="mt-3.5 p-4 rounded-2xl bg-neutral-900/80 border border-white/15 text-left flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-white/50 mb-1">
                      Active Membership
                    </div>
                    <div className="text-2xl font-black text-white">
                      {countdown.days} <span className="text-sm font-bold text-white/70">Days Left</span>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-white/15 text-white text-xs font-bold border border-white/25">
                    Live
                  </span>
                </div>

                {/* Action button */}
                <button
                  type="button"
                  onClick={() => {
                    setShowPaymentModal(false);
                    setJustVerifiedPremium(false);
                    setHasClickedCheck(false);
                    setHasCheckedOnce(false);
                    if (user?.uid) {
                      try {
                        localStorage.removeItem(`ytify_check_status_active_${user.uid}`);
                      } catch {}
                    }
                  }}
                  className="w-full mt-3.5 py-3.5 px-4 rounded-xl bg-white hover:bg-neutral-200 text-neutral-950 font-black text-xs shadow-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Receipt size={15} />
                  <span>View Details & Start Listening</span>
                </button>
              </div>
            ) : hasClickedCheck ? (
              /* In-Progress State: Centered subtle loader + Vertical Timeline Stepper */
              <div className="py-2 animate-in zoom-in-95 fade-in duration-300">
                <div className="relative w-14 h-14 mx-auto mb-3 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white">
                    <RefreshCw size={20} className="animate-spin text-white" />
                  </div>
                </div>

                <h3 className="text-base font-bold text-white tracking-tight text-center">
                  Verifying Transaction
                </h3>
                <p className="text-xs text-white/50 mt-0.5 text-center max-w-xs mx-auto">
                  Synchronizing status with bank settlement gateway
                </p>

                {/* Vertical Stepper Timeline */}
                <div className="mt-4 p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-4 text-left">
                  {/* Step 1 */}
                  <div className="flex items-start gap-3 relative">
                    <div className="flex flex-col items-center">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold ${
                        verificationStage >= 1 
                          ? 'bg-white text-black shadow-md' 
                          : 'bg-white/10 text-white/40'
                      }`}>
                        {verificationStage > 1 ? <Check size={14} strokeWidth={3} /> : '1'}
                      </div>
                      <div className={`w-0.5 h-7 mt-1 ${verificationStage >= 2 ? 'bg-white/60' : 'bg-white/10'}`} />
                    </div>
                    <div className="pt-0.5">
                      <p className="text-xs font-semibold text-white">Payment Initiation</p>
                      <p className="text-[11px] text-white/50">UPI payment request registered on FamPay gateway</p>
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div className="flex items-start gap-3 relative">
                    <div className="flex flex-col items-center">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold ${
                        verificationStage >= 2 
                          ? verificationStage > 2 
                            ? 'bg-white text-black shadow-md' 
                            : 'bg-white/90 text-black animate-pulse'
                          : 'bg-white/10 text-white/40'
                      }`}>
                        {verificationStage > 2 ? <Check size={14} strokeWidth={3} /> : '2'}
                      </div>
                      <div className={`w-0.5 h-7 mt-1 ${verificationStage >= 3 ? 'bg-white/60' : 'bg-white/10'}`} />
                    </div>
                    <div className="pt-0.5">
                      <p className="text-xs font-semibold text-white">Bank Authorization</p>
                      <p className="text-[11px] text-white/50">
                        {verificationStage === 2 ? 'Awaiting bank credit confirmation...' : 'Bank ledger verified'}
                      </p>
                    </div>
                  </div>

                  {/* Step 3 */}
                  <div className="flex items-start gap-3">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold ${
                      verificationStage >= 3 
                        ? 'bg-white text-black shadow-md' 
                        : 'bg-white/10 text-white/40'
                    }`}>
                      {verificationStage >= 3 ? <Check size={14} strokeWidth={3} /> : '3'}
                    </div>
                    <div className="pt-0.5">
                      <p className="text-xs font-semibold text-white">Cloud Activation</p>
                      <p className="text-[11px] text-white/50">Google Account license unlock & continuous playback</p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 text-center">
                  <button
                    type="button"
                    onClick={(e) => handleResetToScanAgain(e)}
                    className="px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white border border-white/15 text-xs font-semibold cursor-pointer transition-all active:scale-95"
                  >
                    Need to scan again? Show QR Code
                  </button>
                </div>
              </div>
            ) : (
              /* Default QR Code Scan View */
              <div className="animate-in fade-in duration-200">
                <p className="text-xs text-center text-white/50 mb-2">Scan the QR code with any UPI app to complete activation</p>
                <div className="flex flex-col items-center justify-center p-3 bg-white rounded-2xl shadow-md mb-3.5">
                  <img 
                    src={QR_CODE_DATA_URI} 
                    alt="UPI QR Code - 8902281688@fam" 
                    className="w-44 h-44 sm:w-48 sm:h-48 object-contain"
                    loading="eager"
                    decoding="sync"
                  />
                  <div className="flex items-center gap-2 mt-2 px-2.5 py-1 bg-neutral-100 rounded-lg border border-neutral-200 w-full justify-between">
                    <span className="text-xs font-mono font-bold text-neutral-800 truncate">
                      8902281688@fam
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="text-xs font-bold text-neutral-800 hover:text-black flex items-center gap-1.5 cursor-pointer flex-shrink-0 px-2 py-1 rounded-md bg-neutral-200/70 hover:bg-neutral-300 transition-colors"
                    >
                      <Copy size={13} />
                      <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Have a redeem code option */}
            {!justVerifiedPremium && (
              <div className="mb-3 p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08]">
                {!showRedeemInput ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowRedeemInput(true);
                      setRedeemError(null);
                    }}
                    className="w-full text-xs sm:text-sm font-bold text-white hover:text-white/80 flex items-center justify-between cursor-pointer py-1 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles size={16} className="text-white shrink-0" />
                      <span>Have a redeem code? Use it</span>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white/80 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles size={14} className="text-white" />
                        <span>Redeem Code</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowRedeemInput(false);
                          setRedeemError(null);
                        }}
                        className="text-xs text-white/50 hover:text-white font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        ref={redeemInputRef}
                        type="text"
                        value={redeemCode}
                        autoFocus
                        onFocus={() => {
                          try {
                            (window as any).YtifyAndroid?.showKeyboard?.();
                          } catch {}
                        }}
                        onClick={() => {
                          redeemInputRef.current?.focus();
                          try {
                            (window as any).YtifyAndroid?.showKeyboard?.();
                          } catch {}
                        }}
                        onChange={(e) => {
                          setRedeemCode(e.target.value.toUpperCase());
                          setRedeemError(null);
                        }}
                        placeholder="Enter redeem code..."
                        className="flex-1 bg-black/60 border border-white/20 focus:border-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-mono tracking-wider text-white placeholder-white/30 outline-none uppercase select-text"
                        style={{ WebkitUserSelect: 'text', userSelect: 'text', touchAction: 'manipulation' }}
                      />
                      <button
                        type="button"
                        disabled={isRedeeming || !redeemCode.trim()}
                        onClick={handleApplyRedeemCode}
                        className="px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-extrabold text-xs sm:text-sm transition-all active:scale-95 cursor-pointer shadow-md disabled:opacity-40"
                      >
                        {isRedeeming ? 'Applying...' : 'Apply'}
                      </button>
                    </div>

                    {redeemError && (
                      <p className="text-xs text-rose-400 font-semibold mt-1">
                        {redeemError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Check Payment Status Button: iOS Liquid Glass Translucent Style */}
            {!justVerifiedPremium && (
              <div className="w-full mt-2">
                <button
                  type="button"
                  disabled={isCheckingPayment || hasCheckedOnce}
                  onClick={handleCheckPaymentStatus}
                  className="w-full py-3.5 px-5 rounded-full ios-liquid-glass-btn font-extrabold text-xs sm:text-sm shadow-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
                >
                  {isCheckingPayment ? (
                    <>
                      <RefreshCw size={15} className="animate-spin text-white" />
                      <span>Checking payment status...</span>
                    </>
                  ) : hasCheckedOnce ? (
                    <>
                      <Clock size={15} className="text-white/80" />
                      <span>Payment Status Checked (Verifying...)</span>
                    </>
                  ) : (
                    <>
                      <Check size={15} className="text-white" strokeWidth={2.5} />
                      <span>Check Payment Status</span>
                    </>
                  )}
                </button>
                {hasCheckedOnce && (
                  <p className="text-xs text-center text-white/50 mt-1.5">
                    Payment status checked. Verification is strictly limited to once per session.
                  </p>
                )}
              </div>
            )}

            {/* 4. Footer / Post-Payment Offers & Rewards Section */}
            <div className="mt-4 pt-3 border-t border-white/[0.08]">
              <div className="rounded-2xl p-3 bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-emerald-500/10 border border-white/[0.08] flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center flex-shrink-0 border border-amber-400/30">
                  <Gift size={16} />
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-xs font-bold text-white tracking-tight">Bonus Benefits Included</p>
                  <p className="text-xs text-white/60 truncate mt-0.5">
                    Zero bitrate caps • Priority lossless queueing • Cloud backup
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* APP & SYSTEM UPDATE POPUP MODAL */}
      {showUpdateModal && createPortal(
        <div 
          className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setShowUpdateModal(false)}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#101115] border border-white/15 rounded-3xl p-5 sm:p-6 shadow-[0_30px_90px_rgba(0,0,0,0.95)] max-h-[92vh] overflow-y-auto text-white animate-in zoom-in-95 duration-200 relative flex flex-col gap-4"
          >
            {/* Close Cross Button */}
            <button 
              type="button" 
              onClick={() => setShowUpdateModal(false)} 
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer z-20"
              aria-label="Close"
            >
              <X size={18} className="w-4 h-4 shrink-0" strokeWidth={2.5} />
            </button>

            {/* Header Badge & Title */}
            <div className="flex items-center gap-3 pt-1">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-teal-400/20 border border-emerald-500/30 flex items-center justify-center flex-shrink-0 shadow-inner">
                <Sparkles size={24} className="text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-white">Update Ready</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    v3.4.1
                  </span>
                </div>
                <p className="text-xs text-white/60 mt-0.5">
                  Spotify Blend, 120 FPS iOS spring animations & background play stability!
                </p>
              </div>
            </div>

            {/* Feature Highlights Card */}
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-col gap-3 text-xs">
              <div>
                <strong className="text-white block font-semibold text-sm">Fast Startup and Anti-Freeze Fix</strong>
                <span className="text-white/60 text-xs">Video loading plays at 2x speed with zero freezing or waiting.</span>
              </div>
              <div>
                <strong className="text-white block font-semibold text-sm">High-Resolution Artwork and Full Titles</strong>
                <span className="text-white/60 text-xs">Original album art on search top results with full readable text.</span>
              </div>
              <div>
                <strong className="text-white block font-semibold text-sm">Expanded Search Results</strong>
                <span className="text-white/60 text-xs">Expanded catalog with dozens of songs and full playlists.</span>
              </div>
              <div>
                <strong className="text-white block font-semibold text-sm">Notification Controls Alignment</strong>
                <span className="text-white/60 text-xs">Heart and Like button placed on the right side of media controls.</span>
              </div>
              <div>
                <strong className="text-white block font-semibold text-sm">Smart Relatable Autoplay</strong>
                <span className="text-white/60 text-xs">Plays similar tracks without repetitive duplicate versions.</span>
              </div>
              <div>
                <strong className="text-white block font-semibold text-sm">Background Playback Protection</strong>
                <span className="text-white/60 text-xs">Strict background restriction and resume lock for free users.</span>
              </div>
            </div>

            {/* Actions: Show ONLY Download APK Button */}
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={handleDownloadApk}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:brightness-110 active:scale-[0.98] transition-all text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download size={18} />
                <span>Download and Install APK Update</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}



      {/* PROBLEM WITH BACKGROUND MUSIC TROUBLESHOOTER MODAL */}
      {showBackgroundMusicModal && createPortal(
        <div 
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200 touch-none overscroll-none"
          onClick={() => setShowBackgroundMusicModal(false)}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#101115] border border-white/15 rounded-3xl p-5 sm:p-6 shadow-[0_30px_90px_rgba(0,0,0,0.9)] max-h-[92vh] overflow-y-auto text-white animate-in zoom-in-95 duration-200 relative flex flex-col gap-4"
          >
            {/* Close Button */}
            <button 
              type="button" 
              onClick={() => setShowBackgroundMusicModal(false)} 
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer z-20"
              aria-label="Close"
            >
              <X size={20} className="w-5 h-5 shrink-0" strokeWidth={2.5} />
            </button>

            {/* Header */}
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/35 flex items-center justify-center text-emerald-400 flex-shrink-0 shadow-[0_0_20px_rgba(16,185,129,0.3)]">
                <Headphones size={22} />
              </div>
              <div className="pr-8">
                <div className="flex items-center gap-2">
                  <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                    Background Music Fix
                  </h3>
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    Troubleshooter
                  </span>
                </div>
                <p className="text-xs text-white/55 mt-0.5">
                  Keep music playing when screen is locked or switching apps
                </p>
              </div>
            </div>

            {/* 1-CLICK AUTO-FIX BUTTON */}
            <div className="p-4 rounded-2xl bg-neutral-900 border border-white/15 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 relative">
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-white">
                    Desktop Site Audio Fix
                  </span>
                </div>
                {isDesktopModeActive && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white border border-white/20">
                    Active
                  </span>
                )}
              </div>

              <p className="text-xs text-white/70 leading-relaxed">
                Desktop Site mode allows your browser to continue streaming background music even when your screen is locked.
              </p>

              <button
                type="button"
                onClick={handleEnableDesktopSiteFix}
                className="w-full py-3 px-4 rounded-xl bg-white text-neutral-950 font-bold text-sm flex items-center justify-center gap-2 hover:bg-neutral-200 active:scale-[0.98] transition-all cursor-pointer"
              >
                <MonitorSmartphone size={18} />
                <span>{isDesktopModeActive ? 'Re-Apply Desktop Site Fix' : 'Enable Desktop Site Fix'}</span>
              </button>
            </div>

            {/* Why This Happens Banner */}
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3 text-left">
              <AlertCircle size={18} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-white/80 leading-relaxed">
                <span className="font-bold text-amber-300">Why does playback stop? </span>
                Mobile browsers (Chrome / Safari) normally freeze tabs when minimized to enforce YouTube rules.
                <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200">
                  <span className="font-bold text-emerald-300">💡 1-Tap Background Trick: </span>
                  Open Chrome's 3-dot menu <span className="font-bold text-white">(⋮)</span> and check <span className="font-black text-white underline">"Desktop site"</span>. It unlocks 100% background playback in Chrome! ytify automatically adapts so you get the exact same beautiful mobile view!
                </div>
              </div>
            </div>

            {/* ytify Built-in Engine Status */}
            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400 flex-shrink-0" />
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-white block truncate">Lock Screen Controls</span>
                  <span className="text-[10px] text-emerald-400 font-mono">MediaSession Active</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400 flex-shrink-0" />
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-white block truncate">Keep-Alive Audio</span>
                  <span className="text-[10px] text-emerald-400 font-mono">AudioFlinger Locked</span>
                </div>
              </div>
            </div>

            {/* Brand Tabs */}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/40 mb-2 px-1">
                Select Your Phone Brand:
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {[
                  { id: 'xiaomi', label: 'Xiaomi / POCO' },
                  { id: 'samsung', label: 'Samsung' },
                  { id: 'vivo_oppo', label: 'Vivo / Oppo' },
                  { id: 'ios', label: 'iPhone' },
                  { id: 'general', label: 'Other' },
                ].map((brand) => (
                  <button
                    key={brand.id}
                    type="button"
                    onClick={() => setActiveBrandTab(brand.id as any)}
                    className={`py-2 px-2 rounded-xl text-center text-xs font-bold transition-all cursor-pointer truncate ${
                      activeBrandTab === brand.id
                        ? 'liquid-segment-active text-white shadow-md'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] text-white/60 border border-white/5'
                    }`}
                  >
                    {brand.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Step-by-Step Instructions per Brand */}
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3 text-xs text-white/80">
              {activeBrandTab === 'xiaomi' && (
                <>
                  <div className="flex items-center gap-2 text-white font-bold pb-1 border-b border-white/10">
                    <Battery size={15} className="text-emerald-400" />
                    <span>Xiaomi / Redmi / POCO (MIUI & HyperOS) Fix</span>
                  </div>
                  <ol className="space-y-2.5 list-decimal list-inside text-white/75 leading-relaxed">
                    <li>
                      Long-press your browser icon (<span className="text-white font-semibold">Chrome</span> or <span className="text-white font-semibold">ytify</span>) on your home screen and tap <span className="text-white font-semibold">App info (ℹ️)</span>.
                    </li>
                    <li>
                      Scroll down and tap <span className="text-amber-300 font-bold">Battery saver</span>.
                    </li>
                    <li>
                      Change from <em>"MIUI Battery saver"</em> to <span className="text-emerald-400 font-black">"No restrictions"</span>. (This allows audio to continue uninterrupted when the screen is locked).
                    </li>
                    <li>
                      Turn the <span className="text-white font-semibold">Autostart</span> toggle <span className="text-emerald-400 font-bold">ON</span>.
                    </li>
                    <li>
                      <span className="text-white/50 text-[11px]">(Optional Pro Tip): Open Recent Apps, long-press the ytify card and tap the 🔒 Padlock icon to prevent MIUI from clearing memory.</span>
                    </li>
                  </ol>
                </>
              )}

              {activeBrandTab === 'samsung' && (
                <>
                  <div className="flex items-center gap-2 text-white font-bold pb-1 border-b border-white/10">
                    <Battery size={15} className="text-emerald-400" />
                    <span>Samsung Galaxy (One UI) Fix</span>
                  </div>
                  <ol className="space-y-2.5 list-decimal list-inside text-white/75 leading-relaxed">
                    <li>
                      Open phone <span className="text-white font-semibold">Settings</span> &gt; <span className="text-white font-semibold">Apps</span> &gt; Select <span className="text-white font-semibold">Chrome</span> (or <span className="text-white font-semibold">ytify</span>).
                    </li>
                    <li>
                      Tap <span className="text-white font-semibold">Battery</span> and select <span className="text-emerald-400 font-black">"Unrestricted"</span>. (Default "Optimized" puts background browser audio to sleep).
                    </li>
                    <li>
                      Go to <span className="text-white font-semibold">Settings</span> &gt; <span className="text-white font-semibold">Battery</span> &gt; <span className="text-white font-semibold">Background usage limits</span>.
                    </li>
                    <li>
                      Tap <span className="text-amber-300 font-semibold">Never sleeping apps</span> &gt; Tap <span className="text-emerald-400 font-bold">+</span> and add <span className="text-white font-semibold">Chrome / ytify</span>.
                    </li>
                  </ol>
                </>
              )}

              {activeBrandTab === 'vivo_oppo' && (
                <>
                  <div className="flex items-center gap-2 text-white font-bold pb-1 border-b border-white/10">
                    <Battery size={15} className="text-emerald-400" />
                    <span>Vivo, iQOO, Oppo & Realme Fix</span>
                  </div>
                  <div className="space-y-3 text-white/75 leading-relaxed">
                    <div>
                      <p className="font-bold text-white text-xs mb-1">For Vivo / iQOO (Funtouch OS):</p>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>Open <span className="text-white font-semibold">Settings</span> &gt; <span className="text-white font-semibold">Battery</span> &gt; <span className="text-white font-semibold">Background power consumption management</span>.</li>
                        <li>Find <span className="text-white font-semibold">Chrome / ytify</span> and select <span className="text-emerald-400 font-bold">"Allow high background power consumption"</span>.</li>
                      </ol>
                    </div>
                    <div className="pt-2 border-t border-white/10">
                      <p className="font-bold text-white text-xs mb-1">For Oppo / Realme / OnePlus (ColorOS):</p>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>Long-press the browser or ytify icon &gt; Tap <span className="text-white font-semibold">App info (ℹ️)</span>.</li>
                        <li>Tap <span className="text-white font-semibold">Battery usage</span> &gt; Turn ON <span className="text-emerald-400 font-bold">"Allow background activity"</span> and <span className="text-emerald-400 font-bold">"Allow auto-launch"</span>.</li>
                      </ol>
                    </div>
                  </div>
                </>
              )}

              {activeBrandTab === 'ios' && (
                <>
                  <div className="flex items-center gap-2 text-white font-bold pb-1 border-b border-white/10">
                    <Smartphone size={15} className="text-emerald-400" />
                    <span>Apple iPhone & iPad (iOS Safari)</span>
                  </div>
                  <ol className="space-y-2.5 list-decimal list-inside text-white/75 leading-relaxed">
                    <li>
                      Ensure <span className="text-amber-300 font-bold">Low Power Mode</span> is turned <span className="text-white font-semibold">OFF</span> in <span className="text-white font-semibold">Settings &gt; Battery</span>. (Low Power Mode suspends background WebKit tabs).
                    </li>
                    <li>
                      When you lock your phone screen, use the native <span className="text-emerald-400 font-semibold">Apple Lock Screen Player</span> or Control Center widget to resume or skip songs.
                    </li>
                    <li>
                      <span className="text-white/60">Tap Share &gt; <em>"Add to Home Screen"</em> in Safari to run ytify in dedicated native app mode.</span>
                    </li>
                  </ol>
                </>
              )}

              {activeBrandTab === 'general' && (
                <>
                  <div className="flex items-center gap-2 text-white font-bold pb-1 border-b border-white/10">
                    <Info size={15} className="text-emerald-400" />
                    <span>Stock Android (Pixel, Motorola, Nothing Phone)</span>
                  </div>
                  <ol className="space-y-2.5 list-decimal list-inside text-white/75 leading-relaxed">
                    <li>
                      Stock Android devices support background playback out of the box with zero configuration!
                    </li>
                    <li>
                      Ensure your phone does not have <span className="text-amber-300 font-semibold">Data Saver</span> enabled which blocks background network streaming.
                    </li>
                  </ol>
                </>
              )}
            </div>

            {/* Quick Actions Footer */}
            <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2 border-t border-white/10">

              <button
                type="button"
                onClick={handleTestBackgroundAudio}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white border border-white/15 font-semibold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                <Volume2 size={14} className={isTestingAudio ? 'animate-bounce text-emerald-400' : 'text-emerald-400'} />
                <span>{isTestingAudio ? 'Playing...' : 'Test Background Audio'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowBackgroundMusicModal(false)}
                className="w-full sm:w-auto py-2.5 px-5 rounded-xl bg-white text-black hover:bg-neutral-200 font-bold text-xs active:scale-95 transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Floating Animated Toast */}
      {toastMessage && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-neutral-900/95 border border-white/20 shadow-2xl backdrop-blur-xl flex items-center gap-2 text-white text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200">
          <Check size={14} className="text-white" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
