/**
 * Raw pricing constants in plain ESM so they can be shared across the two
 * worlds that need them:
 *   - the app / TypeScript (via src/lib/pricing.ts, which re-exports these), and
 *   - the build-time SEO meta (scripts/routeMeta.mjs), which is plain node ESM
 *     and cannot import a .ts file.
 *
 * This is the single source of truth for the headline price. Change it here and
 * both the rendered site and the prerendered <meta>/JSON-LD update together.
 *
 * There are deliberately no per-currency or per-locale variants below. The
 * Stripe plan is denominated in USD only, so every page quotes the USD rate in
 * this one format, the Spanish pages included. If native EUR billing ships, the
 * euro price becomes its own constant at that point.
 */

/** Fil One storage price, in USD per TB per month. */
export const PRICE_PER_TB = 5.99;

/** The numeric amount as a string, for structured data (e.g. JSON-LD price). */
export const PRICE_AMOUNT = PRICE_PER_TB.toFixed(2);

/** The bare price with currency symbol, e.g. "$5.99". */
export const PRICE_DISPLAY = `$${PRICE_AMOUNT}`;

/** The short per-TB rate, e.g. "$5.99/TB". */
export const PRICE_PER_TB_SHORT = `${PRICE_DISPLAY}/TB`;

/** The full per-TB rate for inline copy, e.g. "$5.99/TB/month". */
export const PRICE_PER_TB_MONTH = `${PRICE_DISPLAY}/TB/month`;

/**
 * Competitor storage list rates, in USD per TB per month. They live here, not in
 * pricing.ts, because the /lp/price description quotes them. Recheck them along
 * with the other rates (see RATES_CHECKED_ON in pricing.ts).
 */
export const WASABI_PRICE_PER_TB = 7.99;
export const BACKBLAZE_PRICE_PER_TB = 6.95;

/**
 * Monthly account minimum, in USD. Billed from Stripe, not derived from the
 * per-TB rate, so the two can change independently.
 */
export const MONTHLY_MINIMUM = 5.99;

/** The minimum with currency symbol, e.g. "$5.99". */
export const MONTHLY_MINIMUM_DISPLAY = `$${MONTHLY_MINIMUM.toFixed(2)}`;
