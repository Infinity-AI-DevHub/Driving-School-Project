'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { LocalText, useLocale } from '../localization/locale';
import { cents, directions, lkr, today, type Bill, type Direction, type Movement, type Options } from './models';

type Save = (path: string, data: unknown) => Promise<boolean>;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="office-field"><span><LocalText text={label} /></span>{children}</label>;
}

export function BranchOptions({ options, all = false }: { options: Options; all?: boolean }) {
  const { t } = useLocale();
  return <>{all && <option value="">{t('All branches')}</option>}
    <option value={all ? 'central' : ''}>{t('School-wide or unassigned')}</option>
    {options.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</>;
}

export function Amount({ name = 'amount', value, min = .01, label = 'Amount (LKR)' }: { name?: string; value?: number; min?: number; label?: string }) {
  return <Field label={label}><input type="number" name={name} step=".01" min={min} max={9999999999.99} required defaultValue={value} /></Field>;
}

export function EntryForm({ options, save, busy, bill, refund }: { options: Options; save: Save; busy: boolean; bill?: Bill; refund?: Movement }) {
  const { t } = useLocale();
  const [id] = useState(() => crypto.randomUUID());
  const [direction, setDirection] = useState<Direction>(bill || refund ? 'out' : 'in');
  const [branch, setBranch] = useState(bill?.branch ?? refund?.branch ?? '');
  const [receiptError, setReceiptError] = useState('');
  const transfer = direction === 'transfer';
  const categories = options.categories.filter((category) => category.direction === direction);
  const accounts = options.accounts.filter((account) => transfer || !account.branch || account.branch === branch);
  const refundReceipt = refund?.source === 'learner' ? refund.id.split(':')[0] : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReceiptError('');
    const form = new FormData(event.currentTarget);
    const file = form.get('receipt');
    let receipt: string | undefined;
    if (file instanceof File && file.size) {
      try {
        const bitmap = await createImageBitmap(file);
        try {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 1100 / Math.max(bitmap.width, bitmap.height));
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Unavailable');
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          receipt = canvas.toDataURL('image/jpeg', .68).split(',')[1];
          if (receipt.length > 125000) throw new Error('Invalid length');
        } finally { bitmap.close(); }
      } catch {
        setReceiptError('Attach a clear receipt image and try again.');
        return;
      }
    }
    await save('/entries', {
      id, direction, date: form.get('date'), branch: transfer ? null : branch || null,
      category: transfer ? null : bill?.category ?? (refundReceipt ? 'refund' : form.get('category')),
      account: form.get('account'), destination: transfer ? form.get('destination') : null,
      amount: cents(form.get('amount')), description: form.get('description'), reference: form.get('reference'),
      counterparty: form.get('counterparty'), bill: bill?.id ?? null, refundReceipt, receipt,
    });
  }

  return <form className="card finance-panel" onSubmit={(event) => void submit(event)}>
    <h2>{t(bill ? 'Pay supplier bill' : refund ? 'Record learner refund' : 'Record transaction')}</h2>
    {bill && <p className="finance-muted">{bill.supplier} · {bill.invoice} · {lkr(bill.balance)} <LocalText text="outstanding" /></p>}
    {refund && <p className="finance-muted">{refund.description} · {refund.reference}</p>}
    {receiptError && <p className="staff-error" role="alert">{t(receiptError)}</p>}
    <fieldset className="office-fields" disabled={busy}>
      {!bill && !refund && <Field label="Transaction type"><select value={direction} onChange={(event) => setDirection(event.target.value as Direction)}>
        {Object.entries(directions).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></Field>}
      {!bill && !refund && !transfer && <Field label="Branch"><select value={branch} onChange={(event) => setBranch(event.target.value)}><BranchOptions options={options} /></select></Field>}
      <Field label="Transaction date"><input name="date" type="date" defaultValue={today()} max={today()} required /></Field>
      <Amount value={bill ? bill.balance / 100 : undefined} />
      {!transfer && !bill && !refund && <Field label="Category"><select key={direction} name="category" required>
        {categories.map((item) => <option key={item.code} value={item.code}>{t(item.name)}</option>)}</select></Field>}
      <Field label={transfer ? 'From account' : 'Cash or bank account'}><select key={`${transfer}:${branch}`} name="account" required>
        <option value="">{t('Select account')}</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
      {transfer && <Field label="To account"><select name="destination" required><option value="">{t('Select account')}</option>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>}
      <Field label="Description"><input name="description" maxLength={250} required defaultValue={bill?.description ?? (refund ? t('Learner refund') : '')} /></Field>
      <Field label="Reference"><input name="reference" maxLength={150} defaultValue={bill?.invoice ?? ''} /></Field>
      <Field label="Counterparty"><input name="counterparty" maxLength={150} defaultValue={bill?.supplier ?? ''} /></Field>
      <Field label="Receipt image (optional)"><input name="receipt" type="file" accept="image/*" /></Field>
    </fieldset>
    {options.accounts.length === 0 && <p className="finance-muted"><LocalText text="Create a cash or bank account before recording a transaction." /></p>}
    <button className="button-primary" disabled={busy || !accounts.length}><LocalText text={busy ? 'Saving…' : 'Post transaction'} /></button>
  </form>;
}

