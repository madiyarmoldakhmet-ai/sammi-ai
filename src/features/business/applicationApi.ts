import { z } from 'zod';
import { supabase } from '@/shared/lib/supabase';
import {
  APPLICATION_COLUMNS, ApplicantProfileSchema, ApplicationRowSchema, MembershipRowSchema, OrganizationRowSchema,
  mapReviewError, mapSubmitError, type ApplicationInsert, type ApplicationRow, type ApplicationStatus,
} from './applicationSchemas';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

function parseRows<S extends z.ZodTypeAny>(schema: S, data: unknown, what: string): z.infer<S>[] {
  const parsed = z.array(schema).safeParse(data);
  if (!parsed.success) {
    console.error(`Unexpected ${what} format:`, parsed.error.issues[0]);
    throw new Error(`Received unexpected ${what} data.`);
  }
  return parsed.data;
}

/** Submits an application. Status, reviewer and organization fields are owned by the database. */
export async function submitApplication(row: ApplicationInsert): Promise<void> {
  const { error } = await client().from('business_applications').insert(row);
  if (error) {
    console.error('Application insert failed:', error.code, error.message);
    throw new Error(mapSubmitError(error));
  }
}

export async function listMyApplications(userId: string): Promise<ApplicationRow[]> {
  const { data, error } = await client()
    .from('business_applications')
    .select(APPLICATION_COLUMNS)
    .eq('applicant_id', userId)
    .order('created_at', { ascending: false });
  if (error) {
    console.error('Application list failed:', error.message);
    throw new Error('Could not load your applications.');
  }
  return parseRows(ApplicationRowSchema, data, 'application');
}

export interface MyOrganization {
  id: string;
  name: string;
  orgType: z.infer<typeof OrganizationRowSchema>['org_type'];
  status: 'active' | 'suspended';
  role: 'owner' | 'manager' | 'staff';
}

/** Organizations the user belongs to. Two plain queries; both are protected by row-level security. */
export async function listMyOrganizations(userId: string): Promise<MyOrganization[]> {
  const db = client();
  const { data: memberData, error: memberError } = await db.from('organization_members').select('organization_id, role').eq('user_id', userId);
  if (memberError) {
    console.error('Membership list failed:', memberError.message);
    throw new Error('Could not load your organizations.');
  }
  const members = parseRows(MembershipRowSchema, memberData, 'membership');
  if (members.length === 0) return [];

  const { data: orgData, error: orgError } = await db
    .from('organizations')
    .select('id, name, org_type, status')
    .in('id', members.map((m) => m.organization_id));
  if (orgError) {
    console.error('Organization list failed:', orgError.message);
    throw new Error('Could not load your organizations.');
  }
  const orgs = parseRows(OrganizationRowSchema, orgData, 'organization');
  return members.flatMap((m) => {
    const org = orgs.find((o) => o.id === m.organization_id);
    return org ? [{ id: org.id, name: org.name, orgType: org.org_type, status: org.status, role: m.role }] : [];
  });
}

export interface AdminApplication extends ApplicationRow {
  applicantName: string | null;
}

/** Admin view. Row-level security only returns other people's applications to admins. */
export async function listApplicationsForAdmin(filter: ApplicationStatus | 'all'): Promise<AdminApplication[]> {
  const db = client();
  let query = db.from('business_applications').select(APPLICATION_COLUMNS).order('created_at', { ascending: false }).limit(50);
  if (filter !== 'all') query = query.eq('status', filter);
  const { data, error } = await query;
  if (error) {
    console.error('Admin application list failed:', error.message);
    throw new Error('Could not load applications.');
  }
  const apps = parseRows(ApplicationRowSchema, data, 'application');
  if (apps.length === 0) return [];

  const ids = [...new Set(apps.map((a) => a.applicant_id))];
  const { data: profileData, error: profileError } = await db.from('profiles').select('id, display_name').in('id', ids);
  if (profileError) {
    console.error('Applicant lookup failed:', profileError.message);
    throw new Error('Could not load applicant names.');
  }
  const names = new Map(parseRows(ApplicantProfileSchema, profileData, 'profile').map((p) => [p.id, p.display_name]));
  return apps.map((a) => ({ ...a, applicantName: names.get(a.applicant_id) ?? null }));
}

/** Calls the database function that checks the caller is an admin and creates the organization atomically. */
export async function reviewApplication(id: string, decision: 'approve' | 'reject', note: string): Promise<void> {
  const { error } = await client().rpc('review_business_application', {
    application_id: id,
    approve: decision === 'approve',
    note: note === '' ? null : note,
  });
  if (error) {
    console.error('Review failed:', error.code, error.message);
    throw new Error(mapReviewError(error));
  }
}
