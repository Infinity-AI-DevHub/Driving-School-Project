export type PaymentMethod = 'Cash' | 'Card' | 'Bank transfer';
export type PaymentKind = 'Deposit' | 'Instalment';
export type Payment = {
  receipt: string;
  kind: PaymentKind;
  method: PaymentMethod | 'Split';
  amount: number;
  reference: string;
  issuedAt: string;
  cashier: string;
  cashReceived: number | null;
  splits?: { method: PaymentMethod; amount: number; cashReceived: number | null; reference: string }[] | null;
};

const formats = new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 });
export const paymentMoney = (value: number) => formats.format(value / 100);
export const receiptNumber = (value: string) => `RC-${value.padStart(6, '0')}`;


export function toCents(value: string) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, decimals = ''] = value.split('.');
  return Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
}

export const decimalAmount = (value: number) => (value / 100).toFixed(2);
