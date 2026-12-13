import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { fieldErrors, type FieldErrors } from '@/features/auth/authSchemas';
import { Field, Notice, PageShell, PrimaryButton, SelectField, TextareaField } from '@/shared/ui/ui';
import { listMyApplications, submitApplication } from './applicationApi';
import {
  APPLICANT_ORG_TYPES, ApplicationFormSchema, MAX_PORTFOLIO_LINKS, ORG_TYPE_HELP, ORG_TYPE_LABELS,
  toApplicationInsert, type ApplicationForm,
} from './applicationSchemas';

const EMPTY: ApplicationForm = {
  orgType: 'store',
  businessName: '',
  description: '',
  specialization: '',
  city: '',
  country: 'Kazakhstan',
  contactEmail: '',
  contactPhone: '',
  website: '',
  taxId: '',
  portfolio: '',
};

export function ApplyPage() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const existing = useQuery({ queryKey: ['my-applications', userId], queryFn: () => listMyApplications(userId), enabled: userId !== '' });

  const [form, setForm] = useState<ApplicationForm>({ ...EMPTY, contactEmail: user?.email ?? '' });
  const [errors, setErrors] = useState<FieldErrors>({});

  const submit = useMutation({
    mutationFn: (row: ReturnType<typeof toApplicationInsert>) => submitApplication(row),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['my-applications', userId] });
      navigate('/business', { replace: true });
    },
  });

  const set = (key: keyof ApplicationForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = ApplicationFormSchema.safeParse(form);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    submit.mutate(toApplicationInsert(parsed.data, userId));
  }

  if (existing.data?.some((a) => a.status === 'pending')) {
    return (
      <PageShell title="Application under review">
        <Notice kind="info">You already have an application under review. You can submit another one if it is not approved.</Notice>
        <Link className="underline underline-offset-4" to="/business">
          View status
        </Link>
      </PageShell>
    );
  }

  return (
    <PageShell title="Apply for a business account" intro="Tell us about your business. An administrator reviews every application before business access is granted." wide>
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        {submit.isError ? <Notice kind="error">{submit.error.message}</Notice> : null}

        <SelectField id="orgType" label="Business type" value={form.orgType} onChange={set('orgType')} error={errors.orgType}>
          {APPLICANT_ORG_TYPES.map((t) => (
            <option key={t} value={t}>
              {ORG_TYPE_LABELS[t]}
            </option>
          ))}
        </SelectField>
        <p className="-mt-3 text-sm text-gray-600">{ORG_TYPE_HELP[form.orgType as (typeof APPLICANT_ORG_TYPES)[number]] ?? ''}</p>

        <Field id="businessName" label="Business name" value={form.businessName} onChange={set('businessName')} error={errors.businessName} />
        <TextareaField id="description" label="About your business" hint="What you make or sell, who your customers are, how long you have operated." value={form.description} onChange={set('description')} error={errors.description} />
        <Field id="specialization" label="Specialization (optional)" value={form.specialization} onChange={set('specialization')} error={errors.specialization} />

        <div className="grid gap-6 sm:grid-cols-2">
          <Field id="city" label="City" autoComplete="address-level2" value={form.city} onChange={set('city')} error={errors.city} />
          <Field id="country" label="Country" autoComplete="country-name" value={form.country} onChange={set('country')} error={errors.country} />
          <Field id="contactEmail" label="Contact email" type="email" autoComplete="email" value={form.contactEmail} onChange={set('contactEmail')} error={errors.contactEmail} />
          <Field id="contactPhone" label="Phone (optional)" type="tel" autoComplete="tel" value={form.contactPhone} onChange={set('contactPhone')} error={errors.contactPhone} />
        </div>

        <Field id="website" label="Website (optional)" type="url" placeholder="https://" value={form.website} onChange={set('website')} error={errors.website} />
        <TextareaField
          id="portfolio"
          label="Portfolio links"
          hint={`One link per line, up to ${MAX_PORTFOLIO_LINKS} (social pages, lookbooks, previous work). Add a website above or at least one link here.`}
          value={form.portfolio}
          onChange={set('portfolio')}
          error={errors.portfolio}
        />
        <Field id="taxId" label="Tax ID / BIN / IIN (optional)" hint="Visible to administrators only." value={form.taxId} onChange={set('taxId')} error={errors.taxId} />

        <PrimaryButton type="submit" disabled={submit.isPending}>
          {submit.isPending ? 'Submitting…' : 'Submit application'}
        </PrimaryButton>
      </form>
    </PageShell>
  );
}
