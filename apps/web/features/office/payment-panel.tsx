'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Banknote, Check, CreditCard, Landmark, ReceiptText, Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { slotTime } from '../training/training-data';
import { decimalAmount, paymentMoney, receiptNumber, toCents, type Payment, type PaymentKind as Kind, type PaymentMethod as Method } from './payment-amounts';
import { PaymentPlanPanel, type PaymentPlan } from './payment-plan';
import { PaymentReceipt } from './payment-receipt';
import './front-desk-records.css';
import './payment-panel.css';

type Tender = { method: Method; amount: string; reference: string; cashReceived?: string };
type PaymentInput = { id: string; kind: Kind } & (Tender | { splits: Tender[] });
export type PaymentAccount = { studentAccount: { created:boolean; pendingPasswordChange?:boolean; mobile:string|null; registeredPhone?:string|null }; name: string; payments: Payment[]; paid: number; total: number | null; balance: number | null; plan: PaymentPlan | null; today: string };

const methods = [{ name: 'Cash', Icon: Banknote }, { name: 'Card', Icon: CreditCard }, { name: 'Bank transfer', Icon: Landmark }] as const;

function StudentAccountSetup({ endpoint, account, onRefresh }: { endpoint:string; account:PaymentAccount; onRefresh:() => Promise<void> }) {
  const { t } = useLocale();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [created,setCreated] = useState(false);
  const [mobilePending,setMobilePending]=useState(false);
  const [replaceTemporary,setReplaceTemporary] = useState(false);
  const [emailStatus,setEmailStatus]=useState<'accepted'|'failed'|'disabled'|'missing'>();
  const [smsStatus,setSmsStatus] = useState<'accepted'|'rejected'|'unknown'|'disabled'>();
  const smsMessages = {
    accepted:'Text.lk accepted the login SMS.',
    rejected:'The login SMS was rejected. Check the SMS centre before sending a new temporary password.',
    unknown:'Login SMS delivery could not be confirmed. Check with the student before sending a new temporary password.',
    disabled:'SMS sending is disabled. Give the login details to the student privately.',
  } as const;
  const { mobile, registeredPhone, created:exists } = account.studentAccount;
  return <section className="card office-section">
    <h3><LocalText text="Student portal account" /></h3>
    {mobile && <p><LocalText text="Student username" /> · {mobile}</p>}
    {emailStatus && <p role={emailStatus==='accepted' ? 'status':'alert'}>Login email: {emailStatus==='missing' ? 'registered email address required':emailStatus}</p>}
    {smsStatus && <p role={smsStatus === 'accepted' ? 'status' : 'alert'}><LocalText text={smsMessages[smsStatus]} /></p>}
    {(exists || created) && <p><LocalText text="Student account created. The student must change their temporary password at first sign-in." /></p>}
    {(exists || created) && !replaceTemporary ? account.studentAccount.pendingPasswordChange &&
      <button type="button" className="dmt-secondary" disabled={busy} onClick={() => { setError(''); setReplaceTemporary(true); }}>
        <LocalText text="Send a new temporary password" />
      </button> :
      account.paid <= 0 ? <p><LocalText text="Record a payment before creating the student account." /></p> :
      !mobile ? <form className="office-form" onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const correctedMobile = new FormData(event.currentTarget).get('mobile');
        setBusy(true); setError('');
        try {
          const response=await apiRequest<{status:string}>(`${endpoint}/student-mobile`,{body:{mobile:correctedMobile}});
          setMobilePending(response.status==='pending');
          await onRefresh();
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not update the personal mobile number.'); }
        finally { setBusy(false); }
      }}>
        <label className="office-field"><span><LocalText text="Personal mobile number" /></span>
          <input name="mobile" type="tel" autoComplete="off" defaultValue={registeredPhone ?? ''} maxLength={28} required />
          <small><LocalText text="Enter a 10-digit Sri Lankan mobile number starting with 07." /></small>
        </label>
        {mobilePending && <p role="status"><LocalText text="Change request submitted for admin approval." /></p>}
        <button disabled={busy||mobilePending} className="button-primary"><LocalText text="Save personal mobile number" /></button>
      </form> :
      <form className="office-form" onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const password = new FormData(event.currentTarget).get('temporaryPassword');
        setBusy(true); setError('');
        try {
          const form = event.currentTarget;
          const result = await apiRequest<{smsStatus:NonNullable<typeof smsStatus>;emailStatus:NonNullable<typeof emailStatus>}>(`${endpoint}/student-account`,{body:{password,replaceTemporary}});
          setSmsStatus(result.smsStatus);
          setEmailStatus(result.emailStatus);
          setCreated(true);
          setReplaceTemporary(false);
          form.reset();
          await onRefresh();
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not create the student account.'); }
        finally { setBusy(false); }
      }}>
        <label className="office-field"><span><LocalText text="Temporary password" /></span>
          <input name="temporaryPassword" type="password" minLength={6} maxLength={128} required autoComplete="new-password" />
          <small><LocalText text={replaceTemporary ? "This replaces the previous temporary password." : "Use at least 6 characters. The student will receive the login details by SMS and email."} /></small>
        </label>
        <button disabled={busy} className="button-primary"><LocalText text={replaceTemporary ? "Replace password and send SMS" : "Create student account"} /></button>
        {replaceTemporary && <button type="button" className="dmt-secondary" disabled={busy} onClick={() => setReplaceTemporary(false)}><LocalText text="Cancel" /></button>}
      </form>}
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
  </section>;
}

