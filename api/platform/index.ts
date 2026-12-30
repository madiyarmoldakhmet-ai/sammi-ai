import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { readJson } from '../_lib/body.js';
import { ApiError } from '../_lib/errors.js';
import { route } from '../_lib/handler.js';
import {
  SAMMI_COMMISSION_RATE,
  calculateSammiCommission,
  formatPublicOrderCode,
  indexToPartnerCode,
} from '../_lib/partnerCodes.js';
import {
  SAMMI_OWNER_EMAIL,
  ensureSchema,
  generateId,
  generateOrderNumber,
  getSql,
  hashPassword,
  isDatabaseConfigured,
  normalizeContact,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../_lib/platformDb.js';
import {
  applyStrictCors,
  enforceRateLimit,
  getClientIp,
  maskOrderPiiForGuest,
  sanitizeExternalUrl,
  sanitizeMediaUrl,
  sanitizeText,
  timingSafeStringEqual,
} from '../_lib/security.js';

function sanitizeMediaArray(items: unknown, maxItems = 20): string[] {
  if (!Array.isArray(items)) return [];
  const out: string[] = [];
  for (const item of items) {
    if (out.length >= maxItems) break;
    const clean = sanitizeMediaUrl(item);
    if (clean) out.push(clean);
  }
  return out;
}

function sanitizeProductPhotos(items: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(items)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const item of items) {
    if (out.length >= 20) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const cleanUrl = sanitizeMediaUrl(rec.url);
    if (!cleanUrl) continue;
    out.push({
      ...rec,
      url: cleanUrl,
      alt: sanitizeText(rec.alt, 160),
    });
  }
  return out;
}

function sanitizeAtelierPortfolio(items: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(items)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const item of items) {
    if (out.length >= 30) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const cleanImg = sanitizeMediaUrl(rec.imageUrl ?? rec.url);
    if (!cleanImg) continue;
    out.push({
      ...rec,
      imageUrl: cleanImg,
      title: sanitizeText(rec.title, 120),
    });
  }
  return out;
}

interface DbUserRow {
  id: string;
  contact_norm: string;
  email: string;
  phone: string;
  name: string;
  password_hash: string | null;
  role: 'buyer' | 'seller' | 'atelier' | 'admin';
  city: string;
  status: 'active' | 'blocked';
  orders_count: number;
  saved_standard_size: string;
  saved_measurements: Record<string, unknown>;
  addresses: unknown[];
  favorites: string[];
  has_seen_size_prompt: boolean;
  profile_extra?: Record<string, unknown> | null;
  created_at: string;
}

