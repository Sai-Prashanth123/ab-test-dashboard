import { formatPValue } from '../lib/format';
import type { ZTestResult } from '../lib/stats';

export default function SigBadge({ result }: { result: ZTestResult }) {
  const cls =
    result.label === 'Significant (95%)' ? 'sig sig-yes' : result.label === 'Not significant' ? 'sig sig-no' : 'sig sig-na';
  const tip =
    result.label === 'Not enough data'
      ? 'Needs at least 100 visitors and 5 orders in both variants.'
      : `Two-sided pooled two-proportion z-test, z = ${result.z?.toFixed(2)}`;
  return (
    <span className={cls} title={tip}>
      {result.label}
      {result.pValue !== null && <span className="sig-p"> · {formatPValue(result.pValue)}</span>}
    </span>
  );
}
