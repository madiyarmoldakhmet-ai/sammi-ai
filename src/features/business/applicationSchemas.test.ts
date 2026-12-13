import { describe, expect, it } from 'vitest';
import {
  APPLICATION_COLUMNS, ApplicationFormSchema, ApplicationRowSchema, ReviewDecisionSchema,
  mapReviewError, mapSubmitError, parseLinks, safeHref, toApplicationInsert,
} from './applicationSchemas';

const valid = {
  orgType: 'atelier',
  businessName: '  Alice Atelier ',
  description: 'Custom evening wear made to measure in Almaty.',
  specialization: '',
  city: 'Almaty',
  country: 'Kazakhstan',
  contactEmail: ' Studio@Example.com ',
  contactPhone: '+7 (700) 123-45-67',
  website: '',
  taxId: '',
  portfolio: 'https://example.com/work\nhttps://instagram.com/alice',
};
const USER = '3f2b8d3e-6a3b-4c51-9d9e-0a1b2c3d4e5f';

describe('ApplicationFormSchema', () => {
  it('accepts a complete application and normalizes values', () => {
    const r = ApplicationFormSchema.parse(valid);
    expect(r.businessName).toBe('Alice Atelier');
    expect(r.contactEmail).toBe('studio@example.com');
  });
  it('supports stores, ateliers and manufacturers only', () => {
    for (const t of ['store', 'atelier', 'manufacturer']) expect(ApplicationFormSchema.safeParse({ ...valid, orgType: t }).success).toBe(true);
    for (const t of ['admin', 'brand', '']) expect(ApplicationFormSchema.safeParse({ ...valid, orgType: t }).success).toBe(false);
  });
  it('requires a website or a portfolio link', () => {
    expect(ApplicationFormSchema.safeParse({ ...valid, portfolio: '', website: '' }).success).toBe(false);
    expect(ApplicationFormSchema.safeParse({ ...valid, portfolio: '', website: 'https://shop.example.com' }).success).toBe(true);
  });
  it('rejects non-http links (javascript:, data:, ftp:)', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'ftp://x.com/a', 'example.com']) {
      expect(ApplicationFormSchema.safeParse({ ...valid, portfolio: bad }).success).toBe(false);
    }
    expect(ApplicationFormSchema.safeParse({ ...valid, website: 'javascript:alert(1)' }).success).toBe(false);
  });
  it('allows at most 5 portfolio links', () => {
    const six = Array.from({ length: 6 }, (_, i) => `https://e.com/${i}`).join('\n');
    expect(ApplicationFormSchema.safeParse({ ...valid, portfolio: six }).success).toBe(false);
  });
  it('validates name, description, email, phone and tax id', () => {
    expect(ApplicationFormSchema.safeParse({ ...valid, businessName: 'A' }).success).toBe(false);
    expect(ApplicationFormSchema.safeParse({ ...valid, description: 'too short' }).success).toBe(false);
    expect(ApplicationFormSchema.safeParse({ ...valid, contactEmail: 'nope' }).success).toBe(false);
    expect(ApplicationFormSchema.safeParse({ ...valid, contactPhone: 'abc' }).success).toBe(false);
    expect(ApplicationFormSchema.safeParse({ ...valid, taxId: '12 34' }).success).toBe(false);
    expect(ApplicationFormSchema.safeParse({ ...valid, taxId: '123456789012' }).success).toBe(true);
  });
});

describe('toApplicationInsert', () => {
  it('maps to columns, turns empty optionals into null and never sends status/reviewer fields', () => {
    const row = toApplicationInsert(ApplicationFormSchema.parse(valid), USER);
    expect(row.applicant_id).toBe(USER);
    expect(row.contact_phone).toBe('+7 (700) 123-45-67');
    expect(row.website).toBe(null);
    expect(row.tax_id).toBe(null);
    expect(row.specialization).toBe(null);
    expect(row.portfolio_links).toEqual(['https://example.com/work', 'https://instagram.com/alice']);
    for (const forbidden of ['status', 'reviewed_by', 'reviewed_at', 'review_note', 'organization_id']) {
      expect(row).not.toHaveProperty(forbidden);
    }
  });
});

describe('links', () => {
  it('parseLinks trims, drops blanks and duplicates', () => {
    expect(parseLinks(' https://a.com \n\nhttps://a.com\r\nhttps://b.com ')).toEqual(['https://a.com', 'https://b.com']);
  });
  it('safeHref only returns http(s) URLs', () => {
    expect(safeHref('https://a.com/x')).toBe('https://a.com/x');
    expect(safeHref('javascript:alert(1)')).toBe(null);
    expect(safeHref(null)).toBe(null);
  });
});

describe('ReviewDecisionSchema', () => {
  it('approval needs no note', () => {
    expect(ReviewDecisionSchema.safeParse({ decision: 'approve', note: '' }).success).toBe(true);
  });
  it('rejection requires an explanation', () => {
    expect(ReviewDecisionSchema.safeParse({ decision: 'reject', note: '  no ' }).success).toBe(false);
    expect(ReviewDecisionSchema.safeParse({ decision: 'reject', note: 'Portfolio links are not reachable.' }).success).toBe(true);
  });
  it('rejects unknown decisions', () => {
    expect(ReviewDecisionSchema.safeParse({ decision: 'maybe', note: '' }).success).toBe(false);
  });
});

describe('error mapping', () => {
  it('maps review errors', () => {
    expect(mapReviewError({ code: '42501' })).toContain('not allowed');
    expect(mapReviewError({ code: 'AP409' })).toContain('already reviewed');
    expect(mapReviewError({ code: 'P0002' })).toContain('no longer exists');
    expect(mapReviewError({ code: 'XX', message: 'SECRET sql detail' })).not.toContain('SECRET');
  });
  it('maps submit errors', () => {
    expect(mapSubmitError({ code: '23505' })).toContain('under review');
    expect(mapSubmitError({ code: '23514' })).toContain('not accepted');
    expect(mapSubmitError({ message: 'SECRET' })).not.toContain('SECRET');
  });
});

describe('ApplicationRowSchema', () => {
  const row = {
    id: USER, applicant_id: USER, org_type: 'atelier', business_name: 'A', description: null, specialization: null,
    city: null, country: null, contact_email: null, contact_phone: null, website: null, tax_id: null,
    portfolio_links: [], status: 'pending', review_note: null, reviewed_at: null, organization_id: null, created_at: '2026-12-04T00:00:00Z',
  };
  it('parses a valid row and rejects an unknown status', () => {
    expect(ApplicationRowSchema.safeParse(row).success).toBe(true);
    expect(ApplicationRowSchema.safeParse({ ...row, status: 'hacked' }).success).toBe(false);
  });
  it('builds the column list from the schema', () => {
    expect(APPLICATION_COLUMNS).toContain('portfolio_links');
    expect(APPLICATION_COLUMNS.split(', ').length).toBe(Object.keys(row).length);
  });
});
