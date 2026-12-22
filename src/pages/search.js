import { useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import TopNav from '@/components/ui/TopNav';
import SearchBar from '@/components/ui/SearchBar';
import PosterPlaceholder from '@/components/ui/PosterPlaceholder';
import FollowButton from '@/components/ui/FollowButton';
import Loading from '@/components/ui/Loading';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { getPosterUrl } from '@/lib/anime-utils';
import { getJson, shortStatus, truncate } from '@/lib/format';

function highlight(text, query) {
  const trimmed = (query || '').trim();
  if (!trimmed || !text) return text;
  const re = new RegExp(`(${trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i');
  return String(text)
    .split(re)
    .map((part, i) => (i % 2 === 1 ? <mark key={i} className="hl">{part}</mark> : part));
}

function buildParams({ q, genres, statuses, page }) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (genres.length) params.set('genre', genres.join(','));
  if (statuses.length) params.set('status', statuses.join(','));
  if (page > 1) params.set('page', String(page));
  return params.toString();
}

function toggleIn(set, value) {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

export default function SearchPage() {
  const router = useRouter();
  const { user, logout, ready } = useRequireAuth();

  const q = typeof router.query.q === 'string' ? router.query.q.trim() : '';

  const [genreFilters, setGenreFilters] = useState(() => new Set());
  const [statusFilters, setStatusFilters] = useState(() => new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [data, setData] = useState(null);
  const [results, setResults] = useState([]);
  const [page, setPage] = useState(1);
  const [loadingResults, setLoadingResults] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const genres = useMemo(() => [...genreFilters].sort(), [genreFilters]);
  const statuses = useMemo(() => [...statusFilters].sort(), [statusFilters]);
  const genreKey = genres.join(',');
  const statusKey = statuses.join(',');
  const queryKey = `${q}|${genreKey}|${statusKey}`;
  const latestQuery = useRef(queryKey);
  latestQuery.current = queryKey;

  useEffect(() => {
    // Wait for the router so we search for ?q=… once, not "everything" first.
    if (!ready || !router.isReady) return undefined;
    let cancelled = false;
    setLoadingResults(true);
    setError(null);
    getJson(`/api/search?${buildParams({ q, genres, statuses, page: 1 })}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setResults(d.results || []);
        setPage(1);
      })
      .catch(() => { if (!cancelled) setError('Search is not responding right now. Please try again.'); })
      .finally(() => { if (!cancelled) setLoadingResults(false); });
    return () => { cancelled = true; };
    // genres/statuses are derived from the keys below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, genreKey, statusKey, ready, router.isReady]);

  async function loadMore() {
    if (loadingMore) return;
    const nextPage = page + 1;
    const requestedFor = queryKey;
    setLoadingMore(true);
    try {
      const d = await getJson(`/api/search?${buildParams({ q, genres, statuses, page: nextPage })}`);
      // The query or filters changed while this was in flight: drop it.
      if (latestQuery.current !== requestedFor) return;
      setResults((prev) => {
        const seen = new Set(prev.map((r) => r.malId));
        return [...prev, ...(d.results || []).filter((r) => !seen.has(r.malId))];
      });
      setPage(nextPage);
    } catch {
      setError('Could not load more results. Please try again.');
    } finally {
      setLoadingMore(false);
    }
  }

  if (!ready) return null;

  const facetGenres = data?.facets?.genres || [];
  const facetStatuses = (data?.facets?.statuses || []).filter((f) => f._id);
  const total = data?.total ?? 0;
  const took = data?.took ?? 0;
  const hasMore = !loadingResults && results.length > 0 && results.length < total;
  const filterCount = genreFilters.size + statusFilters.size;

  const activeFilters = [
    ...genres.map((g) => ({
      id: `g-${g}`,
      label: `GENRE: ${g.toUpperCase()}`,
      clear: () => setGenreFilters((prev) => toggleIn(prev, g)),
    })),
    ...statuses.map((s) => ({
      id: `s-${s}`,
      label: `STATUS: ${s.toUpperCase()}`,
      clear: () => setStatusFilters((prev) => toggleIn(prev, s)),
    })),
  ];

  function clearFilters() {
    setGenreFilters(new Set());
    setStatusFilters(new Set());
  }

  let statusLine = '— SEARCHING';
  if (!loadingResults || data) {
    statusLine = `— SHOWING ${results.length} OF ${total} RESULT${total === 1 ? '' : 'S'} · ${(took / 1000).toFixed(2)}S`;
  }

  return (
    <div className="ink-root paper-bg page-shell">
      <Head>
        <title>{q ? `"${q}" · Search · Animephile` : 'Search · Animephile'}</title>
      </Head>
      <TopNav user={user} logout={logout} searchEnabled />

      <header className="page-hero" style={{ overflow: 'visible' }}>
        <div className="halftone-fade" />
        <div style={{ position: 'relative' }}>
          <div className="idx" style={{ marginBottom: 8 }} aria-live="polite">
            {statusLine}
          </div>
          <h1 className="display page-title" style={{ marginBottom: 20 }}>
            {q ? <>&quot;{q}<span className="accent">&quot;</span></> : 'SEARCH'}
            <span className="jp">。</span>
          </h1>

          <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 240px', maxWidth: 600, minWidth: 0 }}>
              <SearchBar wide enabled initialValue={q} shortcut={false} />
            </div>
            <button
              type="button"
              className="btn btn-sm facet-toggle"
              aria-expanded={filtersOpen}
              aria-controls="search-filters"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              {filtersOpen ? 'HIDE FILTERS' : filterCount ? `FILTERS (${filterCount})` : 'FILTERS'}
            </button>
          </div>

          {activeFilters.length > 0 && (
            <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="idx">ACTIVE FILTERS:</span>
              {activeFilters.map((f) => (
                <button key={f.id} type="button" className="chip" onClick={f.clear} aria-label={`Remove filter ${f.label}`}>
                  {f.label} ✕
                </button>
              ))}
              <button
                type="button"
                onClick={clearFilters}
                className="idx"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--vermilion)',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                CLEAR ALL
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="search-layout">
        <aside id="search-filters" className={`facet-panel${filtersOpen ? ' open' : ''}`} aria-label="Filters">
          <FacetGroup
            label="GENRE"
            items={facetGenres.map((f) => ({ name: f._id, count: f.count, on: genreFilters.has(f._id) }))}
            onToggle={(g) => setGenreFilters((prev) => toggleIn(prev, g))}
          />
          <FacetGroup
            label="STATUS"
            items={facetStatuses.map((f) => ({ name: f._id, count: f.count, on: statusFilters.has(f._id) }))}
            onToggle={(s) => setStatusFilters((prev) => toggleIn(prev, s))}
          />
          {data && facetGenres.length === 0 && facetStatuses.length === 0 && (
            <p className="idx" style={{ margin: 0 }}>NO FILTERS FOR THIS SEARCH</p>
          )}
        </aside>

        <main className={`search-results${loadingResults && data ? ' is-loading' : ''}`} aria-busy={loadingResults}>
          {error && <p className="error-note" role="alert">{error}</p>}

          {loadingResults && !data && <Loading label="SEARCHING" />}

          {!loadingResults && !error && results.length === 0 && (
            <div className="empty-state">
              <div className="display" style={{ fontSize: 22 }}>
                {q ? <>NO MATCHES FOR &quot;{q}&quot;</> : 'NOTHING TO SHOW'}
              </div>
              <p>
                {filterCount > 0
                  ? 'Nothing fits those filters. Try removing one.'
                  : 'Try a shorter or different title. Search covers the shows in the Animephile catalogue.'}
              </p>
              {filterCount > 0 && (
                <button type="button" className="btn btn-sm" style={{ marginTop: 16 }} onClick={clearFilters}>
                  CLEAR FILTERS
                </button>
              )}
            </div>
          )}

          {results.map((r, i) => (
            <Link key={r.malId} href={`/anime/${r.malId}`} className="search-row row-link">
              <div className="search-row-poster">
                <PosterPlaceholder
                  title={(r.titleEnglish || r.title || '').split(/[:×]/)[0].trim().slice(0, 12)}
                  jp={(r.titleJapanese || '').slice(0, 2)}
                  variant={i % 2 ? 'halftone' : 'stripes'}
                  accent={i === 0 ? 'red' : 'ink'}
                  imageUrl={getPosterUrl(r)}
                  alt=""
                  eager={i < 4}
                />
              </div>
              <div className="search-row-info">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px 10px', marginBottom: 6, flexWrap: 'wrap' }}>
                  <span className={`chip ${r.airing ? 'chip-red' : 'chip-ink'}`} style={{ fontSize: 9 }}>
                    {shortStatus(r.status)}
                  </span>
                  <span className="idx">
                    {[r.episodes ? `${r.episodes} EPS` : null, ...(r.genres || []).slice(0, 2).map((g) => g.toUpperCase())]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <div className="display search-row-title">{highlight(r.titleEnglish || r.title, q)}</div>
                {r.titleJapanese && (
                  <div className="jp" lang="ja" style={{ fontSize: 15, color: 'var(--muted)', marginTop: 4 }}>
                    {highlight(r.titleJapanese, q)}
                  </div>
                )}
                {r.synopsis && <p className="search-row-synopsis">{truncate(r.synopsis, 260)}</p>}
              </div>
              <div className="search-row-side">
                <div className="search-row-score">
                  <div className="display search-row-score-value">{r.score?.toFixed(2) ?? '—'}</div>
                  <div className="idx" style={{ marginTop: 4 }}>SCORE / 10</div>
                </div>
                <FollowButton malId={r.malId} title={r.title} item={r} />
              </div>
            </Link>
          ))}

          {hasMore && (
            <div style={{ textAlign: 'center', padding: '28px 0 8px' }}>
              <button type="button" className="btn" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'LOADING…' : `SHOW MORE (${total - results.length} LEFT)`}
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function FacetGroup({ label, items, onToggle }) {
  if (!items || items.length === 0) return null;
  return (
    <fieldset className="facet-group" style={{ border: 'none', padding: 0, margin: '0 0 28px', minWidth: 0 }}>
      <legend
        className="display"
        style={{
          fontSize: 16,
          marginBottom: 12,
          paddingBottom: 6,
          borderBottom: '1.5px solid var(--ink)',
          width: '100%',
        }}
      >
        {label}
      </legend>
      {items.map((it) => (
        <label key={it.name} className="facet-option">
          <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, fontWeight: it.on ? 700 : 400 }}>
            <input
              type="checkbox"
              className="sr-only"
              checked={it.on}
              onChange={() => onToggle(it.name)}
            />
            <span className="facet-box" aria-hidden="true">{it.on && '✓'}</span>
            <span>{it.name}</span>
          </span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{it.count}</span>
        </label>
      ))}
    </fieldset>
  );
}
