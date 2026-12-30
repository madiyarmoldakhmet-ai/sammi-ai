import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { OrderQrBadge } from '@/features/orders/OrderQrBadge';
import { paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { usePlatformStore } from '@/features/platform/platformStore';
import {
  SAMMI_OWNER_EMAIL,
  TAILORING_9_STEPS,
  averageRating,
  formatKzt,
  getTailoringProgressStep,
  type CustomDesignProject,
  type FabricItem,
} from '@/features/platform/types';
import { useT } from '@/shared/i18n/i18n';
import { Notice } from '@/shared/ui/ui';

const DEFAULT_CITIES = ['Алматы', 'Астана', 'Шымкент', 'Караганда', 'Актобе'];

export function TailoringBiddingPanel({
  project,
  fabric,
  onBack,
}: {
  project: CustomDesignProject;
  fabric: FabricItem;
  onBack: () => void;
}) {
  const allAteliers = usePlatformStore((s) => s.ateliers);
  const t = useT();
  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
  const tailoringRequests = usePlatformStore((s) => s.tailoringRequests);
  const orders = usePlatformStore((s) => s.orders);
  const createTailoringRequestRemote = usePlatformStore((s) => s.createTailoringRequestRemote);
  const buyerSelectAtelierOfferRemote = usePlatformStore((s) => s.buyerSelectAtelierOfferRemote);
  const retryTailoringRequestRemote = usePlatformStore((s) => s.retryTailoringRequestRemote);
  const markKaspiTransferSent = usePlatformStore((s) => s.markKaspiTransferSent);
  const requestAtelierMaterialCatalog = usePlatformStore((s) => s.requestAtelierMaterialCatalog);
  const materialCatalogRequests = usePlatformStore((s) => s.materialCatalogRequests);
  const [catalogSentNotice, setCatalogSentNotice] = useState<string | null>(null);

  const approvedAteliers = useMemo(
    () => allAteliers.filter((a) => a.verificationStatus === 'approved'),
    [allAteliers],
  );

  const cityOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_CITIES);
    for (const a of approvedAteliers) {
      if (a.city?.trim()) set.add(a.city.trim());
    }
    return Array.from(set);
  }, [approvedAteliers]);

  const [selectedCity, setSelectedCity] = useState<string>(buyerProfile.city || 'Алматы');
  const [selectedAtelierIds, setSelectedAtelierIds] = useState<string[]>([]);
  const [buyerPhone, setBuyerPhone] = useState<string>(buyerProfile.phone || '');
  const [deliveryMode, setDeliveryMode] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cityAteliers = useMemo(() => {
    const inCity = approvedAteliers.filter(
      (a) => a.city.trim().toLowerCase() === selectedCity.trim().toLowerCase(),
    );
    const needsLace = Boolean(project.details.laceZones && project.details.laceZones.length > 0);
    // Filter & rank ateliers by real material catalog availability (fabric color + lace) and garment specialization
    return inCity
      .map((at) => {
        const mats = (at.materials ?? []).filter((m) => m.inStock);
        const hasCatalog = mats.length > 0;
        const hasMatchingFabric = !hasCatalog || mats.some((m) => m.category === 'fabric' && (!m.colorFamily || m.colorFamily === fabric.colorFamily));
        const hasMatchingLace = !needsLace || !hasCatalog || mats.some((m) => m.category === 'lace');
        const hasGarmentSpec = at.specializations.includes(project.garmentType);
        const fullMatch = hasMatchingFabric && hasMatchingLace && hasGarmentSpec;
        return { at, hasCatalog, hasMatchingFabric, hasMatchingLace, fullMatch };
      })
      .filter((x) => !x.hasCatalog || (x.hasMatchingFabric && x.hasMatchingLace))
      .sort((a, b) => Number(b.fullMatch) - Number(a.fullMatch))
      .map((x) => x.at);
  }, [approvedAteliers, selectedCity, project.garmentType, project.details.laceZones, fabric.colorFamily]);

  const activeRequest = activeRequestId
    ? tailoringRequests.find((r) => r.id === activeRequestId) ?? null
    : tailoringRequests.find((r) => r.design?.id === project.id) ?? null;

  const confirmedOrder = activeRequest?.confirmedOrderId
    ? orders.find((o) => o.id === activeRequest.confirmedOrderId) ?? null
    : null;

  function toggleAtelier(id: string) {
    setError(null);
    setSelectedAtelierIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        setError('Можно выбрать максимум 3 ателье одновременно.');
        return prev;
      }
      return [...prev, id];
    });
  }

  async function handleSendRequest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (selectedAtelierIds.length === 0) {
      setError('Выберите от 1 до 3 ателье для отправки заявки.');
      return;
    }
    if (buyerPhone.trim().length < 6) {
      setError('Укажите номер телефона для связи и уведомления о предложениях.');
      return;
    }
    setBusy(true);
    try {
      const req = await createTailoringRequestRemote({
        city: selectedCity,
        buyerPhone: buyerPhone.trim(),
        atelierIds: selectedAtelierIds,
        design: project,
        fabric,
      });
      setActiveRequestId(req.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить заявку ателье.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmOffer(atelierId: string) {
    if (!activeRequest) return;
    setError(null);
    setBusy(true);
    try {
      await buyerSelectAtelierOfferRemote({
        requestId: activeRequest.id,
        atelierId,
        deliveryMode,
        deliveryAddress: deliveryAddress.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось подтвердить предложение ателье.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRetryOtherAteliers() {
    if (!activeRequest) return;
    const prevIds = new Set(activeRequest.offers.map((o) => o.atelierId));
    const remaining = cityAteliers.filter((a) => !prevIds.has(a.id)).slice(0, 3);
    if (remaining.length === 0) {
      setError('В выбранном городе больше нет доступных ателье-партнёров.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await retryTailoringRequestRemote({
        requestId: activeRequest.id,
        atelierIds: remaining.map((a) => a.id),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить заявку другим ателье.');
    } finally {
      setBusy(false);
    }
  }

  // Active request state (Steps 4, 5, 6, 7, 8)
  if (activeRequest) {
    const stepIdx = getTailoringProgressStep(activeRequest.status, confirmedOrder?.fulfillmentStatus);
    const offeredList = activeRequest.offers.filter((o) => o.status === 'offered');
    const prevIds = new Set(activeRequest.offers.map((o) => o.atelierId));
    const remainingCount = cityAteliers.filter((a) => !prevIds.has(a.id)).length;

    return (
      <div className="space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-500">
              Индивидуальный пошив · {activeRequest.requestNumber}
            </p>
            <h2 className="font-display text-2xl font-bold text-ink">{TAILORING_9_STEPS[stepIdx]?.label}</h2>
          </div>
          <button type="button" onClick={onBack} className="text-xs text-gray-600 hover:text-ink">
            ← Назад
          </button>
        </div>

        {/* 9-step lifecycle */}
        <ol className="grid grid-cols-3 gap-1.5">
          {TAILORING_9_STEPS.map((st, idx) => (
            <li
              key={st.key}
              className={`border px-2 py-1.5 text-[10px] leading-tight ${
                idx === stepIdx
                  ? 'border-brand-500 bg-brand-50 font-semibold text-brand-600'
                  : idx < stepIdx
                    ? 'border-ink/30 bg-milk text-ink'
                    : 'border-gray-200 bg-paper text-gray-400'
              }`}
            >
              {idx + 1}. {st.label}
            </li>
          ))}
        </ol>

        {error ? <Notice kind="error">{error}</Notice> : null}
      {catalogSentNotice ? <Notice kind="success">{catalogSentNotice}</Notice> : null}

        {/* Step 4: Waiting message (exact wording requested by Symbat!) */}
        {activeRequest.status === 'awaiting_responses' ? (
          <div className="space-y-2 border border-brand-500/40 bg-brand-50/50 p-4 leading-relaxed text-ink">
            <p className="font-bold">Ваш заказ отправлен выбранным ателье!</p>
            <p>Сейчас мы ожидаем ответа мастеров.</p>
            <p>
              Обычно это занимает 10–15 минут. Вы можете спокойно выйти из приложения и вернуться позже. Мы уведомим вас,
              когда появятся ответы.
            </p>
            <p className="pt-1 text-[11px] text-gray-600">
              Выбранные ателье ({activeRequest.offers.length}): {activeRequest.offers.map((o) => o.atelierName).join(', ')}
            </p>
          </div>
        ) : null}

        {/* Step 5 & 7: Offers received -> choose 1 atelier & confirm final price/timeline */}
        {activeRequest.status === 'offers_received' && offeredList.length > 0 ? (
          <div className="space-y-3">
            <p className="font-semibold text-ink">
              Поступили предложения ({offeredList.length}). Выберите одно ателье — остальные заявки закроются автоматически:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMode('delivery')}
                className={`border py-2 text-xs font-semibold ${deliveryMode === 'delivery' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
              >
                Доставка
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('pickup')}
                className={`border py-2 text-xs font-semibold ${deliveryMode === 'pickup' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
              >
                Самовывоз
              </button>
            </div>
            {deliveryMode === 'delivery' ? (
              <input
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Адрес доставки (улица, дом)"
                className="w-full border border-gray-200 bg-milk px-3 py-2 text-xs"
              />
            ) : null}
            <div className="space-y-2">
              {offeredList.map((offer) => (
                <div key={offer.atelierId} className="space-y-2 border border-gray-200 bg-milk p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-ink">{offer.atelierName}</p>
                      <p className="text-gray-600">Срок: <strong>{offer.proposedTurnaroundDays}</strong></p>
                      {offer.note ? <p className="mt-0.5 text-gray-600">{offer.note}</p> : null}
                    </div>
                    <p className="text-base font-bold text-brand-500">{formatKzt(offer.proposedPriceKzt ?? 0)}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirmOffer(offer.atelierId)}
                    className="w-full bg-brand-500 py-2.5 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
                  >
                    {busy ? 'Подтверждение…' : 'Подтвердить стоимость и сроки'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Step 6: All 3 rejected */}
        {activeRequest.status === 'all_rejected' ? (
          <div className="space-y-3 border border-danger/40 bg-red-50/40 p-4">
            <p className="font-semibold text-danger">Все выбранные ателье не смогли взять заказ.</p>
            {remainingCount > 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRetryOtherAteliers()}
                className="w-full bg-ink py-2.5 text-xs font-semibold text-paper hover:bg-brand-500 disabled:opacity-50"
              >
                Отправить заявку другим ателье ({remainingCount} доступно)
              </button>
            ) : (
              <p className="text-gray-700">
                Доступных исполнителей в городе {activeRequest.city} сейчас нет. Попробуйте выбрать другой город или
                напишите в поддержку ({SAMMI_OWNER_EMAIL}).
              </p>
            )}
          </div>
        ) : null}

        {/* Step 8: Confirmed order + Honest Kaspi payment + Order QR after payment */}
        {confirmedOrder ? (
          <div className="space-y-3 border border-gray-200 bg-milk p-4">
            <p className="font-bold text-ink">
              Заказ {confirmedOrder.orderNumber} · {confirmedOrder.atelierName}
            </p>
            <p className="text-lg font-bold text-brand-500">{formatKzt(confirmedOrder.totalKzt)}</p>
            {confirmedOrder.paymentStatus === 'paid' ? (
              <OrderQrBadge
                orderNumber={confirmedOrder.orderNumber}
                publicOrderCode={confirmedOrder.publicOrderCode}
                qrToken={confirmedOrder.qrToken}
                subtitle={t('payment_confirmed')}
              />
            ) : (
              <>
                {confirmedOrder.kaspiQrDataUrl ? (
                  <img src={confirmedOrder.kaspiQrDataUrl} alt="Kaspi QR" className="max-h-44 border bg-paper p-2" />
                ) : null}
                {confirmedOrder.kaspiPhone ? (
                  <p>Kaspi получатель: <strong>{confirmedOrder.kaspiPhone}</strong></p>
                ) : null}
                {confirmedOrder.paymentStatus === 'pending' ? (
                  <button
                    type="button"
                    onClick={() => markKaspiTransferSent(confirmedOrder.id)}
                    className="w-full bg-brand-500 py-2.5 text-xs font-semibold text-paper hover:bg-brand-600"
                  >
                    Я оплатил(а) через Kaspi — отправить на проверку
                  </button>
                ) : (
                  <Notice kind="info">Статус оплаты: {paymentStatusLabel(confirmedOrder.paymentStatus)}</Notice>
                )}
              </>
            )}
          </div>
        ) : null}

        <Link to="/account?tab=orders" className="block w-full border border-ink py-2.5 text-center text-xs font-semibold">
          {t('tb_track_btn')}
        </Link>
      </div>
    );
  }

  // Steps 1–3: City selection -> Select up to 3 partner ateliers -> Send simultaneous request
  return (
    <form onSubmit={(e) => void handleSendRequest(e)} className="space-y-4 text-xs">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-500">
            {t('tb_kicker')}
          </p>
          <h2 className="font-display text-2xl font-bold text-ink">{t('tb_title')}</h2>
        </div>
        <button type="button" onClick={onBack} className="text-xs text-gray-600 hover:text-ink">
          {t('back')}
        </button>
      </div>

      {error ? <Notice kind="error">{error}</Notice> : null}
      {catalogSentNotice ? <Notice kind="success">{catalogSentNotice}</Notice> : null}

      {/* Step 1: City */}
      <div>
        <label htmlFor="tb-city" className="block font-semibold text-ink">{t('tb_step1')}</label>
        <select
          id="tb-city"
          value={selectedCity}
          onChange={(e) => {
            setSelectedCity(e.target.value);
            setSelectedAtelierIds([]);
          }}
          className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
        >
          {cityOptions.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Step 2: Select up to 3 partner ateliers */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-ink">{t('tb_step2')}</span>
          <span className="font-semibold text-brand-500">{t('tb_selected')}: {selectedAtelierIds.length} / 3</span>
        </div>

        {cityAteliers.length === 0 ? (
          <div className="border border-gray-200 bg-milk p-4 text-gray-600 leading-relaxed">
            {t('tb_no_ateliers_prefix')} <strong>{selectedCity}</strong> {t('tb_no_ateliers_suffix')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {cityAteliers.map((at) => {
              const checked = selectedAtelierIds.includes(at.id);
              const rating = averageRating(at.reviews);
              const inStockMats = (at.materials ?? []).filter((m) => m.inStock);
              const alreadyRequestedCatalog = materialCatalogRequests.some(
                (r) => r.atelierId === at.id && r.garmentTitle === project.title,
              );
              return (
                <div
                  key={at.id}
                  className={`border p-3.5 transition-colors ${
                    checked ? 'border-brand-500 bg-brand-50' : 'border-gray-200 bg-milk hover:border-ink'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleAtelier(at.id)}
                    className="block w-full text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-ink">
                          {checked ? '✓ ' : ''}
                          {at.name}
                        </p>
                        <p className="text-[11px] text-gray-600">
                          {at.city} · {t('tb_turnaround')}: {at.turnaroundDays} · {rating ? `★ ${rating}` : t('tb_new_partner')}
                        </p>
                      </div>
                      <span className={`border px-2 py-0.5 text-[10px] font-semibold ${checked ? 'border-brand-500 bg-brand-500 text-paper' : 'border-gray-300 bg-paper text-gray-600'}`}>
                        {checked ? t('tb_chosen') : t('tb_choose')}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-gray-700">{at.description}</p>
                    {at.portfolio.length > 0 ? (
                      <div className="mt-2 flex gap-1.5 overflow-x-auto">
                        {at.portfolio.slice(0, 3).map((ph, idx) => (
                          <img
                            key={`${ph.image}-${idx}`}
                            src={ph.image}
                            alt={ph.title}
                            className="h-14 w-12 shrink-0 border border-gray-200 object-cover"
                          />
                        ))}
                      </div>
                    ) : null}
                  </button>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200/80 pt-2 text-[11px]">
                    <span className="text-gray-600">
                      Материалы в наличии:{' '}
                      <strong className="text-ink">{inStockMats.length > 0 ? `${inStockMats.length} поз.` : 'по запросу'}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={alreadyRequestedCatalog}
                      onClick={() => {
                        requestAtelierMaterialCatalog({
                          atelierId: at.id,
                          atelierName: at.name,
                          city: at.city,
                          buyerContact: buyerPhone || buyerProfile.phone || buyerProfile.email || 'Клиент SAMMI',
                          garmentTitle: project.title,
                          note: `Нужны образцы/наличие: ${fabric.name} (${fabric.shadeName})`,
                        });
                        setCatalogSentNotice(
                          `Запрос каталога материалов отправлен в «${at.name}». Мастер обновит наличие в кабинете ателье.`,
                        );
                      }}
                      className="border border-gray-300 bg-paper px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-ink disabled:opacity-50"
                    >
                      {alreadyRequestedCatalog ? '✓ Каталог запрошен' : '📦 Запросить каталог материалов'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 3: Contact phone & Send simultaneously */}
      {cityAteliers.length > 0 ? (
        <div className="space-y-3 border-t border-gray-100 pt-3">
          <div>
            <label htmlFor="tb-phone" className="block font-semibold text-ink">{t('tb_phone_label')}</label>
            <input
              id="tb-phone"
              type="tel"
              required
              value={buyerPhone}
              onChange={(e) => setBuyerPhone(e.target.value)}
              placeholder="+7 (701) 000-00-00"
              className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || selectedAtelierIds.length === 0}
            className="w-full bg-brand-500 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
          >
            {busy ? '…' : `${t('tb_send_btn')} (${selectedAtelierIds.length})`}
          </button>
        </div>
      ) : null}
    </form>
  );
}