function toPublicUserSummary(row: DbUserRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.contact_norm === SAMMI_OWNER_EMAIL ? 'admin' : row.role,
    city: row.city,
    status: row.status,
    ordersCount: row.orders_count,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function toMePayload(row: DbUserRow) {
  const role = row.contact_norm === SAMMI_OWNER_EMAIL ? 'admin' : row.role;
  const extra = (row.profile_extra && typeof row.profile_extra === 'object' ? row.profile_extra : {}) as Record<
    string,
    unknown
  >;
  return {
    id: row.id,
    contact: row.email !== '—' ? row.email : row.phone,
    contactNorm: row.contact_norm,
    nickname: row.name,
    role,
    email: row.email === '—' ? '' : row.email,
    phone: row.phone === '—' ? '' : row.phone,
    city: row.city,
    status: row.status,
    hasSeenSizePrompt: row.has_seen_size_prompt,
    gender: extra.gender === 'female' || extra.gender === 'male' ? extra.gender : undefined,
    weightKg: typeof extra.weightKg === 'number' && Number.isFinite(extra.weightKg) ? extra.weightKg : undefined,
    avatarUrl: typeof extra.avatarUrl === 'string' && extra.avatarUrl ? extra.avatarUrl : undefined,
    facePhotoUrl: typeof extra.facePhotoUrl === 'string' && extra.facePhotoUrl ? extra.facePhotoUrl : undefined,
    savedStandardSize: row.saved_standard_size || 'M',
    savedMeasurements: row.saved_measurements || {},
    addresses: Array.isArray(row.addresses) ? row.addresses : [],
    favorites: Array.isArray(row.favorites) ? row.favorites : [],
    createdAt: new Date(row.created_at).toISOString(),
  };
}

async function resolveAuthUser(req: VercelRequest): Promise<DbUserRow | null> {
  const authHeader = req.headers.authorization;
  const payload = verifySessionToken(typeof authHeader === 'string' ? authHeader : null);
  if (!payload) return null;
  const sql = getSql();
  const rows = (await sql`
    SELECT * FROM sammi_users WHERE id = ${payload.uid} LIMIT 1
  `) as DbUserRow[];
  const user = rows[0] ?? null;
  if (!user || user.status !== 'active') return null;
  if (user.contact_norm === SAMMI_OWNER_EMAIL) {
    user.role = 'admin';
  }
  return user;
}

function requireUser(user: DbUserRow | null): DbUserRow {
  if (!user) {
    throw new ApiError(401, 'unauthorized', 'Войдите в аккаунт для выполнения этого действия.');
  }
  return user;
}

function requireAdmin(user: DbUserRow | null): DbUserRow {
  const u = requireUser(user);
  if (u.role !== 'admin') {
    throw new ApiError(403, 'forbidden', `Доступ разрешён только главному администратору (${SAMMI_OWNER_EMAIL}).`);
  }
  return u;
}

function requirePartner(user: DbUserRow | null): DbUserRow {
  const u = requireUser(user);
  if (u.role !== 'admin' && u.role !== 'atelier' && u.role !== 'seller') {
    throw new ApiError(
      403,
      'partner_required',
      `Размещение товаров доступно партнёрам SAMMI. Для получения прав напишите на ${SAMMI_OWNER_EMAIL}.`,
    );
  }
  return u;
}

async function logAudit(actorContact: string, action: string, summary: string, targetId?: string): Promise<void> {
  try {
    const sql = getSql();
    await sql`
      INSERT INTO sammi_audit_logs (id, actor_contact, action, target_id, summary)
      VALUES (${generateId('aud')}, ${actorContact}, ${action}, ${targetId ?? null}, ${summary})
    `;
  } catch {
    // Non-blocking audit write
  }
}

async function syncOrderCommission(orderId: string, orderData: Record<string, unknown>, paymentStatus: string): Promise<void> {
  const sql = getSql();
  const now = new Date().toISOString();
  if (paymentStatus === 'paid') {
    const totalKzt = Number(orderData.totalKzt) || 0;
    const { commissionKzt, partnerNetKzt } = calculateSammiCommission(totalKzt);
    const partnerId = String(orderData.atelierId || 'partner');
    const partnerName = String(orderData.atelierName || 'Партнёр SAMMI');
    const rec = {
      id: generateId('com'),
      orderId,
      orderNumber: String(orderData.orderNumber || ''),
      publicOrderCode: typeof orderData.publicOrderCode === 'string' ? orderData.publicOrderCode : undefined,
      partnerId,
      partnerName,
      orderTotalKzt: totalKzt,
      commissionRate: SAMMI_COMMISSION_RATE,
      commissionKzt,
      partnerNetKzt,
      status: 'accrued',
      createdAt: now,
      updatedAt: now,
    };
    // UNIQUE (order_id) guarantees zero duplicate commission accrual!
    await sql`
      INSERT INTO sammi_commissions (id, order_id, partner_id, data, status)
      VALUES (${rec.id}, ${orderId}, ${partnerId}, ${JSON.stringify(rec)}::jsonb, 'accrued')
      ON CONFLICT (order_id) DO NOTHING
    `;
  } else if (paymentStatus === 'refunded') {
    await sql`
      UPDATE sammi_commissions
      SET status = 'reversed',
          data = jsonb_set(jsonb_set(data, '{status}', '"reversed"'::jsonb), '{updatedAt}', ${JSON.stringify(now)}::jsonb),
          updated_at = NOW()
      WHERE order_id = ${orderId}
    `;
  }
}

async function buildSnapshot(user: DbUserRow | null, guestOrderNumber?: string, guestQrToken?: string) {
  const sql = getSql();
  const isAdmin = user?.role === 'admin';

  const productRows = (await sql`
    SELECT data FROM sammi_products ORDER BY created_at DESC LIMIT 200
  `) as Array<{ data: Record<string, unknown> }>;

  const atelierRows = isAdmin
    ? ((await sql`SELECT data FROM sammi_ateliers ORDER BY created_at DESC LIMIT 200`) as Array<{
        data: Record<string, unknown>;
      }>)
    : user
      ? ((await sql`
          SELECT data FROM sammi_ateliers
          WHERE verification_status = 'approved' OR owner_contact_norm = ${user.contact_norm}
          ORDER BY created_at DESC LIMIT 200
        `) as Array<{ data: Record<string, unknown> }>)
      : ((await sql`
          SELECT data FROM sammi_ateliers
          WHERE verification_status = 'approved'
          ORDER BY created_at DESC LIMIT 200
        `) as Array<{ data: Record<string, unknown> }>);

  const fabricRows = (await sql`
    SELECT data FROM sammi_fabrics WHERE active = TRUE ORDER BY created_at DESC LIMIT 200
  `) as Array<{ data: Record<string, unknown> }>;

  // Determine owned atelier IDs so atelier owners see incoming orders assigned to them
  const ownedAtelierIds: string[] = [];
  if (user && !isAdmin) {
    const ownedRows = (await sql`
      SELECT id FROM sammi_ateliers WHERE owner_contact_norm = ${user.contact_norm}
    `) as Array<{ id: string }>;
    for (const r of ownedRows) ownedAtelierIds.push(r.id);
  }

  let orderRows: Array<{ id: string; data: Record<string, unknown> }> = [];
  if (isAdmin) {
    orderRows = (await sql`
      SELECT id, data FROM sammi_orders ORDER BY created_at DESC LIMIT 300
    `) as Array<{ id: string; data: Record<string, unknown> }>;
  } else if (user) {
    orderRows = (await sql`
      SELECT id, data FROM sammi_orders
      WHERE buyer_user_id = ${user.id}
         OR buyer_contact_norm = ${user.contact_norm}
         OR atelier_id = ANY(${ownedAtelierIds})
      ORDER BY created_at DESC LIMIT 200
    `) as Array<{ id: string; data: Record<string, unknown> }>;
  } else if (guestOrderNumber) {
    const rawGuestRows = (await sql`
      SELECT id, data FROM sammi_orders WHERE order_number = ${guestOrderNumber} LIMIT 5
    `) as Array<{ id: string; data: Record<string, unknown> }>;
    orderRows = rawGuestRows.map((row) => {
      const storedToken = typeof row.data.qrToken === 'string' ? row.data.qrToken : '';
      const hasValidToken = Boolean(guestQrToken && storedToken && timingSafeStringEqual(guestQrToken, storedToken));
      return {
        id: row.id,
        data: hasValidToken ? row.data : maskOrderPiiForGuest(row.data),
      };
    });
  }

  const orderIds = orderRows.map((o) => o.id);
  let paymentRows: Array<{ data: Record<string, unknown> }> = [];
  if (isAdmin) {
    paymentRows = (await sql`
      SELECT data FROM sammi_payments ORDER BY created_at DESC LIMIT 300
    `) as Array<{ data: Record<string, unknown> }>;
  } else if (orderIds.length > 0) {
    paymentRows = (await sql`
      SELECT data FROM sammi_payments WHERE order_id = ANY(${orderIds}) ORDER BY created_at DESC
    `) as Array<{ data: Record<string, unknown> }>;
  }

  const userRows = isAdmin
    ? ((await sql`SELECT * FROM sammi_users ORDER BY created_at DESC LIMIT 300`) as DbUserRow[])
    : [];

  const designRows = user
    ? ((await sql`
        SELECT data FROM sammi_designs WHERE user_id = ${user.id} ORDER BY updated_at DESC LIMIT 100
      `) as Array<{ data: Record<string, unknown> }>)
    : [];

  // Multi-atelier tailoring requests with STRICT privacy: ateliers NEVER see competitors' offers!
  let tailoringRequests: Record<string, unknown>[] = [];
  if (isAdmin) {
    const reqRows = (await sql`
      SELECT data FROM sammi_tailoring_requests ORDER BY updated_at DESC LIMIT 200
    `) as Array<{ data: Record<string, unknown> }>;
    tailoringRequests = reqRows.map((r) => r.data);
  } else if (user) {
    const reqRows = (await sql`
      SELECT data FROM sammi_tailoring_requests ORDER BY updated_at DESC LIMIT 200
    `) as Array<{ data: Record<string, unknown> }>;
    const ownedSet = new Set(ownedAtelierIds);
    for (const r of reqRows) {
      const reqData = r.data as Record<string, unknown>;
      const isBuyerOwner = reqData.buyerUserId === user.id;
      const allOffers = Array.isArray(reqData.offers) ? (reqData.offers as Array<Record<string, unknown>>) : [];
      if (isBuyerOwner) {
        tailoringRequests.push(reqData);
      } else if (ownedSet.size > 0) {
        const myOffers = allOffers.filter((o) => typeof o.atelierId === 'string' && ownedSet.has(o.atelierId));
        if (myOffers.length > 0) {
          // Strip ALL competitor offers before returning to the atelier!
          tailoringRequests.push({ ...reqData, offers: myOffers });
        }
      }
    }
  }

  // Brands (public active brands for everyone; OWNER sees all including paused/blocked)
  const brandRows = isAdmin
    ? ((await sql`SELECT data FROM sammi_brands ORDER BY created_at DESC LIMIT 200`) as Array<{
        data: Record<string, unknown>;
      }>)
    : user
      ? ((await sql`
          SELECT data FROM sammi_brands
          WHERE status = 'active' OR owner_contact_norm = ${user.contact_norm}
          ORDER BY created_at DESC LIMIT 200
        `) as Array<{ data: Record<string, unknown> }>)
      : ((await sql`
          SELECT data FROM sammi_brands
          WHERE status = 'active'
          ORDER BY created_at DESC LIMIT 200
        `) as Array<{ data: Record<string, unknown> }>);

  const ownedBrandIds: string[] = [];
  if (user && !isAdmin) {
    const ownedB = (await sql`
      SELECT id FROM sammi_brands WHERE owner_contact_norm = ${user.contact_norm}
    `) as Array<{ id: string }>;
    for (const r of ownedB) ownedBrandIds.push(r.id);
  }
  const ownedPartnerIds = Array.from(new Set([...ownedAtelierIds, ...ownedBrandIds, ...(user ? [user.contact_norm] : [])]));

  let commissionRows: Array<{ data: Record<string, unknown> }> = [];
  if (isAdmin) {
    commissionRows = (await sql`
      SELECT data FROM sammi_commissions ORDER BY created_at DESC LIMIT 300
    `) as Array<{ data: Record<string, unknown> }>;
  } else if (user && ownedPartnerIds.length > 0) {
    commissionRows = (await sql`
      SELECT data FROM sammi_commissions WHERE partner_id = ANY(${ownedPartnerIds}) ORDER BY created_at DESC LIMIT 200
    `) as Array<{ data: Record<string, unknown> }>;
  }

  const placementFeeRows = isAdmin
    ? ((await sql`SELECT data FROM sammi_placement_fees ORDER BY created_at DESC LIMIT 200`) as Array<{
        data: Record<string, unknown>;
      }>)
    : [];

  const staffRows = isAdmin
    ? ((await sql`SELECT * FROM sammi_staff ORDER BY created_at DESC LIMIT 100`) as Array<{
        id: string;
        contact_norm: string;
        name: string;
        role_title: string;
        permissions: Record<string, unknown>;
        status: string;
        created_at: string;
      }>)
    : [];

  const auditRows = isAdmin
    ? ((await sql`
        SELECT id, actor_contact, action, target_id, summary, created_at
        FROM sammi_audit_logs ORDER BY created_at DESC LIMIT 100
      `) as Array<{
        id: string;
        actor_contact: string;
        action: string;
        target_id: string | null;
        summary: string;
        created_at: string;
      }>)
    : [];

  let analytics: Record<string, number> | null = null;
  if (isAdmin) {
    const statsRows = (await sql`
      SELECT
        (SELECT count(*)::int FROM sammi_analytics_events) AS total_visitors,
        (SELECT count(*)::int FROM sammi_analytics_events WHERE last_seen_at > NOW() - INTERVAL '5 minutes') AS online_users,
        (SELECT count(*)::int FROM sammi_users) AS registered_users,
        (SELECT COALESCE(SUM(jsonb_array_length(favorites)), 0)::int FROM sammi_users) AS saved_products_count,
        (SELECT count(*)::int FROM sammi_designs) AS saved_designs_count,
        (SELECT count(*)::int FROM sammi_orders) AS total_orders,
        (SELECT count(*)::int FROM sammi_orders WHERE data->>'paymentStatus' = 'paid') AS paid_orders,
        (SELECT count(*)::int FROM sammi_orders WHERE data->>'fulfillmentStatus' = 'delivered') AS completed_orders
    `) as Array<Record<string, number>>;
    const st = statsRows[0] ?? {};
    analytics = {
      totalVisitors: Number(st.total_visitors) || 0,
      onlineUsers: Number(st.online_users) || 0,
      registeredUsers: Number(st.registered_users) || 0,
      savedProductsCount: Number(st.saved_products_count) || 0,
      savedDesignsCount: Number(st.saved_designs_count) || 0,
      totalOrders: Number(st.total_orders) || 0,
      paidOrders: Number(st.paid_orders) || 0,
      completedOrders: Number(st.completed_orders) || 0,
    };
  }

  return {
    dbConnected: true,
    me: user ? toMePayload(user) : null,
    products: productRows.map((r) => r.data),
    ateliers: atelierRows.map((r) => r.data),
    brands: brandRows.map((r) => r.data),
    customFabrics: fabricRows.map((r) => r.data),
    orders: orderRows.map((r) => r.data),
    payments: paymentRows.map((r) => r.data),
    users: isAdmin ? userRows.map(toPublicUserSummary) : user ? [toPublicUserSummary(user)] : [],
    savedDesigns: designRows.map((r) => r.data),
    tailoringRequests,
    commissions: commissionRows.map((r) => r.data),
    placementFees: placementFeeRows.map((r) => r.data),
    staff: staffRows.map((s) => ({
      id: s.id,
      contact: s.contact_norm,
      name: s.name,
      roleTitle: s.role_title,
      permissions: s.permissions || {},
      status: s.status,
      createdAt: new Date(s.created_at).toISOString(),
    })),
    auditLogs: auditRows.map((a) => ({
      id: a.id,
      actorContact: a.actor_contact,
      action: a.action,
      targetId: a.target_id ?? undefined,
      summary: a.summary,
      createdAt: new Date(a.created_at).toISOString(),
    })),
    analytics,
  };
}

const ActionBodySchema = z.object({
  action: z.string().min(1).max(64),
  payload: z.record(z.unknown()).optional().default({}),
});

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyStrictCors(req, res, 'GET, POST, OPTIONS', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const wrapped = route(['GET', 'POST'], async (innerReq, innerRes) => {
    if (!isDatabaseConfigured()) {
      throw new ApiError(503, 'db_not_configured', 'База данных PostgreSQL не настроена на сервере.');
    }

    await ensureSchema();
    const sql = getSql();
    const clientIp = getClientIp(innerReq);
    const authUser = await resolveAuthUser(innerReq);

    if (innerReq.method === 'GET') {
      const qrToken = typeof innerReq.query?.qrToken === 'string' ? innerReq.query.qrToken.trim() : '';
      const orderNum = typeof innerReq.query?.orderNumber === 'string' ? innerReq.query.orderNumber.trim() : undefined;

      if (qrToken && !orderNum) {
        await enforceRateLimit({
          bucket: 'qr_lookup',
          key: clientIp,
          limit: 40,
          windowMs: 10 * 60 * 1000,
          res: innerRes,
        });
        // Protected QR lookup: NEVER exposes buyer PII (name, phone, address)!
        const rows = (await sql`
          SELECT data FROM sammi_orders
          WHERE data->>'qrToken' = ${qrToken} OR order_number = ${qrToken}
          LIMIT 1
        `) as Array<{ data: Record<string, unknown> }>;
        const ord = rows[0]?.data;
        if (!ord) {
          throw new ApiError(404, 'order_not_found', 'Заказ по данному QR-коду не найден.');
        }
        innerRes.status(200).json({
          ok: true,
          order: {
            orderNumber: ord.orderNumber,
            publicOrderCode: ord.publicOrderCode ?? ord.orderNumber,
            orderType: ord.orderType,
            partnerName: ord.atelierName,
            totalKzt: ord.totalKzt,
            paymentStatus: ord.paymentStatus,
            fulfillmentStatus: ord.fulfillmentStatus,
            isPaid: ord.paymentStatus === 'paid',
            isCompleted: ord.fulfillmentStatus === 'delivered',
            createdAt: ord.createdAt,
          },
        });
        return;
      }

      if (orderNum) {
        await enforceRateLimit({
          bucket: 'order_lookup',
          key: clientIp,
          limit: 30,
          windowMs: 10 * 60 * 1000,
          res: innerRes,
        });
      }

      const snapshot = await buildSnapshot(authUser, orderNum, qrToken || undefined);
      innerRes.status(200).json(snapshot);
      return;
    }

    const { action, payload } = readJson(innerReq, ActionBodySchema, 4_000_000);

    // =========================================================================
    // 1. AUTHENTICATION (Register / Login with real scrypt hashes + HMAC token)
    // =========================================================================
    if (action === 'auth_register' || action === 'auth_login') {
      await enforceRateLimit({
        bucket: 'auth_ip',
        key: clientIp,
        limit: 15,
        windowMs: 15 * 60 * 1000,
        res: innerRes,
      });

      const schema = z.object({
        contact: z.string().trim().min(4).max(160),
        password: z.string().min(6, 'Пароль должен быть минимум 6 символов.').max(128),
        nickname: z.string().trim().max(80).optional(),
        gender: z.enum(['female', 'male']).optional(),
        weightKg: z.number().min(25).max(250).optional(),
        savedMeasurements: z.record(z.unknown()).optional(),
      });
      const data = schema.parse(payload);
      const norm = normalizeContact(data.contact);
      const isEmail = data.contact.includes('@');
      const isOwner = norm === SAMMI_OWNER_EMAIL;

      await enforceRateLimit({
        bucket: 'auth_contact',
        key: norm,
        limit: 10,
        windowMs: 15 * 60 * 1000,
        res: innerRes,
      });

      const existingRows = (await sql`
        SELECT * FROM sammi_users WHERE contact_norm = ${norm} LIMIT 1
      `) as DbUserRow[];
      let user = existingRows[0] ?? null;

      if (user) {
        if (user.status === 'blocked') {
          throw new ApiError(403, 'user_blocked', 'Аккаунт заблокирован администратором.');
        }
        if (user.password_hash) {
          if (!verifyPassword(data.password, user.password_hash)) {
            throw new ApiError(401, 'invalid_credentials', 'Неверный логин или пароль. Проверьте данные и попробуйте снова.');
          }
        } else {
          // Never allow unauthenticated first-login claiming of admin/OWNER accounts
          if (isOwner || user.role === 'admin') {
            const expectedBootstrap = process.env.OWNER_BOOTSTRAP_SECRET?.trim();
            const providedBootstrap = typeof payload.bootstrapSecret === 'string' ? payload.bootstrapSecret.trim() : '';
            if (!expectedBootstrap || !providedBootstrap || !timingSafeStringEqual(providedBootstrap, expectedBootstrap)) {
              throw new ApiError(
                403,
                'owner_setup_locked',
                'Первичная активация аккаунта администратора защищена на уровне сервера.',
              );
            }
          }
          // Pre-granted partner account: bind their real password on first sign-in
          const nextHash = hashPassword(data.password);
          const nextName =
            isOwner
              ? user.name
              : data.nickname && data.nickname.length >= 2
                ? sanitizeText(data.nickname, 80)
                : user.name;
          const updated = (await sql`
            UPDATE sammi_users
            SET password_hash = ${nextHash}, name = ${nextName}, updated_at = NOW()
            WHERE id = ${user.id}
            RETURNING *
          `) as DbUserRow[];
          user = updated[0]!;
        }
      } else {
        if (action === 'auth_login') {
          throw new ApiError(
            401,
            'invalid_credentials',
            'Неверный логин или пароль. Проверьте данные или переключитесь на регистрацию.',
          );
        }
        const newId = isOwner ? 'usr-owner-symbat' : generateId('usr');
        const pwHash = hashPassword(data.password);
        const displayName =
          data.nickname && data.nickname.length >= 2
            ? sanitizeText(data.nickname, 80)
            : isOwner
              ? 'Symbat (Главный администратор)'
              : sanitizeText(data.contact.split('@')[0] || 'Пользователь', 80);
        const role = isOwner ? 'admin' : 'buyer';
        const initialExtra: Record<string, unknown> = {};
        if (data.gender) initialExtra.gender = data.gender;
        if (typeof data.weightKg === 'number') initialExtra.weightKg = data.weightKg;
        const initialMeasurements = data.savedMeasurements ?? {};
        const inserted = (await sql`
          INSERT INTO sammi_users (
            id, contact_norm, email, phone, name, password_hash, role, city, status,
            has_seen_size_prompt, saved_measurements, profile_extra
          )
          VALUES (
            ${newId},
            ${norm},
            ${isEmail ? data.contact : '—'},
            ${!isEmail ? data.contact : '—'},
            ${displayName},
            ${pwHash},
            ${role},
            'Алматы',
            'active',
            ${isOwner || Object.keys(initialMeasurements).length > 0},
            ${JSON.stringify(initialMeasurements)}::jsonb,
            ${JSON.stringify(initialExtra)}::jsonb
          )
          RETURNING *
        `) as DbUserRow[];
        user = inserted[0]!;
      }

      const token = signSessionToken(user.id, user.contact_norm);
      const snapshot = await buildSnapshot(user);
      innerRes.status(200).json({ ok: true, token, snapshot });
      return;
    }

    // =========================================================================
    // 2. BUYER PROFILE, EXACT MEASUREMENTS, FAVORITES & ADDRESSES
    // =========================================================================
    if (action === 'update_profile') {
      const u = requireUser(authUser);
      const schema = z.object({
        name: z.string().trim().min(1).max(120).optional(),
        email: z.string().trim().max(160).optional(),
        phone: z.string().trim().max(40).optional(),
        city: z.string().trim().max(80).optional(),
        gender: z.enum(['female', 'male']).optional(),
        weightKg: z.number().min(25).max(250).optional(),
        avatarUrl: z.string().max(3_000_000).optional(),
        facePhotoUrl: z.string().max(3_000_000).optional(),
        savedStandardSize: z.enum(['XS', 'S', 'M', 'L', 'XL', 'XXL']).optional(),
        savedMeasurements: z.record(z.unknown()).optional(),
        addresses: z.array(z.record(z.unknown())).max(20).optional(),
        favorites: z.array(z.string().max(128)).max(200).optional(),
        hasSeenSizePrompt: z.boolean().optional(),
      });
      const p = schema.parse(payload);
      const prevExtra = (u.profile_extra && typeof u.profile_extra === 'object' ? u.profile_extra : {}) as Record<
        string,
        unknown
      >;
      const nextExtra: Record<string, unknown> = { ...prevExtra };
      if (p.gender !== undefined) nextExtra.gender = p.gender;
      if (p.weightKg !== undefined) nextExtra.weightKg = p.weightKg;
      if (p.avatarUrl !== undefined) {
        if (p.avatarUrl === '') {
          delete nextExtra.avatarUrl;
        } else {
          const safeAvatar = sanitizeMediaUrl(p.avatarUrl);
          if (!safeAvatar) throw new ApiError(400, 'invalid_media_url', 'Некорректная ссылка на фото профиля.');
          nextExtra.avatarUrl = safeAvatar;
        }
      }
      if (p.facePhotoUrl !== undefined) {
        if (p.facePhotoUrl === '') {
          delete nextExtra.facePhotoUrl;
        } else {
          const safeFace = sanitizeMediaUrl(p.facePhotoUrl);
          if (!safeFace) throw new ApiError(400, 'invalid_media_url', 'Некорректная ссылка на фото.');
          nextExtra.facePhotoUrl = safeFace;
        }
      }

      const updatedRows = (await sql`
        UPDATE sammi_users
        SET
          name = COALESCE(${p.name ? sanitizeText(p.name, 120) : null}, name),
          email = COALESCE(${p.email ? sanitizeText(p.email, 160) : null}, email),
          phone = COALESCE(${p.phone ? sanitizeText(p.phone, 40) : null}, phone),
          city = COALESCE(${p.city ? sanitizeText(p.city, 80) : null}, city),
          saved_standard_size = COALESCE(${p.savedStandardSize ?? null}, saved_standard_size),
          saved_measurements = COALESCE(${p.savedMeasurements ? JSON.stringify(p.savedMeasurements) : null}::jsonb, saved_measurements),
          addresses = COALESCE(${p.addresses ? JSON.stringify(p.addresses) : null}::jsonb, addresses),
          favorites = COALESCE(${p.favorites ? JSON.stringify(p.favorites) : null}::jsonb, favorites),
          has_seen_size_prompt = COALESCE(${p.hasSeenSizePrompt ?? null}, has_seen_size_prompt),
          profile_extra = ${JSON.stringify(nextExtra)}::jsonb,
          updated_at = NOW()
        WHERE id = ${u.id}
        RETURNING *
      `) as DbUserRow[];
      const fresh = updatedRows[0] ?? u;
      innerRes.status(200).json({ ok: true, me: toMePayload(fresh) });
      return;
    }

    if (action === 'change_password') {
      const u = requireUser(authUser);
      await enforceRateLimit({
        bucket: 'change_pw',
        key: `${u.id}:${clientIp}`,
        limit: 6,
        windowMs: 15 * 60 * 1000,
        res: innerRes,
      });
      const schema = z.object({
        currentPassword: z.string().min(1).max(128),
        newPassword: z.string().min(6, 'Новый пароль должен быть минимум 6 символов.').max(128),
      });
      const p = schema.parse(payload);
      if (u.password_hash && !verifyPassword(p.currentPassword, u.password_hash)) {
        throw new ApiError(401, 'invalid_password', 'Текущий пароль указан неверно.');
      }
      const nextHash = hashPassword(p.newPassword);
      await sql`
        UPDATE sammi_users SET password_hash = ${nextHash}, updated_at = NOW() WHERE id = ${u.id}
      `;
      innerRes.status(200).json({ ok: true });
      return;
    }

    // =========================================================================
    // 3. SAVED DESIGNS (CREATE — STRICT OWNER-ONLY IDOR PROTECTION)
    // =========================================================================
    if (action === 'save_design') {
      const u = requireUser(authUser);
      const design = payload.design as Record<string, unknown> | undefined;
      if (!design || typeof design.id !== 'string' || !/^[a-zA-Z0-9_-]{2,128}$/.test(design.id)) {
        throw new ApiError(400, 'invalid_design', 'Некорректные данные дизайна.');
      }
      const existingRows = (await sql`
        SELECT user_id FROM sammi_designs WHERE id = ${design.id} LIMIT 1
      `) as Array<{ user_id: string }>;
      if (existingRows[0] && existingRows[0].user_id !== u.id && u.role !== 'admin') {
        throw new ApiError(403, 'forbidden', 'Нельзя перезаписывать чужой дизайн.');
      }
      const sanitizedDesign: Record<string, unknown> = { ...design };
      if (typeof sanitizedDesign.referenceImageUrl === 'string' && sanitizedDesign.referenceImageUrl) {
        sanitizedDesign.referenceImageUrl = sanitizeMediaUrl(sanitizedDesign.referenceImageUrl) ?? null;
      }
      if (typeof sanitizedDesign.title === 'string') {
        sanitizedDesign.title = sanitizeText(sanitizedDesign.title, 160);
      }
      await sql`
        INSERT INTO sammi_designs (id, user_id, data, updated_at)
        VALUES (${design.id}, ${u.id}, ${JSON.stringify(sanitizedDesign)}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE
          SET data = ${JSON.stringify(sanitizedDesign)}::jsonb, updated_at = NOW()
          WHERE sammi_designs.user_id = ${u.id} OR ${u.role === 'admin'}
      `;
      innerRes.status(200).json({ ok: true, design: sanitizedDesign });
      return;
    }

    if (action === 'delete_design') {
      const u = requireUser(authUser);
      const designId = typeof payload.designId === 'string' ? payload.designId : '';
      if (!designId) throw new ApiError(400, 'invalid_id', 'Не указан ID дизайна.');
      await sql`DELETE FROM sammi_designs WHERE id = ${designId} AND user_id = ${u.id}`;
      innerRes.status(200).json({ ok: true });
      return;
    }

    // =========================================================================
    // 4. BUY PRODUCTS (STRICTLY PARTNERS & OWNER ONLY + OWNERSHIP GUARD)
    // =========================================================================
    if (action === 'publish_product') {
      const u = requirePartner(authUser);
      const prod = payload.product as Record<string, unknown> | undefined;
      if (
        !prod ||
        typeof prod.title !== 'string' ||
        prod.title.trim().length < 2 ||
        typeof prod.priceKzt !== 'number' ||
        !Number.isFinite(prod.priceKzt) ||
        prod.priceKzt <= 0 ||
        prod.priceKzt > 100_000_000
      ) {
        throw new ApiError(400, 'invalid_product', 'Укажите корректное название и цену товара.');
      }
      const id =
        typeof prod.id === 'string' && /^[a-zA-Z0-9_-]{2,128}$/.test(prod.id.trim())
          ? prod.id.trim()
          : generateId('prod');

      // Prevent IDOR: a partner cannot hijack or overwrite another store's product!
      const existingRows = (await sql`
        SELECT owner_contact_norm, data FROM sammi_products WHERE id = ${id} LIMIT 1
      `) as Array<{ owner_contact_norm: string; data: Record<string, unknown> }>;
      const existing = existingRows[0];
      if (existing && u.role !== 'admin' && existing.owner_contact_norm !== u.contact_norm) {
        throw new ApiError(403, 'forbidden', 'Редактировать товар может только его владелец или OWNER.');
      }

      const now = new Date().toISOString();
      const preservedReviews = existing && Array.isArray(existing.data.reviews) ? existing.data.reviews : [];
      const record: Record<string, unknown> = {
        ...prod,
        id,
        title: sanitizeText(prod.title, 140),
        description: sanitizeText(prod.description, 2000),
        priceKzt: Math.round(prod.priceKzt),
        ownerContact: existing ? existing.owner_contact_norm : u.contact_norm,
        instagramUrl: sanitizeExternalUrl(prod.instagramUrl),
        tiktokUrl: sanitizeExternalUrl(prod.tiktokUrl),
        kaspiQrDataUrl: sanitizeMediaUrl(prod.kaspiQrDataUrl),
        photos: sanitizeProductPhotos(prod.photos),
        reviews: preservedReviews,
        createdAt: existing && typeof existing.data.createdAt === 'string' ? existing.data.createdAt : now,
      };
      await sql`
        INSERT INTO sammi_products (id, owner_contact_norm, data, updated_at)
        VALUES (${id}, ${u.contact_norm}, ${JSON.stringify(record)}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE
          SET data = ${JSON.stringify(record)}::jsonb, updated_at = NOW()
          WHERE sammi_products.owner_contact_norm = ${u.contact_norm} OR ${u.role === 'admin'}
      `;
      innerRes.status(200).json({ ok: true, product: record });
      return;
    }

    if (action === 'delete_product') {
      const u = requirePartner(authUser);
      const productId = typeof payload.productId === 'string' ? payload.productId : '';
      if (!productId) throw new ApiError(400, 'invalid_id', 'Не указан ID товара.');
      if (u.role === 'admin') {
        await sql`DELETE FROM sammi_products WHERE id = ${productId}`;
      } else {
        await sql`DELETE FROM sammi_products WHERE id = ${productId} AND owner_contact_norm = ${u.contact_norm}`;
      }
      innerRes.status(200).json({ ok: true });
      return;
    }

    // =========================================================================
    // 5. ATELIERS (REGISTER APPLICATION & EDIT PROFILE/PORTFOLIO/KASPI)
    // =========================================================================
    if (action === 'register_atelier') {
      const u = requireUser(authUser);
      await enforceRateLimit({
        bucket: 'reg_atelier',
        key: u.id,
        limit: 5,
        windowMs: 60 * 60 * 1000,
        res: innerRes,
      });
      const app = payload.atelier as Record<string, unknown> | undefined;
      if (!app || typeof app.name !== 'string' || app.name.trim().length < 2) {
        throw new ApiError(400, 'invalid_atelier', 'Укажите название ателье или производителя.');
      }
      const id = generateId('at');
      const status = u.role === 'admin' ? 'approved' : 'pending';
      // Non-admin applicants are ALWAYS bound to their own authenticated account
      const ownerContactNorm =
        u.role === 'admin' && typeof app.contactEmail === 'string' && app.contactEmail.includes('@')
          ? normalizeContact(app.contactEmail)
          : u.contact_norm;
      const record: Record<string, unknown> = {
        ...app,
        id,
        name: sanitizeText(app.name, 140),
        description: sanitizeText(app.description, 2000),
        city: sanitizeText(app.city || 'Алматы', 80),
        ownerContact: ownerContactNorm,
        instagramUrl: sanitizeExternalUrl(app.instagramUrl),
        tiktokUrl: sanitizeExternalUrl(app.tiktokUrl),
        twoGisUrl: sanitizeExternalUrl(app.twoGisUrl),
        videoUrl: sanitizeExternalUrl(app.videoUrl),
        logoUrl: sanitizeMediaUrl(app.logoUrl),
        kaspiQrDataUrl: sanitizeMediaUrl(app.kaspiQrDataUrl),
        portfolio: sanitizeAtelierPortfolio(app.portfolio),
        reviews: [],
        completedOrders: 0,
        verificationStatus: status,
      };
      await sql`
        INSERT INTO sammi_ateliers (id, owner_contact_norm, data, verification_status, updated_at)
        VALUES (${id}, ${ownerContactNorm}, ${JSON.stringify(record)}::jsonb, ${status}, NOW())
      `;
      innerRes.status(200).json({ ok: true, atelier: record });
      return;
    }

    if (action === 'update_atelier') {
      const u = requireUser(authUser);
      const atelierId = typeof payload.atelierId === 'string' ? payload.atelierId : '';
      const patch = (payload.patch ?? {}) as Record<string, unknown>;
      if (!atelierId) throw new ApiError(400, 'invalid_id', 'Не указан ID ателье.');
      const rows = (await sql`
        SELECT owner_contact_norm, data, verification_status FROM sammi_ateliers WHERE id = ${atelierId} LIMIT 1
      `) as Array<{ owner_contact_norm: string; data: Record<string, unknown>; verification_status: string }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Ателье не найдено.');
      if (u.role !== 'admin' && existing.owner_contact_norm !== u.contact_norm) {
        throw new ApiError(403, 'forbidden', 'Редактировать профиль может только владелец ателье или администратор.');
      }
      // Protect immutable / privileged fields and sanitize URLs
      const safePatch: Record<string, unknown> = { ...patch };
      delete safePatch.id;
      delete safePatch.ownerContact;
      delete safePatch.reviews;
      if (u.role !== 'admin') {
        delete safePatch.verificationStatus;
        delete safePatch.completedOrders;
        delete safePatch.rejectionNote;
      }
      if ('instagramUrl' in safePatch) safePatch.instagramUrl = sanitizeExternalUrl(safePatch.instagramUrl);
      if ('tiktokUrl' in safePatch) safePatch.tiktokUrl = sanitizeExternalUrl(safePatch.tiktokUrl);
      if ('twoGisUrl' in safePatch) safePatch.twoGisUrl = sanitizeExternalUrl(safePatch.twoGisUrl);
      if ('videoUrl' in safePatch) safePatch.videoUrl = sanitizeExternalUrl(safePatch.videoUrl);
      if ('logoUrl' in safePatch) safePatch.logoUrl = sanitizeMediaUrl(safePatch.logoUrl);
      if ('kaspiQrDataUrl' in safePatch) safePatch.kaspiQrDataUrl = sanitizeMediaUrl(safePatch.kaspiQrDataUrl);
      if ('portfolio' in safePatch) safePatch.portfolio = sanitizeAtelierPortfolio(safePatch.portfolio);
      if (typeof safePatch.name === 'string') safePatch.name = sanitizeText(safePatch.name, 140);
      if (typeof safePatch.description === 'string') safePatch.description = sanitizeText(safePatch.description, 2000);

      const updated = { ...existing.data, ...safePatch, id: atelierId };
      await sql`
        UPDATE sammi_ateliers SET data = ${JSON.stringify(updated)}::jsonb, updated_at = NOW()
        WHERE id = ${atelierId}
      `;
      innerRes.status(200).json({ ok: true, atelier: updated });
      return;
    }

    // =========================================================================
    // 6. ORDERS & HONEST KASPI PAYMENTS (SERVER-VERIFIED PRICING & OWNERSHIP)
    // =========================================================================
    if (action === 'create_order') {
      await enforceRateLimit({
        bucket: 'create_order',
        key: clientIp,
        limit: 15,
        windowMs: 10 * 60 * 1000,
        res: innerRes,
      });

      const OrderInputSchema = z.object({
        orderType: z.enum(['ready_made', 'custom_design']).default('ready_made'),
        isGuestOrder: z.boolean().optional(),
        buyerName: z.string().trim().min(1).max(120),
        buyerEmail: z.string().trim().max(160).optional().default(''),
        buyerPhone: z.string().trim().min(4).max(40),
        authorAge: z.number().int().min(5).max(120).optional(),
        parentName: z.string().trim().max(120).optional(),
        parentPhone: z.string().trim().max(40).optional(),
        parentConsentConfirmed: z.boolean().optional(),
        deliveryMode: z.enum(['delivery', 'pickup']).optional().default('delivery'),
        deliveryCity: z.string().trim().min(1).max(80),
        deliveryAddress: z.string().trim().min(1).max(300),
        deliveryNotes: z.string().trim().max(500).optional(),
        atelierId: z.string().trim().max(128).optional().default(''),
        atelierName: z.string().trim().max(140).optional(),
        kaspiPhone: z.string().trim().max(40).optional(),
        kaspiQrDataUrl: z.string().max(3_000_000).optional(),
        paymentMethod: z.enum(['kaspi_qr', 'kaspi_pay', 'card', 'invoice']).default('kaspi_qr'),
        subtotalKzt: z.number().min(0).max(100_000_000).optional(),
        deliveryKzt: z.number().min(0).max(1_000_000).optional().default(0),
        totalKzt: z.number().min(1).max(100_000_000),
        items: z
          .array(
            z.object({
              productId: z.string().trim().min(1).max(128),
              title: z.string().trim().max(160).optional(),
              size: z.string().trim().max(24),
              color: z.string().trim().max(60).optional(),
              priceKzt: z.number().min(1).max(100_000_000).optional(),
              quantity: z.number().int().min(1).max(99),
              photo: z.string().max(3_000_000).optional(),
            }),
          )
          .max(50)
          .optional(),
        customDesign: z.record(z.unknown()).optional(),
      });

      const parsedOrder = OrderInputSchema.parse(payload.order);
      const now = new Date().toISOString();
      const orderId = generateId('ord');
      const orderNumber = generateOrderNumber();
      const qrToken = crypto.randomBytes(16).toString('hex');

      let verifiedSubtotalKzt = 0;
      const verifiedDeliveryKzt = 0;
      let resolvedAtelierId = parsedOrder.atelierId || 'buy-seller';
      let resolvedAtelierName = sanitizeText(parsedOrder.atelierName || 'Продавец SAMMI', 140);
      let resolvedKaspiPhone = parsedOrder.kaspiPhone ? sanitizeText(parsedOrder.kaspiPhone, 40) : undefined;
      let resolvedKaspiQr = sanitizeMediaUrl(parsedOrder.kaspiQrDataUrl);
      let verifiedItems: Array<Record<string, unknown>> | undefined;

      if (parsedOrder.orderType === 'ready_made') {
        if (!parsedOrder.items || parsedOrder.items.length === 0) {
          throw new ApiError(400, 'empty_order', 'Корзина пуста. Добавьте хотя бы один товар.');
        }
        const productIds = Array.from(new Set(parsedOrder.items.map((it) => it.productId)));
        const prodRows = (await sql`
          SELECT id, data FROM sammi_products WHERE id = ANY(${productIds})
        `) as Array<{ id: string; data: Record<string, unknown> }>;
        const prodMap = new Map(prodRows.map((r) => [r.id, r.data]));

        verifiedItems = [];
        for (const item of parsedOrder.items) {
          const dbProd = prodMap.get(item.productId);
          if (!dbProd) {
            throw new ApiError(400, 'product_not_found', 'Один из товаров в корзине не найден в каталоге.');
          }
          const dbPrice = Number(dbProd.priceKzt);
          if (!Number.isFinite(dbPrice) || dbPrice <= 0) {
            throw new ApiError(400, 'invalid_product_price', 'У товара не указана корректная цена.');
          }
          verifiedSubtotalKzt += Math.round(dbPrice) * item.quantity;
          const dbPhotos = Array.isArray(dbProd.photos) ? (dbProd.photos as Array<Record<string, unknown>>) : [];
          const firstPhoto = typeof dbPhotos[0]?.url === 'string' ? sanitizeMediaUrl(dbPhotos[0].url) : undefined;
          verifiedItems.push({
            productId: item.productId,
            title: sanitizeText(dbProd.title, 160),
            size: sanitizeText(item.size, 24),
            color: sanitizeText(item.color ?? '', 60),
            priceKzt: Math.round(dbPrice),
            quantity: item.quantity,
            photo: firstPhoto ?? sanitizeMediaUrl(item.photo),
          });
          if (verifiedItems.length === 1) {
            if (typeof dbProd.manufacturerId === 'string' && dbProd.manufacturerId) {
              resolvedAtelierId = dbProd.manufacturerId;
            }
            if (typeof dbProd.manufacturerName === 'string' && dbProd.manufacturerName) {
              resolvedAtelierName = sanitizeText(dbProd.manufacturerName, 140);
            }
            if (typeof dbProd.kaspiPhone === 'string' && dbProd.kaspiPhone) {
              resolvedKaspiPhone = sanitizeText(dbProd.kaspiPhone, 40);
            }
            if (typeof dbProd.kaspiQrDataUrl === 'string' && dbProd.kaspiQrDataUrl) {
              resolvedKaspiQr = sanitizeMediaUrl(dbProd.kaspiQrDataUrl);
            }
          }
        }
      } else {
        // Custom design order: verify assigned approved atelier & price floor
        if (resolvedAtelierId && resolvedAtelierId !== 'buy-seller') {
          const atRows = (await sql`
            SELECT id, data FROM sammi_ateliers WHERE id = ${resolvedAtelierId} AND verification_status = 'approved' LIMIT 1
          `) as Array<{ id: string; data: Record<string, unknown> }>;
          const at = atRows[0]?.data;
          if (!at) {
            throw new ApiError(400, 'atelier_not_found', 'Выбранное ателье не найдено или не одобрено.');
          }
          const minPrice = Math.max(1000, Number(at.baseTailoringKzt) || 5000);
          verifiedSubtotalKzt = Math.max(minPrice, Math.round(parsedOrder.totalKzt));
          resolvedAtelierName = sanitizeText(at.name, 140) || resolvedAtelierName;
          resolvedKaspiPhone =
            typeof at.kaspiPhone === 'string' && at.kaspiPhone
              ? sanitizeText(at.kaspiPhone, 40)
              : typeof at.contactPhone === 'string'
                ? sanitizeText(at.contactPhone, 40)
                : resolvedKaspiPhone;
          resolvedKaspiQr = sanitizeMediaUrl(at.kaspiQrDataUrl) ?? resolvedKaspiQr;
        } else {
          verifiedSubtotalKzt = Math.max(1000, Math.round(parsedOrder.totalKzt));
        }
      }

      const verifiedTotalKzt = verifiedSubtotalKzt + verifiedDeliveryKzt;

      // Generate scalable partner public order code (e.g. A-1, B-12, AA-864)
      let publicOrderCode = orderNumber;
      const brandSeqRows = (await sql`
        UPDATE sammi_brands SET order_seq = order_seq + 1, updated_at = NOW()
        WHERE id = ${resolvedAtelierId} OR owner_contact_norm = ${normalizeContact(resolvedAtelierId)}
        RETURNING partner_code, order_seq
      `) as Array<{ partner_code: string; order_seq: number }>;
      if (brandSeqRows[0]) {
        publicOrderCode = formatPublicOrderCode(brandSeqRows[0].partner_code, brandSeqRows[0].order_seq);
      } else {
        const ordCountRows = (await sql`
          SELECT count(*)::int AS cnt FROM sammi_orders WHERE atelier_id = ${resolvedAtelierId}
        `) as Array<{ cnt: number }>;
        const nextSeq = (Number(ordCountRows[0]?.cnt) || 0) + 1;
        publicOrderCode = formatPublicOrderCode('A', nextSeq);
      }

      const buyerContactNorm = authUser
        ? authUser.contact_norm
        : normalizeContact(String(parsedOrder.buyerPhone || parsedOrder.buyerEmail || 'guest'));

      const orderRecord = {
        id: orderId,
        orderNumber,
        publicOrderCode,
        qrToken,
        orderType: parsedOrder.orderType,
        isGuestOrder: !authUser,
        buyerName: sanitizeText(parsedOrder.buyerName, 120),
        buyerEmail: sanitizeText(parsedOrder.buyerEmail, 160),
        buyerPhone: sanitizeText(parsedOrder.buyerPhone, 40),
        ...(parsedOrder.authorAge !== undefined ? { authorAge: parsedOrder.authorAge } : {}),
        ...(parsedOrder.parentName ? { parentName: sanitizeText(parsedOrder.parentName, 120) } : {}),
        ...(parsedOrder.parentPhone ? { parentPhone: sanitizeText(parsedOrder.parentPhone, 40) } : {}),
        ...(parsedOrder.parentConsentConfirmed !== undefined
          ? { parentConsentConfirmed: parsedOrder.parentConsentConfirmed }
          : {}),
        deliveryMode: parsedOrder.deliveryMode,
        deliveryCity: sanitizeText(parsedOrder.deliveryCity, 80),
        deliveryAddress: sanitizeText(parsedOrder.deliveryAddress, 300),
        ...(parsedOrder.deliveryNotes ? { deliveryNotes: sanitizeText(parsedOrder.deliveryNotes, 500) } : {}),
        atelierId: resolvedAtelierId,
        atelierName: resolvedAtelierName,
        ...(resolvedKaspiPhone ? { kaspiPhone: resolvedKaspiPhone } : {}),
        ...(resolvedKaspiQr ? { kaspiQrDataUrl: resolvedKaspiQr } : {}),
        ...(verifiedItems ? { items: verifiedItems } : {}),
        ...(parsedOrder.customDesign ? { customDesign: parsedOrder.customDesign } : {}),
        subtotalKzt: verifiedSubtotalKzt,
        deliveryKzt: verifiedDeliveryKzt,
        totalKzt: verifiedTotalKzt,
        paymentMethod: parsedOrder.paymentMethod,
        paymentStatus: 'pending',
        fulfillmentStatus: 'pending_confirmation',
        atelierDecision: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      const paymentId = generateId('pay');
      const paymentRecord = {
        id: paymentId,
        orderId,
        orderNumber,
        provider: parsedOrder.paymentMethod === 'kaspi_pay' ? 'Kaspi Pay' : 'Kaspi QR / Перевод',
        method: parsedOrder.paymentMethod,
        amountKzt: verifiedTotalKzt,
        status: 'pending',
        reference: `KSP-${orderNumber.slice(-4)}`,
        ...(resolvedKaspiPhone ? { kaspiRecipient: resolvedKaspiPhone } : {}),
        createdAt: now,
      };

      await sql`
        INSERT INTO sammi_orders (id, order_number, buyer_user_id, buyer_contact_norm, atelier_id, data)
        VALUES (${orderId}, ${orderNumber}, ${authUser?.id ?? null}, ${buyerContactNorm}, ${resolvedAtelierId}, ${JSON.stringify(orderRecord)}::jsonb)
      `;
      await sql`
        INSERT INTO sammi_payments (id, order_id, data)
        VALUES (${paymentId}, ${orderId}, ${JSON.stringify(paymentRecord)}::jsonb)
      `;
      if (authUser) {
        await sql`
          UPDATE sammi_users SET orders_count = orders_count + 1, updated_at = NOW() WHERE id = ${authUser.id}
        `;
      }
      innerRes.status(200).json({ ok: true, order: orderRecord, payment: paymentRecord });
      return;
    }

    if (action === 'mark_kaspi_sent') {
      await enforceRateLimit({
        bucket: 'mark_kaspi',
        key: clientIp,
        limit: 15,
        windowMs: 10 * 60 * 1000,
        res: innerRes,
      });
      const orderId = typeof payload.orderId === 'string' ? payload.orderId.trim() : '';
      const qrTokenParam = typeof payload.qrToken === 'string' ? payload.qrToken.trim() : '';
      if (!orderId) throw new ApiError(400, 'invalid_id', 'Не указан ID заказа.');
      const rows = (await sql`
        SELECT buyer_user_id, buyer_contact_norm, data FROM sammi_orders WHERE id = ${orderId} LIMIT 1
      `) as Array<{
        buyer_user_id: string | null;
        buyer_contact_norm: string | null;
        data: Record<string, unknown>;
      }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Заказ не найден.');

      const isAdminCaller = authUser?.role === 'admin';
      const isAuthenticatedBuyer = Boolean(
        authUser &&
          ((existing.buyer_user_id && existing.buyer_user_id === authUser.id) ||
            (existing.buyer_contact_norm && existing.buyer_contact_norm === authUser.contact_norm)),
      );
      const storedQrToken = typeof existing.data.qrToken === 'string' ? existing.data.qrToken : '';
      const hasValidQrToken = Boolean(qrTokenParam && storedQrToken && timingSafeStringEqual(qrTokenParam, storedQrToken));

      if (!isAdminCaller && !isAuthenticatedBuyer && !hasValidQrToken) {
        throw new ApiError(403, 'forbidden', 'Подтвердить отправку оплаты может только владелец этого заказа.');
      }

      const currentStatus = String(existing.data.paymentStatus || 'pending');
      if (currentStatus === 'pending_verification') {
        innerRes.status(200).json({ ok: true, order: existing.data });
        return;
      }
      if (currentStatus !== 'pending') {
        throw new ApiError(409, 'invalid_payment_state', 'Статус оплаты этого заказа уже обработан.');
      }

      const updatedOrder = {
        ...existing.data,
        paymentStatus: 'pending_verification',
        updatedAt: new Date().toISOString(),
      };
      await sql`
        UPDATE sammi_orders SET data = ${JSON.stringify(updatedOrder)}::jsonb, updated_at = NOW()
        WHERE id = ${orderId}
      `;
      await sql`
        UPDATE sammi_payments
        SET data = jsonb_set(data, '{status}', '"pending_verification"'::jsonb), updated_at = NOW()
        WHERE order_id = ${orderId}
      `;
      innerRes.status(200).json({ ok: true, order: updatedOrder });
      return;
    }

    if (action === 'atelier_decide_order' || action === 'update_order_status' || action === 'verify_payment') {
      const u = requireUser(authUser);
      const orderId = typeof payload.orderId === 'string' ? payload.orderId : '';
      if (!orderId) throw new ApiError(400, 'invalid_id', 'Не указан ID заказа.');
      const rows = (await sql`
        SELECT atelier_id, data FROM sammi_orders WHERE id = ${orderId} LIMIT 1
      `) as Array<{ atelier_id: string; data: Record<string, unknown> }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Заказ не найден.');

      if (u.role !== 'admin') {
        const ownedAtelier = (await sql`
          SELECT id FROM sammi_ateliers WHERE id = ${existing.atelier_id} AND owner_contact_norm = ${u.contact_norm} LIMIT 1
        `) as Array<{ id: string }>;
        const ownedBrand =
          ownedAtelier.length === 0
            ? ((await sql`
                SELECT id FROM sammi_brands WHERE id = ${existing.atelier_id} AND owner_contact_norm = ${u.contact_norm} LIMIT 1
              `) as Array<{ id: string }>)
            : [];
        if (ownedAtelier.length === 0 && ownedBrand.length === 0) {
          throw new ApiError(403, 'forbidden', 'Управлять заказом может только назначенный партнёр или администратор.');
        }
      }

      const now = new Date().toISOString();
      const existingData = (existing.data ?? {}) as Record<string, unknown>;
      let updatedOrder: Record<string, unknown> = { ...existingData, updatedAt: now };

      if (action === 'atelier_decide_order') {
        const decision = payload.decision === 'rejected' ? 'rejected' : 'accepted';
        updatedOrder = {
          ...updatedOrder,
          atelierDecision: decision,
          atelierRejectionReason: typeof payload.reason === 'string' ? sanitizeText(payload.reason, 400) : undefined,
          fulfillmentStatus:
            decision === 'accepted' && existingData.fulfillmentStatus === 'pending_confirmation'
              ? 'confirmed'
              : existingData.fulfillmentStatus,
        };
      } else if (action === 'update_order_status') {
        const status = String(payload.status || '');
        const validStatuses = [
          'pending_confirmation',
          'confirmed',
          'sent_to_production',
          'in_production',
          'ready',
          'shipped',
          'delivered',
        ];
        if (!validStatuses.includes(status)) {
          throw new ApiError(400, 'invalid_status', 'Недопустимый статус заказа.');
        }
        updatedOrder = { ...updatedOrder, fulfillmentStatus: status };
      } else if (action === 'verify_payment') {
        if (existingData.paymentStatus === 'refunded' && u.role !== 'admin') {
          throw new ApiError(409, 'invalid_payment_state', 'Возвращённый платёж нельзя повторно подтвердить.');
        }
        updatedOrder = {
          ...updatedOrder,
          paymentStatus: 'paid',
          fulfillmentStatus:
            existingData.fulfillmentStatus === 'pending_confirmation'
              ? 'confirmed'
              : existingData.fulfillmentStatus,
        };
        await sql`
          UPDATE sammi_payments
          SET data = jsonb_set(data, '{status}', '"paid"'::jsonb), updated_at = NOW()
          WHERE order_id = ${orderId}
        `;
      }

      await sql`
        UPDATE sammi_orders SET data = ${JSON.stringify(updatedOrder)}::jsonb, updated_at = NOW()
        WHERE id = ${orderId}
      `;
      if (action === 'verify_payment') {
        await syncOrderCommission(orderId, updatedOrder, 'paid');
        await logAudit(u.contact_norm, 'verify_payment', `Подтверждена оплата заказа ${String(updatedOrder.orderNumber || orderId)}`, orderId);
      }
      innerRes.status(200).json({ ok: true, order: updatedOrder });
      return;
    }

    // =========================================================================
    // 7. REAL BUYER REVIEWS (RATE-LIMITED & SANITIZED)
    // =========================================================================
    if (action === 'add_product_review') {
      await enforceRateLimit({
        bucket: 'review_ip',
        key: clientIp,
        limit: 8,
        windowMs: 15 * 60 * 1000,
        res: innerRes,
      });
      const schema = z.object({
        productId: z.string().min(1).max(128),
        author: z.string().trim().min(1).max(80),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(1).max(1000),
      });
      const r = schema.parse(payload);
      const cleanAuthor = sanitizeText(authUser ? authUser.name : r.author, 80);
      const cleanComment = sanitizeText(r.comment, 1000);
      const rows = (await sql`SELECT data FROM sammi_products WHERE id = ${r.productId} LIMIT 1`) as Array<{
        data: Record<string, unknown>;
      }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Товар не найден.');
      const prevReviews = Array.isArray(existing.data.reviews)
        ? (existing.data.reviews as Array<Record<string, unknown>>)
        : [];
      if (prevReviews.slice(0, 5).some((rev) => rev.comment === cleanComment && rev.author === cleanAuthor)) {
        throw new ApiError(409, 'duplicate_review', 'Этот отзыв уже опубликован.');
      }
      const review = {
        id: generateId('rev'),
        author: cleanAuthor,
        rating: r.rating,
        comment: cleanComment,
        createdAt: new Date().toISOString(),
      };
      const updated = { ...existing.data, reviews: [review, ...prevReviews].slice(0, 200) };
      await sql`
        UPDATE sammi_products SET data = ${JSON.stringify(updated)}::jsonb, updated_at = NOW()
        WHERE id = ${r.productId}
      `;
      innerRes.status(200).json({ ok: true, review });
      return;
    }

    if (action === 'add_atelier_review') {
      await enforceRateLimit({
        bucket: 'review_ip',
        key: clientIp,
        limit: 8,
        windowMs: 15 * 60 * 1000,
        res: innerRes,
      });
      const schema = z.object({
        atelierId: z.string().min(1).max(128),
        author: z.string().trim().min(1).max(80),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(1).max(1000),
      });
      const r = schema.parse(payload);
      const cleanAuthor = sanitizeText(authUser ? authUser.name : r.author, 80);
      const cleanComment = sanitizeText(r.comment, 1000);
      const rows = (await sql`SELECT data FROM sammi_ateliers WHERE id = ${r.atelierId} LIMIT 1`) as Array<{
        data: Record<string, unknown>;
      }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Ателье не найдено.');
      const prevReviews = Array.isArray(existing.data.reviews)
        ? (existing.data.reviews as Array<Record<string, unknown>>)
        : [];
      if (prevReviews.slice(0, 5).some((rev) => rev.comment === cleanComment && rev.author === cleanAuthor)) {
        throw new ApiError(409, 'duplicate_review', 'Этот отзыв уже опубликован.');
      }
      const review = {
        id: generateId('rev'),
        author: cleanAuthor,
        rating: r.rating,
        comment: cleanComment,
        createdAt: new Date().toISOString(),
      };
      const updated = { ...existing.data, reviews: [review, ...prevReviews].slice(0, 200) };
      await sql`
        UPDATE sammi_ateliers SET data = ${JSON.stringify(updated)}::jsonb, updated_at = NOW()
        WHERE id = ${r.atelierId}
      `;
      innerRes.status(200).json({ ok: true, review });
      return;
    }

    // =========================================================================
    // 8. CHIEF ADMIN ACTIONS (symbat11.05@icloud.com ONLY!)
    // =========================================================================
    if (action === 'admin_grant_partner') {
      requireAdmin(authUser);
      const schema = z.object({
        emailOrPhone: z.string().trim().min(4).max(160),
        name: z.string().trim().min(1).max(120),
        role: z.enum(['seller', 'atelier']),
        city: z.string().trim().max(80).optional(),
        kaspiPhone: z.string().trim().max(40).optional(),
        description: z.string().trim().max(1000).optional(),
      });
      const g = schema.parse(payload);
      const norm = normalizeContact(g.emailOrPhone);
      const isEmail = g.emailOrPhone.includes('@');
      const city = g.city || 'Алматы';

      const existingRows = (await sql`
        SELECT * FROM sammi_users WHERE contact_norm = ${norm} LIMIT 1
      `) as DbUserRow[];
      let userRow: DbUserRow;
      if (existingRows[0]) {
        const nextRole = existingRows[0].contact_norm === SAMMI_OWNER_EMAIL ? 'admin' : g.role;
        const upd = (await sql`
          UPDATE sammi_users
          SET role = ${nextRole}, name = ${g.name || existingRows[0].name}, status = 'active', city = ${city}, updated_at = NOW()
          WHERE id = ${existingRows[0].id}
          RETURNING *
        `) as DbUserRow[];
        userRow = upd[0]!;
      } else {
        const newId = generateId('usr');
        const ins = (await sql`
          INSERT INTO sammi_users (id, contact_norm, email, phone, name, role, city, status, has_seen_size_prompt)
          VALUES (
            ${newId},
            ${norm},
            ${isEmail ? g.emailOrPhone : '—'},
            ${!isEmail ? g.emailOrPhone : '—'},
            ${g.name},
            ${g.role},
            ${city},
            'active',
            TRUE
          )
          RETURNING *
        `) as DbUserRow[];
        userRow = ins[0]!;
      }

      let createdAtelier: Record<string, unknown> | null = null;
      if (g.role === 'atelier') {
        const existingAt = (await sql`
          SELECT id, data FROM sammi_ateliers WHERE owner_contact_norm = ${norm} LIMIT 1
        `) as Array<{ id: string; data: Record<string, unknown> }>;
        if (!existingAt[0]) {
          const atId = generateId('at');
          createdAtelier = {
            id: atId,
            ownerContact: norm,
            name: g.name,
            type: 'atelier',
            city,
            country: 'Казахстан',
            description: g.description || `Официальный партнёр SAMMI (${g.name}). Индивидуальный пошив и готовые изделия.`,
            specializations: ['dress', 'coat', 'shirt', 'skirt', 'trousers', 'hoodie', 'tshirt', 'jacket', 'jeans'],
            turnaroundDays: '5–7 дней',
            baseTailoringKzt: 15000,
            reviews: [],
            completedOrders: 0,
            portfolio: [],
            contactEmail: isEmail ? g.emailOrPhone : SAMMI_OWNER_EMAIL,
            contactPhone: !isEmail ? g.emailOrPhone : g.kaspiPhone || 'Уточнить в ателье',
            kaspiPhone: g.kaspiPhone || (!isEmail ? g.emailOrPhone : undefined),
            verificationStatus: 'approved',
          };
          await sql`
            INSERT INTO sammi_ateliers (id, owner_contact_norm, data, verification_status)
            VALUES (${atId}, ${norm}, ${JSON.stringify(createdAtelier)}::jsonb, 'approved')
          `;
        } else {
          const updAt = { ...existingAt[0].data, verificationStatus: 'approved' };
          await sql`
            UPDATE sammi_ateliers SET data = ${JSON.stringify(updAt)}::jsonb, verification_status = 'approved', updated_at = NOW()
            WHERE id = ${existingAt[0].id}
          `;
          createdAtelier = updAt;
        }
      }

      innerRes.status(200).json({ ok: true, user: toPublicUserSummary(userRow), atelier: createdAtelier });
      return;
    }

    if (action === 'admin_set_role') {
      requireAdmin(authUser);
      const userId = String(payload.userId || '');
      const role = String(payload.role || '');
      if (!['buyer', 'seller', 'atelier', 'admin'].includes(role)) {
        throw new ApiError(400, 'invalid_role', 'Недопустимая роль.');
      }
      const rows = (await sql`SELECT contact_norm FROM sammi_users WHERE id = ${userId} LIMIT 1`) as Array<{
        contact_norm: string;
      }>;
      if (rows[0]?.contact_norm === SAMMI_OWNER_EMAIL) {
        innerRes.status(200).json({ ok: true });
        return;
      }
      await sql`UPDATE sammi_users SET role = ${role}, updated_at = NOW() WHERE id = ${userId}`;
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_toggle_user') {
      requireAdmin(authUser);
      const userId = String(payload.userId || '');
      const rows = (await sql`SELECT contact_norm, status FROM sammi_users WHERE id = ${userId} LIMIT 1`) as Array<{
        contact_norm: string;
        status: string;
      }>;
      if (!rows[0] || rows[0].contact_norm === SAMMI_OWNER_EMAIL) {
        innerRes.status(200).json({ ok: true });
        return;
      }
      const nextStatus = rows[0].status === 'active' ? 'blocked' : 'active';
      await sql`UPDATE sammi_users SET status = ${nextStatus}, updated_at = NOW() WHERE id = ${userId}`;
      innerRes.status(200).json({ ok: true, status: nextStatus });
      return;
    }

    if (action === 'admin_verify_atelier') {
      requireAdmin(authUser);
      const atelierId = String(payload.atelierId || '');
      const status = payload.status === 'rejected' ? 'rejected' : 'approved';
      const note = typeof payload.note === 'string' ? payload.note : undefined;
      const rows = (await sql`
        SELECT owner_contact_norm, data FROM sammi_ateliers WHERE id = ${atelierId} LIMIT 1
      `) as Array<{ owner_contact_norm: string; data: Record<string, unknown> }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Ателье не найдено.');
      const updated = {
        ...existing.data,
        verificationStatus: status,
        rejectionNote: status === 'rejected' ? note : undefined,
      };
      await sql`
        UPDATE sammi_ateliers
        SET data = ${JSON.stringify(updated)}::jsonb, verification_status = ${status}, updated_at = NOW()
        WHERE id = ${atelierId}
      `;
      if (status === 'approved' && existing.owner_contact_norm && existing.owner_contact_norm !== SAMMI_OWNER_EMAIL) {
        await sql`
          UPDATE sammi_users SET role = 'atelier', updated_at = NOW()
          WHERE contact_norm = ${existing.owner_contact_norm} AND role != 'admin'
        `;
      }
      innerRes.status(200).json({ ok: true, atelier: updated });
      return;
    }

    if (action === 'admin_add_fabric') {
      requireAdmin(authUser);
      const fab = payload.fabric as Record<string, unknown> | undefined;
      if (!fab || typeof fab.name !== 'string') throw new ApiError(400, 'invalid_fabric', 'Некорректные данные ткани.');
      const id = generateId('fab');
      const record = { ...fab, id, active: true };
      await sql`
        INSERT INTO sammi_fabrics (id, data, active)
        VALUES (${id}, ${JSON.stringify(record)}::jsonb, TRUE)
      `;
      innerRes.status(200).json({ ok: true, fabric: record });
      return;
    }

    if (action === 'admin_delete_fabric') {
      requireAdmin(authUser);
      const fabricId = String(payload.fabricId || '');
      await sql`DELETE FROM sammi_fabrics WHERE id = ${fabricId}`;
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_update_payment') {
      requireAdmin(authUser);
      const paymentId = String(payload.paymentId || '');
      const status = String(payload.status || '');
      if (!['pending', 'pending_verification', 'paid', 'refunded'].includes(status)) {
        throw new ApiError(400, 'invalid_status', 'Недопустимый статус платежа.');
      }
      const rows = (await sql`SELECT order_id, data FROM sammi_payments WHERE id = ${paymentId} LIMIT 1`) as Array<{
        order_id: string;
        data: Record<string, unknown>;
      }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Платёж не найден.');
      const updPay = { ...existing.data, status };
      await sql`UPDATE sammi_payments SET data = ${JSON.stringify(updPay)}::jsonb, updated_at = NOW() WHERE id = ${paymentId}`;
      await sql`
        UPDATE sammi_orders
        SET data = jsonb_set(data, '{paymentStatus}', ${JSON.stringify(status)}::jsonb), updated_at = NOW()
        WHERE id = ${existing.order_id}
      `;
      const ordRows = (await sql`SELECT data FROM sammi_orders WHERE id = ${existing.order_id} LIMIT 1`) as Array<{
        data: Record<string, unknown>;
      }>;
      if (ordRows[0]?.data) {
        await syncOrderCommission(existing.order_id, ordRows[0].data, status);
      }
      await logAudit(SAMMI_OWNER_EMAIL, 'admin_update_payment', `Статус платежа ${paymentId} → ${status}`, paymentId);
      innerRes.status(200).json({ ok: true });
      return;
    }

    // =========================================================================
    // 9. MULTI-ATELIER TAILORING REQUESTS (UP TO 3 ATELIERS, BLIND OFFERS)
    // =========================================================================
    if (action === 'create_tailoring_request') {
      const u = requireUser(authUser);
      await enforceRateLimit({
        bucket: 'tailor_req',
        key: u.id,
        limit: 10,
        windowMs: 15 * 60 * 1000,
        res: innerRes,
      });
      const schema = z.object({
        city: z.string().trim().min(2).max(80),
        buyerPhone: z.string().trim().min(6).max(40),
        atelierIds: z.array(z.string().min(1)).min(1).max(3),
        design: z.record(z.unknown()),
        fabricName: z.string().min(1).max(160),
        fabricShade: z.string().max(120).default(''),
        fabricHex: z.string().max(30).default('#14110F'),
        fabricComposition: z.string().max(200).default(''),
        fabricMaterialType: z.string().max(60).default('Хлопок'),
      });
      const p = schema.parse(payload);
      const atRows = (await sql`
        SELECT id, data FROM sammi_ateliers
        WHERE id = ANY(${p.atelierIds}) AND verification_status = 'approved'
      `) as Array<{ id: string; data: Record<string, unknown> }>;
      if (atRows.length === 0) {
        throw new ApiError(400, 'no_ateliers', 'Выберите хотя бы одно одобренное ателье.');
      }

      const now = new Date().toISOString();
      const id = generateId('treq');
      const requestNumber = generateOrderNumber().replace('SAMMI-', 'REQ-');
      const offers = atRows.map((a) => ({
        atelierId: a.id,
        atelierName: String(a.data.name || 'Ателье'),
        atelierCity: String(a.data.city || p.city),
        status: 'pending',
      }));

      const record = {
        id,
        requestNumber,
        buyerUserId: u.id,
        buyerName: u.name,
        buyerPhone: p.buyerPhone,
        city: p.city,
        design: p.design,
        fabricName: p.fabricName,
        fabricShade: p.fabricShade,
        fabricHex: p.fabricHex,
        fabricComposition: p.fabricComposition,
        fabricMaterialType: p.fabricMaterialType,
        status: 'awaiting_responses',
        offers,
        createdAt: now,
        updatedAt: now,
      };

      await sql`
        INSERT INTO sammi_tailoring_requests (id, request_number, buyer_user_id, city, status, data, created_at, updated_at)
        VALUES (${id}, ${requestNumber}, ${u.id}, ${p.city}, 'awaiting_responses', ${JSON.stringify(record)}::jsonb, NOW(), NOW())
      `;
      innerRes.status(200).json({ ok: true, request: record });
      return;
    }

    if (action === 'atelier_respond_request') {
      const u = requireUser(authUser);
      const schema = z.object({
        requestId: z.string().min(1),
        atelierId: z.string().min(1),
        decision: z.enum(['offer', 'reject']),
        proposedPriceKzt: z.number().min(1000).max(5_000_000).optional(),
        proposedTurnaroundDays: z.string().trim().max(60).optional(),
        note: z.string().trim().max(400).optional(),
        rejectionReason: z.string().trim().max(300).optional(),
      });
      const p = schema.parse(payload);

      if (u.role !== 'admin') {
        const owned = (await sql`
          SELECT id FROM sammi_ateliers WHERE id = ${p.atelierId} AND owner_contact_norm = ${u.contact_norm} LIMIT 1
        `) as Array<{ id: string }>;
        if (owned.length === 0) {
          throw new ApiError(403, 'forbidden', 'Отвечать может только владелец выбранного ателье.');
        }
      }

      const rows = (await sql`
        SELECT data FROM sammi_tailoring_requests WHERE id = ${p.requestId} LIMIT 1
      `) as Array<{ data: Record<string, unknown> }>;
      const existing = rows[0]?.data;
      if (!existing) throw new ApiError(404, 'not_found', 'Заявка не найдена.');

      const now = new Date().toISOString();
      const offers = Array.isArray(existing.offers) ? (existing.offers as Array<Record<string, unknown>>) : [];
      const nextOffers = offers.map((o) => {
        if (o.atelierId !== p.atelierId) return o;
        if (p.decision === 'offer') {
          return {
            ...o,
            status: 'offered',
            proposedPriceKzt: p.proposedPriceKzt ?? 25000,
            proposedTurnaroundDays: p.proposedTurnaroundDays || '5–7 дней',
            note: p.note || undefined,
            respondedAt: now,
          };
        }
        return {
          ...o,
          status: 'rejected',
          rejectionReason: p.rejectionReason || 'Нет свободного окна',
          respondedAt: now,
        };
      });

      const anyOffered = nextOffers.some((o) => o.status === 'offered');
      const allRejected = nextOffers.length > 0 && nextOffers.every((o) => o.status === 'rejected');
      const nextStatus =
        existing.status === 'confirmed'
          ? 'confirmed'
          : anyOffered
            ? 'offers_received'
            : allRejected
              ? 'all_rejected'
              : 'awaiting_responses';

      const updated = { ...existing, status: nextStatus, offers: nextOffers, updatedAt: now };
      await sql`
        UPDATE sammi_tailoring_requests
        SET status = ${nextStatus}, data = ${JSON.stringify(updated)}::jsonb, updated_at = NOW()
        WHERE id = ${p.requestId}
      `;
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'retry_tailoring_request') {
      const u = requireUser(authUser);
      const schema = z.object({
        requestId: z.string().min(1),
        atelierIds: z.array(z.string().min(1)).min(1).max(3),
      });
      const p = schema.parse(payload);
      const rows = (await sql`
        SELECT data FROM sammi_tailoring_requests WHERE id = ${p.requestId} AND buyer_user_id = ${u.id} LIMIT 1
      `) as Array<{ data: Record<string, unknown> }>;
      const existing = rows[0]?.data;
      if (!existing) throw new ApiError(404, 'not_found', 'Заявка не найдена.');

      const atRows = (await sql`
        SELECT id, data FROM sammi_ateliers
        WHERE id = ANY(${p.atelierIds}) AND verification_status = 'approved'
      `) as Array<{ id: string; data: Record<string, unknown> }>;
      if (atRows.length === 0) throw new ApiError(400, 'no_ateliers', 'Нет доступных ателье.');

      const prevOffers = Array.isArray(existing.offers) ? (existing.offers as Array<Record<string, unknown>>) : [];
      const prevIds = new Set(prevOffers.map((o) => String(o.atelierId)));
      const added = atRows
        .filter((a) => !prevIds.has(a.id))
        .map((a) => ({
          atelierId: a.id,
          atelierName: String(a.data.name || 'Ателье'),
          atelierCity: String(a.data.city || existing.city || 'Алматы'),
          status: 'pending',
        }));

      const now = new Date().toISOString();
      const updated = {
        ...existing,
        status: 'awaiting_responses',
        offers: [...prevOffers, ...added],
        updatedAt: now,
      };
      await sql`
        UPDATE sammi_tailoring_requests
        SET status = 'awaiting_responses', data = ${JSON.stringify(updated)}::jsonb, updated_at = NOW()
        WHERE id = ${p.requestId}
      `;
      innerRes.status(200).json({ ok: true, request: updated });
      return;
    }

    if (action === 'buyer_select_atelier_offer') {
      const u = requireUser(authUser);
      const schema = z.object({
        requestId: z.string().min(1),
        atelierId: z.string().min(1),
        deliveryMode: z.enum(['delivery', 'pickup']).default('delivery'),
        deliveryAddress: z.string().trim().max(240).optional(),
      });
      const p = schema.parse(payload);
      const rows = (await sql`
        SELECT data FROM sammi_tailoring_requests WHERE id = ${p.requestId} AND buyer_user_id = ${u.id} LIMIT 1
      `) as Array<{ data: Record<string, unknown> }>;
      const existing = rows[0]?.data;
      if (!existing) throw new ApiError(404, 'not_found', 'Заявка не найдена.');

      const offers = Array.isArray(existing.offers) ? (existing.offers as Array<Record<string, unknown>>) : [];
      const chosen = offers.find((o) => o.atelierId === p.atelierId && o.status === 'offered');
      if (!chosen) {
        throw new ApiError(400, 'offer_not_available', 'Предложение выбранного ателье недоступно.');
      }

      const atRows = (await sql`SELECT data FROM sammi_ateliers WHERE id = ${p.atelierId} LIMIT 1`) as Array<{
        data: Record<string, unknown>;
      }>;
      const atelierData = atRows[0]?.data ?? {};

      const now = new Date().toISOString();
      const orderId = generateId('ord');
      const orderNumber = generateOrderNumber();
      const qrToken = crypto.randomBytes(16).toString('hex');
      const totalKzt = Number(chosen.proposedPriceKzt) || 25000;
      const design = (existing.design ?? {}) as Record<string, unknown>;

      const orderRecord = {
        id: orderId,
        orderNumber,
        publicOrderCode: orderNumber,
        qrToken,
        orderType: 'custom_design',
        isGuestOrder: false,
        buyerName: u.name,
        buyerEmail: u.email,
        buyerPhone: String(existing.buyerPhone || u.phone || '—'),
        deliveryMode: p.deliveryMode,
        deliveryCity: String(existing.city || u.city || 'Алматы'),
        deliveryAddress:
          p.deliveryMode === 'pickup'
            ? `Самовывоз из ателье ${String(chosen.atelierName)}`
            : p.deliveryAddress || 'Уточнить с ателье',
        atelierId: p.atelierId,
        atelierName: String(chosen.atelierName),
        kaspiPhone: atelierData.kaspiPhone ?? atelierData.contactPhone ?? undefined,
        kaspiQrDataUrl: atelierData.kaspiQrDataUrl ?? undefined,
        customDesign: {
          projectId: String(design.id || existing.id),
          title: String(design.title || 'Индивидуальный пошив SAMMI'),
          garmentType: design.garmentType || 'dress',
          prompt: String(design.prompt || ''),
          fabricName: String(existing.fabricName || ''),
          fabricShade: String(existing.fabricShade || ''),
          fabricHex: String(existing.fabricHex || '#14110F'),
          fabricComposition: String(existing.fabricComposition || ''),
          fabricMaterialType: existing.fabricMaterialType || 'Хлопок',
          details: design.details || {},
          placedDetails: design.placedDetails || [],
          sizing: design.sizing || { mode: 'custom', custom: u.saved_measurements || {} },
          referenceImageUrl: design.referenceImageUrl ?? null,
        },
        subtotalKzt: totalKzt,
        deliveryKzt: 0,
        totalKzt,
        paymentMethod: 'kaspi_qr',
        paymentStatus: 'pending',
        fulfillmentStatus: 'confirmed',
        atelierDecision: 'accepted',
        createdAt: now,
        updatedAt: now,
      };

      const paymentId = generateId('pay');
      const paymentRecord = {
        id: paymentId,
        orderId,
        orderNumber,
        provider: 'kaspi_qr',
        amountKzt: totalKzt,
        status: 'pending',
        reference: `KASPI-${orderNumber}`,
        kaspiRecipient: orderRecord.kaspiPhone,
        createdAt: now,
      };

      await sql`
        INSERT INTO sammi_orders (id, order_number, buyer_user_id, buyer_contact_norm, atelier_id, data, created_at, updated_at)
        VALUES (${orderId}, ${orderNumber}, ${u.id}, ${u.contact_norm}, ${p.atelierId}, ${JSON.stringify(orderRecord)}::jsonb, NOW(), NOW())
      `;
      await sql`
        INSERT INTO sammi_payments (id, order_id, data, created_at, updated_at)
        VALUES (${paymentId}, ${orderId}, ${JSON.stringify(paymentRecord)}::jsonb, NOW(), NOW())
      `;

      // Close all other ateliers' offers automatically!
      const nextOffers = offers.map((o) =>
        o.atelierId === p.atelierId
          ? { ...o, status: 'selected' }
          : o.status === 'rejected'
            ? o
            : { ...o, status: 'closed' },
      );
      const updatedReq = {
        ...existing,
        status: 'confirmed',
        selectedAtelierId: p.atelierId,
        confirmedOrderId: orderId,
        offers: nextOffers,
        updatedAt: now,
      };
      await sql`
        UPDATE sammi_tailoring_requests
        SET status = 'confirmed', data = ${JSON.stringify(updatedReq)}::jsonb, updated_at = NOW()
        WHERE id = ${p.requestId}
      `;

      innerRes.status(200).json({ ok: true, order: orderRecord, payment: paymentRecord, request: updatedReq });
      return;
    }

    // =========================================================================
    // 10. VISIT ANALYTICS, FACE DATA DELETION, BRANDS, STAFF & FINANCE
    // =========================================================================
    if (action === 'ping_visit') {
      await enforceRateLimit({
        bucket: 'ping_visit',
        key: clientIp,
        limit: 60,
        windowMs: 10 * 60 * 1000,
        res: innerRes,
      });
      const sessionId = typeof payload.sessionId === 'string' ? sanitizeText(payload.sessionId, 64) : '';
      const path = typeof payload.path === 'string' ? sanitizeText(payload.path, 120) : '/';
      if (sessionId.length >= 4) {
        await sql`
          INSERT INTO sammi_analytics_events (session_id, last_path, last_seen_at)
          VALUES (${sessionId}, ${path}, NOW())
          ON CONFLICT (session_id) DO UPDATE SET last_path = ${path}, last_seen_at = NOW()
        `;
      }
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'delete_personal_face') {
      const u = requireUser(authUser);
      const prevExtra = (u.profile_extra && typeof u.profile_extra === 'object' ? u.profile_extra : {}) as Record<
        string,
        unknown
      >;
      const nextExtra = { ...prevExtra };
      delete nextExtra.facePhotoUrl;
      delete nextExtra.faceConsentGiven;
      await sql`
        UPDATE sammi_users SET profile_extra = ${JSON.stringify(nextExtra)}::jsonb, updated_at = NOW()
        WHERE id = ${u.id}
      `;
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'upsert_brand') {
      const u = requirePartner(authUser);
      const b = (payload.brand ?? {}) as Record<string, unknown>;
      const name = sanitizeText(b.name, 140);
      if (name.length < 2) throw new ApiError(400, 'invalid_brand', 'Укажите название магазина / бренда.');
      const existingId = typeof b.id === 'string' && b.id ? b.id : null;
      const ownerNorm =
        u.role === 'admin' && typeof b.ownerContact === 'string' && b.ownerContact.trim()
          ? normalizeContact(b.ownerContact)
          : u.contact_norm;

      const sanitizedBrandPatch: Record<string, unknown> = {
        name,
        description: sanitizeText(b.description, 2000),
        city: sanitizeText(b.city || 'Алматы', 80),
        address: typeof b.address === 'string' ? sanitizeText(b.address, 240) : undefined,
        contactPhone: sanitizeText(b.contactPhone, 40),
        contactEmail: sanitizeText(b.contactEmail || ownerNorm, 160),
        kaspiPhone: typeof b.kaspiPhone === 'string' ? sanitizeText(b.kaspiPhone, 40) : undefined,
        logoUrl: sanitizeMediaUrl(b.logoUrl),
        coverUrl: sanitizeMediaUrl(b.coverUrl),
        kaspiQrDataUrl: sanitizeMediaUrl(b.kaspiQrDataUrl),
        instagramUrl: sanitizeExternalUrl(b.instagramUrl),
        tiktokUrl: sanitizeExternalUrl(b.tiktokUrl),
        twoGisUrl: sanitizeExternalUrl(b.twoGisUrl),
        videoUrl: sanitizeExternalUrl(b.videoUrl),
        photos: sanitizeMediaArray(b.photos, 20),
      };

      if (existingId) {
        const rows = (await sql`SELECT owner_contact_norm, partner_code, status, data FROM sammi_brands WHERE id = ${existingId} LIMIT 1`) as Array<{
          owner_contact_norm: string;
          partner_code: string;
          status: string;
          data: Record<string, unknown>;
        }>;
        const ex = rows[0];
        if (!ex) throw new ApiError(404, 'not_found', 'Бренд не найден.');
        if (u.role !== 'admin' && ex.owner_contact_norm !== u.contact_norm) {
          throw new ApiError(403, 'forbidden', 'Редактировать магазин может только его владелец или OWNER.');
        }
        const nextStatus =
          u.role === 'admin' && (b.status === 'active' || b.status === 'paused' || b.status === 'blocked')
            ? b.status
            : ex.status;
        const nextPlan =
          u.role === 'admin' && (b.placementPlan === 'free' || b.placementPlan === 'paid' || b.placementPlan === 'subscription')
            ? b.placementPlan
            : ex.data.placementPlan ?? 'free';
        const merged = {
          ...ex.data,
          ...sanitizedBrandPatch,
          id: existingId,
          partnerCode: ex.partner_code,
          ownerContact: ex.owner_contact_norm,
          placementPlan: nextPlan,
          status: nextStatus,
        };
        await sql`
          UPDATE sammi_brands SET status = ${nextStatus}, data = ${JSON.stringify(merged)}::jsonb, updated_at = NOW() WHERE id = ${existingId}
        `;
        await logAudit(u.contact_norm, 'update_brand', `Обновлён бренд «${name}»`, existingId);
        innerRes.status(200).json({ ok: true, brand: merged });
        return;
      }

      const cntRows = (await sql`SELECT count(*)::int AS cnt FROM sammi_brands`) as Array<{ cnt: number }>;
      const partnerCode = indexToPartnerCode(Number(cntRows[0]?.cnt) || 0);
      const id = generateId('brd');
      const now = new Date().toISOString();
      const record = {
        id,
        partnerCode,
        ownerContact: ownerNorm,
        ...sanitizedBrandPatch,
        placementPlan:
          u.role === 'admin' && (b.placementPlan === 'paid' || b.placementPlan === 'subscription')
            ? b.placementPlan
            : 'free',
        status: 'active',
        createdAt: now,
      };
      await sql`
        INSERT INTO sammi_brands (id, partner_code, owner_contact_norm, status, data)
        VALUES (${id}, ${partnerCode}, ${ownerNorm}, 'active', ${JSON.stringify(record)}::jsonb)
      `;
      await logAudit(u.contact_norm, 'create_brand', `Создан магазин «${name}» (код ${partnerCode})`, id);
      innerRes.status(200).json({ ok: true, brand: record });
      return;
    }

    if (action === 'admin_set_brand_status') {
      const u = requireAdmin(authUser);
      const brandId = String(payload.brandId || '');
      const status = payload.status === 'paused' || payload.status === 'blocked' ? payload.status : 'active';
      const placementPlan =
        payload.placementPlan === 'paid' || payload.placementPlan === 'subscription' ? payload.placementPlan : undefined;
      const rows = (await sql`SELECT data FROM sammi_brands WHERE id = ${brandId} LIMIT 1`) as Array<{
        data: Record<string, unknown>;
      }>;
      if (!rows[0]) throw new ApiError(404, 'not_found', 'Бренд не найден.');
      const nextData = {
        ...rows[0].data,
        status,
        ...(placementPlan ? { placementPlan } : {}),
      };
      await sql`
        UPDATE sammi_brands SET status = ${status}, data = ${JSON.stringify(nextData)}::jsonb, updated_at = NOW()
        WHERE id = ${brandId}
      `;
      await logAudit(u.contact_norm, 'admin_set_brand_status', `Бренд ${brandId} → ${status}`, brandId);
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_upsert_staff') {
      const u = requireAdmin(authUser);
      const schema = z.object({
        contact: z.string().trim().min(4).max(160),
        name: z.string().trim().min(2).max(120),
        roleTitle: z.string().trim().min(2).max(100),
        permissions: z.object({
          canViewUsers: z.boolean().default(false),
          canManagePartners: z.boolean().default(false),
          canViewOrders: z.boolean().default(false),
          canViewTech: z.boolean().default(false),
          canViewGeneralStats: z.boolean().default(false),
        }),
      });
      const p = schema.parse(payload);
      const norm = normalizeContact(p.contact);
      if (norm === SAMMI_OWNER_EMAIL) {
        throw new ApiError(400, 'owner_protected', 'Нельзя изменить главный аккаунт OWNER.');
      }
      const id = generateId('stf');
      await sql`
        INSERT INTO sammi_staff (id, contact_norm, name, role_title, permissions, status, updated_at)
        VALUES (${id}, ${norm}, ${p.name}, ${p.roleTitle}, ${JSON.stringify(p.permissions)}::jsonb, 'active', NOW())
        ON CONFLICT (contact_norm) DO UPDATE SET
          name = ${p.name},
          role_title = ${p.roleTitle},
          permissions = ${JSON.stringify(p.permissions)}::jsonb,
          status = 'active',
          updated_at = NOW()
      `;
      await logAudit(u.contact_norm, 'admin_upsert_staff', `Сотрудник ${p.name} (${p.roleTitle}) — ${norm}`, norm);
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_toggle_staff') {
      const u = requireAdmin(authUser);
      const staffId = String(payload.staffId || '');
      const nextStatus = payload.status === 'disabled' ? 'disabled' : 'active';
      await sql`UPDATE sammi_staff SET status = ${nextStatus}, updated_at = NOW() WHERE id = ${staffId}`;
      await logAudit(u.contact_norm, 'admin_toggle_staff', `Сотрудник ${staffId} → ${nextStatus}`, staffId);
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_delete_staff') {
      const u = requireAdmin(authUser);
      const staffId = String(payload.staffId || '');
      await sql`DELETE FROM sammi_staff WHERE id = ${staffId}`;
      await logAudit(u.contact_norm, 'admin_delete_staff', `Отозван доступ сотрудника ${staffId}`, staffId);
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_mark_commission_paid') {
      const u = requireAdmin(authUser);
      const commissionId = String(payload.commissionId || '');
      const now = new Date().toISOString();
      await sql`
        UPDATE sammi_commissions
        SET status = 'paid',
            data = jsonb_set(jsonb_set(data, '{status}', '"paid"'::jsonb), '{updatedAt}', ${JSON.stringify(now)}::jsonb),
            updated_at = NOW()
        WHERE id = ${commissionId} AND status = 'accrued'
      `;
      await logAudit(u.contact_norm, 'admin_mark_commission_paid', `Комиссия ${commissionId} отмечена оплаченной`, commissionId);
      innerRes.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_add_placement_fee') {
      const u = requireAdmin(authUser);
      const schema = z.object({
        partnerId: z.string().min(1),
        partnerName: z.string().min(1).max(160),
        plan: z.enum(['free', 'paid', 'subscription', 'promo']),
        amountKzt: z.number().min(0).max(50_000_000),
        status: z.enum(['pending', 'paid']).default('paid'),
        periodLabel: z.string().min(1).max(80),
      });
      const p = schema.parse(payload);
      const id = generateId('fee');
      const record = { ...p, id, createdAt: new Date().toISOString() };
      await sql`
        INSERT INTO sammi_placement_fees (id, partner_id, data)
        VALUES (${id}, ${p.partnerId}, ${JSON.stringify(record)}::jsonb)
      `;
      await logAudit(u.contact_norm, 'admin_add_placement_fee', `Размещение ${p.partnerName}: ${p.amountKzt} ₸ (${p.plan})`, id);
      innerRes.status(200).json({ ok: true, fee: record });
      return;
    }

    throw new ApiError(400, 'unknown_action', `Неизвестное действие: ${action}`);
  });

  await wrapped(req, res);
}
