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

function applyCors(res: VercelResponse) {
  const origin = process.env.ALLOWED_ORIGIN?.trim() || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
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

async function buildSnapshot(user: DbUserRow | null, guestOrderNumber?: string) {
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
    orderRows = (await sql`
      SELECT id, data FROM sammi_orders WHERE order_number = ${guestOrderNumber} LIMIT 5
    `) as Array<{ id: string; data: Record<string, unknown> }>;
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
  applyCors(res);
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
    const authUser = await resolveAuthUser(innerReq);

    if (innerReq.method === 'GET') {
      const qrToken = typeof innerReq.query?.qrToken === 'string' ? innerReq.query.qrToken.trim() : '';
      if (qrToken) {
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

      const orderNum = typeof innerReq.query?.orderNumber === 'string' ? innerReq.query.orderNumber.trim() : undefined;
      const snapshot = await buildSnapshot(authUser, orderNum);
      innerRes.status(200).json(snapshot);
      return;
    }

    const { action, payload } = readJson(innerReq, ActionBodySchema, 4_000_000);

    // =========================================================================
    // 1. AUTHENTICATION (Register / Login with real scrypt hashes + HMAC token)
    // =========================================================================
    if (action === 'auth_register' || action === 'auth_login') {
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
            throw new ApiError(401, 'invalid_password', 'Неверный пароль. Проверьте данные и попробуйте снова.');
          }
        } else {
          // First-time sign-in for Chief Owner or a pre-granted partner account: bind their real password!
          const nextHash = hashPassword(data.password);
          const nextName =
            isOwner
              ? user.name
              : data.nickname && data.nickname.length >= 2
                ? data.nickname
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
        if (action === 'auth_login' && !isOwner) {
          throw new ApiError(
            404,
            'account_not_found',
            'Аккаунт с этим email/телефоном не найден. Переключитесь на регистрацию.',
          );
        }
        const newId = isOwner ? 'usr-owner-symbat' : generateId('usr');
        const pwHash = hashPassword(data.password);
        const displayName =
          data.nickname && data.nickname.length >= 2
            ? data.nickname
            : isOwner
              ? 'Symbat (Главный администратор)'
              : data.contact.split('@')[0] || 'Пользователь';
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
        favorites: z.array(z.string()).max(200).optional(),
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
      if (p.avatarUrl !== undefined) nextExtra.avatarUrl = p.avatarUrl;
      if (p.facePhotoUrl !== undefined) nextExtra.facePhotoUrl = p.facePhotoUrl;

      const updatedRows = (await sql`
        UPDATE sammi_users
        SET
          name = COALESCE(${p.name ?? null}, name),
          email = COALESCE(${p.email ? p.email : null}, email),
          phone = COALESCE(${p.phone ? p.phone : null}, phone),
          city = COALESCE(${p.city ?? null}, city),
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
    // 3. SAVED DESIGNS (CREATE)
    // =========================================================================
    if (action === 'save_design') {
      const u = requireUser(authUser);
      const design = payload.design as Record<string, unknown> | undefined;
      if (!design || typeof design.id !== 'string') {
        throw new ApiError(400, 'invalid_design', 'Некорректные данные дизайна.');
      }
      await sql`
        INSERT INTO sammi_designs (id, user_id, data, updated_at)
        VALUES (${design.id}, ${u.id}, ${JSON.stringify(design)}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE SET data = ${JSON.stringify(design)}::jsonb, updated_at = NOW()
      `;
      innerRes.status(200).json({ ok: true, design });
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
    // 4. BUY PRODUCTS (STRICTLY PARTNERS & OWNER ONLY!)
    // =========================================================================
    if (action === 'publish_product') {
      const u = requirePartner(authUser);
      const prod = payload.product as Record<string, unknown> | undefined;
      if (!prod || typeof prod.title !== 'string' || prod.title.trim().length < 2) {
        throw new ApiError(400, 'invalid_product', 'Укажите корректное название и цену товара.');
      }
      const id = typeof prod.id === 'string' && prod.id.trim() ? prod.id : generateId('prod');
      const now = new Date().toISOString();
      const record = {
        ...prod,
        id,
        ownerContact: u.contact_norm,
        reviews: Array.isArray(prod.reviews) ? prod.reviews : [],
        createdAt: typeof prod.createdAt === 'string' ? prod.createdAt : now,
      };
      await sql`
        INSERT INTO sammi_products (id, owner_contact_norm, data, updated_at)
        VALUES (${id}, ${u.contact_norm}, ${JSON.stringify(record)}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE SET data = ${JSON.stringify(record)}::jsonb, updated_at = NOW()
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
      const app = payload.atelier as Record<string, unknown> | undefined;
      if (!app || typeof app.name !== 'string' || app.name.trim().length < 2) {
        throw new ApiError(400, 'invalid_atelier', 'Укажите название ателье или производителя.');
      }
      const id = generateId('at');
      const status = u.role === 'admin' ? 'approved' : 'pending';
      const ownerContactNorm =
        typeof app.contactEmail === 'string' && app.contactEmail.includes('@')
          ? normalizeContact(app.contactEmail)
          : u.contact_norm;
      const record = {
        ...app,
        id,
        ownerContact: ownerContactNorm,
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
      // Protect verificationStatus from non-admin modification
      const safePatch = { ...patch };
      if (u.role !== 'admin') {
        delete safePatch.verificationStatus;
        delete safePatch.completedOrders;
        delete safePatch.id;
      }
      const updated = { ...existing.data, ...safePatch, id: atelierId };
      await sql`
        UPDATE sammi_ateliers SET data = ${JSON.stringify(updated)}::jsonb, updated_at = NOW()
        WHERE id = ${atelierId}
      `;
      innerRes.status(200).json({ ok: true, atelier: updated });
      return;
    }

    // =========================================================================
    // 6. ORDERS & HONEST KASPI PAYMENTS (Guest BUY + Signed-in CREATE/BUY)
    // =========================================================================
    if (action === 'create_order') {
      const rawOrder = payload.order as Record<string, unknown> | undefined;
      if (!rawOrder || typeof rawOrder.totalKzt !== 'number' || rawOrder.totalKzt <= 0) {
        throw new ApiError(400, 'invalid_order', 'Некорректные данные заказа.');
      }
      const now = new Date().toISOString();
      const orderId = generateId('ord');
      const orderNumber = generateOrderNumber();
      const qrToken = crypto.randomBytes(16).toString('hex');
      const atelierId = String(rawOrder.atelierId || 'buy-seller');

      // Generate scalable partner public order code (e.g. A-1, B-12, AA-864)
      let publicOrderCode = orderNumber;
      const brandSeqRows = (await sql`
        UPDATE sammi_brands SET order_seq = order_seq + 1, updated_at = NOW()
        WHERE id = ${atelierId} OR owner_contact_norm = ${normalizeContact(atelierId)}
        RETURNING partner_code, order_seq
      `) as Array<{ partner_code: string; order_seq: number }>;
      if (brandSeqRows[0]) {
        publicOrderCode = formatPublicOrderCode(brandSeqRows[0].partner_code, brandSeqRows[0].order_seq);
      } else {
        const ordCountRows = (await sql`
          SELECT count(*)::int AS cnt FROM sammi_orders WHERE atelier_id = ${atelierId}
        `) as Array<{ cnt: number }>;
        const nextSeq = (Number(ordCountRows[0]?.cnt) || 0) + 1;
        publicOrderCode = formatPublicOrderCode('A', nextSeq);
      }

      const buyerContactNorm = authUser
        ? authUser.contact_norm
        : normalizeContact(String(rawOrder.buyerPhone || rawOrder.buyerEmail || 'guest'));

      const orderRecord = {
        ...rawOrder,
        id: orderId,
        orderNumber,
        publicOrderCode,
        qrToken,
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
        provider: rawOrder.paymentMethod === 'kaspi_pay' ? 'Kaspi Pay' : 'Kaspi QR / Перевод',
        method: rawOrder.paymentMethod || 'kaspi_qr',
        amountKzt: rawOrder.totalKzt,
        status: 'pending',
        reference: `KSP-${orderNumber.slice(-4)}`,
        createdAt: now,
      };

      const atelierIdForInsert = String(rawOrder.atelierId || 'buy-seller');
      await sql`
        INSERT INTO sammi_orders (id, order_number, buyer_user_id, buyer_contact_norm, atelier_id, data)
        VALUES (${orderId}, ${orderNumber}, ${authUser?.id ?? null}, ${buyerContactNorm}, ${atelierIdForInsert}, ${JSON.stringify(orderRecord)}::jsonb)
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
      const orderId = typeof payload.orderId === 'string' ? payload.orderId : '';
      if (!orderId) throw new ApiError(400, 'invalid_id', 'Не указан ID заказа.');
      const rows = (await sql`SELECT data FROM sammi_orders WHERE id = ${orderId} LIMIT 1`) as Array<{
        data: Record<string, unknown>;
      }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Заказ не найден.');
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
        const owned = (await sql`
          SELECT id FROM sammi_ateliers WHERE id = ${existing.atelier_id} AND owner_contact_norm = ${u.contact_norm} LIMIT 1
        `) as Array<{ id: string }>;
        if (owned.length === 0) {
          throw new ApiError(403, 'forbidden', 'Управлять заказом может только назначенное ателье или администратор.');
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
          atelierRejectionReason: typeof payload.reason === 'string' ? payload.reason : undefined,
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
    // 7. REAL BUYER REVIEWS (Products & Ateliers)
    // =========================================================================
    if (action === 'add_product_review') {
      const schema = z.object({
        productId: z.string().min(1),
        author: z.string().trim().min(1).max(80),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(1).max(1000),
      });
      const r = schema.parse(payload);
      const rows = (await sql`SELECT data FROM sammi_products WHERE id = ${r.productId} LIMIT 1`) as Array<{
        data: Record<string, unknown>;
      }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Товар не найден.');
      const review = {
        id: generateId('rev'),
        author: r.author,
        rating: r.rating,
        comment: r.comment,
        createdAt: new Date().toISOString(),
      };
      const prevReviews = Array.isArray(existing.data.reviews) ? existing.data.reviews : [];
      const updated = { ...existing.data, reviews: [review, ...prevReviews].slice(0, 200) };
      await sql`
        UPDATE sammi_products SET data = ${JSON.stringify(updated)}::jsonb, updated_at = NOW()
        WHERE id = ${r.productId}
      `;
      innerRes.status(200).json({ ok: true, review });
      return;
    }

    if (action === 'add_atelier_review') {
      const schema = z.object({
        atelierId: z.string().min(1),
        author: z.string().trim().min(1).max(80),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(1).max(1000),
      });
      const r = schema.parse(payload);
      const rows = (await sql`SELECT data FROM sammi_ateliers WHERE id = ${r.atelierId} LIMIT 1`) as Array<{
        data: Record<string, unknown>;
      }>;
      const existing = rows[0];
      if (!existing) throw new ApiError(404, 'not_found', 'Ателье не найдено.');
      const review = {
        id: generateId('rev'),
        author: r.author,
        rating: r.rating,
        comment: r.comment,
        createdAt: new Date().toISOString(),
      };
      const prevReviews = Array.isArray(existing.data.reviews) ? existing.data.reviews : [];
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
      const totalKzt = Number(chosen.proposedPriceKzt) || 25000;
      const design = (existing.design ?? {}) as Record<string, unknown>;

      const orderRecord = {
        id: orderId,
        orderNumber,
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
      const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.slice(0, 64) : '';
      const path = typeof payload.path === 'string' ? payload.path.slice(0, 120) : '/';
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
      const name = String(b.name || '').trim();
      if (name.length < 2) throw new ApiError(400, 'invalid_brand', 'Укажите название магазина / бренда.');
      const existingId = typeof b.id === 'string' && b.id ? b.id : null;
      const ownerNorm =
        u.role === 'admin' && typeof b.ownerContact === 'string' && b.ownerContact.trim()
          ? normalizeContact(b.ownerContact)
          : u.contact_norm;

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
        const merged = {
          ...ex.data,
          ...b,
          id: existingId,
          partnerCode: ex.partner_code,
          ownerContact: ex.owner_contact_norm,
          status: u.role === 'admin' && typeof b.status === 'string' ? b.status : ex.status,
        };
        await sql`
          UPDATE sammi_brands SET data = ${JSON.stringify(merged)}::jsonb, updated_at = NOW() WHERE id = ${existingId}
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
        name,
        logoUrl: typeof b.logoUrl === 'string' ? b.logoUrl : undefined,
        coverUrl: typeof b.coverUrl === 'string' ? b.coverUrl : undefined,
        description: String(b.description || ''),
        city: String(b.city || 'Алматы'),
        address: typeof b.address === 'string' ? b.address : undefined,
        contactPhone: String(b.contactPhone || ''),
        contactEmail: String(b.contactEmail || ownerNorm),
        kaspiPhone: typeof b.kaspiPhone === 'string' ? b.kaspiPhone : undefined,
        kaspiQrDataUrl: typeof b.kaspiQrDataUrl === 'string' ? b.kaspiQrDataUrl : undefined,
        instagramUrl: typeof b.instagramUrl === 'string' ? b.instagramUrl : undefined,
        tiktokUrl: typeof b.tiktokUrl === 'string' ? b.tiktokUrl : undefined,
        twoGisUrl: typeof b.twoGisUrl === 'string' ? b.twoGisUrl : undefined,
        videoUrl: typeof b.videoUrl === 'string' ? b.videoUrl : undefined,
        photos: Array.isArray(b.photos) ? b.photos : [],
        placementPlan: b.placementPlan === 'paid' || b.placementPlan === 'subscription' ? b.placementPlan : 'free',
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
