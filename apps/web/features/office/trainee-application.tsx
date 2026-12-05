'use client';
import { apiRequest } from '../../lib/api';
import { lessonPlan, lkr, type Catalog } from '../pricing/catalog';

import { ArrowRight, CarFront, ClipboardList, ContactRound, FileSignature, IdCard } from 'lucide-react';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';

function Field({ label, wide = false, ...props }: ComponentProps<'input'> & { label: string; wide?: boolean }) {
  return <label className={wide ? 'office-field office-wide' : 'office-field'}><span>{label}{props.required && <span aria-hidden="true"> *</span>}</span><input {...props} /></label>;
}

function Address({ label, name, required = false }: { label: string; name: string; required?: boolean }) {
  return <label className="office-field office-wide"><span>{label}{required && <span aria-hidden="true"> *</span>}</span><textarea name={name} maxLength={800} required={required} rows={2} /></label>;
}

function Section({ id, title, icon: Icon, children }: { id: string; title: string; icon: typeof CarFront; children: ReactNode }) {
  return <section className="office-section card" aria-labelledby={id}>
    <h2 id={id}><span className="tile-icon purple"><Icon size={19} aria-hidden="true" /></span>{title}</h2>
    <div className="office-fields">{children}</div>
  </section>;
}

function ageAt(birth: string, registration: string) {
  if (!birth || !registration || birth > registration) return null;
  const years = Number(registration.slice(0, 4)) - Number(birth.slice(0, 4));
  return years - Number(registration.slice(5) < birth.slice(5));
}

