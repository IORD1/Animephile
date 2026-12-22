import { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import TopNav from '@/components/ui/TopNav';
import SectionHeader from '@/components/ui/SectionHeader';
import PosterPlaceholder from '@/components/ui/PosterPlaceholder';
import FollowButton from '@/components/ui/FollowButton';
import Loading from '@/components/ui/Loading';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { useSubscriptions } from '@/lib/useSubscriptions';
import { nextBroadcast, diffParts, pad2, approxAiredEpisode } from '@/lib/anime-time';
import { getJson, shortStatus } from '@/lib/format';

const SYNOPSIS_LIMIT = 360;

function formatDateInTz(date, tz) {
  if (!date) return '—';
  try {
    return date
      .toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: '2-digit', timeZone: tz,
      })
      .toUpperCase();
  } catch {
    return '—';
  }
}

function formatTimeInTz(date, tz, label) {
  if (!date) return '—';
  try {
    const t = date.toLocaleTimeString('en-US', {
      hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz,
    });
    return `${t} ${label}`;
  } catch {
    return '—';
  }
}

function formatEpDate(epAired) {
  if (!epAired) return 'AIR DATE UNKNOWN';
  const d = new Date(epAired);
  if (Number.isNaN(d.getTime())) return 'AIR DATE UNKNOWN';
  return d
    .toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
    .toUpperCase();
}

function cleanSynopsis(text) {
  return (text || '').replace(/\s*\[Written by MAL Rewrite\]\s*$/i, '').trim();
}

// Ticks once a second on its own, so the rest of the page doesn't re-render.
function Countdown({ target, onElapsed }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= target.getTime()) onElapsed();
    }, 1000);
    return () => clearInterval(id);
  }, [target, onElapsed]);

  const parts = diffParts(target, new Date(now));
  const cells = [
    { v: pad2(parts.days), l: 'DAYS' },
    { v: pad2(parts.hours), l: 'HRS' },
    { v: pad2(parts.mins), l: 'MIN' },
    { v: pad2(parts.secs), l: 'SEC' },
  ];
  return (
    <div className="countdown" role="timer" aria-label="Time until the next episode">
      {cells.map((t) => (
        <div key={t.l} className="countdown-cell">
          <div className="display">{t.v}</div>
          <div className="idx" style={{ fontSize: 8, marginTop: 2 }}>{t.l}</div>
        </div>
      ))}
    </div>
  );
}

