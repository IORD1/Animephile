import { useSubscriptions } from '@/lib/useSubscriptions';

// Follow / following button used on every card and row. It reads the shared
// subscriptions store, so following something on one card updates all of them.
// Safe to place inside a <Link>: clicks never trigger the parent navigation.
export default function FollowButton({
  malId,
  title,
  item,
  size = 'sm',
  compact = false,
  primary = false,
  block = false,
  followLabel = '+ FOLLOW',
  followingLabel = '✓ FOLLOWING',
}) {
  const { isFollowing, follow, pending } = useSubscriptions();
  const followed = isFollowing(malId);
  const busy = !!pending[malId];

  const sizeClass = size === 'lg' ? 'btn-lg' : size === 'xs' ? 'btn-xs' : size === 'md' ? '' : 'btn-sm';
  const className = [
    'btn',
    sizeClass,
    followed ? 'btn-following' : primary ? 'btn-primary' : '',
    block ? 'btn-block' : '',
  ].filter(Boolean).join(' ');

  function onClick(e) {
    e.preventDefault();
    e.stopPropagation();
    if (followed || busy) return;
    follow(malId, title, item);
  }

  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      aria-pressed={followed}
      aria-busy={busy}
      aria-label={followed ? `Following ${title}` : `Follow ${title}`}
      title={followed ? 'You follow this. Manage it under My Subs.' : undefined}
    >
      {busy ? (compact ? '…' : 'FOLLOWING…') : followed ? (compact ? '✓' : followingLabel) : followLabel}
    </button>
  );
}
