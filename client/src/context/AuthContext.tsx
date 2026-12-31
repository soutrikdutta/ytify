import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  auth, 
  googleProvider, 
  signInWithPopup, 
  getRedirectResult, 
  signOut as fbSignOut, 
  onAuthStateChanged,
  db, 
  doc, 
  getDoc,
  setDoc,
  onSnapshot,
  collection,
  query,
  where,
  getDocs
} from '../firebase';
import type { Song } from '../types';
import { apiUrl } from '../api';

export interface UserPreferences {
  artists: string[];
  genres: string[];
  languages: string[];
}

export interface UserData {
  likedSongs: Song[];
  history: Song[];
  searchHistory?: string[];
  recentSearchSongs?: Song[];
  playlists: { id: string; name: string; songs: Song[] }[];
  preferences?: UserPreferences;
  premiumExpiresAt?: number;
  premiumUtr?: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL: string;
  isGuest?: boolean;
}

interface AuthContextType {
  user: UserProfile | null;
  userData: UserData;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  loginWithEmailUser: (email: string, name?: string) => void;
  continueAsGuest: () => void;
  signOut: () => Promise<void>;
  toggleLike: (song: Song) => Promise<void>;
  addToHistory: (song: Song) => Promise<void>;
  isLiked: (videoId: string) => boolean;
  savePreferences: (prefs: UserPreferences) => Promise<void>;
  createPlaylist: (name: string, initialSongs?: Song[]) => Promise<void>;
  importYouTubePlaylist: (playlistData: { title: string; songs: Song[] }) => Promise<void>;
  renamePlaylist: (id: string, newName: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addSongToPlaylist: (playlistId: string, song: Song) => Promise<void>;
  removeSongFromPlaylist: (playlistId: string, videoId: string) => Promise<void>;
  addSearchHistory: (term: string) => Promise<void>;
  removeSearchHistory: (term: string) => Promise<void>;
  clearSearchHistory: () => Promise<void>;
  addRecentSearchSong: (song: Song) => Promise<void>;
  removeRecentSearchSong: (videoId: string) => Promise<void>;
  activateAccountPremium: (utr: string) => Promise<void>;
  checkAndRefreshPremium: (action?: string) => Promise<boolean>;
  redeemPromoCode: (code: string) => Promise<boolean>;
}

const defaultUserData: UserData = {
  likedSongs: [],
  history: [],
  searchHistory: [],
  recentSearchSongs: [],
  playlists: [],
  preferences: { artists: [], genres: [], languages: [] },
  premiumExpiresAt: 0
};

const getCanonicalAccountDocId = (email?: string | null, fallbackUid?: string | null): string => {
  const cleanEmail = (email || '').toLowerCase().trim();
  if (cleanEmail && cleanEmail.includes('@') && cleanEmail !== 'guest@ytify.app') {
    return 'acct_' + cleanEmail.replace(/[^a-z0-9]/g, '_');
  }
  return fallbackUid || 'guest_session';
};

const mergeUserDataRecords = (records: Array<Partial<UserData> | null | undefined>, permExp = 0): UserData => {
  const valid = records.filter((r): r is Partial<UserData> => Boolean(r && typeof r === 'object'));
  if (valid.length === 0) {
    return {
      ...defaultUserData,
      premiumExpiresAt: permExp > Date.now() ? permExp : 0
    };
  }

  const getVid = (s: any) => String(s?.videoId || s?.id || '').trim();

  // 1. Liked songs (preserve insertion order, deduplicated by videoId)
  const likedSeen = new Set<string>();
  const likedSongs: Song[] = [];
  for (const r of valid) {
    for (const s of r.likedSongs || []) {
      const id = getVid(s);
      if (id && !likedSeen.has(id)) {
        likedSeen.add(id);
        likedSongs.push(s);
      }
    }
  }

  // 2. Listening history (merge listen counts & sort most recently played first)
  const historyMap = new Map<string, Song>();
  for (const r of valid) {
    for (const s of r.history || []) {
      const id = getVid(s);
      if (!id) continue;
      const existing = historyMap.get(id);
      if (!existing) {
        historyMap.set(id, s);
      } else {
        historyMap.set(id, {
          ...existing,
          ...((s.playedAt || 0) > (existing.playedAt || 0) ? s : existing),
          playedAt: Math.max(existing.playedAt || 0, s.playedAt || 0),
          listenCount: Math.max(existing.listenCount || 1, s.listenCount || 1),
          listenedDurationSec: Math.max(existing.listenedDurationSec || 0, s.listenedDurationSec || 0)
        });
      }
    }
  }
  const history = Array.from(historyMap.values())
    .sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0))
    .slice(0, 100);

  // 3. Search history (per-account text queries)
  const searchSeen = new Set<string>();
  const searchHistory: string[] = [];
  for (const r of valid) {
    for (const term of r.searchHistory || []) {
      const clean = (term || '').trim();
      const key = clean.toLowerCase();
      if (clean && !searchSeen.has(key)) {
        searchSeen.add(key);
        searchHistory.push(clean);
      }
    }
  }

  // 4. Recent search songs (per-account Search tab Recents)
  const recentSeen = new Set<string>();
  const recentSearchSongs: Song[] = [];
  for (const r of valid) {
    for (const s of r.recentSearchSongs || []) {
      const id = getVid(s);
      if (id && !recentSeen.has(id)) {
        recentSeen.add(id);
        recentSearchSongs.push(s);
      }
    }
  }

  // 5. Playlists (deduplicated by id or lowercase name, merging unique tracks)
  const playlistMap = new Map<string, { id: string; name: string; songs: Song[] }>();
  for (const r of valid) {
    for (const pl of r.playlists || []) {
      if (!pl || !pl.name) continue;
      const key = pl.name.trim().toLowerCase();
      const existing = playlistMap.get(key);
      if (!existing) {
        playlistMap.set(key, { id: pl.id, name: pl.name, songs: [...(pl.songs || [])] });
      } else {
        const songIds = new Set(existing.songs.map(getVid));
        for (const s of pl.songs || []) {
          const sid = getVid(s);
          if (sid && !songIds.has(sid)) {
            songIds.add(sid);
            existing.songs.push(s);
          }
        }
      }
    }
  }

  // 6. Preferences
  const artists = Array.from(new Set(valid.flatMap((r) => r.preferences?.artists || [])));
  const genres = Array.from(new Set(valid.flatMap((r) => r.preferences?.genres || [])));
  const languages = Array.from(new Set(valid.flatMap((r) => r.preferences?.languages || [])));

  // 7. Premium
  let maxExp = permExp;
  let premiumUtr: string | undefined;
  for (const r of valid) {
    const exp = Number(r.premiumExpiresAt || 0);
    if (exp > maxExp) {
      maxExp = exp;
    }
    if (!premiumUtr && r.premiumUtr) {
      premiumUtr = r.premiumUtr;
    }
  }
  const activeExp = maxExp > Date.now() ? maxExp : 0;

  return {
    likedSongs,
    history,
    searchHistory: searchHistory.slice(0, 20),
    recentSearchSongs: recentSearchSongs.slice(0, 25),
    playlists: Array.from(playlistMap.values()),
    preferences: { artists, genres, languages },
    premiumExpiresAt: activeExp,
    premiumUtr: activeExp > 0 ? premiumUtr : undefined
  };
};

