import { useEffect, useRef, useState } from 'react';

// Cover art frame. With an image it renders a lazy-loaded <img> that fades in;
// without one (or if the image fails) it falls back to the striped placeholder.
// `w` / `h` default to filling the parent so callers can size it with CSS.
export default function PosterPlaceholder({
  title,
  jp,
  w = '100%',
  h = '100%',
  variant = 'stripes',
  accent = 'ink',
  imageUrl,
  alt,
  eager = false,
  style = {},
}) {
  const imgRef = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    // A cached image can finish before React attaches onLoad.
    const img = imgRef.current;
    setLoaded(!!(img && img.complete && img.naturalWidth > 0));
  }, [imageUrl]);

  const bgClass =
    variant === 'halftone' ? 'halftone'
    : variant === 'stripes-loose' ? 'stripes-loose'
    : variant === 'solid' ? ''
    : 'stripes';
  const fillColor = accent === 'red' ? 'var(--vermilion)' : 'var(--paper-3)';

  if (imageUrl && !failed) {
    return (
      <div className="poster" style={{ width: w, height: h, ...style }}>
        {/* Plain <img>: covers come from MyAnimeList's CDN, already sized. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={imageUrl}
          alt={alt ?? title ?? ''}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          className={`poster-img${loaded ? ' is-loaded' : ''}`}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="poster" style={{ width: w, height: h, background: fillColor, ...style }}>
      <div className={bgClass} style={{ position: 'absolute', inset: 0, opacity: 0.45 }} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '8%',
        }}
      >
        {jp && (
          <div
            className="jp"
            style={{
              fontSize: 20,
              color: 'var(--ink)',
              fontWeight: 700,
              writingMode: 'vertical-rl',
              position: 'absolute',
              top: 12,
              right: 12,
            }}
          >
            {jp}
          </div>
        )}
        {title && (
          <div
            style={{
              background: 'var(--paper)',
              border: '1.5px solid var(--ink)',
              padding: '6px 8px',
              display: 'inline-block',
              alignSelf: 'flex-start',
              maxWidth: '100%',
              overflow: 'hidden',
            }}
          >
            <div className="display" style={{ fontSize: 'clamp(11px, 1.6vw, 18px)', color: 'var(--ink)', lineHeight: 1 }}>
              {title}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