export default function AnimeDetailPage() {
  const router = useRouter();
  const { malId } = router.query;
  const { user, logout, ready } = useRequireAuth();
  const { isFollowing } = useSubscriptions();

  const [anime, setAnime] = useState(null);
  const [error, setError] = useState(null);
  const [episodeData, setEpisodeData] = useState(null);
  const [characters, setCharacters] = useState(null);
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const [broadcastEpoch, setBroadcastEpoch] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!ready || !malId) return undefined;

    let cancelled = false;
    setAnime(null);
    setEpisodeData(null);
    setCharacters(null);
    setError(null);
    setShowFullSynopsis(false);

    const id = encodeURIComponent(malId);

    getJson(`/api/anime/${id}`)
      .then((d) => {
        if (cancelled) return;
        if (!d?.anime) throw new Error('missing anime');
        setAnime(d.anime);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err.status === 404 || err.status === 400
            ? { title: 'NOT FOUND', body: "We couldn't find that anime. It may have been removed or the link is wrong." }
            : { title: 'SOMETHING WENT WRONG', body: "We couldn't load this anime right now. Please try again in a moment.", retry: true },
        );
      });

    // Episodes and cast are extras: the page still works if either is missing.
    getJson(`/api/anime/${id}/episodes`)
      .then((d) => { if (!cancelled) setEpisodeData({ list: d.episodes || [], total: d.total }); })
      .catch(() => {});

    getJson(`/api/anime/${id}/characters`)
      .then((d) => { if (!cancelled) setCharacters(d.characters || []); })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [malId, ready, reloadKey]);

  const broadcast = anime?.broadcast || {};
  const broadcastDay = broadcast.day;
  const broadcastTime = broadcast.time;
  const broadcastTimezone = broadcast.timezone;
  const tz = broadcastTimezone || 'Asia/Tokyo';
  const tzLabel = tz === 'Asia/Tokyo' ? 'JST' : tz.split('/').pop().toUpperCase();

  const statusText = (anime?.status || '').toLowerCase();
  const isAiring = !!anime && (anime.airing || statusText.includes('currently'));
  const isUpcoming = statusText.includes('not yet');

  // Only a show that is on air has a "next episode". broadcastEpoch bumps
  // when the slot passes so the countdown rolls over to next week's.
  const nextDate = useMemo(
    () => (isAiring ? nextBroadcast({ day: broadcastDay, time: broadcastTime, timezone: broadcastTimezone }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAiring, broadcastDay, broadcastTime, broadcastTimezone, broadcastEpoch],
  );
  const rollOver = useCallback(() => setBroadcastEpoch((n) => n + 1), []);

  const episodes = episodeData?.list || null;
  const airedCount = episodeData
    ? (typeof episodeData.total === 'number' ? episodeData.total : episodeData.list.length)
    : null;

  const episodesLabel = useMemo(() => {
    const total = anime?.episodes;
    if (typeof total === 'number' && total > 0) {
      if (airedCount != null && airedCount > 0 && airedCount < total) return `${airedCount} / ${total}`;
      return String(total);
    }
    if (airedCount != null && airedCount > 0) return String(airedCount);
    const approx = isAiring ? approxAiredEpisode(anime?.rawJikan) : null;
    return approx ? String(approx) : '—';
  }, [anime?.episodes, anime?.rawJikan, airedCount, isAiring]);

  const upcomingEpisodeNumber = useMemo(() => {
    if (!nextDate) return null;
    const total = anime?.episodes;
    let next = null;
    if (airedCount != null && airedCount > 0) next = airedCount + 1;
    else {
      const approx = approxAiredEpisode(anime?.rawJikan);
      if (approx) next = approx + 1;
    }
    // Past the planned run: the finale has aired, nothing is "coming up".
    if (next != null && typeof total === 'number' && total > 0 && next > total) return null;
    return next;
  }, [anime?.episodes, anime?.rawJikan, airedCount, nextDate]);

  const recentAired = useMemo(() => {
    if (!Array.isArray(episodes)) return [];
    return [...episodes].sort((a, b) => (b.mal_id || 0) - (a.mal_id || 0)).slice(0, 5);
  }, [episodes]);

  const cast = useMemo(() => {
    if (!Array.isArray(characters)) return [];
    const main = characters.filter((c) => c.role === 'Main');
    const rest = characters.filter((c) => c.role !== 'Main');
    return [...main, ...rest].slice(0, 6);
  }, [characters]);

  if (!ready) return null;

  if (error || !anime) {
    return (
      <div className="ink-root paper-bg page-shell">
        <Head>
          <title>Animephile</title>
        </Head>
        <TopNav user={user} logout={logout} />
        {error ? (
          <div className="page-section">
            <div className="empty-state">
              <div className="display" style={{ fontSize: 24 }}>{error.title}</div>
              <p>{error.body}</p>
              <div className="empty-state-actions">
                {error.retry && (
                  <button type="button" className="btn btn-sm btn-ink" onClick={() => setReloadKey((k) => k + 1)}>
                    TRY AGAIN
                  </button>
                )}
                <Link href="/" className="btn btn-sm">← BACK TO DISCOVER</Link>
              </div>
            </div>
          </div>
        ) : (
          <Loading />
        )}
      </div>
    );
  }

  const titleEn = anime.titleEnglish || anime.title;
  const isSubscribed = isFollowing(anime.malId);
  const score = typeof anime.score === 'number' ? anime.score.toFixed(2) : null;
  const stats = [
    { l: 'SCORE', v: score ?? '—', s: score ? '/10' : 'NOT RATED YET', accent: true },
    { l: 'STATUS', v: shortStatus(anime.status), s: '' },
    { l: 'EPISODES', v: episodesLabel, s: '' },
    {
      l: 'AIRS',
      v: broadcast.day ? broadcast.day.slice(0, 3).toUpperCase() : '—',
      s: broadcast.time ? `${broadcast.time} ${tzLabel}` : '',
    },
  ];

  const studioName = anime.rawJikan?.studios?.[0]?.name?.toUpperCase();
  const ratingChip = anime.rawJikan?.rating ? anime.rawJikan.rating.split(' - ')[0].toUpperCase() : null;
  const airedRange = anime.rawJikan?.aired?.string || null;
  const genres = anime.genres || [];
  const synopsis = cleanSynopsis(anime.synopsis);
  const synopsisIsLong = synopsis.length > SYNOPSIS_LIMIT + 40;
  const synopsisShown =
    synopsisIsLong && !showFullSynopsis ? `${synopsis.slice(0, SYNOPSIS_LIMIT).trim()}…` : synopsis;

  return (
    <div className="ink-root paper-bg page-shell">
      <Head>
        <title>{`${titleEn} · Animephile`}</title>
      </Head>
      <TopNav user={user} logout={logout} />

      <nav className="breadcrumb idx" aria-label="Breadcrumb">
        <Link href="/">DISCOVER</Link>
        {genres[0] && <> / <span>{genres[0].toUpperCase()}</span></>}
        {' / '}
        <span style={{ color: 'var(--ink)' }}>{(titleEn || '').toUpperCase()}</span>
      </nav>

      <div className="page-hero">
        <div className="halftone-fade" style={{ opacity: 0.1 }} />
        <div className="detail-hero">
          <div className="detail-poster-col reveal">
            <div className="shadow-hard rotate-n2 detail-poster">
              <PosterPlaceholder
                title={titleEn?.split(':')[0]}
                jp={(anime.titleJapanese || '').slice(0, 2)}
                variant="halftone"
                accent="red"
                imageUrl={anime.imageUrl}
                alt={`${titleEn} cover art`}
                eager
              />
            </div>
            <div className="detail-actions">
              <FollowButton
                malId={anime.malId}
                title={anime.title}
                item={anime.rawJikan}
                size="lg"
                primary
                block
                followLabel="+ FOLLOW · GET EPISODE EMAILS"
                followingLabel="✓ FOLLOWING · EMAILS ON"
              />
              {anime.trailerUrl && (
                <a className="btn btn-block" href={anime.trailerUrl} target="_blank" rel="noopener noreferrer">
                  ▶ WATCH TRAILER
                </a>
              )}
              <a
                className="btn btn-ghost btn-sm btn-block"
                href={`https://myanimelist.net/anime/${anime.malId}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                VIEW ON MAL ↗
              </a>
            </div>
          </div>

          <div className="reveal" style={{ minWidth: 0, '--i': 1 }}>
            <div className="idx" style={{ marginBottom: 8 }}>
              — {genres.slice(0, 4).map((g) => g.toUpperCase()).join(' · ') || 'GENRES UNKNOWN'}
            </div>
            <h1 className="display detail-title">
              {titleEn}
              <span className="accent">.</span>
            </h1>
            {anime.titleJapanese && (
              <div className="jp" lang="ja" style={{ fontSize: 'clamp(18px, 3vw, 28px)', color: 'var(--muted)', marginTop: 10 }}>
                {anime.titleJapanese}
              </div>
            )}

            <div className="chip-row" style={{ marginTop: 18 }}>
              {isAiring && <span className="chip chip-red">● AIRING NOW</span>}
              {studioName && <span className="chip">{studioName}</span>}
              {episodesLabel !== '—' && <span className="chip">{episodesLabel} EPS</span>}
              {ratingChip && <span className="chip">{ratingChip}</span>}
            </div>

            {synopsis && (
              <p className="detail-summary">
                {synopsisShown}
                {synopsisIsLong && (
                  <>
                    {' '}
                    <button
                      type="button"
                      className="idx"
                      onClick={() => setShowFullSynopsis((v) => !v)}
                      aria-expanded={showFullSynopsis}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: 'var(--vermilion)',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {showFullSynopsis ? 'SHOW LESS' : 'READ MORE'}
                    </button>
                  </>
                )}
              </p>
            )}

            <div className="stat-grid cols-4 detail-stats">
              {stats.map((m) => (
                <div key={m.l} className="stat-cell">
                  <div className="idx" style={{ marginBottom: 4 }}>{m.l}</div>
                  <div className={`display stat-value${m.accent ? ' accent' : ''}`}>
                    {m.v}
                    {m.s && (
                      <span style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 4, whiteSpace: 'nowrap' }}>{m.s}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="detail-side shadow-hard reveal" style={{ '--i': 2 }}>
            {nextDate ? (
              <>
                <div className="idx accent" style={{ marginBottom: 8 }}>— NEXT EPISODE DROPS IN</div>
                <Countdown target={nextDate} onElapsed={rollOver} />
                <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1.5px dashed var(--paper-3)' }}>
                  {upcomingEpisodeNumber != null && (
                    <div className="idx" style={{ color: 'var(--paper-3)', marginBottom: 4 }}>
                      EPISODE {upcomingEpisodeNumber}
                    </div>
                  )}
                  <div className="display" style={{ fontSize: 18, lineHeight: 1.1, marginTop: 6 }}>
                    {formatDateInTz(nextDate, tz)} · {formatTimeInTz(nextDate, tz, tzLabel)}
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--paper-3)', marginTop: 6 }}>
                    ({formatTimeInTz(nextDate, undefined, 'YOUR TIME')})
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="idx accent" style={{ marginBottom: 8 }}>
                  — {isAiring ? 'ON AIR' : isUpcoming ? 'COMING SOON' : 'BROADCAST'}
                </div>
                <div className="display" style={{ fontSize: 26, lineHeight: 1 }}>
                  {isAiring ? 'SCHEDULE TBA' : isUpcoming ? 'NOT YET AIRED' : shortStatus(anime.status)}
                </div>
                {airedRange && airedRange !== 'Not available' && (
                  <div className="mono" style={{ color: 'var(--paper-3)', marginTop: 10, fontSize: 11, lineHeight: 1.5 }}>
                    {isUpcoming ? 'PREMIERES ' : 'AIRED '}{airedRange.toUpperCase()}
                  </div>
                )}
              </>
            )}

            {user.email && (
              <div className="bubble bubble-up" style={{ marginTop: 18, color: 'var(--ink)', fontWeight: 500, overflowWrap: 'anywhere' }}>
                {isSubscribed ? (
                  <>We&apos;ll email <b>{user.email}</b> when a new episode drops.</>
                ) : (
                  <>Follow to get an email at <b>{user.email}</b> when a new episode drops.</>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>

      {(recentAired.length > 0 || upcomingEpisodeNumber != null) && (
        <section className="page-section section-ruled">
          <SectionHeader idx="01" kicker="THE EPISODE LOG" title="EPISODES" jp="エピソード" />

          <div className="episode-grid">
            {upcomingEpisodeNumber != null && nextDate && (
              <div className="episode-card is-next">
                <div className={`display episode-num${upcomingEpisodeNumber > 999 ? ' is-long' : ''}`}>
                  {upcomingEpisodeNumber}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="idx" style={{ color: 'var(--paper-3)' }}>{formatDateInTz(nextDate, tz)}</div>
                  <div className="display episode-title">Coming up</div>
                  <div className="idx accent" style={{ marginTop: 6 }}>
                    {isSubscribed ? '● YOU’LL GET AN EMAIL' : '● FOLLOW TO GET EMAILED'}
                  </div>
                </div>
              </div>
            )}
            {recentAired.map((e) => (
              <div key={e.mal_id} className="episode-card">
                <div className={`display episode-num${e.mal_id > 999 ? ' is-long' : ''}`}>{e.mal_id}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="idx">{formatEpDate(e.aired)}</div>
                  <div className="display episode-title">{e.title || `Episode ${e.mal_id}`}</div>
                  <div className="idx" style={{ marginTop: 6 }}>
                    ✓ AIRED
                    {e.filler && ' · FILLER'}
                    {e.recap && ' · RECAP'}
                  </div>
                </div>
                {e.forum_url && (
                  <a
                    className="btn btn-xs"
                    href={e.forum_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ alignSelf: 'flex-start', flexShrink: 0 }}
                  >
                    DISCUSS →
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {cast.length > 0 && (
        <section className="page-section">
          <SectionHeader idx="02" kicker="WHO'S IN IT" title="CHARACTERS & CAST" jp="キャスト" />
          <div className="cast-grid">
            {cast.map((c, i) => {
              const charName = c.character?.name || '—';
              const charImg = c.character?.images?.webp?.image_url || c.character?.images?.jpg?.image_url;
              const va = c.voice_actors?.find((v) => v.language === 'Japanese') || c.voice_actors?.[0];
              const vaName = va?.person?.name?.toUpperCase();
              return (
                <div key={c.character?.mal_id || i} className="cast-card">
                  <div className="cast-photo">
                    <PosterPlaceholder
                      variant={i % 2 ? 'halftone' : 'stripes'}
                      imageUrl={charImg}
                      alt=""
                    />
                  </div>
                  <div className="cast-name">{charName}</div>
                  {vaName && <div className="idx" style={{ marginTop: 2, fontSize: 10 }}>VOICE · {vaName}</div>}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