const getInitialUserData = (): UserData => {
  try {
    const savedUserStr = localStorage.getItem('ytify_current_user');
    let candidate: UserData | null = null;
    let email = '';
    if (savedUserStr) {
      const u = JSON.parse(savedUserStr);
      if (u && u.uid) {
        email = (u.email || '').toLowerCase().trim();
        const raw = localStorage.getItem(`ytify_data_${u.uid}`) || (email ? localStorage.getItem(`ytify_data_${email}`) : null);
        if (raw) candidate = JSON.parse(raw);
      }
    }
    try { localStorage.removeItem('ytify_global_premium_active'); } catch {}
    const permPremium = email ? localStorage.getItem(`ytify_permanent_premium_${email}`) : null;
    if (candidate) {
      if (permPremium && Number(permPremium) > Date.now()) {
        candidate.premiumExpiresAt = Math.max(candidate.premiumExpiresAt || 0, Number(permPremium));
      }
      return candidate;
    }
    if (permPremium && Number(permPremium) > Date.now()) {
      return { ...defaultUserData, premiumExpiresAt: Number(permPremium) };
    }
    return defaultUserData;
  } catch {
    return defaultUserData;
  }
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('ytify_current_user');
    if (!saved) return null;
    try {
      const parsed = JSON.parse(saved);
      if (parsed?.isGuest || parsed?.uid === 'guest_session') {
        localStorage.removeItem('ytify_current_user');
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [userData, setUserData] = useState<UserData>(getInitialUserData);
  const [loading, setLoading] = useState(false);
  const firestoreUnsubRef = useRef<(() => void) | null>(null);
  const linkedDocIdsRef = useRef<string[]>([]);

  // Clear legacy global un-namespaced search recents key so accounts never share search history
  useEffect(() => {
    try {
      localStorage.removeItem('ytify_recent_played_songs');
    } catch {}
  }, []);

  const logVisitThrottled = (profile: UserProfile) => {
    const cleanEmail = (profile.email || '').toLowerCase().trim();
    if (!cleanEmail || profile.isGuest) return;
    try {
      const key = `ytify_last_visit_log_${cleanEmail}`;
      const last = Number(localStorage.getItem(key) || 0);
      if (Date.now() - last < 15 * 60 * 1000) return; // Once every 15 min per account
      localStorage.setItem(key, String(Date.now()));
      fetch(apiUrl('/api/users'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: profile.uid,
          name: profile.name,
          email: profile.email,
          photoURL: profile.photoURL
        })
      }).catch(() => {});
    } catch {}
  };

  // Write ONLY to the single canonical Firestore document (cuts write quota by ~3-4x)
  const syncWriteToLinkedDocs = (updated: UserData, targetUser: UserProfile | null) => {
    if (!targetUser || targetUser.isGuest) return;
    const targetEmail = (targetUser.email || '').toLowerCase().trim();
    const canonicalId = getCanonicalAccountDocId(targetEmail, targetUser.uid);
    if (!canonicalId) return;
    setDoc(doc(db, 'users', canonicalId), updated).catch((err) => {
      console.warn('Firestore write sync error:', err);
    });
  };

  // Discover all UIDs associated with the same Google email once per browser session,
  // then use only the single canonical doc (`users/{canonicalId}`) for all reads & writes.
  const unifyCrossDeviceAccountData = async (profile: UserProfile, initialLocal?: UserData) => {
    const cleanEmail = (profile.email || '').toLowerCase().trim();
    const canonicalId = getCanonicalAccountDocId(cleanEmail, profile.uid);
    const mergedFlagKey = `ytify_merged_${canonicalId}`;
    try {
      if (sessionStorage.getItem(mergedFlagKey) === '1') {
        linkedDocIdsRef.current = [canonicalId];
        return canonicalId;
      }
      sessionStorage.setItem(mergedFlagKey, '1');
    } catch {}

    const candidateIds = new Set<string>([canonicalId, profile.uid]);
    if (cleanEmail && cleanEmail.includes('@')) {
      candidateIds.add('goog_' + cleanEmail.replace(/[@.]/g, '_'));
      try {
        const regQuery = query(collection(db, 'registered_users'), where('email', '==', cleanEmail));
        const regSnap = await getDocs(regQuery);
        regSnap.forEach((d) => {
          if (d.id) candidateIds.add(d.id);
          const dataUid = d.data()?.uid;
          if (dataUid) candidateIds.add(String(dataUid));
        });
      } catch {}
    }

    const allIds = Array.from(candidateIds).filter(Boolean);
    linkedDocIdsRef.current = [canonicalId];

    const perm = cleanEmail ? Number(localStorage.getItem(`ytify_permanent_premium_${cleanEmail}`) || 0) : 0;
    try {
      const snaps = await Promise.all(
        allIds.map((id) => getDoc(doc(db, 'users', id)).catch(() => null))
      );
      const remoteDocs = snaps
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.exists()))
        .map((s) => s.data() as Partial<UserData>);

      if (remoteDocs.length > 0) {
        const canonicalIdx = allIds.indexOf(canonicalId);
        const canonicalSnap = canonicalIdx >= 0 ? snaps[canonicalIdx] : null;
        const orderedRecords: Array<Partial<UserData>> = [];
        if (canonicalSnap && canonicalSnap.exists()) {
          orderedRecords.push(canonicalSnap.data() as Partial<UserData>);
        }
        for (const rd of remoteDocs) {
          orderedRecords.push(rd);
        }
        const merged = mergeUserDataRecords(orderedRecords, perm);
        setUserData(merged);
        localStorage.setItem(`ytify_data_${profile.uid}`, JSON.stringify(merged));
        if (cleanEmail) {
          localStorage.setItem(`ytify_data_${cleanEmail}`, JSON.stringify(merged));
          if (merged.premiumExpiresAt && merged.premiumExpiresAt > Date.now()) {
            localStorage.setItem(`ytify_permanent_premium_${cleanEmail}`, String(merged.premiumExpiresAt));
          }
        }
        // Only write to the single canonical doc when multiple docs had to be merged
        if (remoteDocs.length > 1 || !(canonicalSnap && canonicalSnap.exists())) {
          setDoc(doc(db, 'users', canonicalId), merged, { merge: true }).catch(() => {});
        }
        return canonicalId;
      } else if (initialLocal) {
        setDoc(doc(db, 'users', canonicalId), initialLocal).catch(() => {});
      }
    } catch (e) {
      console.warn('Cross-device account merge notice:', e);
    }
    return canonicalId;
  };

  // Helper to persist data strictly for the active user account in Firestore & LocalCache
  const persistUserData = (updated: UserData, targetUser: UserProfile | null) => {
    setUserData(updated);
    const targetUid = targetUser?.uid || 'guest_session';
    const targetEmail = (targetUser?.email || '').toLowerCase().trim();
    try {
      localStorage.setItem(`ytify_data_${targetUid}`, JSON.stringify(updated));
      if (targetEmail) {
        localStorage.setItem(`ytify_data_${targetEmail}`, JSON.stringify(updated));
        if (updated.premiumExpiresAt && updated.premiumExpiresAt > Date.now()) {
          localStorage.setItem(`ytify_permanent_premium_${targetEmail}`, String(updated.premiumExpiresAt));
        }
      }
      syncWriteToLinkedDocs(updated, targetUser);
    } catch (e) {
      console.warn('Storage sync error:', e);
    }
  };

  // Handle mobile redirect auth & Native Android Google Login Event
  useEffect(() => {
    // 1. Listen for Native Android Google Sign-In events (via AndroidBridge)
    const handleLoginData = (detail: any) => {
      if (detail && detail.email) {
        const cleanEmail = detail.email.toLowerCase().trim();
        const profile: UserProfile = {
          uid: detail.uid || ('goog_' + cleanEmail.replace(/[@.]/g, '_')),
          name: detail.name || detail.email.split('@')[0],
          email: detail.email,
          photoURL: detail.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(detail.name || 'User')}&background=15803d&color=fff&size=128&bold=true`
        };
        setUser(profile);
        localStorage.setItem('ytify_current_user', JSON.stringify(profile));

        // Log visit at most once every 15 minutes per account
        logVisitThrottled(profile);

        // Load existing cache immediately (preserving premium and liked songs)
        const cachedByUid = localStorage.getItem(`ytify_data_${profile.uid}`);
        const cachedByEmail = localStorage.getItem(`ytify_data_${cleanEmail}`);
        const perm = cleanEmail ? localStorage.getItem(`ytify_permanent_premium_${cleanEmail}`) : null;

        let localData = defaultUserData;
        if (cachedByUid) {
          try { localData = JSON.parse(cachedByUid); } catch {}
        } else if (cachedByEmail) {
          try { localData = JSON.parse(cachedByEmail); } catch {}
        }

        if (perm && Number(perm) > Date.now()) {
          localData = { ...localData, premiumExpiresAt: Math.max(localData.premiumExpiresAt || 0, Number(perm)) };
        }

        setUserData(localData);
        localStorage.setItem(`ytify_data_${profile.uid}`, JSON.stringify(localData));
        localStorage.setItem(`ytify_data_${cleanEmail}`, JSON.stringify(localData));

        // Unify mobile & desktop Firestore docs for this Google email
        unifyCrossDeviceAccountData(profile, localData).catch(() => {});
      }
    };

    const handleNativeGoogleLogin = (e: any) => {
      handleLoginData(e.detail);
    };

    (window as any).onYtifyNativeGoogleUser = handleLoginData;
    document.addEventListener('ytify_native_google_login', handleNativeGoogleLogin);
    window.addEventListener('ytify_native_google_login', handleNativeGoogleLogin);

    // 2. Firebase Web redirect fallback
    getRedirectResult(auth)
      .then(async (result) => {
        if (result && result.user) {
          const profile: UserProfile = {
            uid: result.user.uid,
            name: result.user.displayName || result.user.email?.split('@')[0] || 'User',
            email: result.user.email || '',
            photoURL: result.user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(result.user.displayName || 'User')}&background=15803d&color=fff&size=128&bold=true`
          };
          setUser(profile);
          localStorage.setItem('ytify_current_user', JSON.stringify(profile));
        }
      })
      .catch((err) => {
        console.warn('Redirect auth notice:', err);
      });

    return () => {
      document.removeEventListener('ytify_native_google_login', handleNativeGoogleLogin);
      window.removeEventListener('ytify_native_google_login', handleNativeGoogleLogin);
      delete (window as any).onYtifyNativeGoogleUser;
    };
  }, []);

  // Listen to Firebase Auth state with REAL-TIME MULTI-DEVICE FIRESTORE SYNC
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      // Clean up previous real-time listener if switching accounts
      if (firestoreUnsubRef.current) {
        firestoreUnsubRef.current();
        firestoreUnsubRef.current = null;
      }

      if (currentUser) {
        const profile: UserProfile = {
          uid: currentUser.uid,
          name: currentUser.displayName || currentUser.email?.split('@')[0] || 'User',
          email: currentUser.email || '',
          photoURL: currentUser.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.displayName || 'User')}&background=15803d&color=fff&size=128&bold=true`
        };
        setUser(profile);
        localStorage.setItem('ytify_current_user', JSON.stringify(profile));

        // Log visit at most once every 15 minutes per account
        logVisitThrottled(profile);

        // 1. Immediately switch to this specific account's cache for 0ms startup
        const cleanEmail = (currentUser.email || '').toLowerCase().trim();
        const localAccountCache = localStorage.getItem(`ytify_data_${currentUser.uid}`) ||
                                  (cleanEmail ? localStorage.getItem(`ytify_data_${cleanEmail}`) : null);
        const perm = cleanEmail ? localStorage.getItem(`ytify_permanent_premium_${cleanEmail}`) : null;

        let localData = defaultUserData;
        if (localAccountCache) {
          try {
            localData = JSON.parse(localAccountCache);
          } catch {
            localData = defaultUserData;
          }
        }
        if (perm && Number(perm) > Date.now()) {
          localData = { ...localData, premiumExpiresAt: Math.max(localData.premiumExpiresAt || 0, Number(perm)) };
        }
        setUserData(localData);

        // 2. Unify Mobile & Desktop Firestore records by Google email, then attach live real-time listener
        try {
          const canonicalId = await unifyCrossDeviceAccountData(profile, localData);
          const canonicalRef = doc(db, 'users', canonicalId);
          firestoreUnsubRef.current = onSnapshot(canonicalRef, (docSnap) => {
            if (docSnap.exists()) {
              const remote = docSnap.data() as UserData;
              const remoteExp = Number(remote.premiumExpiresAt || 0);
              const isRemoteActive = remoteExp > Date.now();
              if (cleanEmail) {
                if (isRemoteActive) {
                  localStorage.setItem(`ytify_permanent_premium_${cleanEmail}`, String(remoteExp));
                } else {
                  localStorage.removeItem(`ytify_permanent_premium_${cleanEmail}`);
                }
              }
              const accountData: UserData = {
                likedSongs: remote.likedSongs || [],
                history: remote.history || [],
                searchHistory: remote.searchHistory || [],
                recentSearchSongs: remote.recentSearchSongs || [],
                playlists: remote.playlists || [],
                preferences: remote.preferences || { artists: [], genres: [], languages: [] },
                premiumExpiresAt: isRemoteActive ? remoteExp : 0,
                premiumUtr: isRemoteActive ? (remote.premiumUtr || undefined) : undefined
              };
              setUserData(accountData);
              localStorage.setItem(`ytify_data_${currentUser.uid}`, JSON.stringify(accountData));
              if (cleanEmail) {
                localStorage.setItem(`ytify_data_${cleanEmail}`, JSON.stringify(accountData));
              }
            }
          }, (err) => {
            console.warn('Firestore live listener notice (cached data preserved):', err);
          });
        } catch (err) {
          console.warn('Firestore listener setup notice:', err);
        }
      } else {
        const localUser = localStorage.getItem('ytify_current_user');
        if (!localUser) {
          setUser(null);
          setUserData(defaultUserData);
        }
      }
      setLoading(false);
    });

    return () => {
      unsubscribeAuth();
      if (firestoreUnsubRef.current) {
        firestoreUnsubRef.current();
        firestoreUnsubRef.current = null;
      }
    };
  }, []);

  // Real Google Sign-In with Firebase or Native Android
  const signInWithGoogle = async () => {
    // 1. If running in Android APK, delegate directly to Native Google Sign-In dialog
    if ((window as any).AndroidBridge && typeof (window as any).AndroidBridge.requestGoogleSignIn === 'function') {
      try {
        (window as any).AndroidBridge.requestGoogleSignIn();
        return;
      } catch (e) {
        console.warn('Native AndroidBridge Google Sign-In call failed:', e);
      }
    }
    if ((window as any).YtifyAndroid && typeof (window as any).YtifyAndroid.requestGoogleSignIn === 'function') {
      try {
        (window as any).YtifyAndroid.requestGoogleSignIn();
        return;
      } catch (e) {
        console.warn('Native YtifyAndroid Google Sign-In call failed, falling back to popup:', e);
      }
    }

    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        const profile: UserProfile = {
          uid: result.user.uid,
          name: result.user.displayName || result.user.email?.split('@')[0] || 'User',
          email: result.user.email || '',
          photoURL: result.user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(result.user.displayName || 'User')}&background=15803d&color=fff&size=128&bold=true`
        };
        setUser(profile);
        localStorage.setItem('ytify_current_user', JSON.stringify(profile));

        // Log visit at most once every 15 minutes per account
        logVisitThrottled(profile);
      }
    } catch (err: any) {
      console.warn('Google Sign-In Popup notice:', err);
      // NEVER invoke signInWithRedirect: WebView partitions sessionStorage causing white screens
      throw err;
    }
  };

  // Direct Email Login Fallback
  const loginWithEmailUser = (email: string, name?: string) => {
    const derivedName = name || email.split('@')[0];
    const formattedName = derivedName.charAt(0).toUpperCase() + derivedName.slice(1);
    const uid = 'usr_' + btoa(email.toLowerCase()).replace(/=/g, '');

    const profile: UserProfile = {
      uid,
      name: formattedName,
      email: email.trim(),
      photoURL: `https://ui-avatars.com/api/?name=${encodeURIComponent(formattedName)}&background=15803d&color=fff&size=128&bold=true`
    };

    setUser(profile);
    localStorage.setItem('ytify_current_user', JSON.stringify(profile));

    // Automatically log visit to sync with Google Docs & Firestore directory
    try {
      fetch(apiUrl('/api/users'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: profile.uid,
          name: profile.name,
          email: profile.email,
          photoURL: profile.photoURL
        })
      }).catch(() => {});
    } catch {}

    const existing = localStorage.getItem(`ytify_data_${uid}`);
    if (existing) {
      setUserData(JSON.parse(existing));
    } else {
      setUserData(defaultUserData);
      localStorage.setItem(`ytify_data_${uid}`, JSON.stringify(defaultUserData));
    }
  };

  // Instant Guest Access for Frictionless Browsing & Playback
  const continueAsGuest = () => {
    const guestUid = 'guest_session';
    const guestProfile: UserProfile = {
      uid: guestUid,
      name: 'Guest Listener',
      email: 'guest@ytify.app',
      photoURL: '',
      isGuest: true
    };
    setUser(guestProfile);
    localStorage.setItem('ytify_current_user', JSON.stringify(guestProfile));
    const cachedGuest = localStorage.getItem(`ytify_data_${guestUid}`);
    if (cachedGuest) {
      try {
        setUserData(JSON.parse(cachedGuest));
      } catch {
        setUserData(defaultUserData);
      }
    } else {
      setUserData(defaultUserData);
    }
  };

  const signOut = async () => {
    try {
      await fbSignOut(auth);
    } catch (e) {
      console.warn('Firebase signout error:', e);
    }
    setUser(null);
    linkedDocIdsRef.current = [];
    localStorage.removeItem('ytify_current_user');
    localStorage.removeItem('ytify_global_premium_active');
    localStorage.removeItem('ytify_recent_played_songs');
    setUserData(defaultUserData);
    sessionStorage.clear();
    // Signal App.tsx to immediately halt music and reset player
    window.dispatchEvent(new CustomEvent('ytify_signout'));
  };

  const getSongId = (s: any): string => {
    if (!s) return '';
    return String(s.videoId || s.id || '').trim();
  };

  const toggleLike = async (song: Song) => {
    const targetId = getSongId(song);
    if (!targetId) return;

    setUserData((prev) => {
      const currentList = prev.likedSongs || [];
      const exists = currentList.some(s => getSongId(s) === targetId);
      const willBeLiked = !exists;
      const updatedLiked = exists 
        ? currentList.filter(s => getSongId(s) !== targetId)
        : [song, ...currentList];

      const updated = { ...prev, likedSongs: updatedLiked };

      // Immediately notify Android Native Bridge so notification heart toggles with 0ms delay
      try {
        if ((window as any).AndroidBridge?.updateLikeState) {
          (window as any).AndroidBridge.updateLikeState(willBeLiked);
        } else if ((window as any).YtifyAndroid?.notifyLike) {
          (window as any).YtifyAndroid.notifyLike(willBeLiked);
        }
      } catch {}

      // Persist to local storage & all linked Firestore docs
      const targetUid = user?.uid || 'guest_session';
      const targetEmail = (user?.email || '').toLowerCase().trim();
      try {
        localStorage.setItem(`ytify_data_${targetUid}`, JSON.stringify(updated));
        if (targetEmail) localStorage.setItem(`ytify_data_${targetEmail}`, JSON.stringify(updated));
        syncWriteToLinkedDocs(updated, user);
      } catch (e) {
        console.warn('Storage sync error:', e);
      }

      return updated;
    });
  };

  const addToHistory = async (song: Song) => {
    const targetId = getSongId(song);
    const now = Date.now();
    setUserData((prev) => {
      const existing = (prev.history || []).find(s => getSongId(s) === targetId);
      const listenCount = (existing?.listenCount || 0) + 1;
      const filtered = (prev.history || []).filter(s => getSongId(s) !== targetId);
      const enrichedSong: Song = {
        ...song,
        playedAt: now,
        listenCount: listenCount,
        listenedDurationSec: ((existing?.listenedDurationSec || 0) + 180)
      };
      const updatedHistory = [enrichedSong, ...filtered].slice(0, 100);
      const updated: UserData = { ...prev, history: updatedHistory };
      const targetUid = user?.uid || 'guest_session';
      const targetEmail = (user?.email || '').toLowerCase().trim();
      try {
        localStorage.setItem(`ytify_data_${targetUid}`, JSON.stringify(updated));
        if (targetEmail) localStorage.setItem(`ytify_data_${targetEmail}`, JSON.stringify(updated));
        syncWriteToLinkedDocs(updated, user);
      } catch {}
      return updated;
    });
  };

  const isLiked = (videoIdOrSong: string | Song) => {
    const targetId = typeof videoIdOrSong === 'string'
      ? videoIdOrSong.trim()
      : getSongId(videoIdOrSong);
    if (!targetId) return false;
    return (userData.likedSongs || []).some(s => getSongId(s) === targetId);
  };

  const savePreferences = async (prefs: UserPreferences) => {
    const updated: UserData = { ...userData, preferences: prefs };
    persistUserData(updated, user);
    sessionStorage.clear();
  };

  const createPlaylist = async (name: string, initialSongs: Song[] = []) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newPlaylist = {
      id: `pl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      songs: initialSongs
    };
    const updatedPlaylists = [newPlaylist, ...(userData.playlists || [])];
    const updated: UserData = { ...userData, playlists: updatedPlaylists };
    persistUserData(updated, user);
  };

  const importYouTubePlaylist = async (playlistData: { title: string; songs: Song[] }) => {
    if (!playlistData || !playlistData.songs || playlistData.songs.length === 0) return;
    const trimmed = (playlistData.title || 'Imported YT Playlist').trim();
    // Deduplicate imported songs by videoId and normalized title+artist
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const uniqueSongs: Song[] = [];
    for (const s of playlistData.songs) {
      if (!s) continue;
      const vid = (s.videoId || '').trim();
      const artistStr = typeof s.artist === 'string' ? s.artist : (s.artist?.name || '');
      const key = `${(s.name || '').trim().toLowerCase()}::${artistStr.trim().toLowerCase()}`;
      if ((vid && seenIds.has(vid)) || (s.name && seenKeys.has(key))) continue;
      if (vid) seenIds.add(vid);
      if (s.name) seenKeys.add(key);
      uniqueSongs.push(s);
    }
    const newPlaylist = {
      id: `ytpl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      songs: uniqueSongs
    };
    const updatedPlaylists = [newPlaylist, ...(userData.playlists || [])];
    const updated: UserData = { ...userData, playlists: updatedPlaylists };
    persistUserData(updated, user);
  };

  const renamePlaylist = async (id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const updatedPlaylists = (userData.playlists || []).map(p =>
      p.id === id ? { ...p, name: trimmed } : p
    );
    const updated: UserData = { ...userData, playlists: updatedPlaylists };
    persistUserData(updated, user);
  };

  const deletePlaylist = async (id: string) => {
    const updatedPlaylists = (userData.playlists || []).filter(p => p.id !== id);
    const updated: UserData = { ...userData, playlists: updatedPlaylists };
    persistUserData(updated, user);
  };

  const addSongToPlaylist = async (playlistId: string, song: Song) => {
    const updatedPlaylists = (userData.playlists || []).map(p => {
      if (p.id === playlistId) {
        const exists = p.songs.some(s => s.videoId === song.videoId);
        return {
          ...p,
          songs: exists ? p.songs : [song, ...p.songs]
        };
      }
      return p;
    });
    const updated: UserData = { ...userData, playlists: updatedPlaylists };
    persistUserData(updated, user);
  };

  const removeSongFromPlaylist = async (playlistId: string, videoId: string) => {
    const updatedPlaylists = (userData.playlists || []).map(p => {
      if (p.id === playlistId) {
        return {
          ...p,
          songs: p.songs.filter(s => s.videoId !== videoId)
        };
      }
      return p;
    });
    const updated: UserData = { ...userData, playlists: updatedPlaylists };
    persistUserData(updated, user);
  };

  const addSearchHistory = async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    const current = userData.searchHistory || [];
    const updated = [trimmed, ...current.filter(i => i.toLowerCase() !== trimmed.toLowerCase())].slice(0, 20);
    const updatedData: UserData = { ...userData, searchHistory: updated };
    persistUserData(updatedData, user);
  };

  const removeSearchHistory = async (term: string) => {
    const current = userData.searchHistory || [];
    const updated = current.filter(i => i !== term);
    const updatedData: UserData = { ...userData, searchHistory: updated };
    persistUserData(updatedData, user);
  };

  const clearSearchHistory = async () => {
    const updatedData: UserData = { ...userData, searchHistory: [], recentSearchSongs: [] };
    persistUserData(updatedData, user);
  };

  const addRecentSearchSong = async (song: Song) => {
    const vid = getSongId(song);
    if (!vid) return;
    const current = userData.recentSearchSongs || [];
    const next = [song, ...current.filter((s) => getSongId(s) !== vid)].slice(0, 25);
    const updatedData: UserData = { ...userData, recentSearchSongs: next };
    persistUserData(updatedData, user);
  };

  const removeRecentSearchSong = async (videoId: string) => {
    const vid = String(videoId || '').trim();
    if (!vid) return;
    const current = userData.recentSearchSongs || [];
    const next = current.filter((s) => getSongId(s) !== vid);
    const updatedData: UserData = { ...userData, recentSearchSongs: next };
    persistUserData(updatedData, user);
  };

  const activateAccountPremium = async (utr: string) => {
    if (!user || user.isGuest) {
      throw new Error('Please sign in with Google to link your 2-month Premium subscription.');
    }

    // Automated serverless verification via ytify Automated Verification API
    const res = await fetch(apiUrl('/api/verify-utr'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        utr,
        uid: user.uid,
        userEmail: user.email || '',
        userName: user.name || 'User'
      })
    });

    const verifyData = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(verifyData.error || 'Automated UTR check failed. Please verify the 12-digit reference number.');
    }

    const twoMonthsMs = 60 * 24 * 60 * 60 * 1000;
    const expiresAt = verifyData.expiresAt || (Date.now() + twoMonthsMs);
    const updated: UserData = {
      ...userData,
      premiumExpiresAt: expiresAt,
      premiumUtr: utr
    };
    persistUserData(updated, user);

    try {
      const subRef = doc(db, 'premium_subscriptions', utr);
      await setDoc(subRef, {
        utr,
        userId: user.uid,
        userEmail: user.email || '',
        userName: user.name || 'User',
        amount: 10,
        plan: '2_months',
        upiId: '8902281688@fam',
        verifiedBy: 'automated_api',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(expiresAt).toISOString(),
        status: 'active'
      }, { merge: true });
    } catch (e) {
      console.warn('Subscription ledger error:', e);
    }
  };

  const checkAndRefreshPremium = async (action: string = 'check_status'): Promise<boolean> => {
    if (!user || user.isGuest) return false;
    try {
      const emailParam = encodeURIComponent(user.email || '');
      const res = await fetch(apiUrl(`/api/check-payment-status?action=${action}&uid=${user.uid}&email=${emailParam}`));
      if (res.ok) {
        const data = await res.json();
        if (data.verified || data.isPremium) {
          const expiresAt = data.expiresAt || (Date.now() + 60 * 24 * 60 * 60 * 1000);
          const updated: UserData = {
            ...userData,
            premiumExpiresAt: expiresAt,
            premiumUtr: data.utr || 'FAMPAY_VERIFIED'
          };
          persistUserData(updated, user);
          return true;
        }
      }
    } catch (e) {
      console.warn('Check payment status error:', e);
    }
    return false;
  };

  // Auto-upgrade any existing active premium member to Lifetime Premium (year 2099)
  const LIFETIME_EXPIRY_MS = 4102444800000;
  useEffect(() => {
    if (!user || user.isGuest) return;
    const exp = Number(userData?.premiumExpiresAt || 0);
    if (exp > Date.now() && exp < LIFETIME_EXPIRY_MS) {
      const upgraded: UserData = { ...userData, premiumExpiresAt: LIFETIME_EXPIRY_MS };
      persistUserData(upgraded, user);
    }
  }, [user?.uid, userData?.premiumExpiresAt]);

  const redeemPromoCode = async (code: string): Promise<boolean> => {
    if (!user || user.isGuest) {
      throw new Error('Please sign in with Google first to redeem code.');
    }
    const clean = code.trim().toUpperCase();
    if (clean !== 'SOUTRIK_TRIAL_2MONS') {
      return false;
    }
    const expiresAt = LIFETIME_EXPIRY_MS;
    const updated: UserData = {
      ...userData,
      premiumExpiresAt: expiresAt,
      premiumUtr: 'LIFETIME_PROMO_SOUTRIK_TRIAL_2MONS'
    };
    persistUserData(updated, user);

    try {
      const subRef = doc(db, 'premium_subscriptions', `promo_${user.uid}`);
      await setDoc(subRef, {
        promoCode: 'SOUTRIK_TRIAL_2MONS',
        userId: user.uid,
        userEmail: user.email || '',
        userName: user.name || 'User',
        amount: 0,
        plan: 'lifetime',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(expiresAt).toISOString(),
        status: 'active'
      }, { merge: true });
    } catch (e) {
      console.warn('Promo subscription write notice:', e);
    }
    return true;
  };

  return (
    <AuthContext.Provider value={{
      user,
      userData,
      loading,
      signInWithGoogle,
      loginWithEmailUser,
      continueAsGuest,
      signOut,
      toggleLike,
      addToHistory,
      isLiked,
      savePreferences,
      createPlaylist,
      importYouTubePlaylist,
      renamePlaylist,
      deletePlaylist,
      addSongToPlaylist,
      removeSongFromPlaylist,
      addSearchHistory,
      removeSearchHistory,
      clearSearchHistory,
      addRecentSearchSong,
      removeRecentSearchSong,
      activateAccountPremium,
      checkAndRefreshPremium,
      redeemPromoCode
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
