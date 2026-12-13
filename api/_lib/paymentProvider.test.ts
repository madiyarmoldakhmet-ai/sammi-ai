import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CreatePaymentRequestSchema, readKaspiConfig, verifyKaspiWebhookSignature } from './paymentProvider';

describe('Kaspi payment provider', () => {
  it('returns null when Kaspi env vars are missing', () => {
    expect(readKaspiConfig({})).toBeNull();
  });

  it('reads config when all required env vars are present', () => {
    const cfg = readKaspiConfig({
      KASPI_MERCHANT_ID: 'M123',
      KASPI_API_KEY: 'key-xyz',
      KASPI_WEBHOOK_SECRET: 'sec-123',
    });
    expect(cfg?.merchantId).toBe('M123');
    expect(cfg?.apiBaseUrl).toContain('kaspi');
  });

  it('verifies valid HMAC-SHA256 webhook signatures and rejects tampered payloads', () => {
    const secret = 'test-webhook-secret';
    const payload = JSON.stringify({ orderNumber: 'SAMMI-20261213-1042', status: 'paid' });
    const sig = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');

    expect(verifyKaspiWebhookSignature(payload, sig, secret)).toBe(true);
    expect(verifyKaspiWebhookSignature(`${payload} `, sig, secret)).toBe(false);
    expect(verifyKaspiWebhookSignature(payload, '00'.repeat(32), secret)).toBe(false);
  });

  it('validates CreatePaymentRequestSchema strictly', () => {
    expect(
      CreatePaymentRequestSchema.safeParse({
        orderId: 'ord-123',
        orderNumber: 'SAMMI-20261213-1042',
        amountKzt: 42500,
        provider: 'kaspi_qr',
      }).success,
    ).toBe(true);

    expect(
      CreatePaymentRequestSchema.safeParse({
        orderId: 'ord-123',
        orderNumber: 'INVALID-123',
        amountKzt: 0,
        provider: 'kaspi_qr',
      }).success,
    ).toBe(false);
  });

  it('Stage 10 migration enables RLS on every new table', () => {
    const sqlPath = path.resolve(process.cwd(), 'supabase/migrations/20261213000000_sammi_platform.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    for (const table of ['fabrics', 'buyer_measurements', 'buyer_addresses', 'favorites', 'orders', 'order_items', 'payments']) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    }
    expect(sql).toContain('pending_confirmation');
    expect(sql).toContain('sent_to_production');
    expect(sql).toContain('delivered');
  });
});
