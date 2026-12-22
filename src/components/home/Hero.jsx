import Link from 'next/link';
import PosterPlaceholder from '../ui/PosterPlaceholder';
import FollowButton from '../ui/FollowButton';
import { getPosterUrl } from '@/lib/anime-utils';
import { approxAiredEpisode, pad2 } from '@/lib/anime-time';

function formatToday() {
  return new Date()
    .toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase()
    .replace(/,/g, ' ·');
}

const VARIANTS = ['stripes', 'halftone', 'stripes-loose'];

function headline({ loading, todayCount, totalToday }) {
  if (loading) return "CHECKING TODAY'S DROPS";
  if (todayCount > 0) return `${todayCount} EP${todayCount === 1 ? '' : 'S'} DROP TODAY`;
  if (totalToday > 0) return `${totalToday} SHOW${totalToday === 1 ? '' : 'S'} AIR TODAY`;
  return 'NO EPS DROP TODAY';
}

export default function Hero({
  firstName,
  loading = false,
  todayCount,
  totalToday = 0,
  subsCount,
  unreadCount,
  featured,
}) {
  const greetingName = (firstName || 'You').toUpperCase();

  return (
    <section className="hero">
      <div className="hero-top">
        <div className="reveal" style={{ minWidth: 0 }}>
          <div className="idx" style={{ marginBottom: 6 }}>
            — {formatToday()} · ALL TIMES JST
          </div>
          <h1 className="display page-title">
            HEY <span className="accent">{greetingName}</span>,
            <br />
            {headline({ loading, todayCount, totalToday })}
            <span className="jp">。</span>
          </h1>
        </div>
        {subsCount != null && (
          <div
            className="bubble shadow-hard-sm reveal"
            style={{ maxWidth: 280, transform: 'rotate(-1deg)', '--i': 2 }}
          >
            {subsCount === 0 ? (
              <>You&apos;re not following anything yet. Hit <b className="accent">+ FOLLOW</b> on a show to get its episode alerts.</>
            ) : (
              <>
                You&apos;re following <b className="accent">{subsCount} series</b>
                {todayCount > 0 && <>, {todayCount} of them air today</>}
                {unreadCount > 0 ? (
                  <>
                    {'. '}Inbox has <Link href="/inbox"><b>{unreadCount} unread</b></Link>.
                  </>
                ) : (
                  '.'
                )}
              </>
            )}
          </div>
        )}
      </div>

      {loading && (
        <div className="hero-cards" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton hero-card-skeleton" />
          ))}
        </div>
      )}

      {!loading && featured.length > 0 && (
        <>
          <div className="hero-cards" data-count={Math.min(3, featured.length)}>
            {featured.map((item, i) => {
              const variant = VARIANTS[i % VARIANTS.length];
              const accent = i === 1 ? 'red' : 'ink';
              const title = item.title_english || item.title || 'Untitled';
              const broadcast = item.broadcast?.string || (item.airing ? 'Airing' : '');
              const epNum = approxAiredEpisode(item);
              const ep = epNum ? `EP ${pad2(epNum)}` : 'NEW EP';
              return (
                <Link
                  key={item.mal_id}
                  href={`/anime/${item.mal_id}`}
                  className="hero-card shadow-hard lift reveal"
                  style={{ '--i': i + 1 }}
                >
                  <div className="hero-card-poster">
                    <PosterPlaceholder
                      title={title.split(':')[0]}
                      jp={(item.title_japanese || '').slice(0, 2)}
                      variant={variant}
                      accent={accent}
                      imageUrl={getPosterUrl(item)}
                      alt=""
                      eager
                    />
                  </div>
                  <div className="hero-card-body">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px 10px', flexWrap: 'wrap' }}>
                      <span className="chip chip-red">AIRING TODAY</span>
                      <div className="ep-badge">{ep}</div>
                    </div>
                    <div className="display hero-card-title">{title}</div>
                    {item.title_japanese && (
                      <div className="jp" lang="ja" style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                        {item.title_japanese}
                      </div>
                    )}
                    <div style={{ flex: 1 }} />
                    {broadcast && (
                      <div className="mono" style={{ fontSize: 10, marginTop: 12, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {broadcast}
                      </div>
                    )}
                    <div className="hero-card-actions">
                      <FollowButton malId={item.mal_id} title={item.title} item={item} />
                      {item.trailer?.url && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            window.open(item.trailer.url, '_blank', 'noopener,noreferrer');
                          }}
                        >
                          TRAILER
                        </button>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
          {totalToday > 3 && (
            <div style={{ marginTop: 20, textAlign: 'right' }}>
              <Link href="/today" className="idx text-link">
                SEE ALL {totalToday} DROPS →
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}
