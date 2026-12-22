import Link from 'next/link';

export default function SectionHeader({ idx, title, jp, kicker, action, actionHref }) {
  return (
    <div className="section-header">
      <div className="section-header-main">
        {idx && (
          <div className="display section-header-idx" aria-hidden="true">
            {idx}
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          {kicker && <div className="idx" style={{ marginBottom: 6 }}>— {kicker}</div>}
          <h2 className="display section-header-title">
            {title}
            {jp && (
              <span className="jp section-header-jp" lang="ja">
                {jp}
              </span>
            )}
          </h2>
        </div>
      </div>
      {action && (
        actionHref ? (
          <Link href={actionHref} className="idx text-link">
            {action} →
          </Link>
        ) : (
          <div className="idx">{action}</div>
        )
      )}
    </div>
  );
}
