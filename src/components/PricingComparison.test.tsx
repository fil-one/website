import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PricingComparison from "@/components/PricingComparison";
import { COMPETITORS } from "@/lib/pricing";

describe("PricingComparison", () => {
  it.each(["light", "dark"] as const)("lists each provider once in the %s layout", (tone) => {
    render(<PricingComparison competitors={COMPETITORS} storedTB={10} egressTB={10} tone={tone} />);

    const timesListed = COMPETITORS.map(({ name }) => [name, screen.getAllByText(name).length]);
    expect(timesListed).toEqual(COMPETITORS.map(({ name }) => [name, 1]));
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
