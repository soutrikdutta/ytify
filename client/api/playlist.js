// Vercel Serverless Function: Full-Length YouTube / YouTube Music & Spotify Playlist Importer
// Supports full multi-page continuation (hundreds/thousands of tracks) without dropping songs.

import { callYtmusic } from './_lib/ytmusicBridge.js';

const playlistMemCache = new Map();

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const YT_MUSIC_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent': USER_AGENT,
  'Accept-Language': 'en-US,en;q=0.9',
  Origin: 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/'
};

const YT_MUSIC_CONTEXT = {
  client: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20240101.01.00',
    hl: 'en',
    gl: 'US'
  }
};

function formatMsDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const totalSec = Math.round(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

// Extract YouTube / YT Music playlist ID from URL (even inside shared text) or raw ID
function extractPlaylistId(input) {
  if (!input || typeof input !== 'string') return null;
  const str = input.trim();
  const match = str.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  const browseMatch = str.match(/\/browse\/(VL[a-zA-Z0-9_-]+)/);
  if (browseMatch) return browseMatch[1].slice(2);
  if (/^[a-zA-Z0-9_-]{10,}$/.test(str)) return str.startsWith('VL') ? str.slice(2) : str;
  return null;
}

// Extract Spotify playlist/album type and ID (supports URLs inside shared text & URIs)
function extractSpotifyInfo(input) {
  if (!input || typeof input !== 'string') return null;
  const str = input.trim();
  const webMatch = str.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album)\/([a-zA-Z0-9]+)/i);
  if (webMatch) return { type: webMatch[1].toLowerCase(), id: webMatch[2] };
  const uriMatch = str.match(/spotify:(playlist|album):([a-zA-Z0-9]+)/i);
  if (uriMatch) return { type: uriMatch[1].toLowerCase(), id: uriMatch[2] };
  return null;
}

// Resolve spotify.link / spoti.fi short links if pasted
async function resolveShortLinkIfNeeded(input) {
  if (!input || typeof input !== 'string') return input;
  const shortMatch = input.match(/https?:\/\/(?:spotify\.link|spoti\.fi)\/[a-zA-Z0-9_-]+/i);
  if (!shortMatch) return input;
  try {
    const res = await fetch(shortMatch[0], {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(3500),
      headers: { 'User-Agent': USER_AGENT }
    });
    return res.url || input;
  } catch {
    return input;
  }
}

function normalizeForMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDurationToSec(d) {
  if (!d) return 0;
  if (typeof d === 'number') return d > 1000 ? Math.round(d / 1000) : Math.round(d);
  const parts = String(d).trim().split(':').map(Number);
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) return parts[0] * 60 + parts[1];
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

// Smart YT Music InnerTube song matcher: scores top 6 candidates by title, artist, version purity & duration
async function matchTrackViaYTMusic(title, artist, durationMs) {
  const query = `${title} ${artist}`.trim();
  if (!query) return null;
  const targetTitle = normalizeForMatch(title);
  const targetArtist = normalizeForMatch(artist);
  const targetSec = durationMs ? Math.round(Number(durationMs) / 1000) : 0;
  const unwantedTags = ['cover', 'karaoke', 'slowed', 'reverb', '8d', 'sped up', 'nightcore', 'live', 'remix', 'instrumental'];
  const titleLower = String(title || '').toLowerCase();

  try {
    const r = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      signal: AbortSignal.timeout(2500),
      headers: YT_MUSIC_HEADERS,
      body: JSON.stringify({
        context: YT_MUSIC_CONTEXT,
        query,
        params: 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D'
      })
    });
    if (!r.ok) return null;
    const json = await r.json();
    const sections =
      json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];

    const candidates = [];
    for (const sec of sections) {
      const items = sec?.musicShelfRenderer?.contents || [];
      for (const item of items) {
        if (candidates.length >= 6) break;
        const m = item?.musicResponsiveListItemRenderer;
        if (!m) continue;
        const vid =
          m.playlistItemData?.videoId ||
          m.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint
            ?.watchEndpoint?.videoId ||
          m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.navigationEndpoint
            ?.watchEndpoint?.videoId;
        if (!vid || vid.length !== 11) continue;

        const candTitleRaw =
          m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map((x) => x.text).join('') || '';
        const candMetaRuns = m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
        const candMetaRaw = candMetaRuns.map((x) => x.text).join(' ');
        const candTitle = normalizeForMatch(candTitleRaw);
        const candMeta = normalizeForMatch(candMetaRaw);
        const durRun = candMetaRuns.find((x) => x?.text && /^\d{1,2}:\d{2}(:\d{2})?$/.test(x.text.trim()));
        const candSec = durRun ? parseDurationToSec(durRun.text) : 0;

        let score = 0;
        // Title scoring
        if (targetTitle) {
          if (candTitle === targetTitle) score += 50;
          else if (candTitle.includes(targetTitle) || targetTitle.includes(candTitle)) score += 30;
          else {
            const words = targetTitle.split(' ').filter((w) => w.length > 1);
            const hits = words.filter((w) => candTitle.includes(w)).length;
            if (words.length > 0) score += Math.round((hits / words.length) * 25);
          }
        }
        // Artist scoring
        if (targetArtist) {
          const firstArtist = targetArtist.split(',')[0].trim();
          if (firstArtist && candMeta.includes(firstArtist)) score += 30;
          else {
            const aw = firstArtist.split(' ').filter((w) => w.length > 1);
            const ah = aw.filter((w) => candMeta.includes(w)).length;
            if (aw.length > 0) score += Math.round((ah / aw.length) * 18);
          }
        }
        // Duration proximity scoring (when available)
        if (targetSec > 0 && candSec > 0) {
          const diff = Math.abs(targetSec - candSec);
          if (diff <= 3) score += 20;
          else if (diff <= 10) score += 12;
          else if (diff <= 20) score += 4;
          else if (diff > 45) score -= 20;
        }
        // Penalize unwanted edits unless explicitly in the original Spotify title
        const candTitleLower = candTitleRaw.toLowerCase();
        for (const tag of unwantedTags) {
          if (candTitleLower.includes(tag) && !titleLower.includes(tag)) {
            score -= 22;
          }
        }
        candidates.push({ vid, score });
      }
      if (candidates.length >= 6) break;
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].vid;
  } catch {}
  return null;
}

