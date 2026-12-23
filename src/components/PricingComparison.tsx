import { bandedCost, type Competitor } from "@/lib/pricing";

export type { Competitor };

export type PricingComparisonTone = "light" | "dark";

interface PricingComparisonProps {
  competitors: Competitor[];
  /** TB of data stored per month */
  storedTB: number;
  /** TB of egress per month */
  egressTB: number;
  /**
   * "light" (default): a table on a white section, cards on mobile. "dark": a rows-on-
   * navy layout for the SpaceCard calculator, where the Fil One row is a solid
   * brand bar.
   */
  tone?: PricingComparisonTone;
}

/** One competitor with its monthly costs resolved for the current inputs. */
type ComparisonRow = Competitor & {
  storage: number;
  egress: number;
  total: number;
};

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Deliberately restrained: neutral zinc for every figure (no green/red), with
// weight marking the Fil One row and brand-600 reserved for its total.
const costClass = (r: ComparisonRow) =>
  r.isFilOne ? "text-zinc-950 font-semibold" : "text-zinc-600 font-normal";

const totalClass = (r: ComparisonRow) =>
  r.isFilOne ? "font-bold text-brand-600 md:font-semibold" : "font-bold text-zinc-950 md:font-normal md:text-zinc-600";

const ProviderLabel = ({ row }: { row: ComparisonRow }) => (
  <div className="flex items-center gap-2 flex-wrap">
    <span className={`text-body-lg ${row.isFilOne ? "font-semibold" : "font-medium"} text-zinc-950`}>
      {row.name}
    </span>
    {row.region && <span className="font-sans text-small text-zinc-600">{row.region}</span>}
  </div>
);

/** Resolve every provider's monthly cost for the inputs, cheapest first. */
const resolveRows = (competitors: Competitor[], storedTB: number, egressTB: number): ComparisonRow[] =>
  competitors
    .map((c) => {
      const storage = bandedCost(storedTB, c.storagePricePerTB, c.storageTiers);
      const freeEgressTB = (c.freeEgressTB ?? 0) + (c.freeEgressMultiplier ?? 0) * storedTB;
      const billableEgressTB = Math.max(0, egressTB - freeEgressTB);
      const egress = bandedCost(billableEgressTB, c.egressPricePerTB, c.egressTiers);
      return { ...c, storage, egress, total: storage + egress };
    })
    .sort((a, b) => a.total - b.total);

/** The dark layout: a header row and one bar per provider, Fil One in solid brand. */
const DarkComparison = ({ rows }: { rows: ComparisonRow[] }) => (
  <div className="flex flex-col rounded-2xl border border-white/[0.12] bg-white/[0.04] p-2 font-sans">
    <div className={"hidden grid-cols-[1.6fr_1fr_1fr_1fr] px-4 pb-3 pt-2.5 font-mono text-eyebrow uppercase tracking-[0.06em] text-white/55 md:grid"}>
      <span>Provider</span>
      <span>Storage</span>
      <span>Egress</span>
      <span>Monthly total</span>
    </div>
    {rows.map((r, i) => (
      <div
        key={r.name}
        className={`grid grid-cols-2 gap-y-1 px-4 py-3.5 text-[14.5px] md:grid-cols-[1.6fr_1fr_1fr_1fr] md:gap-y-0 ${
          r.isFilOne ? "rounded-[10px] bg-brand-700 text-white" : `text-white/[0.82] ${i > 0 ? "border-t border-white/10" : ""}`
        }`}
      >
        <span className="col-span-2 font-medium md:col-span-1">
          {r.name}
          {r.region && <span className={`ml-2 text-[12.5px] ${r.isFilOne ? "text-white/80" : "text-white/50"}`}>{r.region}</span>}
        </span>
        <span className="text-[12.5px] text-white/60 md:hidden">Storage</span>
        <span className="text-right font-mono md:text-left">{usd(r.storage)}</span>
        <span className="text-[12.5px] text-white/60 md:hidden">Egress</span>
        <span className="text-right font-mono md:text-left">
          {usd(r.egress)}
        </span>
        <span className="text-[12.5px] text-white/60 md:hidden">Monthly total</span>
        <span className="text-right font-mono font-medium md:text-left">{usd(r.total)}</span>
      </div>
    ))}
  </div>
);

// Rows take their columns from the table, so they stay lined up at any text size.
const LIGHT_ROW = "md:col-span-full md:grid md:grid-cols-subgrid";

interface CostCellProps {
  label: string;
  value: number;
  valueClass: string;
  isTotal?: boolean;
}

/** A cost with its column name, which shows on mobile where there is no header row. */
const CostCell = ({ label, value, valueClass, isTotal = false }: CostCellProps) => (
  <div
    role="cell"
    className={`flex items-center justify-between md:px-5 md:py-5 ${
      isTotal ? "mt-1 border-t border-black/[0.07] pt-2 md:mt-0 md:border-t-0 md:text-body-lg" : "md:text-body"
    }`}
  >
    <span className={`text-zinc-600 md:hidden${isTotal ? " font-semibold" : ""}`}>{label}</span>
    <span className={valueClass}>{usd(value)}</span>
  </div>
);

/**
 * The light layout: one card per provider on mobile, one table from `md` up.
 * Both are the same elements restyled, so each figure is in the page once. The
 * roles are explicit because grid layout drops a real table's semantics.
 */
const LightComparison = ({ rows }: { rows: ComparisonRow[] }) => (
  <div
    role="table"
    aria-label="Monthly cost by provider"
    className="flex flex-col gap-3 font-sans md:grid md:grid-cols-[1.6fr_1fr_1fr_1fr] md:gap-0 md:overflow-x-auto md:rounded-2xl md:border md:border-black/[0.07] md:bg-white md:shadow-elevated"
  >
    <div role="row" className={`hidden border-b border-black/[0.07] ${LIGHT_ROW}`}>
      {["Provider", "Storage", "Egress", "Total / month"].map((h) => (
        <div
          key={h}
          role="columnheader"
          className="px-5 py-4 text-eyebrow font-medium uppercase tracking-[0.06em] text-zinc-600"
        >
          {h}
        </div>
      ))}
    </div>
    {rows.map((r) => (
      <div
        key={r.name}
        role="row"
        className={`flex flex-col gap-2 rounded-2xl border p-4 text-body-sm md:gap-0 md:rounded-none md:border-0 md:border-b md:border-black/[0.07] md:p-0 md:last:border-b-0 ${LIGHT_ROW} ${
          r.isFilOne ? "border-zinc-300 bg-zinc-50" : "border-black/[0.07] bg-white"
        }`}
      >
        <div role="cell" className="mb-1 md:mb-0 md:px-5 md:py-5">
          <ProviderLabel row={r} />
        </div>
        <CostCell label="Storage" value={r.storage} valueClass={costClass(r)} />
        <CostCell label="Egress" value={r.egress} valueClass={costClass(r)} />
        <CostCell label="Total / month" value={r.total} valueClass={totalClass(r)} isTotal />
      </div>
    ))}
  </div>
);

/**
 * Provider cost comparison for the pricing calculator. Resolves each provider's
 * monthly storage/egress/total once and renders them, cheapest first, in the
 * layout for the section's tone.
 */
const PricingComparison = ({ competitors, storedTB, egressTB, tone = "light" }: PricingComparisonProps) => {
  const rows = resolveRows(competitors, storedTB, egressTB);

  return tone === "dark" ? <DarkComparison rows={rows} /> : <LightComparison rows={rows} />;
};

export default PricingComparison;
