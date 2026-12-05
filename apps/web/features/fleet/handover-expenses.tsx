'use client';

import { Camera, ReceiptText, Upload } from 'lucide-react';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { slotTime } from '../training/training-data';

type Expense = { id: string; kind: string; description: string; amount: string; createdAt: string };

async function receiptFrame(file: File) {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Choose a supported image or take the receipt photo again.');
  });
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 900 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare the receipt image.');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.68, 0.54, 0.4, 0.28]) {
      const uri = canvas.toDataURL('image/jpeg', quality);
      if (uri.length <= 80_000) return uri.slice('data:image/jpeg;base64,'.length);
    }
    throw new Error('This image is too detailed to attach. Retake it with only the receipt in the frame.');
  } finally { image.close(); }
}

export function HandoverExpenses({ endpoint }: { endpoint: string }) {
  const [expenses, setExpenses] = useState<Expense[]>();
  const [open, setOpen] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [viewed, setViewed] = useState<{ id: string; jpeg: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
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
    }}><ReceiptText size={18} aria-hidden="true" /> Vehicle expenses</button>
    {open && <>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {expenses?.map((expense) => <div className="handover-expense-item handover-stack" key={expense.id}>
        <strong>{expense.kind} · LKR {expense.amount}</strong>
        <p>{expense.description}</p><small>{slotTime(expense.createdAt)}</small>
        <button type="button" className="training-link-button" disabled={busy} onClick={() => {
          if (viewed?.id === expense.id) { setViewed(undefined); return; }
          void run(async () => {
            const image = await apiRequest<{ jpeg: string }>(`${endpoint}/${expense.id}/receipt`);
            setViewed({ id: expense.id, jpeg: image.jpeg });
          });
        }}>{viewed?.id === expense.id ? 'Hide receipt' : 'View receipt'}</button>
        {viewed?.id === expense.id && <Image className="handover-receipt-full" src={`data:image/jpeg;base64,${viewed.jpeg}`} width={450} height={450} alt="Attached expense receipt" unoptimized />}
      </div>)}
      <form className="handover-stack" onSubmit={(event) => {
        event.preventDefault();
        if (!receipt) return;
        const form = event.currentTarget;
        const values = new FormData(form);
        requestId.current ||= crypto.randomUUID();
        void run(async () => {
          await apiRequest(endpoint, { body: { id: requestId.current, kind: values.get('kind'), description: values.get('description'), amount: values.get('amount'), receipt } });
          requestId.current = '';
          form.reset();
          setReceipt('');
          setNotice('Expense and receipt recorded.');
          setExpenses(await apiRequest<Expense[]>(endpoint));
        });
      }}>
        <h4>Record an expense</h4>
        <label className="office-field"><span>Expense type</span><select name="kind" required>
          {['Fuel','Maintenance','Repair','Parking','Toll','Other'].map((kind) => <option key={kind}>{kind}</option>)}
        </select></label>
        <label className="office-field"><span>Amount (LKR)</span><input name="amount" type="number" min="0.01" max="999999999.99" step="0.01" required /></label>
        <label className="office-field"><span>Description</span><input name="description" maxLength={250} required /></label>
        <div className="handover-receipt-actions">
          {([['Take receipt photo', Camera, 'environment'], ['Choose receipt image', Upload, undefined]] as const).map(([label, Icon, capture]) =>
            <label className="handover-receipt-button" key={label}>
              <input type="file" accept="image/*" capture={capture} disabled={busy} aria-label={label} onChange={(event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                input.value = '';
                if (!file) return;
                setReceipt('');
                setNotice('');
                void run(async () => {
                  if (file.size > 15_000_000) throw new Error('Choose an image smaller than 15 MB.');
                  setReceipt(await receiptFrame(file));
                });
              }} />
              <Icon size={17} aria-hidden="true" />{label}
            </label>)}
        </div>
        {receipt && <Image className="handover-receipt-preview" src={`data:image/jpeg;base64,${receipt}`} width={120} height={120} alt="Receipt ready to attach" unoptimized />}
        <button className="button-primary" disabled={!receipt || busy}>Save expense</button>
      </form>
    </>}
  </div>;
}
