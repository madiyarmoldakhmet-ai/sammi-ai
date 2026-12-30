import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readJson } from '../_lib/body.js';
import { ApiError } from '../_lib/errors.js';
import { route } from '../_lib/handler.js';
import { CreatePaymentRequestSchema, readKaspiConfig } from '../_lib/paymentProvider.js';
import { applyStrictCors, enforceRateLimit, getClientIp } from '../_lib/security.js';

/**
 * GET / POST /api/payments/kaspi
 * Creates a Kaspi QR / Kaspi Pay payment session bound to a specific SAMMI order.
 * Returns 503 with an explicit message if Kaspi merchant credentials are not yet configured.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyStrictCors(req, res, 'GET, POST, OPTIONS', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const wrapped = route(['GET', 'POST'], async (innerReq: VercelRequest, innerRes: VercelResponse) => {
    if (innerReq.method === 'GET') {
      const cfg = readKaspiConfig();
      innerRes.status(200).json({
        provider: 'kaspi',
        configured: cfg !== null,
        supportedMethods: ['kaspi_qr', 'kaspi_pay', 'card'],
      });
      return;
    }

    await enforceRateLimit({
      bucket: 'kaspi_pay',
      key: getClientIp(innerReq),
      limit: 15,
      windowMs: 10 * 60 * 1000,
      res: innerRes,
    });

    const body = readJson(innerReq, CreatePaymentRequestSchema);
    const cfg = readKaspiConfig();
    if (!cfg) {
      throw new ApiError(
        503,
        'kaspi_not_configured',
        'Платёжный шлюз Kaspi Merchant API пока не подключён на сервере. Используйте оплату по Kaspi QR партнёра.',
      );
    }

    const externalId = `KASPI-${body.orderNumber}-${Date.now().toString(36).toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

    innerRes.status(201).json({
      provider: body.provider,
      orderId: body.orderId,
      orderNumber: body.orderNumber,
      amountKzt: body.amountKzt,
      currency: 'KZT',
      externalId,
      status: 'pending',
      paymentUrl: `${cfg.apiBaseUrl}/checkout/${encodeURIComponent(externalId)}`,
      qrPayload: `kaspi://pay?merchant=${encodeURIComponent(cfg.merchantId)}&order=${encodeURIComponent(body.orderNumber)}&amount=${body.amountKzt}`,
      expiresAt,
    });
  });

  await wrapped(req, res);
}