export function TraineeApplication({ save, busy }: { save: (data: Record<string, unknown>) => void; busy: boolean }) {
  const [registeredOn, setRegisteredOn] = useState('');
  const [bornOn, setBornOn] = useState('');
  const [sex, setSex] = useState('');
  const [hasLicence, setHasLicence] = useState(false);
  const [otherDistrict, setOtherDistrict] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [pricingError, setPricingError] = useState('');
  const [packageId, setPackageId] = useState('');
  const [discountRequested, setDiscountRequested] = useState(false);
  const selected = catalog?.packages.find((item) => item.id === packageId && item.available);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Catalog>('/pricing', undefined, controller.signal).then(setCatalog).catch((error: Error) => {
      if (!controller.signal.aborted) setPricingError(error.message);
    });
    return () => controller.abort();
  }, []);

  const age = ageAt(bornOn, registeredOn);

  return (
    <form className="office-form" method="post" onSubmit={(event) => {
      event.preventDefault();
      if (!selected) return;
      const values: Record<string, unknown> = {};
      new FormData(event.currentTarget).forEach((value, name) => {
        if (typeof value === 'string' && value.trim()) values[name] = value.trim();
      });
      save({ ...values, packageId: selected.id, packageRevision: selected.revision, discountRequested, hasLicence, outOfDistrict: otherDistrict, signed: values.signed === 'on', termsAccepted: values.termsAccepted === 'on' });
    }}>
      <Section id="office-registration" title="Registration details" icon={ClipboardList}>
        <Field label="Existing paper registration number" name="legacyReference" maxLength={64} placeholder="Enter if already assigned" />
        <Field label="Registration date" name="registeredOn" type="date" required value={registeredOn} onChange={(event) => setRegisteredOn(event.target.value)} />
        <Field label="Referred by" name="referredBy" maxLength={160} />
      </Section>

      <Section id="office-pricing" title="Training package" icon={CarFront}>
        {pricingError && <p className="staff-error office-wide" role="alert">{pricingError}</p>}
        {!catalog && !pricingError && <p role="status">Loading packages…</p>}
        {catalog && !catalog.packages.some(({ available }) => available) && <p>No training packages are available.</p>}
        <label className="office-field office-wide"><span>Package and lesson count *</span>
          <select required value={packageId} disabled={!catalog} onChange={(event) => {
            setPackageId(event.target.value);
            setDiscountRequested(false);
          }}>
            <option value="">Select a training package</option>
            {catalog?.packages.filter(({ available }) => available).map((item) => (
              <option key={item.id} value={item.id}>{item.label} · {lessonPlan(item)} · {lkr(item.trainingCharge + item.governmentCharge)}</option>
            ))}
          </select>
        </label>
        {selected && <>
          {selected.discount > 0 && <label className="office-check office-wide">
            <input type="checkbox" checked={discountRequested} onChange={(event) => setDiscountRequested(event.target.checked)} />
            Student requested the listed discount ({lkr(selected.discount)})
          </label>}
          <dl className="detail-facts office-wide" aria-label="Package price">
            <div><dt>Training charge</dt><dd>{lkr(selected.trainingCharge)}</dd></div>
            <div><dt>Government charges</dt><dd>{lkr(selected.governmentCharge)}</dd></div>
            {discountRequested && <div><dt>Training discount</dt><dd>−{lkr(selected.discount)}</dd></div>}
            <div><dt>Total payable</dt><dd>{lkr(selected.trainingCharge + selected.governmentCharge - (discountRequested ? selected.discount : 0))}</dd></div>
          </dl>
        </>}
      </Section>

      <Section id="office-personal" title="Learner details" icon={ContactRound}>
        <label className="office-field"><span>Theory medium *</span>
          <select name="theoryMedium" defaultValue="" required>
            <option value="">Select language</option><option value="si">Sinhala</option><option value="en">English</option><option value="ta">Tamil</option>
          </select>
        </label>
        <Field label="Name with initials" name="initialsName" maxLength={160} required />
        <Field label="Name in full" name="fullName" maxLength={160} required />
        <Address label="Private address" name="address" required />
        <Field label="Personal telephone number" name="personalPhone" maxLength={28} type="tel" required />
        <Field label="Email address" name="email" maxLength={254} type="email" required />
        <Field label="Date of birth" name="birthDate" type="date" max={registeredOn || undefined} required value={bornOn} onChange={(event) => setBornOn(event.target.value)} />
        <label className="office-field"><span>Age at registration</span><output aria-label="Age at registration">{age === null ? 'Calculated from the dates' : `${age} years`}</output></label>
        <label className="office-field">
          <span>Sex <span aria-hidden="true">*</span></span>
          <select name="sex" required value={sex} onChange={(event) => setSex(event.target.value)}>
            <option value="" disabled>Select an option</option>
            <option>Female</option>
            <option>Male</option>
            <option>Other</option>
            <option>Custom</option>
            <option>Prefer not to say</option>
          </select>
        </label>
        {sex === 'Custom' && <Field label="Specify sex" name="customSex" maxLength={100} required />}
      </Section>

      <Section id="office-id" title="Identity details" icon={IdCard}>
        <Field label="NIC number" name="nic" maxLength={32} required />
        <Field label="NIC issue date" name="nicIssuedOn" type="date" required />
        <Field label="Passport number (if applicable)" name="passportNumber" maxLength={32} />
        <Field label="Passport issue date (if applicable)" name="passportIssuedOn" type="date" />
      </Section>

      <Section id="office-employment" title="Employment details" icon={ContactRound}>
        <Field label="Occupation" name="occupation" maxLength={160} />
        <Field label="Office telephone number" name="officePhone" maxLength={28} type="tel" />
        <Address label="Office address" name="officeAddress" />
        <label className="office-check office-wide"><input type="checkbox" checked={otherDistrict} onChange={(event) => setOtherDistrict(event.target.checked)} /> Applicant is from another district</label>
        {otherDistrict && <Address label="Workplace name and address for out-of-district applicant" name="districtWorkplace" required />}
      </Section>

      <Section id="office-licence" title="Existing driving licence" icon={CarFront}>
        <label className="office-check office-wide"><input type="checkbox" checked={hasLicence} onChange={(event) => setHasLicence(event.target.checked)} /> Learner already holds a driving licence</label>
        {hasLicence && <>
          <Field label="Existing licence number" name="licenceNumber" maxLength={32} required />
          <Field label="Date of issue" name="licenceIssuedOn" type="date" required />
          <Field label="Vehicle class(es) on existing licence" name="licenceClasses" maxLength={120} wide required />
        </>}
      </Section>

      <Section id="office-declaration" title="Learner declaration" icon={FileSignature}>
        <p className="office-wide office-declaration">“I declare that the above particulars given by me are true and accurate to the best of my knowledge.”</p>
        <label className="office-check office-wide"><input type="checkbox" name="signed" required /> Learner signed the paper declaration.</label>
        <label className="office-check office-wide"><input type="checkbox" name="termsAccepted" required /> Learner acknowledged the paper form’s terms about adding or changing vehicle classes after registration.</label>
        <Field label="Date signed" name="signedOn" type="date" required />
      </Section>
      <div className="office-actions">
        <span>* Required</span>
        <button type="submit" className="button-primary" disabled={busy}>
      {busy ? 'Saving…' : 'Save registration'} <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