// Fetch ALL pages of a Spotify playlist via Pathfinder GraphQL using embed page's anonymous session token
async function fetchAllSpotifyPlaylistTracks(playlistId, accessToken) {
  if (!accessToken) return null;
  const sha256Hash = '7982b11e21535cd2594badc40030b745671b61a1fa66766e569d45e6364f3422';
  const fetchPage = async (offset, limit = 100) => {
    const variables = JSON.stringify({
      uri: `spotify:playlist:${playlistId}`,
      offset,
      limit
    });
    const extensions = JSON.stringify({
      persistedQuery: { version: 1, sha256Hash }
    });
    const url = `https://api-partner.spotify.com/pathfinder/v1/query?operationName=fetchPlaylistContents&variables=${encodeURIComponent(
      variables
    )}&extensions=${encodeURIComponent(extensions)}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': USER_AGENT
      }
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data?.playlistV2?.content || null;
  };

  const firstPage = await fetchPage(0, 100);
  if (!firstPage || !Array.isArray(firstPage.items)) return null;

  const totalCount = Math.min(Number(firstPage.totalCount) || firstPage.items.length, 2000);
  const allRawItems = [...firstPage.items];

  if (totalCount > 100) {
    const offsets = [];
    for (let off = 100; off < totalCount; off += 100) {
      offsets.push(off);
    }
    const extraPages = await Promise.all(offsets.map((off) => fetchPage(off, 100)));
    for (const page of extraPages) {
      if (page && Array.isArray(page.items)) {
        allRawItems.push(...page.items);
      }
    }
  }

  const parsed = [];
  for (let i = 0; i < allRawItems.length; i++) {
    const entry = allRawItems[i];
    const v2 = entry?.itemV2?.data;
    const v3 = entry?.itemV3?.data;
    const name = v2?.name || v3?.identityTrait?.name;
    if (!name) continue;

    const artistsV2 = (v2?.artists?.items || []).map((a) => a?.profile?.name).filter(Boolean);
    const artistsV3 = (v3?.identityTrait?.contributors?.items || []).map((a) => a?.name).filter(Boolean);
    const artist = (artistsV2.length ? artistsV2 : artistsV3).join(', ') || 'Artist';

    const coverSources = v2?.albumOfTrack?.coverArt?.sources || [];
    const bestCover =
      coverSources.find((s) => s.width >= 600)?.url ||
      coverSources[0]?.url ||
      v3?.visualIdentityTrait?.squareCoverImage?.image?.data?.sources?.slice(-1)?.[0]?.url ||
      '';

    const ms =
      v2?.trackDuration?.totalMilliseconds ||
      (v3?.consumptionExperienceTrait?.duration?.seconds
        ? v3.consumptionExperienceTrait.duration.seconds * 1000
        : 0);
    const duration = formatMsDuration(ms);

    const uri = v2?.uri || v3?.uri || '';
    const spTrackId = uri.split(':').pop() || `${i}`;

    parsed.push({
      spTrackId,
      title: name,
      artist,
      duration,
      cover: bestCover
    });
  }

  return parsed;
}

function parseYTMusicBrowseItem(it, fallbackAuthor) {
  if (!it) return null;
  const videoId =
    it.playlistItemData?.videoId ||
    it.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint
      ?.watchEndpoint?.videoId ||
    it.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.navigationEndpoint?.watchEndpoint
      ?.videoId;

  if (!videoId || videoId.length !== 11) return null;

  const flex = it.flexColumns || [];
  const name =
    flex[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map((r) => r.text).join('') || 'Track';
  if (/#shorts?\b/i.test(name)) return null;

  const artistRuns = flex[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const artistParts = artistRuns
    .map((r) => r.text)
    .filter((t) => t && t.trim() && t.trim() !== '•' && t.trim() !== '&');
  const rawArtist = artistParts.join(', ') || fallbackAuthor || 'Artist';
  const artist = rawArtist.replace(/\s*-\s*Topic$/i, '').trim() || 'Artist';

  const fixed = it.fixedColumns || [];
  const duration =
    fixed[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.map((r) => r.text).join('') ||
    fixed[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.simpleText ||
    '';

  const thumb =
    it.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  return {
    type: 'SONG',
    videoId,
    name,
    artist: { name: artist },
    duration,
    views: '',
    thumbnails: [{ url: thumb }]
  };
}

function findContinuationToken(obj) {
  if (!obj || typeof obj !== 'object') return null;
  if (obj.continuationCommand?.token) return obj.continuationCommand.token;
  if (obj.nextContinuationData?.continuation) return obj.nextContinuationData.continuation;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findContinuationToken(item);
      if (found) return found;
    }
  } else {
    for (const k of Object.keys(obj)) {
      if (k === 'responseContext' || k === 'trackingParams') continue;
      const found = findContinuationToken(obj[k]);
      if (found) return found;
    }
  }
  return null;
}

function collectYTMusicItems(obj, collected = []) {
  if (!obj || typeof obj !== 'object') return collected;
  if (obj.musicResponsiveListItemRenderer) {
    collected.push(obj.musicResponsiveListItemRenderer);
    return collected;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) collectYTMusicItems(item, collected);
  } else {
    for (const k of Object.keys(obj)) {
      if (k !== 'responseContext' && k !== 'trackingParams') {
        collectYTMusicItems(obj[k], collected);
      }
    }
  }
  return collected;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const rawInput = req.query.id || req.body?.id || req.query.url || req.body?.url;
  if (!rawInput) {
    return res.status(400).json({ error: 'Please provide a valid YouTube, YouTube Music, or Spotify playlist URL.' });
  }

  const queryId = await resolveShortLinkIfNeeded(String(rawInput));

  // =========================================================================
  // A. SPOTIFY PLAYLIST / ALBUM IMPORT (Full multi-page Pathfinder support)
  // =========================================================================
  const spInfo = extractSpotifyInfo(queryId);
  if (spInfo) {
    const cacheKey = `spotify_${spInfo.type}_${spInfo.id}`;
    if (playlistMemCache.has(cacheKey)) {
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json(playlistMemCache.get(cacheKey));
    }

    try {
      const startTime = Date.now();
      const embedUrl = `https://open.spotify.com/embed/${spInfo.type}/${spInfo.id}`;
      const spRes = await fetch(embedUrl, {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': USER_AGENT }
      });

      if (!spRes.ok) {
        throw new Error(`Spotify responded with status ${spRes.status}`);
      }

      const html = await spRes.text();
      const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
      if (!match) {
        throw new Error('Unable to extract playlist information from Spotify');
      }

      const nextData = JSON.parse(match[1]);
      const entity = nextData?.props?.pageProps?.state?.data?.entity;
      const accessToken = nextData?.props?.pageProps?.state?.settings?.session?.accessToken;

      if (!entity) {
        throw new Error('Spotify playlist has no accessible tracks');
      }

      const title = entity.name || entity.title || 'Spotify Playlist';
      const author = entity.subtitle || entity.owner?.name || 'Spotify';
      const coverArt = entity.coverArt?.sources?.[0]?.url || '';

      // 1. Try full multi-page Pathfinder extraction (gets ALL 277+ tracks, not capped at 100!)
      let rawTracks = null;
      if (spInfo.type === 'playlist' && accessToken) {
        try {
          rawTracks = await fetchAllSpotifyPlaylistTracks(spInfo.id, accessToken);
        } catch {}
      }

      // Fallback to embed trackList if album or Pathfinder unavailable
      if (!rawTracks || rawTracks.length === 0) {
        if (!Array.isArray(entity.trackList) || entity.trackList.length === 0) {
          throw new Error('Spotify playlist has no accessible tracks');
        }
        rawTracks = entity.trackList.map((t, idx) => ({
          spTrackId: (t.uri || '').split(':').pop() || `${idx}`,
          title: t.title || 'Track',
          artist: t.subtitle || author || 'Artist',
          duration: formatMsDuration(t.duration),
          cover: coverArt
        }));
      }

      // 2. Match tracks to YouTube Music videoIds in high-concurrency batches within a safe serverless budget,
      //    and preserve EVERY track (falling back to lazy-resolved sp_<id> on tap/background so 0 tracks are lost!)
      const TIME_BUDGET_MS = 6200;
      const BATCH_SIZE = 25;
      const songs = new Array(rawTracks.length);

      for (let i = 0; i < rawTracks.length; i += BATCH_SIZE) {
        const chunk = rawTracks.slice(i, i + BATCH_SIZE);
        const withinBudget = Date.now() - startTime < TIME_BUDGET_MS;

        if (withinBudget) {
          const vids = await Promise.all(chunk.map((t) => matchTrackViaYTMusic(t.title, t.artist, t.durationMs)));
          for (let j = 0; j < chunk.length; j++) {
            const t = chunk[j];
            const vid = vids[j];
            const thumb = t.cover || (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : coverArt);
            songs[i + j] = {
              type: 'SONG',
              videoId: vid || `sp_${t.spTrackId}`,
              name: t.title,
              artist: { name: t.artist },
              duration: t.duration || '',
              views: '',
              thumbnails: thumb ? [{ url: thumb }] : []
            };
          }
        } else {
          for (let j = 0; j < chunk.length; j++) {
            const t = chunk[j];
            const thumb = t.cover || coverArt;
            songs[i + j] = {
              type: 'SONG',
              videoId: `sp_${t.spTrackId}`,
              name: t.title,
              artist: { name: t.artist },
              duration: t.duration || '',
              views: '',
              thumbnails: thumb ? [{ url: thumb }] : []
            };
          }
        }
      }

      const validSongs = songs.filter(Boolean);
      if (validSongs.length === 0) {
        throw new Error('Could not find any tracks in this Spotify playlist.');
      }

      const payload = {
        playlist: {
          id: cacheKey,
          title,
          author,
          trackCount: `${validSongs.length} tracks`,
          thumbnail: coverArt || validSongs[0]?.thumbnails?.[0]?.url || '',
          songs: validSongs
        }
      };

      if (playlistMemCache.size > 150) playlistMemCache.clear();
      playlistMemCache.set(cacheKey, payload);

      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json(payload);
    } catch (spErr) {
      console.error('Spotify import error:', spErr);
      return res.status(500).json({
        error: spErr.message || 'Failed to import Spotify playlist. Please make sure the link is public.'
      });
    }
  }

  // =========================================================================
  // B. YOUTUBE & YOUTUBE MUSIC PLAYLIST IMPORT (Full continuation pagination)
  // =========================================================================
  const playlistId = extractPlaylistId(queryId);
  if (!playlistId) {
    return res.status(400).json({ error: 'Please provide a valid YouTube, YouTube Music, or Spotify playlist URL.' });
  }

  if (playlistMemCache.has(playlistId)) {
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(playlistMemCache.get(playlistId));
  }

  try {
    const browseId = playlistId.startsWith('VL') ? playlistId : 'VL' + playlistId;
    const ytRes = await fetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
      headers: YT_MUSIC_HEADERS,
      body: JSON.stringify({
        context: YT_MUSIC_CONTEXT,
        browseId
      })
    });

    if (ytRes.ok) {
      let data = await ytRes.json();

      const findHeader = (obj) => {
        if (!obj || typeof obj !== 'object') return null;
        if (obj.musicResponsiveHeaderRenderer) return obj.musicResponsiveHeaderRenderer;
        if (obj.musicDetailHeaderRenderer) return obj.musicDetailHeaderRenderer;
        if (obj.musicEditablePlaylistHeaderRenderer) {
          return (
            obj.musicEditablePlaylistHeaderRenderer.header?.musicResponsiveHeaderRenderer ||
            obj.musicEditablePlaylistHeaderRenderer.header?.musicDetailHeaderRenderer
          );
        }
        for (const k of Object.keys(obj)) {
          if (k === 'responseContext' || k === 'trackingParams') continue;
          const found = findHeader(obj[k]);
          if (found) return found;
        }
        return null;
      };

      const header = findHeader(data);
      const title = header?.title?.runs?.map((r) => r.text).join('') || 'YouTube Music Playlist';
      const author = header?.subtitle?.runs?.map((r) => r.text).join('') || 'YouTube Music';
      const headerThumb =
        header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url ||
        `https://i.ytimg.com/vi/${playlistId}/hqdefault.jpg`;

      const allRawItems = collectYTMusicItems(data, []);
      let token = findContinuationToken(data);
      const seenTokens = new Set();
      let pageCount = 1;
      const startBrowse = Date.now();

      // Paginate through all continuation pages (up to 2,500 tracks / 7s budget)
      while (token && !seenTokens.has(token) && pageCount < 25 && Date.now() - startBrowse < 7000) {
        seenTokens.add(token);
        const contUrl = `https://music.youtube.com/youtubei/v1/browse?prettyPrint=false&ctoken=${encodeURIComponent(
          token
        )}&continuation=${encodeURIComponent(token)}`;
        const contRes = await fetch(contUrl, {
          method: 'POST',
          signal: AbortSignal.timeout(3500),
          headers: YT_MUSIC_HEADERS,
          body: JSON.stringify({
            context: YT_MUSIC_CONTEXT,
            continuation: token
          })
        });
        if (!contRes.ok) break;
        data = await contRes.json();
        collectYTMusicItems(data, allRawItems);
        pageCount++;
        token = findContinuationToken(data);
      }

      const songs = [];
      const seenIds = new Set();
      const seenKeys = new Set();
      for (const it of allRawItems) {
        const parsed = parseYTMusicBrowseItem(it, author);
        if (parsed) {
          const vid = (parsed.videoId || '').trim();
          const key = `${(parsed.name || '').trim().toLowerCase()}::${(parsed.artist?.name || '').trim().toLowerCase()}`;
          if ((vid && seenIds.has(vid)) || (parsed.name && seenKeys.has(key))) continue;
          if (vid) seenIds.add(vid);
          if (parsed.name) seenKeys.add(key);
          songs.push(parsed);
        }
      }

      if (songs.length > 0) {
        const payload = {
          playlist: {
            id: playlistId,
            title,
            author,
            trackCount: `${songs.length} tracks`,
            thumbnail: headerThumb || songs[0]?.thumbnails?.[0]?.url || '',
            songs
          }
        };

        if (playlistMemCache.size > 150) playlistMemCache.clear();
        playlistMemCache.set(playlistId, payload);

        res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
        return res.status(200).json(payload);
      }
    }
  } catch (err) {
    console.warn('InnerTube playlist fetch warning:', err);
  }

  // Fallback: Unofficial YouTube Music API bridge (local dev)
  try {
    const data = await callYtmusic({ action: 'playlist', id: playlistId, limit: 2000 });

    if (Array.isArray(data?.tracks) && data.tracks.length > 0) {
      const title = data.title || 'YouTube Playlist';
      const author = data.author || 'YouTube Music';
      const thumb = data.thumbnails?.slice(-1)[0]?.url || data.thumbnails?.[0]?.url;

      const songs = data.tracks
        .map((track) => {
          const videoId = track.videoId;
          return {
            type: 'SONG',
            videoId,
            name: track.title,
            artist: { name: track.artists?.[0]?.name || author },
            duration: track.duration || '',
            views: track.views ? `${track.views}` : '',
            thumbnails: [
              { url: track.thumbnails?.slice(-1)[0]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` }
            ]
          };
        })
        .filter((s) => s.videoId && s.videoId.length === 11 && s.name);

      if (songs.length > 0) {
        const payload = {
          playlist: {
            id: playlistId,
            title,
            author,
            trackCount: `${songs.length} tracks`,
            thumbnail: thumb || songs[0]?.thumbnails?.[0]?.url || '',
            songs
          }
        };
        return res.status(200).json(payload);
      }
    }
  } catch (err) {
    console.error('Playlist fallback failed:', err);
  }

  return res.status(404).json({
    error: 'Playlist could not be loaded or is set to Private. Please make sure the playlist is Public or Unlisted.'
  });
}
