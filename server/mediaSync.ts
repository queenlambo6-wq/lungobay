import dns from 'node:dns';
import { db, DbTrackRow, saveMediaBlob } from './db';

dns.setDefaultResultOrder('ipv4first');

export interface MediaLookupResult {
  source: 'deezer' | 'itunes';
  previewUrl: string | null;
  coverUrl: string | null;
  matchedTitle?: string;
  matchedArtist?: string;
}

async function fetchJsonWithTimeout<T>(url: string, ms = 12000): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'LungobayCameroon/1.0' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBinaryWithTimeout(
  url: string,
  ms = 40000
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: { 'User-Agent': 'LungobayCameroon/1.0' },
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1024) continue;
      return {
        buffer: buf,
        mimeType: res.headers.get('content-type') || 'application/octet-stream',
      };
    } catch {
      // retry once cleanly
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function cleanText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreMatch(
  targetTitle: string,
  targetArtist: string,
  candTitle: string,
  candArtist: string
): number {
  const tt = cleanText(targetTitle);
  const ta = cleanText(targetArtist);
  const ct = cleanText(candTitle);
  const ca = cleanText(candArtist);

  let score = 0;
  const artistTokens = ta.split(' ').filter((w) => w.length >= 2);
  const titleTokens = tt.split(' ').filter((w) => w.length >= 2);

  if (ca.includes(ta) || ta.includes(ca)) score += 50;
  else {
    const matchedA = artistTokens.filter((w) => ca.includes(w)).length;
    if (artistTokens.length > 0) score += Math.round((matchedA / artistTokens.length) * 40);
  }

  if (ct === tt) score += 50;
  else if (ct.includes(tt) || tt.includes(ct)) score += 38;
  else {
    const matchedT = titleTokens.filter((w) => ct.includes(w)).length;
    if (titleTokens.length > 0) score += Math.round((matchedT / titleTokens.length) * 32);
  }

  return score;
}

async function lookupOnItunes(query: string, title: string, artist: string): Promise<MediaLookupResult | null> {
  const data = await fetchJsonWithTimeout<{
    results?: Array<{
      trackName?: string;
      artistName?: string;
      previewUrl?: string;
      artworkUrl100?: string;
    }>;
  }>(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=8`);

  const results = data?.results || [];
  if (results.length === 0) return null;

  let best: (typeof results)[number] | null = null;
  let bestScore = -1;
  for (const r of results) {
    const s =
      scoreMatch(title, artist, r.trackName || '', r.artistName || '') + (r.previewUrl ? 10 : 0);
    if (s > bestScore) {
      bestScore = s;
      best = r;
    }
  }

  if (!best || bestScore < 35) return null;
  const hiResCover = best.artworkUrl100
    ? best.artworkUrl100.replace(/100x100bb\.(jpg|png)$/i, '600x600bb.$1')
    : null;

  return {
    source: 'itunes',
    previewUrl: best.previewUrl || null,
    coverUrl: hiResCover,
    matchedTitle: best.trackName,
    matchedArtist: best.artistName,
  };
}

async function lookupOnDeezer(query: string, title: string, artist: string): Promise<MediaLookupResult | null> {
  const data = await fetchJsonWithTimeout<{
    data?: Array<{
      title?: string;
      preview?: string;
      artist?: { name?: string; picture_big?: string };
      album?: { cover_xl?: string; cover_big?: string; cover_medium?: string };
    }>;
  }>(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=8`);

  const results = data?.data || [];
  if (results.length === 0) return null;

  let best: (typeof results)[number] | null = null;
  let bestScore = -1;
  for (const r of results) {
    const s =
      scoreMatch(title, artist, r.title || '', r.artist?.name || '') + (r.preview ? 10 : 0);
    if (s > bestScore) {
      bestScore = s;
      best = r;
    }
  }

  if (!best || bestScore < 35) return null;
  const cover =
    best.album?.cover_xl || best.album?.cover_big || best.album?.cover_medium || best.artist?.picture_big || null;

  return {
    source: 'deezer',
    previewUrl: best.preview || null,
    coverUrl: cover,
    matchedTitle: best.title,
    matchedArtist: best.artist?.name,
  };
}

export async function lookupRealSongMedia(
  track: Pick<DbTrackRow, 'title' | 'artist' | 'itunes_query'>
): Promise<MediaLookupResult | null> {
  const queries = Array.from(
    new Set(
      [
        track.itunes_query,
        `${track.artist} ${track.title.replace(/\(.*?\)/g, '').trim()}`,
        track.artist,
      ].filter((q): q is string => Boolean(q && q.trim()))
    )
  );

  for (const q of queries) {
    const [itunes, deezer] = await Promise.all([
      lookupOnItunes(q, track.title, track.artist),
      lookupOnDeezer(q, track.title, track.artist),
    ]);

    // Prefer a result that has BOTH real audio + real cover art
    if (itunes?.previewUrl && itunes?.coverUrl) return itunes;
    if (deezer?.previewUrl && deezer?.coverUrl) return deezer;
    if (itunes?.previewUrl || deezer?.previewUrl) {
      return {
        source: itunes?.previewUrl ? 'itunes' : 'deezer',
        previewUrl: itunes?.previewUrl || deezer?.previewUrl || null,
        coverUrl: itunes?.coverUrl || deezer?.coverUrl || null,
        matchedTitle: itunes?.matchedTitle || deezer?.matchedTitle,
        matchedArtist: itunes?.matchedArtist || deezer?.matchedArtist,
      };
    }
    if (itunes?.coverUrl || deezer?.coverUrl) {
      return itunes?.coverUrl ? itunes : deezer;
    }
  }

  return null;
}

export interface SyncTrackReport {
  trackId: string;
  title: string;
  artist: string;
  source: string | null;
  audioStored: boolean;
  coverStored: boolean;
  audioBytes: number;
  coverBytes: number;
}

/**
 * Downloads real official audio previews & high-res cover arts for catalog songs
 * and stores them persistently inside SQLite `media_blobs`, updating `tracks` and `eps`.
 */
export async function syncCatalogRealMediaToDatabase(options?: {
  force?: boolean;
  onlyTrackId?: string;
}): Promise<{
  checked: number;
  audiosStored: number;
  coversStored: number;
  results: SyncTrackReport[];
}> {
  const tracks = options?.onlyTrackId
    ? (db.prepare('SELECT * FROM tracks WHERE id = ?').all(options.onlyTrackId) as unknown as DbTrackRow[])
    : (db
        .prepare("SELECT * FROM tracks WHERE kind = 'song' ORDER BY featured_in_fresh DESC, streams DESC")
        .all() as unknown as DbTrackRow[]);

  const results: SyncTrackReport[] = [];
  let audiosStored = 0;
  let coversStored = 0;

  const processOne = async (tr: DbTrackRow): Promise<SyncTrackReport> => {
    const needsAudio = options?.force || !tr.audio_blob_id;
    const needsCover = options?.force || !tr.cover_blob_id;
    if (!needsAudio && !needsCover) {
      return {
        trackId: tr.id,
        title: tr.title,
        artist: tr.artist,
        source: 'cached-db',
        audioStored: true,
        coverStored: true,
        audioBytes: 0,
        coverBytes: 0,
      };
    }

    const match = await lookupRealSongMedia(tr);
    let nextAudioBlobId = tr.audio_blob_id;
    let nextCoverBlobId = tr.cover_blob_id;
    let audioBytes = 0;
    let coverBytes = 0;

    const audio =
      match?.previewUrl && needsAudio ? await fetchBinaryWithTimeout(match.previewUrl, 45000) : null;
    const img =
      match?.coverUrl && needsCover ? await fetchBinaryWithTimeout(match.coverUrl, 30000) : null;

    if (audio) {
      const isMp3 = audio.mimeType.includes('mpeg') || audio.mimeType.includes('mp3');
      const ext = isMp3 ? '.mp3' : '.m4a';
      const normalizedMime = isMp3 ? 'audio/mpeg' : 'audio/mp4';
      const savedAudio = saveMediaBlob({
        kind: 'audio',
        filename: `${tr.id}${ext}`,
        mimeType: normalizedMime,
        buffer: audio.buffer,
      });
      nextAudioBlobId = savedAudio.id;
      audioBytes = audio.buffer.length;
      audiosStored++;
    }

    if (img) {
      const ext = img.mimeType.includes('png') ? '.png' : '.jpg';
      const savedCover = saveMediaBlob({
        kind: 'cover',
        filename: `${tr.id}-cover${ext}`,
        mimeType: img.mimeType.includes('image/') ? img.mimeType : 'image/jpeg',
        buffer: img.buffer,
      });
      nextCoverBlobId = savedCover.id;
      coverBytes = img.buffer.length;
      coversStored++;
    }

    if (nextAudioBlobId !== tr.audio_blob_id || nextCoverBlobId !== tr.cover_blob_id) {
      const nextAudioUrl = nextAudioBlobId ? `/api/tracks/${tr.id}/stream-audio` : tr.audio_url;
      const nextCoverUrl = nextCoverBlobId ? `/api/media/${nextCoverBlobId}` : tr.cover;

      db.prepare(`
        UPDATE tracks
        SET audio_blob_id = ?,
            audio_url = ?,
            cover_blob_id = ?,
            cover = ?
        WHERE id = ?
      `).run(nextAudioBlobId, nextAudioUrl, nextCoverBlobId, nextCoverUrl, tr.id);

      if (tr.id === 'sawa-romance' && nextCoverUrl) {
        db.prepare("UPDATE eps SET cover = ? WHERE id = 'locko-bridge-ep'").run(nextCoverUrl);
      }

      if (nextCoverUrl && (tr.id === 'kezzy-freedom' || tr.id === 'chaze-ceaser' || tr.id === 'sawa-romance')) {
        db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(nextCoverUrl, tr.artist_id);
      }
    }

    return {
      trackId: tr.id,
      title: tr.title,
      artist: tr.artist,
      source: match?.source || null,
      audioStored: Boolean(nextAudioBlobId),
      coverStored: Boolean(nextCoverBlobId),
      audioBytes,
      coverBytes,
    };
  };

  // Process sequentially so every track gets full bandwidth without socket saturation
  for (const tr of tracks) {
    const res = await processOne(tr);
    results.push(res);
  }

  return {
    checked: tracks.length,
    audiosStored,
    coversStored,
    results,
  };
}
