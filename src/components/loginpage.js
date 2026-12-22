import { useEffect, useMemo, useState } from 'react';
import Logo from './ui/Logo';
import PosterPlaceholder from './ui/PosterPlaceholder';
import { getPosterUrl, dedupeAnime, sortByScore } from '@/lib/anime-utils';
import { approxAiredEpisode } from '@/lib/anime-time';
import { currentSeasonLabel } from '@/lib/format';

export default function Login({ loginfunc }) {
  const [todayItems, setTodayItems] = useState([]);
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState(null);

  async function onLogin() {
    if (signingIn) return;
    setSigningIn(true);
    setLoginError(null);
    const result = await loginfunc();
    // On success the page swaps to the app; only failures land back here.
    if (result && !result.ok) {
      if (result.error) setLoginError(result.error);
      setSigningIn(false);
    }
  }

  useEffect(() => {
    fetch('/api/browse/today')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setTodayItems(d?.data || []))
      .catch(() => {});
  }, []);

  const withCover = useMemo(
    () => sortByScore(dedupeAnime(todayItems)).filter((i) => getPosterUrl(i)),
    [todayItems],
  );
  const featured = withCover[0];
  const secondary = withCover[1];
  const featuredTitle = featured?.title_english || featured?.title || null;
  const featuredJp = featured?.title_japanese || null;
  const secondaryTitle = secondary?.title_english || secondary?.title || null;
  const secondaryJp = secondary?.title_japanese || null;
  const epNum = featured ? approxAiredEpisode(featured) : null;
  const epLabel = epNum ? `EPISODE ${epNum}` : 'NEW EPISODE';
  const genreLabel = (featured?.genres?.[0]?.name || 'SHONEN').toUpperCase();

  return (
    <div className="ink-root paper-bg login-root">
      <div
        className="halftone"
        style={{
          position: 'absolute',
          width: 900,
          height: 900,
          top: -200,
          right: -300,
          opacity: 0.15,
          borderRadius: 999,
          pointerEvents: 'none',
        }}
      />
      <div
        className="halftone-red"
        style={{
          position: 'absolute',
          width: 600,
          height: 600,
          bottom: -200,
          left: -200,
          opacity: 0.18,
          borderRadius: 999,
          pointerEvents: 'none',
        }}
      />

      <div className="login-divider" />

      <div className="login-top">
        <Logo />
        <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '0.18em' }}>
          NO ACCOUNT NEEDED · GOOGLE SIGN-IN ONLY
        </div>
      </div>

      <div className="login-grid">
        <div className="login-copy reveal">
          <div className="idx" style={{ marginBottom: 16 }}>— CHAPTER 01 · WELCOME BACK</div>

          <h1 className="display login-headline">
            NEVER<br />MISS AN<br />
            <span className="accent" style={{ position: 'relative', display: 'inline-block' }}>
              EPISODE
              <svg className="login-underline" viewBox="0 0 400 10" preserveAspectRatio="none" aria-hidden="true">
                <path
                  d="M0,5 Q100,1 200,5 T400,5"
                  pathLength="1"
                  stroke="var(--ink)"
                  strokeWidth="3"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </span>
            <span className="jp" style={{ fontSize: '0.46em', marginLeft: '0.1em', color: 'var(--ink)' }}>。</span>
          </h1>

          <p style={{ fontSize: 'clamp(15px, 2.5vw, 18px)', lineHeight: 1.5, marginTop: 28, maxWidth: 460, color: 'var(--ink-2)' }}>
            Subscribe to the anime you love. The second a new episode airs, we&apos;ll fire off an email — no
            scrolling, no spoilers, no FOMO.
          </p>

          <div style={{ display: 'flex', gap: 10, marginTop: 36 }}>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={onLogin}
              disabled={signingIn}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z" />
              </svg>
              {signingIn ? 'Opening Google…' : 'Continue with Google'}
            </button>
          </div>
          {loginError && (
            <p className="error-note" role="alert" style={{ marginTop: 18, marginBottom: 0, maxWidth: 460 }}>
              {loginError}
            </p>
          )}

          <div className="idx" style={{ marginTop: 28, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <span>✓ FREE FOREVER</span>
            <span>✓ NO SPAM</span>
            <span>✓ UNSUBSCRIBE ANYTIME</span>
          </div>
        </div>

        <div className="login-showcase" aria-hidden="true">
          <div
            className="shadow-hard rotate-2 reveal"
            style={{ position: 'absolute', top: 20, right: 20, width: 280, height: 380, '--i': 2 }}
          >
            <PosterPlaceholder
              title={featuredTitle || 'Sample Cover'}
              jp={(featuredJp || '表紙').slice(0, 2)}
              variant="stripes"
              imageUrl={featured ? getPosterUrl(featured) : undefined}
              alt=""
              eager
            />
          </div>

          <div
            className="shadow-hard rotate-n2 reveal"
            style={{ position: 'absolute', top: 60, left: 0, width: 200, height: 280, '--i': 3 }}
          >
            <PosterPlaceholder
              title={secondaryTitle || 'Vol. II'}
              jp={(secondaryJp || '二').slice(0, 2)}
              variant="halftone"
              accent="red"
              imageUrl={secondary ? getPosterUrl(secondary) : undefined}
              alt=""
              eager
            />
          </div>

          <div
            className="shadow-hard reveal"
            style={{
              position: 'absolute',
              bottom: 100,
              left: 30,
              width: 360,
              maxWidth: '100%',
              background: 'var(--paper)',
              border: '1.5px solid var(--ink)',
              transform: 'rotate(-2deg)',
              '--i': 4,
            }}
          >
            <div
              style={{
                background: 'var(--vermilion)',
                color: 'var(--paper)',
                padding: '6px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                borderBottom: '1.5px solid var(--ink)',
              }}
            >
              <div className="mono" style={{ fontSize: 10, letterSpacing: '0.12em' }}>
                INBOX · 2 MIN AGO
              </div>
              <div className="mono" style={{ fontSize: 10 }}>UNREAD</div>
            </div>
            <div style={{ padding: 16 }}>
              <div className="idx" style={{ color: 'var(--vermilion)', marginBottom: 6 }}>— NEW EPISODE</div>
              <div className="display" style={{ fontSize: 22, marginBottom: 8, lineHeight: 1.05 }}>
                {(featuredTitle || 'JUJUTSU KAISEN').toUpperCase()}
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.4 }}>
                Hey! <b>{epNum ? `Episode ${epNum}` : 'A new episode'}</b> just dropped. Tap through to see where you can watch it tonight.
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
                <span className="chip chip-ink">{epLabel}</span>
                <span className="chip">{genreLabel}</span>
              </div>
            </div>
          </div>

          <div
            className="bubble shadow-hard-sm reveal"
            style={{
              position: 'absolute',
              top: 0,
              left: 60,
              transform: 'rotate(-3deg)',
              maxWidth: 200,
              zIndex: 1,
              '--i': 5,
            }}
          >
            &quot;Finally caught up<br />without a single<br />spoiler!&quot; — Yuki
          </div>

          <div
            className="stamp stamp-in"
            style={{
              position: 'absolute',
              bottom: 30,
              right: 60,
              '--i': 5,
              width: 110,
              height: 110,
              fontSize: 28,
              transform: 'rotate(-12deg)',
              boxShadow: '4px 4px 0 var(--ink)',
              flexDirection: 'column',
              lineHeight: 1,
            }}
          >
            <div>推し</div>
            <div className="mono" style={{ fontSize: 8, marginTop: 4, letterSpacing: '0.15em' }}>
              APPROVED
            </div>
          </div>
        </div>
      </div>

      <div className="login-foot">
        <div className="scan-rule" />
        <div className="mono login-foot-row">
          <span>© ANIMEPHILE / 愛フィル</span>
          <span>{currentSeasonLabel()}</span>
          <span>FREE · NO ADS · NO TRACKING</span>
        </div>
      </div>
    </div>
  );
}
