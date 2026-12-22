// Inline "LOADING" line with ticking dots. `block` centers it in a padded area.
export default function Loading({ label = 'LOADING', block = true, style }) {
  return (
    <p
      className={`idx loader${block ? ' loader-block' : ''}`}
      role="status"
      aria-live="polite"
      style={style}
    >
      {label}
      <span className="loader-dots" aria-hidden="true">
        <span>.</span>
        <span>.</span>
        <span>.</span>
      </span>
    </p>
  );
}
