/**
 * Payment provider abstraction — swap Manual for Stripe/PayPal later without touching routes.
 */

export type PaymentIntentInput = {
  userId: number;
  tenantId: number;
  planId: number;
  amount: string;
  currency: string;
  metadata?: Record<string, string>;
};

export type PaymentIntentResult = {
  provider: string;
  externalId?: string;
  status: "pending" | "paid" | "failed";
  checkoutUrl?: string;
  raw?: unknown;
};

export interface PaymentProvider {
  readonly name: string;
  createIntent(input: PaymentIntentInput): Promise<PaymentIntentResult>;
  confirm?(externalId: string): Promise<PaymentIntentResult>;
}

/** Manual / bank-transfer style confirmation by Super Admin */
export class ManualPaymentProvider implements PaymentProvider {
  readonly name = "manual";

  async createIntent(input: PaymentIntentInput): Promise<PaymentIntentResult> {
    return {
      provider: this.name,
      status: "pending",
      externalId: `manual-${input.tenantId}-${Date.now()}`,
      raw: input.metadata,
    };
  }
}

let activeProvider: PaymentProvider = new ManualPaymentProvider();

export function getPaymentProvider(): PaymentProvider {
  return activeProvider;
}

export function setPaymentProvider(provider: PaymentProvider) {
  activeProvider = provider;
}
