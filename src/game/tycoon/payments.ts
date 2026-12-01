/**
 * Payment layer for the optional shop. The shop UI only talks to a
 * PaymentProvider; swapping in a real one (Midtrans, Xendit, Stripe, Google
 * Play Billing…) touches nothing else.
 *
 * Production rule: never grant a paid item on the client's word alone. A real
 * provider must confirm the payment on a server (e.g. a Supabase Edge
 * Function receiving the provider's webhook) and only then report "paid".
 *
 * Until a real provider is configured:
 * - development builds use TEST MODE (clearly labelled, no money moves);
 * - production builds show the shop with purchases unavailable.
 */

import type { ShopItem } from "./shop";

export type PurchaseResult = { readonly status: "paid"; readonly receipt: string } | { readonly status: "cancelled" } | { readonly status: "failed"; readonly reason: string };

export interface PaymentProvider {
  /** Shown in the shop footer. */
  readonly name: string;
  /** True when purchases can be made at all. */
  readonly available: boolean;
  /** Test mode: no real money moves (shown as a banner). */
  readonly testMode: boolean;
  purchase(item: ShopItem): Promise<PurchaseResult>;
}

/** Development only: confirms instantly after the player OKs a test dialog. */
export class TestProvider implements PaymentProvider {
  readonly name = "Test mode";
  readonly available = true;
  readonly testMode = true;

  constructor(private readonly confirm: (item: ShopItem) => Promise<boolean>) {}

  async purchase(item: ShopItem): Promise<PurchaseResult> {
    const ok = await this.confirm(item);
    return ok ? { status: "paid", receipt: `test-${item.id}-${Date.now()}` } : { status: "cancelled" };
  }
}

/** Production default until a real provider is wired in. */
export class UnavailableProvider implements PaymentProvider {
  readonly name = "—";
  readonly available = false;
  readonly testMode = false;

  purchase(): Promise<PurchaseResult> {
    return Promise.resolve({ status: "failed", reason: "unavailable" });
  }
}

let provider: PaymentProvider | null = null;

/** Install the provider (main.ts does this once at start-up). */
export function setPaymentProvider(p: PaymentProvider): void {
  provider = p;
}

export function paymentProvider(): PaymentProvider {
  return provider ?? new UnavailableProvider();
}

/** Rupiah price label, e.g. "Rp 15.000". */
export function priceLabel(idr: number): string {
  return `Rp ${idr.toLocaleString("id-ID")}`;
}