export function AccountForm({ options, save, busy }: { options: Options; save: Save; busy: boolean }) {
  const { t } = useLocale();
  const [id, setId] = useState(() => crypto.randomUUID());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    if (await save('/accounts', { id, name: form.get('name'), kind: form.get('kind'), branch: form.get('branch') || null,
      openedOn: form.get('openedOn'), opening: cents(form.get('opening')) })) {
      setId(crypto.randomUUID());
      element.reset();
    }
  }
  return <form className="card finance-panel" onSubmit={(event) => void submit(event)}>
    <h2><LocalText text="Add finance account" /></h2>
    <p className="finance-muted"><LocalText text="Enter the balance immediately before the first day you want to track." /></p>
    <fieldset className="office-fields" disabled={busy}>
      <Field label="Account name"><input name="name" maxLength={100} required /></Field>
      <Field label="Account type"><select name="kind"><option value="cash">{t('Cash')}</option><option value="bank">{t('Bank')}</option>
        <option value="clearing">{t('Clearing account')}</option></select></Field>
      <Field label="Branch"><select name="branch"><BranchOptions options={options} /></select></Field>
      <Field label="First tracking date"><input type="date" name="openedOn" defaultValue={today()} max={today()} required /></Field>
      <Amount name="opening" label="Opening balance (LKR)" value={0} min={-9999999999.99} />
    </fieldset>
    <button className="button-primary" disabled={busy}><LocalText text="Add account" /></button>
  </form>;
}

export function BillForm({ options, save, busy }: { options: Options; save: Save; busy: boolean }) {
  const { t } = useLocale();
  const [id, setId] = useState(() => crypto.randomUUID());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const data = new FormData(element);
    if (await save('/bills', { id, branch: data.get('branch') || null, supplier: data.get('supplier'), invoice: data.get('invoice'),
      description: data.get('description'), issuedOn: data.get('issuedOn'), dueOn: data.get('dueOn'), amount: cents(data.get('amount')), category: data.get('category') })) {
      setId(crypto.randomUUID());
      element.reset();
    }
  }
  return <form className="card finance-panel" onSubmit={(event) => void submit(event)}>
    <h2><LocalText text="Add supplier bill" /></h2>
    <fieldset className="office-fields" disabled={busy}>
      <Field label="Supplier"><input name="supplier" maxLength={150} required /></Field>
      <Field label="Invoice number"><input name="invoice" maxLength={120} required /></Field>
      <Field label="Description"><input name="description" maxLength={250} required /></Field>
      <Field label="Branch"><select name="branch"><BranchOptions options={options} /></select></Field>
      <Field label="Category"><select name="category">{options.categories.filter(({ direction }) => direction === 'out').map((item) =>
        <option key={item.code} value={item.code}>{t(item.name)}</option>)}</select></Field>
      <Amount />
      <Field label="Invoice date"><input name="issuedOn" type="date" defaultValue={today()} max={today()} required /></Field>
      <Field label="Due date"><input name="dueOn" type="date" defaultValue={today()} required /></Field>
    </fieldset>
    <button className="button-primary" disabled={busy}><LocalText text="Save supplier bill" /></button>
  </form>;
}

