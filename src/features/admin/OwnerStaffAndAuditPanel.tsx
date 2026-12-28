import { useState, type FormEvent } from 'react';
import { usePlatformStore } from '@/features/platform/platformStore';
import type { StaffPermissions } from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';

const DEFAULT_PERMS: StaffPermissions = {
  canViewUsers: false,
  canManagePartners: true,
  canViewOrders: false,
  canViewTech: false,
  canViewGeneralStats: true,
};

export function OwnerStaffAndAuditPanel() {
  const staff = usePlatformStore((s) => s.staff);
  const auditLogs = usePlatformStore((s) => s.auditLogs);
  const adminUpsertStaffRemote = usePlatformStore((s) => s.adminUpsertStaffRemote);
  const adminToggleStaffRemote = usePlatformStore((s) => s.adminToggleStaffRemote);
  const adminDeleteStaffRemote = usePlatformStore((s) => s.adminDeleteStaffRemote);

  const [contact, setContact] = useState('');
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('Менеджер партнёров');
  const [perms, setPerms] = useState<StaffPermissions>(DEFAULT_PERMS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAddStaff(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await adminUpsertStaffRemote({
        contact: contact.trim(),
        name: name.trim(),
        roleTitle: roleTitle.trim(),
        permissions: perms,
      });
      setContact('');
      setName('');
      setNotice('Сотрудник добавлен с индивидуальными правами доступа (без доступа к OWNER и финансам).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка добавления сотрудника.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 space-y-6">
      {notice ? <Notice kind="success">{notice}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      <form onSubmit={(e) => void handleAddStaff(e)} className="space-y-4 border border-gray-200 bg-paper p-5 text-xs">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-500">
            Соавторы и сотрудники OWNER
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-ink">Добавить сотрудника</h2>
          <p className="mt-1 text-gray-600">
            Сотрудники добавляются исключительно владельцем OWNER и никогда не получают доступ к аккаунту OWNER,
            финансовой аналитике и управлению другими сотрудниками.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <input required placeholder="Имя сотрудника" value={name} onChange={(e) => setName(e.target.value)} className="border border-gray-200 bg-milk px-3 py-2 text-sm" />
          <input required placeholder="Email или телефон" value={contact} onChange={(e) => setContact(e.target.value)} className="border border-gray-200 bg-milk px-3 py-2 text-sm" />
          <select value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="border border-gray-200 bg-milk px-3 py-2 text-sm">
            <option value="Менеджер партнёров">Менеджер партнёров</option>
            <option value="Менеджер продаж">Менеджер продаж</option>
            <option value="Технический специалист">Технический специалист</option>
            <option value="Соавтор">Соавтор</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-4 border-t border-gray-100 pt-3">
          {(
            [
              { key: 'canManagePartners', label: 'Работа с партнёрами (магазины/ателье)' },
              { key: 'canViewOrders', label: 'Просмотр заказов' },
              { key: 'canViewUsers', label: 'Просмотр пользователей' },
              { key: 'canViewGeneralStats', label: 'Общая статистика' },
              { key: 'canViewTech', label: 'Технические настройки' },
            ] as const
          ).map((item) => (
            <label key={item.key} className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={perms[item.key]}
                onChange={(e) => setPerms((p) => ({ ...p, [item.key]: e.target.checked }))}
                className="accent-brand-500"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        <button type="submit" disabled={busy} className="bg-brand-500 px-5 py-2.5 font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50">
          {busy ? 'Сохранение…' : '+ Добавить сотрудника'}
        </button>
      </form>

      {/* Staff List */}
      <div className="border border-gray-200 bg-paper p-5">
        <h2 className="font-display text-2xl font-bold">Сотрудники ({staff.length})</h2>
        {staff.length === 0 ? (
          <p className="mt-2 text-xs text-gray-600">Сотрудники пока не добавлены.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-gray-200 bg-milk uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2">Имя</th>
                  <th className="px-3 py-2">Контакт</th>
                  <th className="px-3 py-2">Роль</th>
                  <th className="px-3 py-2">Статус</th>
                  <th className="px-3 py-2">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {staff.map((st) => (
                  <tr key={st.id}>
                    <td className="px-3 py-2 font-semibold">{st.name}</td>
                    <td className="px-3 py-2">{st.contact}</td>
                    <td className="px-3 py-2">{st.roleTitle}</td>
                    <td className="px-3 py-2">{st.status === 'active' ? 'Активен' : 'Отключён'}</td>
                    <td className="px-3 py-2 flex gap-3">
                      <button
                        type="button"
                        onClick={() => void adminToggleStaffRemote(st.id, st.status === 'active' ? 'disabled' : 'active')}
                        className="underline"
                      >
                        {st.status === 'active' ? 'Отключить' : 'Включить'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void adminDeleteStaffRemote(st.id)}
                        className="text-danger underline"
                      >
                        Отозвать
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Log */}
      <div className="border border-gray-200 bg-paper p-5">
        <h2 className="font-display text-2xl font-bold">Журнал действий системы ({auditLogs.length})</h2>
        {auditLogs.length === 0 ? (
          <p className="mt-2 text-xs text-gray-600">Записей в журнале пока нет.</p>
        ) : (
          <ul className="mt-3 divide-y divide-gray-100 text-xs">
            {auditLogs.slice(0, 40).map((log) => (
              <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-mono text-[10px] uppercase text-brand-600">{log.action}</span>{' '}
                  <span className="font-medium text-ink">{log.summary}</span>
                </div>
                <span className="text-[11px] text-gray-500">
                  {log.actorContact} · {new Date(log.createdAt).toLocaleString('ru-RU')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
