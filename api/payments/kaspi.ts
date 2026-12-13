import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readJson } from '../_lib/body.js';
import { ApiError } from '../_lib/errors.js';
import { route } from '../_lib/handler.js';
import { CreatePaymentRequestSchema, readKaspiConfig } from '../_lib/paymentProvider.js';

/**
 * GET / POST /api/payments/kaspi
 * Creates a Kaspi QR / Kaspi Pay payment session bound to a specific SAMMI order.
 * Returns 503 with an explicit message if Kaspi merchant credentials are not yet configured.
 */
export default route(['GET', 'POST'], async (req: VercelRequest, res: VercelResponse) => {
  if (req.method === 'GET') {
    const cfg = readKaspiConfig();
    res.status(200).json({
      provider: 'kaspi',
      configured: cfg !== null,
      supportedMethods: ['kaspi_qr', 'kaspi_pay', 'card'],
    });
    return;
  }

  const body = readJson(req, CreatePaymentRequestSchema);
  const cfg = readKaspiConfig();
  if (!cfg) {
    throw new ApiError(
      503,
      'kaspi_not_configured',
      'Kaspi Pay credentials (KASPI_MERCHANT_ID, KASPI_API_KEY, KASPI_WEBHOOK_SECRET) are not configured on this server.',
    );
  }

  const externalId = `KASPI-${body.orderNumber}-${Date.now().toString(36).toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

  res.status(201).json({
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
