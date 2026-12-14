import type { TrustDocument } from "@/lib/formRequests";

/**
 * Documents a reviewer can request. `value` is the `?doc=` slug the trust page
 * links with, and the value sent to the forms endpoint.
 */
export const TRUST_DOCUMENTS: { value: TrustDocument; label: string }[] = [
  { value: "dpa", label: "Data processing agreement (DPA)" },
  { value: "baa", label: "Business Associate Agreement (BAA)" },
];

export const trustRequestHref = (doc: string) => `/trust/request?doc=${doc}`;
