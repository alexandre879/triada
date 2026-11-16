/* Star rating display (product cards, product page, reviews). */
export const STAR = 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z';


/** 0–5 stars, partly filled for averages like 4.6. */
export function Stars({ value = 0, size = 16, label }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  const row = fill => (
    <span className="stars-row">
      {[0, 1, 2, 3, 4].map(i => <svg key={i} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={STAR} fill={fill} /></svg>)}
    </span>
  );
  return (
    <span className="stars" role="img" aria-label={label || `${value} / 5`}>
      {row('var(--line-3)')}
      <span className="stars-fill" style={{ width: `${pct}%` }}>{row('var(--gold)')}</span>
    </span>
  );
}
