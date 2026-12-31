import React, { useState } from 'react';
import { 
  ChevronDown, 
  Check, 
  Gift, 
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';
import { YtifyBrand } from './Brand';

interface PremiumProps {
  onOpenAuth?: () => void;
  onOpenTaste?: () => void;
}

const LIFETIME_THRESHOLD_MS = new Date('2050-01-01T00:00:00Z').getTime();

export const Premium: React.FC<PremiumProps> = ({ onOpenAuth }) => {
  const { user, userData, redeemPromoCode } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Redeem Promo Code state
  const [showInlineRedeem, setShowInlineRedeem] = useState(true);
  const [redeemCode, setRedeemCode] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);

  // FAQ accordion state
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  const isPremiumActive = Boolean(
    userData?.premiumExpiresAt && userData.premiumExpiresAt > Date.now()
  );
  const isLifetimePremium = Boolean(
    userData?.premiumExpiresAt && userData.premiumExpiresAt >= LIFETIME_THRESHOLD_MS
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const handleApplyRedeemCode = async () => {
    if (!user || user.isGuest) {
      if (onOpenAuth) onOpenAuth();
      else setShowAuthModal(true);
      return;
    }
    if (!redeemCode.trim()) {
      setRedeemError('Please enter a voucher code.');
      return;
    }
    setIsRedeeming(true);
    setRedeemError(null);
    try {
      const success = await redeemPromoCode(redeemCode);
      if (success) {
        showToast('ðŸŽ‰ Voucher redeemed! Lifetime Premium activated.');
        setRedeemCode('');
      } else {
        setRedeemError('Invalid voucher code. Please try another code.');
      }
    } catch (e: any) {
      setRedeemError(e.message || 'Failed to redeem voucher code.');
    } finally {
      setIsRedeeming(false);
    }
  };

  const faqs = [
    {
      q: 'How do I play videos and music in the background?',
      a: 'With ytify Premium, background play is automatically enabled. Simply play any track and turn off your screen or switch to other appsâ€”your music will continue playing seamlessly with complete notification panel controls.'
    },
    {
      q: 'What products, services and devices support ytify Premium?',
      a: 'ytify Premium works seamlessly on Android, iOS, Windows, Mac, and any web browser. Your playlists, downloads, and membership stay synchronized across all devices when you sign in.'
    },
    {
      q: 'How do I download music for offline listening?',
      a: 'Tap the Download button on any song or playlist. All downloaded music is stored on your device in ytify/download folders and can be played 100% offline even with airplane mode on.'
    },
    {
      q: 'How can I redeem a promo or voucher code?',
      a: 'Enter your voucher code above and click Apply. Your Lifetime Premium membership will activate immediately.'
    }
  ];

  return (
    <div className="min-h-screen text-white pb-36 select-none font-sans overflow-x-hidden">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[150] px-4 py-2.5 rounded-full bg-[#3ea6ff] text-black font-extrabold text-xs shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-4 duration-250 flex items-center gap-2">
          <Sparkles size={14} className="text-black" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. HERO SECTION (Exact YouTube Music Premium gradient & typography inspiration) */}
      <div className="relative w-full pt-12 pb-14 px-6 flex flex-col items-center text-center overflow-hidden">
        {/* Soft radial background glow matching YouTube Music Magenta/Violet lighting */}
        <div 
          className="premium-hero-glow absolute inset-0 pointer-events-none"
        />

        <div className="relative z-10 max-w-lg mx-auto flex flex-col items-center">
          {/* Centered Official Ytify Brand Logo */}
          <div className="flex items-center justify-center mb-8 scale-110">
            <YtifyBrand size="lg" />
          </div>

          {/* Main Headline */}
          <h1 className="text-2xl sm:text-[2.15rem] leading-[1.25] font-black text-white tracking-tight mb-4 px-2">
            {isPremiumActive ? 'You are a ytify Premium Member' : 'Redeem ytify Premium'}
          </h1>

          {!isPremiumActive ? (
            <ul className="w-full max-w-xs mx-auto mb-7 space-y-2 text-left">
              {[
                'Ad-free music, no interruptions',
                'Download songs for offline listening',
                'Background play with your screen off',
              ].map((feature) => (
                <li key={feature} className="flex items-center gap-2.5 text-[12.5px] font-medium text-white/65">
                  <span className="w-4 h-4 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center flex-shrink-0">
                    <Check size={10} strokeWidth={3} className="text-white/80" />
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          ) : (
            /* Lifetime Active Subscription Card */
            <div className="w-full max-w-sm mb-7 rounded-2xl liquid-glass-card border border-white/10 p-5 shadow-xl text-center">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/5">
                <span className="text-[11px] font-bold text-white/50 tracking-wider uppercase">
                  Membership Status
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {isLifetimePremium ? 'Lifetime Active' : 'Premium Active'}
                </span>
              </div>

              <p className="text-2xl font-black text-white tracking-tight my-2">
                Lifetime Access
              </p>
              <p className="text-xs text-white/55 font-medium">
                No expiry â€¢ Synced across all your devices
              </p>
            </div>
          )}

          {/* Redeem Code Only CTA */}
          {!isPremiumActive && (
            <div className="w-full flex flex-col items-center gap-2.5 max-w-md">
              <button
                type="button"
                onClick={() => setShowInlineRedeem(!showInlineRedeem)}
                className="premium-cta-voucher clickable-anim clickable-anim-1 touch-feedback cursor-pointer"
              >
                <Gift size={15} strokeWidth={2} />
                <span>{showInlineRedeem ? 'Hide redeem code' : 'Redeem a promo code'}</span>
                <ChevronDown
                  size={14}
                  className={`transition-transform duration-300 ${showInlineRedeem ? 'rotate-180' : ''}`}
                />
              </button>

              {showInlineRedeem && (
                <div className="w-full p-4 rounded-2xl liquid-glass-card animate-in fade-in zoom-in-95 duration-200 mt-1">
                  <p className="text-xs text-white/80 font-bold mb-2 text-left flex items-center gap-1.5">
                    <Gift size={13} className="text-cyan-300" />
                    <span>Enter Voucher / Promo Code</span>
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={redeemCode}
                      onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
                      placeholder="ENTER VOUCHER CODE"
                      className="flex-1 bg-black/40 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold tracking-wider text-white uppercase placeholder:text-white/30 focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-400/20 outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={handleApplyRedeemCode}
                      disabled={isRedeeming}
                      style={{
                        background: 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.09) 100%)',
                        backdropFilter: 'blur(24px) saturate(180%)',
                        WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -1px 0 rgba(255,255,255,0.12), 0 8px 24px rgba(0,0,0,0.3)'
                      }}
                      className="px-5 h-10 rounded-full border border-white/35 hover:border-white/50 text-white disabled:opacity-50 font-bold text-xs cursor-pointer transition-all active:scale-95"
                    >
                      {isRedeeming ? 'Applying...' : 'Apply'}
                    </button>
                  </div>
                  {redeemError && (
                    <p className="text-[11px] text-rose-400 mt-2 text-left font-medium">{redeemError}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. OVER 100M SONGS & ILLUSTRATED FEATURE ROWS (Exact inspiration from Image 3 & 4) */}
      <div className="max-w-md mx-auto px-6 py-6 space-y-9">
        <h2 data-reveal="up-sm" className="text-2xl sm:text-3xl font-black text-white text-center tracking-tight leading-tight">
          Over 100M songs, videos, live performances and more at your fingertips
        </h2>

        {/* Feature Row 1: Ad-Free Phone Graphic */}
        <div data-reveal="up-sm" className="flex items-center gap-5">
          <div className="relative w-16 h-24 rounded-2xl bg-[#86efac] flex-shrink-0 flex flex-col items-center justify-center p-1.5 shadow-[0_8px_20px_rgba(134,239,172,0.25)]">
            <div className="w-full py-1 rounded-md bg-[#14532d] flex items-center justify-center gap-0.5">
              <span className="text-[11px] font-black text-white tracking-wider">AD</span>
            </div>
            {/* Small X circle badge */}
            <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#9333ea] border-2 border-[#030303] flex items-center justify-center text-white text-[10px] font-black">
              âœ•
            </div>
          </div>
          <p className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug">
            Listen ad-free to your favourite songs and artists
          </p>
        </div>

        {/* Feature Row 2: Offline / Background Play Phone Graphic */}
        <div data-reveal="up-sm" className="flex items-center gap-5">
          <div className="relative w-16 h-24 rounded-2xl bg-[#064e3b] border-2 border-[#10b981]/50 flex-shrink-0 flex flex-col justify-end p-2 shadow-[0_8px_20px_rgba(16,185,129,0.2)]">
            <div className="w-full h-8 rounded-lg bg-gradient-to-r from-[#8b5cf6] to-[#ec4899] flex items-center justify-center shadow">
              <div className="w-3.5 h-3.5 rounded bg-white" />
            </div>
          </div>
          <p className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug">
            Download offline to listen on the go or play in the background for an uninterrupted experience
          </p>
        </div>

        {/* Feature Row 3: Soundwave / Audio-to-Video Graphic */}
        <div data-reveal="up-sm" className="flex items-center gap-5">
          <div className="w-16 h-14 flex items-center justify-center gap-1 flex-shrink-0">
            <span className="w-1.5 h-10 rounded-full bg-[#86efac]" />
            <span className="w-1.5 h-12 rounded-full bg-[#86efac]" />
            <span className="w-1.5 h-7 rounded-full bg-[#86efac]" />
            <span className="w-1.5 h-11 rounded-full bg-[#86efac]" />
            <span className="w-1.5 h-5 rounded-full bg-[#86efac]" />
            <span className="w-1.5 h-9 rounded-full bg-[#86efac]" />
          </div>
          <p className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug">
            Studio-grade Dolby Atmos acoustics & 3D Spatial Audio with custom EQ
          </p>
        </div>
      </div>

      {/* 3. YTIFY, YOUR WAY (Exact inspiration from Image 2) */}
      <div data-reveal="up-sm" className="max-w-md mx-auto px-6 pt-12 pb-10 text-center">
        <h2 className="text-3xl font-black text-white tracking-tight mb-2">
          ytify, your way
        </h2>
        <p className="text-sm text-white/60 font-medium mb-8">
          These features are available in the ytify app without a subscription.
        </p>

        {/* Stacked 4-Card Supermix Fan with AI-Generated Album Art */}
        <div className="relative h-56 w-full flex items-center justify-center overflow-visible mb-6 py-2 select-none">
          {/* 1. Workout Supermix (Amber/Red glow, left angled) */}
          <div style={{ animationDelay: '-0.4s' }} className="animate-float-soft absolute w-28 h-36 sm:w-32 sm:h-42 rounded-2xl overflow-hidden shadow-2xl -translate-x-28 sm:-translate-x-32 rotate-[-12deg] border border-amber-500/30 group cursor-pointer transition-transform duration-300 hover:scale-105 hover:z-30">
            <img 
              src="/supermix/workout-supermix.jpg" 
              alt="Workout Supermix" 
              className="w-full h-full object-cover filter contrast-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent p-2.5 flex flex-col justify-end text-left">
              <span className="text-[11px] sm:text-xs font-black text-white leading-tight drop-shadow-md">
                Workout<br />Supermix
              </span>
            </div>
          </div>

          {/* 2. Focus Supermix (Deep Teal/Cyan, center-left) */}
          <div style={{ animationDelay: '-1.6s' }} className="animate-float-soft absolute z-20 w-32 h-40 sm:w-36 sm:h-46 rounded-2xl overflow-hidden shadow-[0_16px_40px_rgba(0,0,0,0.8)] -translate-x-9 sm:-translate-x-11 rotate-[-3deg] border border-cyan-400/40 group cursor-pointer transition-transform duration-300 hover:scale-105 hover:z-30">
            <img 
              src="/supermix/focus-supermix.jpg" 
              alt="Focus Supermix" 
              className="w-full h-full object-cover filter contrast-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent p-3 flex flex-col justify-end text-left">
              <span className="text-xs sm:text-sm font-black text-white leading-tight drop-shadow-md">
                Focus<br />Supermix
              </span>
            </div>
          </div>

          {/* 3. Chill Supermix (Soft Purple/Violet, center-right) */}
          <div style={{ animationDelay: '-2.8s' }} className="animate-float-soft absolute z-10 w-32 h-40 sm:w-36 sm:h-46 rounded-2xl overflow-hidden shadow-[0_16px_40px_rgba(0,0,0,0.8)] translate-x-9 sm:translate-x-11 rotate-[4deg] border border-purple-400/40 group cursor-pointer transition-transform duration-300 hover:scale-105 hover:z-30">
            <img 
              src="/supermix/chill-supermix.jpg" 
              alt="Chill Supermix" 
              className="w-full h-full object-cover filter contrast-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent p-3 flex flex-col justify-end text-left">
              <span className="text-xs sm:text-sm font-black text-white leading-tight drop-shadow-md">
                Chill<br />Supermix
              </span>
            </div>
          </div>

          {/* 4. Night Supermix (Ultraviolet / Deep Purple, right angled) */}
          <div style={{ animationDelay: '-1s' }} className="animate-float-soft absolute w-28 h-36 sm:w-32 sm:h-42 rounded-2xl overflow-hidden shadow-2xl translate-x-28 sm:translate-x-32 rotate-[13deg] border border-fuchsia-500/40 group cursor-pointer transition-transform duration-300 hover:scale-105 hover:z-30">
            <img 
              src="/supermix/night-supermix.jpg" 
              alt="Night Supermix" 
              className="w-full h-full object-cover filter contrast-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent p-2.5 flex flex-col justify-end text-left">
              <span className="text-[11px] sm:text-xs font-black text-white leading-tight drop-shadow-md">
                Night<br />Supermix
              </span>
            </div>
          </div>
        </div>

        <h3 className="text-2xl font-black text-white tracking-tight mb-3">
          Move to your own rhythm
        </h3>
        <p className="text-sm text-white/60 leading-relaxed font-normal">
          Listen to mixes based on the music that you love and discover thousands of other playlists curated to match any mood or moment.
        </p>
      </div>

      {/* 4. FREQUENTLY ASKED QUESTIONS (Exact inspiration from Image 5) */}
      <div data-reveal="up-sm" className="max-w-md mx-auto px-6 pt-8 pb-12 border-t border-white/10">
        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mb-6">
          Any questions? We're here to help.
        </h2>

        <div className="divide-y divide-white/10">
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={idx} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between text-left gap-4 cursor-pointer group"
                >
                  <span className="text-base font-semibold text-white/90 group-hover:text-white transition-colors">
                    {faq.q}
                  </span>
                  <span
                    className={`text-white/60 group-hover:text-white flex-shrink-0 transition-transform duration-300 ${
                      isOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                  >
                    <ChevronDown size={20} />
                  </span>
                </button>

                <div className={`accordion-body ${isOpen ? 'is-open' : ''}`}>
                  <div>
                    <p className="mt-2.5 text-xs sm:text-sm text-white/60 leading-relaxed">
                      {faq.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Auth Modal if triggered */}
      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
    </div>
  );
};

