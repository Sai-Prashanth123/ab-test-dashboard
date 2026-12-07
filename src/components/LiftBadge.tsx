import { formatLift } from '../lib/format';
import type { LiftVerdict } from '../lib/stats';

/** Arrow = direction of change; colour + word = good or bad (respects higherIsBetter). */
export default function LiftBadge({ lift, verdict }: { lift: number | null; verdict: LiftVerdict | 'neutral' | null }) {
  if (lift === null || verdict === null) return <span className="lift lift-none">— no lift</span>;
  const arrow = lift > 0 ? '▲' : lift < 0 ? '▼' : '■';
  return (
    <span className={`lift lift-${verdict}`}>
      <span aria-hidden="true">{arrow}</span> {formatLift(lift)} {verdict !== 'neutral' && <span className="lift-word">{verdict}</span>}
    </span>
  );
}
