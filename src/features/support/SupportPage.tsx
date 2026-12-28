import { Link } from 'react-router-dom';
import { SAMMI_OWNER_EMAIL } from '@/features/platform/types';

const FAQ = [
  {
    q: 'Нужно ли регистрироваться, чтобы купить готовую одежду в BUY?',
    a: 'Нет. В разделе BUY можно выбрать вещь (нажав 🤍 → ❤️), оформить доставку или самовывоз и оплатить без регистрации.',
  },
  {
    q: 'Зачем указывать пол, рост, вес и параметры тела в CREATE?',
    a: '3D-манекен и персональная модель строятся точно по вашим параметрам, а ателье-партнёры получают точные мерки в см для идеального пошива.',
  },
  {
    q: 'Как работает выбор ателье при заказе пошива?',
    a: 'Внутри CREATE после нажатия «Готово» → «Приобрести» вы выбираете город и до 3 партнёрских ателье. Они одновременно получают заявку и присылают свои предложения по цене и срокам (обычно за 10–15 минут), не видя предложений конкурентов. Вы выбираете лучший вариант и подтверждаете заказ.',
  },
  {
    q: 'Как подтверждается оплата и как получить заказ?',
    a: 'Заказ подтверждается только после реального подтверждения оплаты через подключённый способ (Kaspi QR / перевод). После подтверждения вы получаете уникальный номер заказа и QR-код для получения.',
  },
];

export function SupportPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-gray-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">Поддержка SAMMI</p>
        <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Чем мы можем помочь?</h1>
        <p className="mt-2 text-sm text-gray-600">
          По любым вопросам по заказам, индивидуальному пошиву и сотрудничеству с ателье и брендами.
        </p>
      </div>

      <section className="mt-8 grid gap-6 sm:grid-cols-2">
        <div className="border border-gray-200 bg-paper p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-500">Служба поддержки и партнёрство</p>
          <p className="mt-3 text-sm text-gray-700">
            Напишите нам напрямую — мы отвечаем по заказам, возвратам и подключению ателье/магазинов:
          </p>
          <a
            href={`mailto:${SAMMI_OWNER_EMAIL}`}
            className="mt-4 inline-block bg-ink px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-500"
          >
            {SAMMI_OWNER_EMAIL}
          </a>
        </div>

        <div className="border border-gray-200 bg-paper p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Быстрые переходы</p>
          <div className="mt-3 flex flex-col gap-2 text-sm">
            <Link to="/create" className="font-medium text-brand-500 underline underline-offset-4">
              CREATE — создать одежду →
            </Link>
            <Link to="/buy" className="font-medium text-ink underline underline-offset-4 hover:text-brand-500">
              BUY — каталог готовой одежды →
            </Link>
            <Link to="/account" className="font-medium text-ink underline underline-offset-4 hover:text-brand-500">
              Личный кабинет и история заказов →
            </Link>
          </div>
        </div>
      </section>

      <section className="mt-10 space-y-4">
        <h2 className="font-display text-2xl font-bold">Частые вопросы</h2>
        <div className="divide-y divide-gray-200 border border-gray-200 bg-paper">
          {FAQ.map((item) => (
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
