import type { Payout } from "@prisma/client";

/**
 * Payment-provider abstraction (spec §39). Today every method is settled
 * manually by staff, who record the external transaction id. Automated
 * providers (Wise, PayPal Payouts, Stripe Connect, crypto) implement `send`
 * and are registered below — nothing else in the payout flow changes.
 */
export interface PaymentProvider {
  readonly id: string;
  readonly automated: boolean;
  /** Initiates a transfer. Returns the provider's transaction id. */
  send?(payout: Payout, destination: string): Promise<{ transactionId: string }>;
}

class ManualProvider implements PaymentProvider {
  readonly automated = false;
  constructor(readonly id: string) {}
}

const registry = new Map<string, PaymentProvider>();

export function getPaymentProvider(method: string): PaymentProvider {
  return registry.get(method) ?? new ManualProvider(method);
}

export function registerPaymentProvider(p: PaymentProvider) {
  registry.set(p.id, p);
}
