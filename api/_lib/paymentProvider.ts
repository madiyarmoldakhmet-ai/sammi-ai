import crypto from 'node:crypto';
import { z } from 'zod';

export const CreatePaymentRequestSchema = z.object({
  orderId: z.string().min(3).max(80),
  orderNumber: z.string().regex(/^SAMMI-\d{8}-\d{4,6}$/),
  amountKzt: z.number().int().min(100).max(50_000_000),
  provider: z.enum(['kaspi_qr', 'kaspi_pay', 'card']),
  customerPhone: z.string().min(6).max(32).optional(),
  returnUrl: z.string().url().optional(),
});

export type CreatePaymentRequest = z.infer<typeof CreatePaymentRequestSchema>;

export interface PaymentIntentResult {
  provider: 'kaspi_qr' | 'kaspi_pay' | 'card';
  externalId: string;
  paymentUrl: string;
  qrPayload?: string;
  status: 'pending';
  expiresAt: string;
}

export interface KaspiConfig {
  merchantId: string;
  apiKey: string;
  webhookSecret: string;
  apiBaseUrl: string;
}

export function readKaspiConfig(env: NodeJS.ProcessEnv = process.env): KaspiConfig | null {
  const merchantId = env.KASPI_MERCHANT_ID?.trim();
  const apiKey = env.KASPI_API_KEY?.trim();
  const webhookSecret = env.KASPI_WEBHOOK_SECRET?.trim();
  if (!merchantId || !apiKey || !webhookSecret) return null;
  return {
    merchantId,
    apiKey,
    webhookSecret,
    apiBaseUrl: env.KASPI_API_BASE_URL?.trim() || 'https://pay.kaspi.kz/api/v1',
  };
}

/**
 * Constant-time HMAC-SHA256 webhook signature verification for Kaspi Pay callbacks.
 * Only a verified webhook (or admin action) may transition an order to payment_status = 'paid'.
 */
export function verifyKaspiWebhookSignature(rawBody: string, signatureHex: string, secret: string): boolean {
  if (!signatureHex || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHex.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
