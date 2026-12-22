import Link from 'next/link';
import SectionHeader from '../ui/SectionHeader';
import PosterPlaceholder from '../ui/PosterPlaceholder';
import FollowButton from '../ui/FollowButton';
import { getPosterUrl } from '@/lib/anime-utils';
import { formatCount, shortStatus, truncate } from '@/lib/format';

// `items` is null while the feed is loading, [] if it came back empty.
export default function TopRated({
  items,
  idx = '02',
  kicker = 'THE LEADERBOARD',
  title = 'TOP RATED',
  jp = 'トップ評価',
  action = 'SEE ALL',
  actionHref = '/top',
}) {
  if (items && items.length === 0) return null;
  const featured = items?.[0];
  const rest = items ? items.slice(1, 5) : [];

  return (
    <section className="page-section section-ruled">
      <SectionHeader
        idx={idx}
        kicker={kicker}
        title={title}
        jp={jp}
        action={action}
        actionHref={actionHref}
      />

      {!items ? (
        <div className="skeleton toprated-skeleton" aria-hidden="true" />
      ) : (
        <div className="toprated-grid">
          <Link href={`/anime/${featured.mal_id}`} className="toprated-feat shadow-hard lift reveal">
            <div className="toprated-feat-poster">
              <PosterPlaceholder
                title={(featured.title_english || featured.title || '').split(':')[0]}
                jp={(featured.title_japanese || '').slice(0, 1)}
                variant="halftone"
                imageUrl={getPosterUrl(featured)}
                alt=""
              />
            </div>
            <div className="toprated-feat-head">
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                <div className="display toprated-feat-rank">01</div>
                <div className="idx">RANK · BY USER SCORE</div>
              </div>
              <div className="display toprated-feat-title">
                {featured.title_english || featured.title}
              </div>
              {featured.title_japanese && (
                <div className="jp" lang="ja" style={{ fontSize: 16, color: 'var(--muted)', marginTop: 4 }}>
                  {featured.title_japanese}
                </div>
              )}
            </div>
            <p className="toprated-feat-synopsis">{truncate(featured.synopsis, 360)}</p>
            <div className="toprated-feat-foot">
              <div>
                <div className="display" style={{ fontSize: 38 }}>
                  {featured.score?.toFixed(2) ?? '—'}
                  <span style={{ fontSize: 16, color: 'var(--muted)' }}>/10</span>
                </div>
                <div className="idx" style={{ marginTop: 4 }}>
                  {featured.members ? `${formatCount(featured.members)} MEMBERS · ` : ''}
                  {featured.episodes ?? '—'} EPS · {shortStatus(featured.status)}
                </div>
              </div>
              <FollowButton
                malId={featured.mal_id}
                title={featured.title}
                item={featured}
                size="md"
                primary
              />
            </div>
          </Link>

          <div className="toprated-list reveal" style={{ '--i': 1 }}>
            {rest.map((s, i) => (
              <Link key={s.mal_id} href={`/anime/${s.mal_id}`} className="toprated-row row-link">
                <div className="display toprated-row-rank">{String(i + 2).padStart(2, '0')}</div>
                <div className="toprated-row-poster">
                  <PosterPlaceholder variant="stripes-loose" imageUrl={getPosterUrl(s)} alt="" />
                </div>
                <div className="toprated-row-body">
                  <div className="toprated-row-title">{s.title_english || s.title}</div>
                  {s.members ? (
                    <div className="idx" style={{ marginTop: 4 }}>{formatCount(s.members)} MEMBERS</div>
                  ) : null}
                </div>
                <div className="display toprated-row-score">{s.score?.toFixed(2) ?? '—'}</div>
                <FollowButton malId={s.mal_id} title={s.title} item={s} size="xs" compact />
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
