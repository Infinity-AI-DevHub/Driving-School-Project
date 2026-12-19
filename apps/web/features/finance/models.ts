export type Direction = 'in' | 'out' | 'transfer';
export type Branch = { id: string; name: string };
export type Category = { code: string; name: string; direction: Exclude<Direction, 'transfer'> };
export type Account = { id: string; name: string; kind: string; branch: string | null; branchName: string | null; openedOn: string; opening: number; balance: number; unmatched: number };
export type Options = { branches: Branch[]; categories: Category[]; accounts: Account[] };
export type Movement = {
  source: string; id: string; recordedOn: string; date: string; direction: Direction; amount: number; description: string;
  reference: string; actor: string; method: string | null; categoryName: string | null; branch: string | null;
  branchName: string | null; account: string | null; accountName: string | null; settled: boolean; matched: boolean; hasReceipt: boolean;
  polarity: number; revision: number; statementReference: string | null; reconciledOn: string | null; reversed: boolean; reverses: string | null;
  bill: string | null; refundReceipt: string | null; relatedId: string | null;
};
export type Ledger = {
  items: Movement[]; hasMore: boolean;
  daily: { date: string; incoming: number; outgoing: number; pending: number; unassigned: number }[];
  categories: { category: string; name: string; direction: Direction; amount: number }[];
};
export type Bill = { id: string; supplier: string; invoice: string; description: string; branch: string | null; branchName: string | null;
  category: string; issuedOn: string; dueOn: string; amount: number; paid: number; balance: number; voided: boolean };
export type Obligations = {
  bills: Bill[]; receivables: { id: string; name: string; branchName: string; total: number; paid: number; balance: number }[];
  payable: number; overdue: number; receivable: number;
  audit: { id: string; at: string; action: string; source: string; target: string; actor: string }[];
};
export const today = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit',
}).format();
const formatter = new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' });
export const lkr = (amount: number) => formatter.format(amount / 100);
export const cents = (value: FormDataEntryValue | null) => Math.round(Number(value) * 100);
export const sourceNames: Record<string, string> = {
  learner: 'Learner payment', training: 'Extra lesson', fuel: 'Fleet fuel', maintenance: 'Fleet maintenance',
  handover: 'Vehicle handover', payroll: 'Payroll', manual: 'Finance entry',
};
export const directions: Record<Direction, string> = { in: 'Money in', out: 'Money out', transfer: 'Internal transfer' };
