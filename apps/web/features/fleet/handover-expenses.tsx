'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Camera, ReceiptText, Upload, Fuel, Wrench, CircleDot, Truck, ParkingCircle, Sparkles, MoreHorizontal } from 'lucide-react';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { documentImage } from '../../lib/document-image';
import { apiRequest } from '../../lib/api';
import { slotTime } from '../training/training-data';

const expenseTypes = [
  {kind:'Fuel',Icon:Fuel},{kind:'Repair',Icon:Wrench},{kind:'Tyre inflation',Icon:CircleDot},{kind:'Tyre puncture repair',Icon:CircleDot},
  {kind:'Maintenance',Icon:Wrench},{kind:'Towing',Icon:Truck},{kind:'Parking',Icon:ParkingCircle},{kind:'Toll',Icon:ReceiptText},
  {kind:'Vehicle cleaning',Icon:Sparkles},{kind:'Other',Icon:MoreHorizontal},
];
type Expense = { id: string; kind: string; description: string; amount: string; createdAt: string; fleetRecord?: string };

export function HandoverExpenses({ endpoint, canLink = false }: { endpoint: string; canLink?: boolean }) {
  const { t: translateInterface } = useLocale();
  const [expenses, setExpenses] = useState<Expense[]>();
  const [open, setOpen] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [kind, setKind] = useState('Fuel');
  const [viewed, setViewed] = useState<{ id: string; jpeg: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [links, setLinks] = useState<{ expense: string; options: { id: string; kind: string; recordedOn: string; detail: string }[] }>();
  const requestId = useRef('');

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Please try again.'); }
    finally { setBusy(false); }
  }

  return <div className="handover-expenses handover-stack">
    <button className="training-link-button" type="button" aria-expanded={open} onClick={() => {
      setOpen(!open);
      if (!open && !expenses) void run(async () => setExpenses(await apiRequest<Expense[]>(endpoint)));
    }}><ReceiptText size={18} aria-hidden="true" /> <LocalText text={"Vehicle expenses"} /></button>
    {open && <>
      {error && <p role="alert">{translateInterface(error)}</p>}
      {notice && <p role="status">{translateInterface(notice)}</p>}
      {expenses?.map((expense) => <div className="handover-expense-item handover-stack" key={expense.id}>
        <strong><LocalText text={expense.kind} /> · LKR {expense.amount}</strong>
        <p>{expense.description}</p><small>{slotTime(expense.createdAt)}</small>
        <button type="button" className="training-link-button" disabled={busy} onClick={() => {
          if (viewed?.id === expense.id) { setViewed(undefined); return; }
          void run(async () => {
            const image = await apiRequest<{ jpeg: string }>(`${endpoint}/${expense.id}/receipt`);
            setViewed({ id: expense.id, jpeg: image.jpeg });
          });
        }}>{translateInterface(viewed?.id === expense.id ? 'Hide receipt' : 'View receipt')}</button>
        {viewed?.id === expense.id && <Image className="handover-receipt-full" src={`data:image/jpeg;base64,${viewed.jpeg}`} width={450} height={450} alt={translateInterface("Attached expense receipt")} unoptimized />}
        {expense.fleetRecord ? <p><LocalText text={"Linked to a fleet record."} /></p> : canLink && ['Fuel','Maintenance','Repair','Tyre inflation','Tyre puncture repair'].includes(expense.kind) &&
          <button type="button" className="training-link-button" disabled={busy} onClick={() => void run(async () => {
            const options = await apiRequest<NonNullable<typeof links>['options']>(`${endpoint}/${expense.id}/fleet-link`);
            setLinks({ expense: expense.id, options });
          })}><LocalText text={"Link fleet record"} /></button>}
        {links?.expense === expense.id && (links.options.length ? <form className="handover-stack" onSubmit={(event) => {
          event.preventDefault();
          const selected = new FormData(event.currentTarget).get('record');
          const match = links.options.find(({ id }) => id === selected);
          if (!match) return;
          void run(async () => {
            await apiRequest(`${endpoint}/${expense.id}/fleet-link`, { body: { kind: match.kind, record: match.id } });
            setLinks(undefined);
            setExpenses(await apiRequest<Expense[]>(endpoint));
          });
        }}>
          <label className="office-field"><span><LocalText text={"Matching fleet record"} /></span><select name="record" required defaultValue="">
            <option value=""><LocalText text={"Choose a record"} /></option>{links.options.map((item) =>
              <option value={item.id} key={item.id}>{item.recordedOn} · {item.detail}</option>)}
          </select></label>
          <button className="button-primary" disabled={busy}><LocalText text={"Confirm link"} /></button>
        </form> : <p><LocalText text={"No matching entry. Record the fuel or completed maintenance in Fleet first."} /></p>)}
      </div>)}
      <form className="handover-stack" onSubmit={(event) => {
        event.preventDefault();
        if (!receipt) return;
        const form = event.currentTarget;
        const values = new FormData(form);
        requestId.current ||= crypto.randomUUID();
        void run(async () => {
          await apiRequest(endpoint, { body: { id: requestId.current, kind, description: values.get('description'), amount: values.get('amount'), receipt } });
          requestId.current = '';
          form.reset();
          setReceipt(''); setKind('Fuel');
          setNotice('Expense and receipt recorded.');
          setExpenses(await apiRequest<Expense[]>(endpoint));
        });
      }}>
        <h4><LocalText text={"Record an expense"} /></h4>
        <div role="group" aria-label={translateInterface('Expense type')} className="checkout-purpose">
          {expenseTypes.map(({kind:option,Icon})=><button key={option} type="button" aria-pressed={kind===option} disabled={busy} onClick={()=>setKind(option)}><Icon size={21}/><LocalText text={option}/></button>)}
        </div>
        <label className="office-field"><span><LocalText text={"Amount (LKR)"} /></span><input name="amount" type="number" min="0.01" max="999999999.99" step="0.01" required /></label>
        <label className="office-field"><span><LocalText text={"Description"} /></span><input name="description" maxLength={250} required /></label>
        <div className="handover-receipt-actions">
          {([['Take receipt photo', Camera, 'environment'], ['Choose receipt image', Upload, undefined]] as const).map(([label, Icon, capture]) =>
            <label className="handover-receipt-button" key={label}>
              <input type="file" accept="image/*" capture={capture} disabled={busy} aria-label={translateInterface(label)} onChange={(event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                input.value = '';
                if (!file) return;
                setReceipt('');
                setNotice('');
                void run(async () => {
                  if (file.size > 15_000_000) throw new Error('Choose an image smaller than 15 MB.');
                  setReceipt(await documentImage(file));
                });
              }} />
              <Icon size={17} aria-hidden="true" /><LocalText text={label}/>
            </label>)}
        </div>
        {receipt && <Image className="handover-receipt-preview" src={`data:image/jpeg;base64,${receipt}`} width={120} height={120} alt={translateInterface("Receipt ready to attach")} unoptimized />}
        <button className="button-primary" disabled={!receipt || busy}><LocalText text={"Save expense"} /></button>
      </form>
    </>}
  </div>;
}
