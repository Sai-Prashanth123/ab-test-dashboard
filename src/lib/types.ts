/** Canonical numeric fields a data row can carry. */
export type NumericField =
  | 'visitors'
  | 'add_to_carts'
  | 'checkouts'
  | 'orders'
  | 'revenue'
  | 'refunds'
  | 'refund_amount'
  | 'rebills';

export type OptionalField = 'date' | 'add_to_carts' | 'checkouts' | 'refunds' | 'refund_amount' | 'rebills';

/** One validated input row (one variant, optionally one day). */
export interface DataRow {
  /** 1-based line number in the source file (CSV: header is line 1). */
  line: number;
  variant: string;
  date: string | null;
  visitors: number;
  orders: number;
  revenue: number;
  add_to_carts: number;
  checkouts: number;
  refunds: number;
  refund_amount: number;
  rebills: number;
}

/**
 * Per-variant sums. Optional fields are `null` when the column is absent from
 * the file, so metrics that need them show "—" instead of a fake 0.
 */
export interface VariantTotals {
  variant: string;
  rows: number;
  visitors: number;
  orders: number;
  revenue: number;
  add_to_carts: number | null;
  checkouts: number | null;
  refunds: number | null;
  refund_amount: number | null;
  rebills: number | null;
}

export type MetricFormat = 'integer' | 'percent' | 'currency' | 'decimal';

export interface Metric {
  id: string;
  label: string;
  /** Shown as a tooltip. */
  description: string;
  /** Return null when the value is undefined (e.g. division by zero). */
  compute: (agg: VariantTotals) => number | null;
  format: MetricFormat;
  higherIsBetter: boolean;
  /**
   * Optional: metric is a proportion (successes / trials) and can be tested
   * with a two-proportion z-test.
   */
  proportion?: {
    successes: (agg: VariantTotals) => number | null;
    trials: (agg: VariantTotals) => number | null;
  };
  /**
   * Optional: a volume / traffic-split metric (e.g. visitors). Lift is shown,
   * but it is never called better/worse and no "best" is highlighted.
   */
  neutral?: boolean;
  /** Optional: explains why no significance test is shown for this metric. */
  noSignificanceReason?: string;
}

export type IssueSeverity = 'error' | 'warning';

export interface RowIssue {
  line: number;
  severity: IssueSeverity;
  /** Short reason code, used to group counts in the summary. */
  code: string;
  message: string;
  variant?: string;
}

export interface LoadResult {
  fileName: string;
  totalRows: number;
  rows: DataRow[];
  issues: RowIssue[];
  /** Rows that were dropped because of at least one error. */
  droppedRows: number;
  /** Optional canonical fields present in the file. */
  presentFields: Set<OptionalField>;
  /** Unmapped columns in the file (ignored, but reported). */
  ignoredColumns: string[];
  /** Fatal problem (missing required column, unparseable file). */
  fatal: string | null;
}
