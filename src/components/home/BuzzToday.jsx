import { useMemo } from 'react';
import Link from 'next/link';
import SectionHeader from '../ui/SectionHeader';
import PosterPlaceholder from '../ui/PosterPlaceholder';
import { getPosterUrl } from '@/lib/anime-utils';
import { shortStatus, truncate } from '@/lib/format';

function authorOf(item) {
  const a = item?.authors?.[0]?.name;
  return a ? a.replace(/,\s*/, ' ').toUpperCase() : 'UNKNOWN';
}

function chaptersOf(item) {
  if (item?.chapters) return `${item.chapters} CH`;
  if (item?.volumes) return `${item.volumes} VOL`;
  return '—';
}

// `items` is null while the feed is loading, [] if it came back empty.
export default function BuzzToday({ items }) {
  const top4 = useMemo(() => {
    if (!items || items.length === 0) return [];
    if (items.length <= 4) return items.slice(0, 4);
    // A different four on each visit keeps the section from going stale.
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, 4);
  }, [items]);

  if (items && top4.length === 0) return null;

  return (
    <section className="page-section section-ruled">
      <SectionHeader idx="04" kicker="HOT OFF THE PRESS" title="MANGA BUZZ" jp="漫画" />

      <div className="buzz-grid">
        {!items &&
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 300 }} aria-hidden="true" />
          ))}
        {top4.map((item, i) => {
          const synopsis = truncate(item.synopsis, 110);
          return (
            <Link
              key={item.mal_id || i}
              href={`/buzz/${item.mal_id}`}
              className="buzz-card shadow-hard-sm lift reveal"
              style={{ '--i': i }}
            >
              <div className="buzz-card-cover">
                <PosterPlaceholder
                  variant={i % 2 ? 'halftone' : 'stripes'}
                  imageUrl={getPosterUrl(item)}
                  alt=""
                />
                <span className="chip chip-ink" style={{ position: 'absolute', top: 8, left: 8, fontSize: 9 }}>
                  {item.status ? shortStatus(item.status) : 'MANGA'}
                </span>
                {typeof item.score === 'number' && (
                  <span className="chip chip-red" style={{ position: 'absolute', top: 8, right: 8, fontSize: 9 }}>
                    ★ {item.score.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="display buzz-card-title">{item.title}</div>
              {synopsis && (
                <p
                  style={{
                    margin: 0,
                    fontSize: 12,
                    lineHeight: 1.5,
                    color: 'var(--ink-2)',
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {synopsis}
                </p>
              )}
              <div style={{ flex: 1 }} />
              <div className="idx" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                  {authorOf(item)}
                </span>
                <span style={{ flexShrink: 0 }}>{chaptersOf(item)}</span>
              </div>
              <div className="idx buzz-card-more">READ MORE →</div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