export function CategoryForm({ save, busy }: { save: Save; busy: boolean }) {
  const { t } = useLocale();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const data = new FormData(element);
    const name = String(data.get('name')).trim();
    const code = 'custom_' + crypto.randomUUID().slice(0, 8);
    if (await save('/categories', { code, name, direction: data.get('direction') })) element.reset();
  }
  return <form className="card finance-panel" onSubmit={(event) => void submit(event)}>
    <h2><LocalText text="Add finance category" /></h2>
    <fieldset className="office-fields" disabled={busy}>
      <Field label="Category name"><input name="name" maxLength={100} required /></Field>
      <Field label="Transaction type"><select name="direction"><option value="in">{t('Money in')}</option><option value="out">{t('Money out')}</option></select></Field>
    </fieldset>
    <button className="button-primary" disabled={busy}><LocalText text="Add category" /></button>
  </form>;
}

export function MatchForm({ row, options, save, busy }: { row: Movement; options: Options; save: Save; busy: boolean }) {
  const { t } = useLocale();
  const [reconciled, setReconciled] = useState(Boolean(row.reconciledOn));
  const fixedDate = ['manual', 'learner', 'training', 'payroll'].includes(row.source);
  const accountChoices = options.accounts.filter(({ branch }) => !branch || branch === row.branch);
  const route = `/matches/${row.source}/${row.id}`;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void save(route, { revision: row.revision, amount: row.amount,
      account: row.source === 'manual' ? row.account : data.get('account'),
      settledOn: fixedDate ? row.recordedOn : data.get('settledOn'),
      statementReference: reconciled ? data.get('statementReference') : null, reconciledOn: reconciled ? data.get('reconciledOn') : null,
    });
  }
  return <form onSubmit={submit} className="finance-subform">
    <h3><LocalText text="Settlement and reconciliation" /></h3>
    <fieldset className="office-fields" disabled={busy}>
      {row.source === 'manual' ? <p>{row.accountName}</p> : <Field label="Cash or bank account">
        <select name="account" defaultValue={row.account ?? ''} required><option value="">{t('Select account')}</option>
          {accountChoices.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select>
      </Field>}
      <Field label="Settlement date"><input name="settledOn" type="date" defaultValue={row.date} required max={today()} readOnly={fixedDate} /></Field>
      <label className="office-check"><input type="checkbox" checked={reconciled} onChange={(event) => setReconciled(event.target.checked)} />
        <LocalText text="Matched to a statement or cash count" /></label>
      {reconciled && <>
        <Field label="Statement reference"><input name="statementReference" maxLength={150} required defaultValue={row.statementReference ?? ''} /></Field>
        <Field label="Reconciliation date"><input name="reconciledOn" type="date" required defaultValue={row.reconciledOn ?? today()} max={today()} /></Field>
      </>}
    </fieldset>
    <div className="office-actions">
      <button className="button-primary" disabled={busy || (row.source !== 'manual' && !accountChoices.length)}><LocalText text="Save settlement" /></button>
      {row.matched && <button type="button" className="dmt-secondary" disabled={busy} onClick={() => void save(route + '/remove', { revision: row.revision })}>
        <LocalText text="Remove settlement match" /></button>}
    </div>
  </form>;
}
