import crypto from 'node:crypto';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

export const SAMMI_OWNER_EMAIL = 'symbat11.05@icloud.com';

let cachedSql: NeonQueryFunction<false, false> | null = null;
let schemaReadyPromise: Promise<void> | null = null;

export function getDatabaseUrl(): string | null {
  const url = (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
  return url || null;
}

export function isDatabaseConfigured(): boolean {
  return getDatabaseUrl() !== null;
}

export function getSql(): NeonQueryFunction<false, false> {
  if (!cachedSql) {
    const url = getDatabaseUrl();
    if (!url) {
      throw new Error('DATABASE_URL is not configured on the server.');
    }
    cachedSql = neon(url);
  }
  return cachedSql;
}

export function normalizeContact(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  const digits = trimmed.replace(/[^\d+]/g, '');
  if (digits.startsWith('8') && digits.length === 11) {
    return `+7${digits.slice(1)}`;
  }
  if (digits.startsWith('7') && digits.length === 11) {
    return `+${digits}`;
  }
  return digits || trimmed;
}

function getSessionSecret(): string {
  const explicit = process.env.SAMMI_SESSION_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;
  const dbUrl = getDatabaseUrl() || 'sammi-local-dev-secret';
  return crypto.createHash('sha256').update(`sammi-hmac-v1:${dbUrl}`).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface SessionTokenPayload {
  uid: string;
  contact: string;
  exp: number;
}

export function signSessionToken(uid: string, contact: string): string {
  const payload: SessionTokenPayload = {
    uid,
    contact: normalizeContact(contact),
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.replace(/^Bearer\s+/i, '').trim();
  const dot = trimmed.indexOf('.');
  if (dot <= 0) return null;
  const body = trimmed.slice(0, dot);
  const sig = trimmed.slice(dot + 1);
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed.uid || !parsed.contact || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function ensureSchema(): Promise<void> {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    const sql = getSql();

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_users (
        id TEXT PRIMARY KEY,
        contact_norm TEXT UNIQUE NOT NULL,
        email TEXT NOT NULL DEFAULT '—',
        phone TEXT NOT NULL DEFAULT '—',
        name TEXT NOT NULL,
        password_hash TEXT,
        role TEXT NOT NULL DEFAULT 'buyer',
        city TEXT NOT NULL DEFAULT 'Алматы',
        status TEXT NOT NULL DEFAULT 'active',
        orders_count INTEGER NOT NULL DEFAULT 0,
        saved_standard_size TEXT NOT NULL DEFAULT 'M',
        saved_measurements JSONB NOT NULL DEFAULT '{}'::jsonb,
        addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
        favorites JSONB NOT NULL DEFAULT '[]'::jsonb,
        has_seen_size_prompt BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_ateliers (
        id TEXT PRIMARY KEY,
        owner_contact_norm TEXT NOT NULL,
        data JSONB NOT NULL,
        verification_status TEXT NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_products (
        id TEXT PRIMARY KEY,
        owner_contact_norm TEXT NOT NULL,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_designs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_orders (
        id TEXT PRIMARY KEY,
        order_number TEXT UNIQUE NOT NULL,
        buyer_user_id TEXT,
        buyer_contact_norm TEXT,
        atelier_id TEXT NOT NULL,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_payments (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_fabrics (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    // Safe additive schema migrations for user profile extras & multi-atelier tailoring requests
    await sql`
      ALTER TABLE sammi_users
      ADD COLUMN IF NOT EXISTS profile_extra JSONB NOT NULL DEFAULT '{}'::jsonb
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_tailoring_requests (
        id TEXT PRIMARY KEY,
        request_number TEXT UNIQUE NOT NULL,
        buyer_user_id TEXT NOT NULL,
        city TEXT NOT NULL DEFAULT 'Алматы',
        status TEXT NOT NULL DEFAULT 'awaiting_responses',
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_brands (
        id TEXT PRIMARY KEY,
        partner_code TEXT UNIQUE NOT NULL,
        owner_contact_norm TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        order_seq INTEGER NOT NULL DEFAULT 0,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_staff (
        id TEXT PRIMARY KEY,
        contact_norm TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        role_title TEXT NOT NULL,
        permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_commissions (
        id TEXT PRIMARY KEY,
        order_id TEXT UNIQUE NOT NULL,
        partner_id TEXT NOT NULL,
        data JSONB NOT NULL,
        status TEXT NOT NULL DEFAULT 'accrued',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_placement_fees (
        id TEXT PRIMARY KEY,
        partner_id TEXT NOT NULL,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_audit_logs (
        id TEXT PRIMARY KEY,
        actor_contact TEXT NOT NULL,
        action TEXT NOT NULL,
        target_id TEXT,
        summary TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_analytics_events (
        session_id TEXT PRIMARY KEY,
        last_path TEXT NOT NULL DEFAULT '/',
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS sammi_rate_limits (
        bucket_key TEXT PRIMARY KEY,
        window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        count INTEGER NOT NULL DEFAULT 1
      )
    `;

    await sql`CREATE INDEX IF NOT EXISTS idx_sammi_ateliers_status ON sammi_ateliers (verification_status)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sammi_orders_atelier ON sammi_orders (atelier_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sammi_orders_buyer ON sammi_orders (buyer_user_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sammi_designs_user ON sammi_designs (user_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sammi_tailoring_buyer ON sammi_tailoring_requests (buyer_user_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sammi_brands_owner ON sammi_brands (owner_contact_norm)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sammi_commissions_partner ON sammi_commissions (partner_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sammi_rate_limits_window ON sammi_rate_limits (window_start)`;

    // Ensure Chief Owner account symbat11.05@icloud.com always exists with role = 'admin'
    await sql`
      INSERT INTO sammi_users (id, contact_norm, email, phone, name, role, city, status, has_seen_size_prompt)
      VALUES (
        'usr-owner-symbat',
        ${SAMMI_OWNER_EMAIL},
        ${SAMMI_OWNER_EMAIL},
        '—',
        'Symbat (Главный администратор)',
        'admin',
        'Алматы',
        'active',
        TRUE
      )
      ON CONFLICT (contact_norm) DO UPDATE SET role = 'admin', status = 'active'
    `;
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(1000 + crypto.randomInt(0, 9000));
  return `SAMMI-${y}${m}${d}-${rand}`;
}
