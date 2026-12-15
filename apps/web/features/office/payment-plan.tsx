'use client';

import { LocalText, useLocale } from '../localization/locale';

import { CalendarDays, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { decimalAmount, paymentMoney, toCents } from './payment-amounts';

export type PaymentPlan = { revision: number; items: { dueOn: string; amount: number; remaining: number }[] };
const dueDateLabel = new Intl.DateTimeFormat('en-LK', { dateStyle: 'medium', timeZone: 'Asia/Colombo' });
type Draft = { key: number; dueOn: string; amount: string };

export function PaymentPlanPanel({ endpoint, plan, today, balance, canEdit, onRefresh, onPay }: {
  endpoint: string; plan: PaymentPlan | null; today: string; balance: number; canEdit: boolean;
  onRefresh: () => Promise<void>; onPay: (amount: number) => void;
}) {
  const { t: translateInterface } = useLocale();
  const [draft, setDraft] = useState<Draft[]>();
  const [draftRevision, setDraftRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const unscheduled = balance - (draft?.reduce((sum, item) => sum + (toCents(item.amount) ?? 0), 0) ?? 0);
  const next = plan?.items.find((item) => item.remaining > 0);
  if (!plan && !canEdit && !draft) return null;

  async function save() {
    if (!draft || saving || !canEdit) return;
    const items = [...draft].sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    if (unscheduled !== 0 || items.some((item, i) => !toCents(item.amount) || item.dueOn < today ||
      (i > 0 && item.dueOn === items[i - 1].dueOn))) {
      setError('Enter distinct due dates and positive amounts that add up to the outstanding balance.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await apiRequest(`${endpoint}/payment-plan`, { body: {
        revision: draftRevision, items: items.map(({ dueOn, amount }) => ({ dueOn, amount: decimalAmount(toCents(amount) ?? 0) })),
      } });
      setDraft(undefined);
      await onRefresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the schedule.');
      if (failure instanceof ApiError && failure.status === 409) await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  return <section className="pos-plan">
    <div className="section-heading"><h3><CalendarDays size={19} aria-hidden="true" /> <LocalText text={"Instalment schedule"} /></h3>
      {canEdit && balance > 0 && !draft && <button type="button" className="dmt-secondary" onClick={() => {
        setDraftRevision(plan?.revision ?? 0);
        const remaining = plan?.items.filter((item) => item.remaining > 0 && item.dueOn >= today) ?? [];
        setDraft(remaining.length ? remaining.map((item, key) => ({ key, dueOn: item.dueOn, amount: decimalAmount(item.remaining) })) :
          [{ key: 0, dueOn: today, amount: decimalAmount(balance) }]);
        setError('');
      }}>{plan ? 'Revise schedule' : 'Create schedule'}</button>}
    </div>
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    {draft ? <form className="pos-plan-editor" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <fieldset disabled={saving || !canEdit}>
        {draft.map((item, index) => <div className="pos-plan-row" key={item.key}>
          <label className="office-field"><span><LocalText text={"Due date"} /> {index + 1}</span><input required type="date" min={today} value={item.dueOn}
            onChange={(event) => setDraft(draft.map((row) => row.key === item.key ? { ...row, dueOn: event.target.value } : row))} /></label>
          <label className="office-field"><span><LocalText text={"Instalment"} /> {index + 1} (LKR)</span><input required inputMode="decimal" maxLength={10} value={item.amount}
            onChange={(event) => setDraft(draft.map((row) => row.key === item.key ? { ...row, amount: event.target.value } : row))} /></label>
          <button type="button" className="dmt-secondary" aria-label={`Remove instalment ${index + 1}`} disabled={draft.length === 1}
            onClick={() => setDraft(draft.filter((row) => row.key !== item.key))}><X size={16} aria-hidden="true" /></button>
        </div>)}
        <div className="pos-quick">
          <button type="button" className="dmt-secondary" disabled={draft.length >= 12}
            onClick={() => setDraft([...draft, { key: Math.max(...draft.map((item) => item.key)) + 1, dueOn: '', amount: unscheduled > 0 ? decimalAmount(unscheduled) : '' }])}>
            <Plus size={16} aria-hidden="true" /> <LocalText text={"Add instalment"} /></button>
          <span>{unscheduled < 0 ? 'Over by' : 'Unscheduled'} <strong>{paymentMoney(Math.abs(unscheduled))}</strong></span>
        </div>
      </fieldset>
      <div className="pos-quick"><button type="submit" className="button-primary" disabled={saving || !canEdit}><LocalText text={"Save schedule"} /></button>
        <button type="button" className="dmt-secondary" disabled={saving} onClick={() => { setDraft(undefined); setError(''); }}><LocalText text={"Cancel"} /></button></div>
    </form> : plan ? <ul className="pos-plan-list">{plan.items.map((item) => <li key={item.dueOn}>
      <span><time dateTime={item.dueOn}>{dueDateLabel.format(new Date(item.dueOn))}</time> · {translateInterface(item.remaining === 0 ? 'Paid' : item.dueOn < today ? 'Overdue' : item.dueOn === today ? 'Due today' : 'Upcoming')}</span>
      <strong>{paymentMoney(item.remaining)} <LocalText text={"remaining of"} /> {paymentMoney(item.amount)}</strong>
      {canEdit && item === next && <button className="dmt-secondary" type="button" onClick={() => onPay(item.remaining)}><LocalText text={"Use instalment amount"} /></button>}
    </li>)}</ul> : null}
  </section>;
}
