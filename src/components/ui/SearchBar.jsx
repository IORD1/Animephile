import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';

export default function SearchBar({
  placeholder = 'Search anime...',
  wide = false,
  initialValue = '',
  enabled = true,
  shortcut = true,
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [isMac, setIsMac] = useState(false);
  const inputRef = useRef(null);

  // Keep the box in step with the URL (e.g. a second search from the nav bar).
  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  // Runs before paint, so the hint never flashes the wrong modifier key.
  useLayoutEffect(() => {
    setIsMac(/Mac|iPhone|iPad/i.test(window.navigator.platform || window.navigator.userAgent || ''));
  }, []);

  useEffect(() => {
    if (!enabled || !shortcut) return undefined;
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        const input = inputRef.current;
        // Skip instances hidden by a breakpoint (desktop bar on phones, etc.).
        if (!input || input.offsetParent === null) return;
        e.preventDefault();
        input.focus();
        input.select();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, shortcut]);

  function onSubmit(e) {
    e.preventDefault();
    const q = value.trim();
    if (!enabled || !q) return;
    inputRef.current?.blur();
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <form
      className={`searchbar${wide ? ' searchbar-wide' : ''}`}
      onSubmit={onSubmit}
      role="search"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <line x1="21" y1="21" x2="16.5" y2="16.5" />
      </svg>
      <input
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label="Search anime"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        disabled={!enabled}
      />
      {shortcut && (
        <kbd className="mono searchbar-kbd" aria-hidden="true">
          {isMac ? '⌘ K' : 'CTRL K'}
        </kbd>
      )}
    </form>
  );
}
