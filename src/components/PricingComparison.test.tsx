import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PricingComparison from "@/components/PricingComparison";
import { COMPETITORS } from "@/lib/pricing";

describe("PricingComparison", () => {
  it.each(["light", "dark"] as const)("lists each provider once in the %s layout", (tone) => {
    render(<PricingComparison competitors={COMPETITORS} storedTB={10} egressTB={10} tone={tone} />);

    const timesListed = COMPETITORS.map(({ name }) => [name, screen.getAllByText(name).length]);
    expect(timesListed).toEqual(COMPETITORS.map(({ name }) => [name, 1]));
  });

  it("shows each provider's storage, egress and total cost", () => {
    // 40 TB of egress is over Backblaze's free allowance (3x the 10 TB stored), so
    // its storage, egress and total all differ.
    render(<PricingComparison competitors={COMPETITORS} storedTB={10} egressTB={40} />);

    const backblaze = screen.getAllByRole("row").find((row) => within(row).queryByText("Backblaze B2"));
    const costs = within(backblaze!)
      .getAllByRole("cell")
      .slice(1)
      .map((cell) => cell.textContent);
    expect(costs).toEqual(["Storage$69.50", "Egress$100.00", "Total / month$169.50"]);
  });

  it("names the columns", () => {
    render(<PricingComparison competitors={COMPETITORS} storedTB={10} egressTB={10} />);

    const headers = screen.getAllByRole("columnheader").map((header) => header.textContent);
    expect(headers).toEqual(["Provider", "Storage", "Egress", "Total / month"]);
  });

  it("orders providers from cheapest to most expensive", () => {
    render(<PricingComparison competitors={COMPETITORS} storedTB={10} egressTB={10} />);

    // The first row is the header.
    const providers = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => row.querySelector("span")?.textContent);
    expect(providers).toEqual(["Fil One", "Backblaze B2", "Wasabi", "Cloudflare R2", "AWS S3"]);
  });
});
