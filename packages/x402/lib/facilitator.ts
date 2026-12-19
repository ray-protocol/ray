import { HTTPFacilitatorClient } from "@x402/core/server";

export type RayFacilitatorOptions = {
  readonly apiKey: string;
  readonly url: string;
};

export function createFacilitator({ apiKey, url }: RayFacilitatorOptions): HTTPFacilitatorClient {
  const headers = { Authorization: `Bearer ${apiKey}` };
  return new HTTPFacilitatorClient({
    url,
    createAuthHeaders: () =>
      Promise.resolve({ verify: headers, settle: headers, supported: headers }),
  });
}
