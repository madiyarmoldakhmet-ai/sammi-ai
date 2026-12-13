import { z } from 'zod';

/** What an applicant may choose. The database also knows 'brand' and 'designer' for later phases. */
export const APPLICANT_ORG_TYPES = ['store', 'atelier', 'manufacturer'] as const;
export const ORG_TYPES = ['store', 'brand', 'designer', 'atelier', 'manufacturer'] as const;
export type OrgType = (typeof ORG_TYPES)[number];

export const ORG_TYPE_LABELS: Record<OrgType, string> = {
  store: 'Clothing store',
  brand: 'Brand',
  designer: 'Designer',
  atelier: 'Atelier',
  manufacturer: 'Manufacturer',
};

export const ORG_TYPE_HELP: Record<(typeof APPLICANT_ORG_TYPES)[number], string> = {
  store: 'Sells ready-made clothing to customers.',
  atelier: 'Custom tailoring and made-to-measure garments.',
  manufacturer: 'Produces garments for brands and customers.',
};

export const MAX_PORTFOLIO_LINKS = 5;
const HTTP_URL = /^https?:\/\/[^\s]+$/i;
const URL_ERROR = 'Use a full link starting with http:// or https://';

/** One link per line; blanks and exact duplicates removed. */
export function parseLinks(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const link = line.trim();
    if (link === '' || seen.has(link)) continue;
    seen.add(link);
    out.push(link);
  }
  return out;
}

/** Only http(s) links may ever become clickable (blocks javascript: and data: URLs). */
export function safeHref(url: string | null | undefined): string | null {
  return url && HTTP_URL.test(url) ? url : null;
}

const optionalUrl = z.string().trim().max(300, 'Use at most 300 characters.').refine((v) => v === '' || HTTP_URL.test(v), URL_ERROR);

export const ApplicationFormSchema = z
  .object({
    orgType: z.enum(APPLICANT_ORG_TYPES, { errorMap: () => ({ message: 'Choose what kind of business you are.' }) }),
    businessName: z.string().trim().min(2, 'Enter your business name.').max(120, 'Use at most 120 characters.'),
    description: z.string().trim().min(20, 'Describe your business in at least 20 characters.').max(2000, 'Use at most 2000 characters.'),
    specialization: z.string().trim().max(500, 'Use at most 500 characters.'),
    city: z.string().trim().min(2, 'Enter your city.').max(80, 'Use at most 80 characters.'),
    country: z.string().trim().min(2, 'Enter your country.').max(80, 'Use at most 80 characters.'),
    contactEmail: z.string().trim().toLowerCase().email('Enter a valid contact email.'),
    contactPhone: z
      .string()
      .trim()
      .max(32, 'Use at most 32 characters.')
      .refine((v) => v === '' || /^\+?[\d\s()-]{6,31}$/.test(v), 'Enter a valid phone number.'),
    website: optionalUrl,
    taxId: z
      .string()
      .trim()
      .max(32, 'Use at most 32 characters.')
      .refine((v) => v === '' || /^[A-Za-z0-9-]{5,32}$/.test(v), 'Use letters, digits and dashes only (5 to 32 characters).'),
    portfolio: z.string().max(2000, 'Too much text.'),
  })
  .superRefine((v, ctx) => {
    const links = parseLinks(v.portfolio);
    if (links.length > MAX_PORTFOLIO_LINKS) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['portfolio'], message: `Add at most ${MAX_PORTFOLIO_LINKS} links.` });
    } else if (links.some((l) => l.length > 300 || !HTTP_URL.test(l))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['portfolio'], message: `Every portfolio link must start with http:// or https://` });
    } else if (links.length === 0 && v.website === '') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['portfolio'], message: 'Add your website or at least one portfolio link.' });
    }
  });

export type ApplicationForm = z.input<typeof ApplicationFormSchema>;
export type ValidApplication = z.output<typeof ApplicationFormSchema>;

export interface ApplicationInsert {
  applicant_id: string;
  org_type: (typeof APPLICANT_ORG_TYPES)[number];
  business_name: string;
  description: string;
  specialization: string | null;
  city: string;
  country: string;
  contact_email: string;
  contact_phone: string | null;
  website: string | null;
  tax_id: string | null;
  portfolio_links: string[];
}

const orNull = (v: string) => (v === '' ? null : v);

/** Maps the validated form to database columns. Status/reviewer fields are never sent; the database owns them. */
export function toApplicationInsert(v: ValidApplication, applicantId: string): ApplicationInsert {
  return {
    applicant_id: applicantId,
    org_type: v.orgType,
    business_name: v.businessName,
    description: v.description,
    specialization: orNull(v.specialization),
    city: v.city,
    country: v.country,
    contact_email: v.contactEmail,
    contact_phone: orNull(v.contactPhone),
    website: orNull(v.website),
    tax_id: orNull(v.taxId),
    portfolio_links: parseLinks(v.portfolio),
  };
}

// ---------- rows read back from the database ----------
export const ApplicationStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

export const ApplicationRowSchema = z.object({
  id: z.string().uuid(),
  applicant_id: z.string().uuid(),
  org_type: z.enum(ORG_TYPES),
  business_name: z.string(),
  description: z.string().nullable(),
  specialization: z.string().nullable(),
  city: z.string().nullable(),
  country: z.string().nullable(),
  contact_email: z.string().nullable(),
  contact_phone: z.string().nullable(),
  website: z.string().nullable(),
  tax_id: z.string().nullable(),
  portfolio_links: z.array(z.string()),
  status: ApplicationStatusSchema,
  review_note: z.string().nullable(),
  reviewed_at: z.string().nullable(),
  organization_id: z.string().uuid().nullable(),
  created_at: z.string(),
});
export type ApplicationRow = z.infer<typeof ApplicationRowSchema>;

/** Derived from the schema so the select list can never drift from what we parse. */
export const APPLICATION_COLUMNS = ApplicationRowSchema.keyof().options.join(', ');

export const MembershipRowSchema = z.object({
  organization_id: z.string().uuid(),
  role: z.enum(['owner', 'manager', 'staff']),
});
export const OrganizationRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  org_type: z.enum(ORG_TYPES),
  status: z.enum(['active', 'suspended']),
});
export const ApplicantProfileSchema = z.object({ id: z.string().uuid(), display_name: z.string().nullable() });

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  pending: 'Under review',
  approved: 'Approved',
  rejected: 'Not approved',
};

// ---------- admin review ----------
export const ReviewDecisionSchema = z
  .object({ decision: z.enum(['approve', 'reject']), note: z.string().trim().max(1000, 'Use at most 1000 characters.') })
  .superRefine((v, ctx) => {
    if (v.decision === 'reject' && v.note.length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Explain the rejection in at least 5 characters so the applicant knows why.',
      });
    }
  });

interface DbErrorLike {
  code?: string;
  message?: string;
}

export function mapReviewError(e: DbErrorLike): string {
  switch (e.code) {
    case '42501':
      return 'You are not allowed to review applications.';
    case 'AP409':
      return 'This application was already reviewed. Refresh the list.';
    case 'P0002':
      return 'This application no longer exists.';
    default:
      return 'Could not save the decision. Please try again.';
  }
}

export function mapSubmitError(e: DbErrorLike): string {
  switch (e.code) {
    case '23505':
      return 'You already have an application under review.';
    case '23514':
      return 'Some details were not accepted. Check the links and field lengths.';
    case '42501':
      return 'You are not allowed to submit this application. Sign in again and retry.';
    default:
      return 'Could not submit your application. Please try again.';
  }
}
