
import { paymentMoney } from './payment-amounts';
import { LocalText } from '../localization/locale';
export type StudentCardData = {
  id?:string; branchId?:string; payments?:number[];
  reference: string;
  fullName: string;
  branchName: string;
  vehicleClasses: string;
  registeredOn: string;
  cardIssuedAt: string | null;
  address: string;
  telephone: string;
  nic: string;
  dmt: { permitNumber?:string|null; reference: string | null; writtenDates: string[]; practicalDates: string[]; retestOn: string | null };
};

function Entries({ label, count, values = [] }: { label: string; count: number; values?: string[] }) {
  return (
    <div className="student-card-entry">
      <strong>{label}</strong>
      <ol>{Array.from({ length: count }, (_, index) => <li key={index}><span>{values[index]}</span></li>)}</ol>
    </div>
  );
}

export function StudentCard({ card }: { card: StudentCardData }) {
  return (
    <div className="student-card-paper">
      <header>
        <strong lang="si">රුවන්සිරි රියදුරු පාසල</strong>
        <strong><LocalText text={"Ruwansiri Driving School"} /></strong>
        <span>{card.branchName}</span>
      </header>
      <dl className="student-card-details">
        <div><dt><LocalText text={"Membership no."} /></dt><dd>{card.reference}</dd></div>
        <div><dt><LocalText text={"Date"} /></dt><dd>{card.registeredOn}</dd></div>
        <div className="student-card-wide"><dt><LocalText text={"Applicant’s full name"} /></dt><dd>{card.fullName}</dd></div>
        <div className="student-card-wide"><dt><LocalText text={"Address"} /></dt><dd>{card.address}</dd></div>
        <div><dt><LocalText text={"Telephone no."} /></dt><dd>{card.telephone}</dd></div>
        <div><dt><LocalText text={"National ID no."} /></dt><dd>{card.nic}</dd></div>
        <div className="student-card-wide"><dt><LocalText text={"Vehicle classes applied for"} /></dt><dd>{card.vehicleClasses}</dd></div>
      </dl>
      <div className="student-card-classes" aria-label="Vehicle class notes">
        {['A', 'B1', 'B', 'D', 'CE'].map((code) => <div key={code}>{code}<span aria-hidden="true" /></div>)}
      </div>
      <Entries label="Advance payments" count={4} values={card.payments?.map(paymentMoney)} />
      <Entries label="Written test dates" count={3} values={card.dmt.writtenDates} />
      <div className="student-card-line"><strong>SM/MT/</strong><span>{card.dmt.reference}</span></div>
      {card.dmt.permitNumber && <div className="student-card-line"><strong><LocalText text="L permit number" /></strong><span>{card.dmt.permitNumber}</span></div>}
      <p><LocalText text={"After receiving the learner’s permit (L permit), attend the practical driving test on the date marked on the back of the permit."} /></p>
      <Entries label="Practical test dates" count={3} values={card.dmt.practicalDates} />
      <div className="student-card-line"><strong><LocalText text={"Retest date if unsuccessful"} /></strong><span>{card.dmt.retestOn}</span></div>
      <div className="student-card-line student-card-signature"><strong><LocalText text={"Principal’s signature"} /></strong><span aria-hidden="true" /></div>
    </div>
  );
}
