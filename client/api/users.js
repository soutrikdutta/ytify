// Unified Users API: Handles user visit logging (POST) and directory fetching (GET)
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || "AIzaSyCnjYRViNVoiSOzl682ISJXb8G2hBddkvc";
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "ytify-c18ed";

// Resilient memory cache to preserve users & slash Firestore reads (10 min TTL)
let memoryUserCache = [];
let memoryUserCacheAt = 0;
const USERS_CACHE_TTL_MS = 10 * 60 * 1000;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // --- POST: LOG USER VISIT ---
  if (req.method === 'POST') {
    const { uid, name, email, photoURL } = req.body || {};

    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email is required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = (name || 'User').trim();
    const userUid = uid || 'usr_' + Buffer.from(cleanEmail).toString('base64').replace(/=/g, '');
    const nowStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    try {
      // 1. Record user in Firestore `registered_users` collection
      const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/registered_users/${userUid}?key=${FIREBASE_API_KEY}`;
      
      let firstSeen = nowStr;
      try {
        const checkRes = await fetch(firestoreUrl);
        if (checkRes.ok) {
          const existingData = await checkRes.json();
          firstSeen = existingData.fields?.firstSeen?.stringValue || nowStr;
        }
      } catch {}

      const payload = {
        fields: {
          uid: { stringValue: userUid },
          name: { stringValue: cleanName },
          email: { stringValue: cleanEmail },
          photoURL: { stringValue: photoURL || '' },
          firstSeen: { stringValue: firstSeen },
          lastSeen: { stringValue: nowStr },
          lastSeenTimestamp: { integerValue: String(Date.now()) }
        }
      };

      await fetch(firestoreUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const loggedUser = {
        uid: userUid,
        name: cleanName,
        email: cleanEmail,
        firstSeen,
        lastSeen: nowStr,
        timestamp: Date.now()
      };
      const exIdx = memoryUserCache.findIndex(u => u.email === cleanEmail);
      if (exIdx >= 0) {
        memoryUserCache[exIdx] = { ...memoryUserCache[exIdx], ...loggedUser };
      } else {
        memoryUserCache.unshift(loggedUser);
      }

      return res.status(200).json({
        success: true,
        user: loggedUser
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // --- GET: RETRIEVE ALL REGISTERED & ACTIVE USERS (Cached for 10 min) ---
  if (memoryUserCache.length > 0 && Date.now() - memoryUserCacheAt < USERS_CACHE_TTL_MS) {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({
      success: true,
      count: memoryUserCache.length,
      users: memoryUserCache,
      cached: true
    });
  }

  try {
    const userMap = new Map();

    // 1. Fetch from pending_payments
    try {
      const pRes = await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/pending_payments?pageSize=100&key=${FIREBASE_API_KEY}`);
      if (pRes.ok) {
        const pData = await pRes.json();
        for (const doc of pData.documents || []) {
          const f = doc.fields || {};
          const email = f.email?.stringValue?.trim()?.toLowerCase();
          const name = f.name?.stringValue?.trim();
          const uid = f.uid?.stringValue;
          const createdAtNum = f.createdAt?.integerValue ? Number(f.createdAt.integerValue) : null;
          const dateStr = createdAtNum ? new Date(createdAtNum).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : doc.createTime;

          if (email && email.includes('@')) {
            if (!userMap.has(email)) {
              userMap.set(email, {
                uid: uid || doc.name.split('/').pop(),
                name: name || 'User',
                email: email,
                firstSeen: dateStr,
                lastSeen: dateStr,
                timestamp: createdAtNum || new Date(doc.createTime).getTime()
              });
            } else {
              const existing = userMap.get(email);
              if (createdAtNum && (!existing.timestamp || createdAtNum < existing.timestamp)) {
                existing.firstSeen = dateStr;
                existing.timestamp = createdAtNum;
              }
              if (name && existing.name === 'User') existing.name = name;
            }
          }
        }
      }
    } catch (e) {
      console.warn('pending_payments fetch notice:', e);
    }

    // 2. Fetch from premium_subscriptions
    try {
      const sRes = await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/premium_subscriptions?pageSize=100&key=${FIREBASE_API_KEY}`);
      if (sRes.ok) {
        const sData = await sRes.json();
        for (const doc of sData.documents || []) {
          const f = doc.fields || {};
          const email = f.userEmail?.stringValue?.trim()?.toLowerCase();
          const name = f.userName?.stringValue?.trim();
          const uid = f.userId?.stringValue;
          const dateStr = f.createdAt?.stringValue ? new Date(f.createdAt.stringValue).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : doc.createTime;

          if (email && email.includes('@')) {
            if (!userMap.has(email)) {
              userMap.set(email, {
                uid: uid || doc.name.split('/').pop(),
                name: name || 'User',
                email: email,
                firstSeen: dateStr,
                lastSeen: dateStr,
                timestamp: new Date(doc.createTime).getTime()
              });
            } else {
              const existing = userMap.get(email);
              if (name && (existing.name === 'User' || existing.name === 'FamPay User')) {
                existing.name = name;
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn('premium_subscriptions fetch notice:', e);
    }

    // 3. Fetch from registered_users collection
    try {
      const dRes = await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/registered_users?pageSize=100&key=${FIREBASE_API_KEY}`);
      if (dRes.ok) {
        const dData = await dRes.json();
        for (const doc of dData.documents || []) {
          const f = doc.fields || {};
          const email = f.email?.stringValue?.trim()?.toLowerCase();
          const name = f.name?.stringValue?.trim();
          const uid = f.uid?.stringValue;
          const firstSeen = f.firstSeen?.stringValue || new Date(doc.createTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
          const lastSeen = f.lastSeen?.stringValue || new Date(doc.updateTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

          if (email && email.includes('@')) {
            if (!userMap.has(email)) {
              userMap.set(email, {
                uid: uid || doc.name.split('/').pop(),
                name: name || 'User',
                email: email,
                firstSeen: firstSeen,
                lastSeen: lastSeen,
                timestamp: new Date(doc.createTime).getTime()
              });
            } else {
              const existing = userMap.get(email);
              if (name && existing.name === 'User') existing.name = name;
              existing.lastSeen = lastSeen;
            }
          }
        }
      }
    } catch (e) {
      console.warn('registered_users fetch notice:', e);
    }

    let users = Array.from(userMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    if (users.length > 0) {
      memoryUserCache = users;
      memoryUserCacheAt = Date.now();
    } else if (memoryUserCache.length > 0) {
      users = memoryUserCache;
    }

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({
      success: true,
      count: users.length,
      users
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