export function PaymentPanel({ endpoint, reference, branchName, account, canWrite, onRefresh }: {
  endpoint: string; reference: string; branchName: string; account: PaymentAccount; canWrite: boolean; onRefresh: () => Promise<void>;
}) {
  const { t: translateInterface } = useLocale();
  const [kind, setKind] = useState<Kind>(account.payments.length ? 'Instalment' : 'Deposit');
  const [method, setMethod] = useState<Method | 'Split'>('Cash');
  const [amount, setAmount] = useState('');
  const [cash, setCash] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [splitDrafts, setSplitDrafts] = useState<Partial<Record<Method, { amount: string; detail: string }>>>({});
  const [pending, setPending] = useState<PaymentInput>();
  const [receipt, setReceipt] = useState<Payment>();
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const receiptView = useRef<HTMLElement>(null);
  const balance = account.balance ?? 0;
  const amountCents = toCents(amount);
  const cashCents = toCents(cash);
  const change = method === 'Cash' && cashCents !== null && amountCents !== null && cashCents >= amountCents ? cashCents - amountCents : null;

  useEffect(() => {
    if (receipt) receiptView.current?.focus();
  }, [receipt]);

  useEffect(() => {
    if (!pending) return;
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [pending]);

  async function refresh() {
    setNeedsRefresh(true);
    try {
      await onRefresh();
      setNeedsRefresh(false);
    } catch {
      setError('The balance could not refresh. Refresh it before taking another payment.');
    }
  }

  const [review, setReview] = useState(false);

  async function charge() {
    if (inFlight.current || needsRefresh) return;
    const parts = methods.flatMap(({ name }) => {
      const draft = splitDrafts[name];
      const allocated = toCents(draft?.amount ?? '');
      if (!draft || allocated === null || allocated <= 0) return [];
      const received = toCents(draft.detail);
      return [{
        method: name, amount: decimalAmount(allocated), reference: name === 'Cash' ? '' : draft.detail.trim(),
        ...(name === 'Cash' && received !== null && received >= allocated && { cashReceived: decimalAmount(received) }),
      }];
    });
    const validSplit = parts.length >= 2 && parts.length === Object.keys(splitDrafts).length &&
      parts.reduce((sum, part) => sum + (toCents(part.amount) ?? 0), 0) === amountCents &&
      parts.every((part) => part.method === 'Cash' ? part.cashReceived !== undefined : part.reference);
    const validSingle = method === 'Cash' ? change !== null : Boolean(transactionReference.trim());
    const next = pending ?? (amountCents !== null && amountCents > 0 && amountCents <= balance && (method === 'Split' ? validSplit : validSingle) ? {
      id: crypto.randomUUID(), kind, ...(method === 'Split' ? { splits: parts } : {
        method, amount: decimalAmount(amountCents), reference: method === 'Cash' ? '' : transactionReference.trim(),
        ...(method === 'Cash' && cashCents !== null && { cashReceived: decimalAmount(cashCents) }),
      }),
    } : undefined);
    if (!next) {
      setError('Enter an amount within the balance and complete the payment details.');
      return;
    }
    if (!pending && !review) {
      setError('');
      setReview(true);
      return;
    }
    setReview(false);
    inFlight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    setPending(next);
    try {
      const result = await apiRequest<Payment>(`${endpoint}/payments`, { body: next });
      setReceipt(result);
      setNotice(`Payment recorded. Receipt ${receiptNumber(result.receipt)} is ready.`);
      setPending(undefined);
      setMethod('Cash');
      setKind('Instalment');
      setAmount('');
      setCash('');
      setTransactionReference('');
      setSplitDrafts({});
      await refresh();
    } catch (failure) {
      if (failure instanceof ApiError && [400, 401, 403, 404, 409, 422].includes(failure.status)) {
        setError(failure.message);
        setPending(undefined);
        if (failure.status === 409) await refresh();
      } else {
        setError('Payment status is unconfirmed. Retry this payment to check or finish the same transaction. If you leave, check receipt history before collecting again.');
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <div className="pos-panel">
    <section className="pos-balance" aria-label={translateInterface("Learner balance")}>
      <div><span><Wallet size={17} aria-hidden="true" /> <LocalText text={"Outstanding balance"} /></span><strong>{account.balance === null ? '—' : paymentMoney(balance)}</strong></div>
      <dl><div><dt><LocalText text={"Package total"} /></dt><dd>{account.total === null ? '—' : paymentMoney(account.total)}</dd></div>
        <div><dt><LocalText text={"Paid to date"} /></dt><dd>{paymentMoney(account.paid)}</dd></div></dl>
    </section>
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    {notice && <p role="status" className="office-notice">{translateInterface(notice)}</p>}
    {canWrite && account.studentAccount && <StudentAccountSetup endpoint={endpoint} account={account} onRefresh={onRefresh} />}
    {needsRefresh && !busy && <button className="dmt-secondary" type="button" onClick={() => { setError(''); void refresh(); }}><LocalText text={"Refresh balance"} /></button>}
    {account.total === null && <p><LocalText text={"This learner needs a purchased package before payments can be collected."} /></p>}
    {account.total !== null && balance === 0 && <p className="pos-settled"><Check size={18} aria-hidden="true" /> <LocalText text={"Package fully paid"} /></p>}
    {account.total !== null && (canWrite || account.plan) && <PaymentPlanPanel endpoint={endpoint} balance={balance}
      plan={account.plan} today={account.today} canEdit={canWrite && !busy && !pending && !needsRefresh && !review}
      onRefresh={refresh} onPay={(value) => { if (review) return; setKind('Instalment'); setAmount(decimalAmount(value)); }} />}
    <div className="pos-grid" data-checkout={canWrite && (balance > 0 || Boolean(pending))}>
      {canWrite && (balance > 0 || pending) && <form className="pos-checkout" onSubmit={(event) => { event.preventDefault(); void charge(); }}>
        <h3><LocalText text={"Collect payment"} /></h3>
        <fieldset disabled={busy || Boolean(pending) || needsRefresh || review}>
          <legend><LocalText text={"Payment type"} /></legend>
          <div className="staff-segments">
            {(['Deposit', 'Instalment'] as const).map((value) =>
              <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{value}</button>)}
          </div>
        </fieldset>
        <fieldset disabled={busy || Boolean(pending) || needsRefresh || review}>
          <legend><LocalText text={"Amount to collect"} /></legend>
          <div className="pos-amount"><span>LKR</span><input aria-label={translateInterface("Amount to collect")} inputMode="decimal" value={amount} maxLength={10}
            placeholder="0.00" onChange={(event) => setAmount(event.target.value)} /></div>
          <div className="pos-quick">
            {[1000, 5000, 10000].filter((quick) => quick * 100 < balance).map((quick) =>
              <button key={quick} type="button" className="dmt-secondary" onClick={() => setAmount(String(quick))}>{paymentMoney(quick * 100).replace('.00', '')}</button>)}
            <button type="button" className="dmt-secondary" onClick={() => setAmount((balance / 100).toFixed(2))}><LocalText text={"Full balance"} /></button>
          </div>
          {amountCents !== null && amountCents > balance && <p className="pos-help"><LocalText text={"Amount exceeds the outstanding balance."} /></p>}
        </fieldset>
        <fieldset disabled={busy || Boolean(pending) || needsRefresh || review}>
          <legend><LocalText text={"Payment method"} /></legend>
          <div className="pos-methods">
            {methods.map(({ name, Icon }) => <button key={name} type="button" aria-pressed={method === name} onClick={() => {
              setMethod(name);
              setTransactionReference('');
            }}><Icon size={22} aria-hidden="true" />{name}</button>)}
            <button type="button" aria-pressed={method === 'Split'} onClick={() => setMethod('Split')}>
              <Wallet size={22} aria-hidden="true" /><LocalText text={"Split"} />
            </button>
          </div>
          {method === 'Split' ? <div className="pos-split">
            {methods.map(({ name }) => {
              const part = splitDrafts[name];
              const allocation = toCents(part?.amount ?? '') ?? 0;
              const tendered = toCents(part?.detail ?? '');
              return <div key={name} className="pos-split-row">
                <label className="office-check"><input type="checkbox" checked={Boolean(part)} onChange={(event) => {
                  const updated = { ...splitDrafts };
                  if (event.target.checked) updated[name] = { amount: '', detail: '' }; else delete updated[name];
                  setSplitDrafts(updated);
                }} />{name}</label>
                {part && <>
                  <label className="office-field"><span>{name} <LocalText text={"amount (LKR)"} /></span><input inputMode="decimal" maxLength={10} value={part.amount}
                    onChange={(event) => setSplitDrafts({ ...splitDrafts, [name]: { ...part, amount: event.target.value } })} /></label>
                  <label className="office-field"><span>{name === 'Cash' ? 'Cash tendered (LKR)' : `${name} reference`}</span>
                    <input inputMode={name === 'Cash' ? 'decimal' : undefined} maxLength={name === 'Cash' ? 10 : 100} value={part.detail}
                      onChange={(event) => setSplitDrafts({ ...splitDrafts, [name]: { ...part, detail: event.target.value } })} /></label>
                  {name === 'Cash' && tendered !== null && tendered >= allocation && <small><LocalText text={"Change to give"} /> {paymentMoney(tendered - allocation)}</small>}
                </>}
              </div>;
            })}
            <p className="pos-split-summary"><LocalText text={"Allocated"} /> <strong>{paymentMoney(Object.values(splitDrafts).reduce((sum, part) => sum + (toCents(part.amount) ?? 0), 0))}</strong> <LocalText text={"of"} /> {paymentMoney(amountCents ?? 0)}</p>
          </div> : method === 'Cash' ? <>
            <label className="office-field"><span><LocalText text={"Cash received (LKR)"} /></span><input inputMode="decimal" maxLength={10} placeholder="0.00"
              value={cash} onChange={(event) => setCash(event.target.value)} /></label>
            <div className="pos-change"><span><LocalText text={"Change to give"} /></span><strong>{change === null ? '—' : paymentMoney(change)}</strong>
              <button type="button" className="dmt-secondary" disabled={!amountCents} onClick={() => setCash(amount)}><LocalText text={"Exact cash"} /></button></div>
          </> : <label className="office-field"><span>{method === 'Card' ? 'Card terminal reference' : 'Bank transfer reference'}</span>
            <input value={transactionReference} maxLength={100} onChange={(event) => setTransactionReference(event.target.value)} />
            <small>{method === 'Card' ? 'Record the reference after the terminal approves the payment.' : 'Confirm the transfer before recording the payment.'}</small></label>}
        </fieldset>
        {review && <section className="pos-balance" aria-label={translateInterface("Review payment")}>
          <dl>
            <div><dt><LocalText text="Outstanding balance" /></dt><dd>{paymentMoney(balance)}</dd></div>
            <div><dt><LocalText text="Amount to collect" /></dt><dd>{paymentMoney(amountCents ?? 0)}</dd></div>
            <div><dt><LocalText text="Balance after payment" /></dt><dd>{paymentMoney(balance-(amountCents ?? 0))}</dd></div>
          </dl>
          <button className="dmt-secondary" type="button" onClick={() => setReview(false)}><LocalText text="Edit payment" /></button>
        </section>}
        <button className="button-primary pos-submit" type="submit" disabled={busy || needsRefresh}>
          <ReceiptText size={18} aria-hidden="true" />
          {translateInterface(busy ? 'Recording…' : pending ? 'Retry same payment' : review ? 'Confirm payment' : 'Review payment')}
        </button>
      </form>}
      <div className="pos-history">
        {receipt && <PaymentReceipt focusRef={receiptView} payment={receipt} learner={account.name} registration={reference} branch={branchName} />}
        <section className="pos-receipts-list">
          <h3><ReceiptText size={19} aria-hidden="true" /> <LocalText text={"Receipt history"} /></h3>
          {!account.payments.length && <p><LocalText text={"No payments recorded."} /></p>}
          {account.payments.map((item) => <div className="desk-row" key={item.receipt}>
            <div><strong>{receiptNumber(item.receipt)} · {paymentMoney(item.amount)}</strong><p><LocalText text={item.kind} /> · <LocalText text={item.method} /> · {slotTime(item.issuedAt)}</p></div>
            <button type="button" className="dmt-secondary" onClick={() => setReceipt(item)}><LocalText text={"View receipt"} /></button>
          </div>)}
        </section>
      </div>
    </div>
  </div>;
}
