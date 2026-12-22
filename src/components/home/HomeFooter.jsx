export default function HomeFooter() {
  return (
    <footer className="site-footer">
      <div className="scan-rule" style={{ marginBottom: 18 }} />
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px 20px',
          flexWrap: 'wrap',
        }}
      >
        <div className="display" style={{ fontSize: 'clamp(22px, 5vw, 28px)' }}>
          ANIMEPHILE{' '}
          <span className="jp" lang="ja" style={{ fontSize: 22, color: 'var(--vermilion)' }}>
            愛フィル
          </span>
        </div>
        <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
          BUILT BY FANS · POWERED BY MAL · NO ADS · NO TRACKING
        </div>
      </div>
    </footer>
  );
}
