'use client';

import { LocalText, useLocale } from '../localization/locale';

import { CarFront, Check, Printer } from 'lucide-react';
import type { Ref } from 'react';
import { createPortal } from 'react-dom';
import { slotTime } from '../training/training-data';
import { paymentMoney, receiptNumber, type Payment } from './payment-amounts';
import './payment-receipt.css';

type ReceiptDetails = {
  payment: Payment;
  learner: string;
  registration: string;
  branch: string;
};

function ReceiptDocument({ payment, learner, registration, branch }: ReceiptDetails) {
  const cashReceived = payment.cashReceived;

  return <div className="payment-receipt-paper">
    <header className="payment-receipt-masthead">
      <span className="payment-receipt-mark"><CarFront size={23} aria-hidden="true" /></span>
      <div><strong><LocalText text={"Ruwansiri Driving School"} /></strong><span>{branch}</span></div>
    </header>

    <div className="payment-receipt-meta">
      <div><h3><LocalText text={"Payment receipt"} /></h3><time dateTime={payment.issuedAt}>{slotTime(payment.issuedAt)}</time></div>
      <strong>{receiptNumber(payment.receipt)}</strong>
    </div>

    <div className="payment-receipt-amount">
      <div><span><LocalText text={"Amount received"} /></span><strong>{paymentMoney(payment.amount)}</strong></div>
      <span className="payment-receipt-confirmed"><Check size={15} aria-hidden="true" /> <LocalText text={"Received"} /></span>
    </div>

    <dl className="payment-receipt-details">
      <div className="payment-receipt-learner"><dt><LocalText text={"Received from"} /></dt><dd>{learner}</dd></div>
      <div><dt><LocalText text={"Student registration"} /></dt><dd>{registration}</dd></div>
      <div><dt><LocalText text={"Payment type"} /></dt><dd><LocalText text={payment.kind} /></dd></div>
      <div><dt><LocalText text={"Payment method"} /></dt><dd><LocalText text={payment.method} /></dd></div>
      {payment.splits?.map((part) => <div key={part.method}>
        <dt>{part.method}{part.reference && ` · ${part.reference}`}</dt><dd>{paymentMoney(part.amount)}</dd>
        {part.cashReceived !== null && <dd><LocalText text={"Cash tendered"} /> {paymentMoney(part.cashReceived)} <LocalText text={"· Change"} /> {paymentMoney(part.cashReceived - part.amount)}</dd>}
      </div>)}
      {payment.reference && <div><dt><LocalText text={"Transaction reference"} /></dt><dd>{payment.reference}</dd></div>}
      {cashReceived != null && <>
        <div><dt><LocalText text={"Cash tendered"} /></dt><dd>{paymentMoney(cashReceived)}</dd></div>
        <div><dt><LocalText text={"Change given"} /></dt><dd>{paymentMoney(cashReceived - payment.amount)}</dd></div>
      </>}
    </dl>

    <footer className="payment-receipt-footer"><span><LocalText text={"Issued by"} /></span><strong>{payment.cashier}</strong></footer>
  </div>;
}

export function PaymentReceipt({ focusRef, ...details }: ReceiptDetails & { focusRef: Ref<HTMLElement> }) {
  const { t: translateInterface } = useLocale();
  return <section className="payment-receipt-preview" ref={focusRef} tabIndex={-1} aria-label={translateInterface("Payment receipt")}>
    <div className="payment-receipt-toolbar">
      <span><LocalText text={"Receipt preview"} /></span>
      <button type="button" className="dmt-secondary" onClick={() => window.print()}>
        <Printer size={16} aria-hidden="true" /> <LocalText text={"Print receipt"} />
      </button>
    </div>
    <ReceiptDocument {...details} />
    {typeof document !== 'undefined' && createPortal(
      <div className="payment-receipt-print-root"><ReceiptDocument {...details} /></div>,
      document.body,
    )}
  </section>;
}
