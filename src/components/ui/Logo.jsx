import Link from 'next/link';

export default function Logo({ size = 'md', href = '/' }) {
  const big = size === 'lg';
  const inner = (
    <div className="logo">
      <div
        className="stamp logo-stamp"
        style={{
          width: big ? 40 : 28,
          height: big ? 40 : 28,
          fontSize: big ? 16 : 12,
        }}
        aria-hidden="true"
      >
        番
      </div>
      <div>
        <div className="display" style={{ fontSize: big ? 28 : 20, lineHeight: 0.9 }}>
          ANIMEPHILE
        </div>
        <div
          className="mono"
          style={{
            fontSize: big ? 9 : 7,
            letterSpacing: '0.18em',
            color: 'var(--muted)',
            whiteSpace: 'nowrap',
          }}
        >
          EST · 2024 · NEVER MISS AN EP
        </div>
      </div>
    </div>
  );

  if (!href) return inner;
  return (
    <Link href={href} aria-label="Animephile home" style={{ color: 'inherit', flexShrink: 0 }}>
      {inner}
    </Link>
  );
}
