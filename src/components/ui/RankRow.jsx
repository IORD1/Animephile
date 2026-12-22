import Link from 'next/link';
import PosterPlaceholder from './PosterPlaceholder';
import FollowButton from './FollowButton';

function pad(n) {
  return String(n).padStart(2, '0');
}

// One row of a ranked list (Top Rated, Drops Today). Takes already-normalised
// fields so it works for raw Jikan items and for our cached anime docs.
export default function RankRow({
  rank,
  malId,
  title,
  titleJapanese,
  genres = [],
  status,
  episodes,
  score,
  cover,
  followTitle,
  item,
}) {
  const shortTitle = (title || '').split(/[:×]/)[0].trim().slice(0, 12);
  return (
    <Link href={`/anime/${malId}`} className="rank-row row-link">
      <div className={`display rank-row-rank${rank <= 3 ? ' is-top' : ''}`}>{pad(rank)}</div>
      <div className="rank-row-poster">
        <PosterPlaceholder
          title={shortTitle}
          jp={(titleJapanese || '').slice(0, 1)}
          variant={rank % 2 ? 'stripes' : 'halftone'}
          imageUrl={cover}
          alt=""
        />
      </div>
      <div className="rank-row-info">
        <div className="display rank-row-title">{title}</div>
        {titleJapanese && (
          <div className="jp rank-row-jp" lang="ja">{titleJapanese}</div>
        )}
        <div className="idx rank-row-genres">
          {genres.slice(0, 3).map((g) => String(g).toUpperCase()).join(' · ') || '—'}
        </div>
      </div>
      <div className="rank-row-status">
        <div className="mono" style={{ fontSize: 11, fontWeight: 700 }}>
          {(status || 'UNKNOWN').toUpperCase()}
        </div>
        <div className="idx" style={{ marginTop: 4 }}>
          {episodes ? `${episodes} EPS` : '— EPS'}
        </div>
      </div>
      <div className="rank-row-score">
        <div className="display rank-row-score-value">
          {typeof score === 'number' ? score.toFixed(2) : '—'}
        </div>
        <div className="idx">SCORE / 10</div>
      </div>
      <div className="rank-row-action">
        <FollowButton malId={malId} title={followTitle || title} item={item} />
      </div>
    </Link>
  );
}
