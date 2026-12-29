import { Link } from 'react-router-dom';
import { SAMMI_OWNER_EMAIL } from '@/features/platform/types';
import { useT } from '@/shared/i18n/i18n';

export function SupportPage() {
  const t = useT();
  const faq = [
    { q: t('sup_faq_q1'), a: t('sup_faq_a1') },
    { q: t('sup_faq_q2'), a: t('sup_faq_a2') },
    { q: t('sup_faq_q3'), a: t('sup_faq_a3') },
    { q: t('sup_faq_q4'), a: t('sup_faq_a4') },
  ];

  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-gray-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">{t('sup_kicker')}</p>
        <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">{t('sup_title')}</h1>
        <p className="mt-2 text-sm text-gray-600">{t('sup_sub')}</p>
      </div>

      <section className="mt-8 grid gap-6 sm:grid-cols-2">
        <div className="border border-gray-200 bg-paper p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-500">{t('sup_contact_title')}</p>
          <p className="mt-3 text-sm text-gray-700">{t('sup_contact_desc')}</p>
          <a
            href={`mailto:${SAMMI_OWNER_EMAIL}`}
            className="mt-4 inline-block bg-ink px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-500"
          >
            {SAMMI_OWNER_EMAIL}
          </a>
        </div>

        <div className="border border-gray-200 bg-paper p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">{t('sup_quick_links')}</p>
          <div className="mt-3 flex flex-col gap-2 text-sm">
            <Link to="/create" className="font-medium text-brand-500 underline underline-offset-4">
              {t('menu_create')} →
            </Link>
            <Link to="/buy" className="font-medium text-ink underline underline-offset-4 hover:text-brand-500">
              {t('menu_buy')} →
            </Link>
            <Link to="/account" className="font-medium text-ink underline underline-offset-4 hover:text-brand-500">
              {t('menu_account')} →
            </Link>
          </div>
        </div>
      </section>

      <section className="mt-10 space-y-4">
        <h2 className="font-display text-2xl font-bold">{t('sup_faq_title')}</h2>
        <div className="divide-y divide-gray-200 border border-gray-200 bg-paper">
          {faq.map((item) => (
            <details key={item.q} className="group p-5">
              <summary className="cursor-pointer list-none font-semibold text-ink flex items-center justify-between gap-4">
                <span>{item.q}</span>
                <span className="text-brand-500 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-gray-600">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
