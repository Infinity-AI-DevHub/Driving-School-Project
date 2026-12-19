'use client';

import { LocalText, useLocale } from '../localization/locale';
import { apiRequest } from '../../lib/api';
import { lkr, type Catalog } from '../pricing/catalog';

import { LocationPicker } from '../learner-locations/picker';
import { isPin, type Pin } from '../learner-locations/map';
import { PackagePicker } from './package-picker';
import { ArrowRight, CarFront, ClipboardList, ContactRound, FileSignature, IdCard } from 'lucide-react';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';

function Field({ label, wide = false, ...props }: ComponentProps<'input'> & { label: string; wide?: boolean }) {
  const { t } = useLocale();
  return <label className={wide ? 'office-field office-wide' : 'office-field'}><span><LocalText text={label} />{props.required && <span aria-hidden="true"> *</span>}</span><input {...props} placeholder={props.placeholder && t(props.placeholder)} /></label>;
}

function Address({ label, name, required = false, onChange }: { label: string; name: string; required?: boolean; onChange?: () => void }) {
  return <label className="office-field office-wide"><span><LocalText text={label} />{required && <span aria-hidden="true"> *</span>}</span><textarea name={name} maxLength={800} required={required} rows={2} onChange={onChange} /></label>;
}

function Section({ id, title, icon: Icon, children }: { id: string; title: string; icon: typeof CarFront; children: ReactNode }) {
  return <section className="office-section card" aria-labelledby={id}>
    <h2 id={id}><span className="tile-icon purple"><Icon size={19} aria-hidden="true" /></span><LocalText text={title} /></h2>
    <div className="office-fields">{children}</div>
  </section>;
}

function ageAt(birth: string, registration: string) {
  if (!birth || !registration || birth > registration) return null;
  const years = Number(registration.slice(0, 4)) - Number(birth.slice(0, 4));
  return years - Number(registration.slice(5) < birth.slice(5));
}

export function TraineeApplication({ save, busy, enquiry, draft, onDraft, branchId }: { branchId:string; save: (data: Record<string, unknown>) => void; busy: boolean; enquiry?: { fullName: string; mobile: string }; draft?: Record<string,string>; onDraft: (values: Record<string,string>) => void }) {
  const { t: translateInterface } = useLocale();
  const { t } = useLocale();
  const form = useRef<HTMLFormElement>(null);
  const [location, setLocation] = useState<Pin | undefined>(() => {
    const pin = { lat:Number(draft?.locationLat), lng:Number(draft?.locationLng) };
    return isPin(pin) ? pin : undefined;
  });
  const [locationVersion, setLocationVersion] = useState(0);
  const [registeredOn, setRegisteredOn] = useState(draft?.registeredOn ?? '');
  const [bornOn, setBornOn] = useState(draft?.birthDate ?? '');
  const [sex, setSex] = useState(draft?.sex ?? '');
  const [requiresGs, setRequiresGs] = useState(draft?.requiresGs === 'true');
  const [requiresServiceLetter, setRequiresServiceLetter] = useState(draft?.requiresServiceLetter === 'true');
  const [hasLicence, setHasLicence] = useState(draft?.hasLicence === 'true');
  const [otherDistrict, setOtherDistrict] = useState(draft?.otherDistrict === 'true');
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [pricingError, setPricingError] = useState('');
  const [packageId, setPackageId] = useState(draft?.packageId ?? '');
  const [packageMissing, setPackageMissing] = useState(false);
  const [discountRequested, setDiscountRequested] = useState(draft?.discountRequested === 'true');
  const selected = catalog?.packages.find((item) => item.id === packageId && item.available);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Catalog>(`/pricing?branch=${encodeURIComponent(branchId)}`, undefined, controller.signal).then(setCatalog).catch((error: Error) => {
      if (!controller.signal.aborted) setPricingError(error.message);
    });
    return () => controller.abort();
  }, [branchId]);

  useEffect(() => {
    for (const [name,value] of Object.entries(draft ?? {})) {
      const field = form.current?.elements.namedItem(name);
      if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = value === 'on';
      else if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) field.value = value;
    }
  }, [draft]);

  const age = ageAt(bornOn, registeredOn);

  return (
    <form ref={form} className="office-form" method="post" onSubmit={(event) => {
      event.preventDefault();
      if (!selected) {
        setPackageMissing(true);
        document.getElementById('training-package-trigger')?.focus();
        return;
      }
      const values: Record<string, unknown> = {};
      new FormData(event.currentTarget).forEach((value, name) => {
        if (typeof value === 'string' && value.trim()) values[name] = value.trim();
      });
      save({ ...values, ...(location && { marketingLocation:location }), packageId: selected.id, packageRevision: selected.revision, discountRequested:discountRequested && selected.discount>0, hasLicence, requiresGs, requiresServiceLetter, outOfDistrict: otherDistrict, signed: values.signed === 'on', termsAccepted: values.termsAccepted === 'on' });
    }}>
      <Section id="office-registration" title={translateInterface("Registration details")} icon={ClipboardList}>
        <Field label="Existing paper registration number" name="legacyReference" maxLength={64} placeholder={translateInterface("Enter if already assigned")} />
        <Field label="Registration date" name="registeredOn" type="date" required value={registeredOn} onChange={(event) => setRegisteredOn(event.target.value)} />
        <Field label="Referred by" name="referredBy" maxLength={160} />
      </Section>

      <Section id="office-pricing" title={translateInterface("Training package")} icon={CarFront}>
        {pricingError && <p className="staff-error office-wide" role="alert">{t(pricingError)}</p>}
        {!catalog && !pricingError && <p role="status"><LocalText text={"Loading packages…"} /></p>}
        {catalog && <PackagePicker catalog={catalog} selected={selected} invalid={packageMissing} onSelect={(id) => {
          if (id !== packageId) setDiscountRequested(false);
          setPackageId(id);
          setPackageMissing(false);
        }} />}
        {selected && <>
          {selected.discount > 0 && <label className="office-check office-wide">
            <input type="checkbox" checked={discountRequested} onChange={(event) => setDiscountRequested(event.target.checked)} />
            {t('Student requested the listed discount ({amount})').replace('{amount}', selected.discountPercent == null ? lkr(selected.discount) : `${selected.discountPercent}% · ${lkr(selected.discount)}`)}
          </label>}
          <dl className="detail-facts office-wide" aria-label={t("Package price")}>
            <div><dt><LocalText text={"Training charge"} /></dt><dd>{lkr(selected.trainingCharge)}</dd></div>
            <div><dt><LocalText text={"Government charges"} /></dt><dd>{lkr(selected.governmentCharge)}</dd></div>
            {discountRequested && selected.discount>0 && <div><dt><LocalText text={"Training discount"} /></dt><dd>−{lkr(selected.discount)}</dd></div>}
            <div><dt><LocalText text={"Total payable"} /></dt><dd>{lkr(selected.trainingCharge + selected.governmentCharge - (discountRequested && selected.discount>0 ? selected.discount : 0))}</dd></div>
          </dl>
        </>}
      </Section>

      <Section id="office-personal" title={translateInterface("Learner details")} icon={ContactRound}>
        <label className="office-field"><span><LocalText text={"Theory medium *"} /></span>
          <select name="theoryMedium" defaultValue="" required>
            <option value=""><LocalText text={"Select language"} /></option><option value="si"><LocalText text={"Sinhala"} /></option><option value="en"><LocalText text={"English"} /></option><option value="ta"><LocalText text={"Tamil"} /></option>
          </select>
        </label>
        <Field label="Name with initials" name="initialsName" maxLength={160} required />
        <Field label="Name in full" name="fullName" defaultValue={enquiry?.fullName} maxLength={160} required />
        <Address label="Private address" name="address" required onChange={() => {
          setLocation(undefined); setLocationVersion((version) => version + 1);
        }} />
        <LocationPicker key={locationVersion} branch={branchId} confirmed={location} confirm={setLocation}
          address={() => (form.current?.elements.namedItem('address') as HTMLTextAreaElement | null)?.value ?? ''} />
        <Field label="Personal telephone number" name="personalPhone" defaultValue={enquiry?.mobile} maxLength={28} type="tel" required />
        <Field label="Email address" name="email" maxLength={254} type="email" required />
        <Field label="Date of birth" name="birthDate" type="date" max={registeredOn || undefined} required value={bornOn} onChange={(event) => setBornOn(event.target.value)} />
        <label className="office-field"><span><LocalText text={"Age at registration"} /></span><output aria-label={t("Age at registration")}>{age === null ? t('Calculated from the dates') : t('{age} years').replace('{age}', String(age))}</output></label>
        <label className="office-field">
          <span><LocalText text={"Sex"} /> <span aria-hidden="true">*</span></span>
          <select name="sex" required value={sex} onChange={(event) => setSex(event.target.value)}>
            <option value="" disabled><LocalText text={"Select an option"} /></option>
            <option value={"Female"}><LocalText text={"Female"} /></option>
            <option value={"Male"}><LocalText text={"Male"} /></option>
            <option value={"Other"}><LocalText text={"Other"} /></option>
            <option value={"Custom"}><LocalText text={"Custom"} /></option>
            <option value={"Prefer not to say"}><LocalText text={"Prefer not to say"} /></option>
          </select>
        </label>
        {sex === 'Custom' && <Field label="Specify sex" name="customSex" maxLength={100} required />}
      </Section>

      <Section id="office-id" title={translateInterface("Identity details")} icon={IdCard}>
        <Field label="NIC number" name="nic" maxLength={32} required />
        <Field label="NIC issue date" name="nicIssuedOn" type="date" />
        <Field label="Passport number (if applicable)" name="passportNumber" maxLength={32} />
        <Field label="Passport issue date (if applicable)" name="passportIssuedOn" type="date" />
      </Section>

      <Section id="office-employment" title={translateInterface("Employment details")} icon={ContactRound}>
        <Field label="Occupation" name="occupation" maxLength={160} required />
        <Field label="Office telephone number" name="officePhone" maxLength={28} type="tel" />
        <Address label="Office address" name="officeAddress" />
        <label className="office-check office-wide"><input type="checkbox" checked={otherDistrict} onChange={(event) => setOtherDistrict(event.target.checked)} /> <LocalText text={"Applicant is from another district"} /></label>
        {otherDistrict && <Address label="Workplace name and address for out-of-district applicant" name="districtWorkplace" />}
      </Section>

      <Section id="office-licence" title={translateInterface("Existing driving licence")} icon={CarFront}>
        <label className="office-check office-wide"><input type="checkbox" checked={hasLicence} onChange={(event) => setHasLicence(event.target.checked)} /> <LocalText text={"Learner already holds a driving licence"} /></label>
        {hasLicence && <>
          <Field label="Existing licence number" name="licenceNumber" maxLength={32} required />
          <Field label="Date of issue" name="licenceIssuedOn" type="date" required />
          <Field label="Vehicle class(es) on existing licence" name="licenceClasses" maxLength={120} wide required />
        </>}
      </Section>

      <Section id="office-extra-documents" title="Additional required documents" icon={FileSignature}>
        <p className="office-wide"><LocalText text="Select any additional documents the learner needs to provide." /></p>
        <label className="office-check"><input type="checkbox" checked={requiresGs} onChange={(event) => setRequiresGs(event.target.checked)} />
          <LocalText text="GS Certificate" /></label>
        <label className="office-check"><input type="checkbox" checked={requiresServiceLetter} onChange={(event) => setRequiresServiceLetter(event.target.checked)} />
          <LocalText text="Service Letter" /></label>
      </Section>

      <Section id="office-declaration" title={translateInterface("Learner declaration")} icon={FileSignature}>
        <p className="office-wide"><LocalText text="Documents and signed applications can be collected after registration." /></p>
        <p className="office-wide office-declaration"><LocalText text={"“I declare that the above particulars given by me are true and accurate to the best of my knowledge.”"} /></p>
        <label className="office-check office-wide"><input type="checkbox" name="signed" /> <LocalText text={"Learner signed the paper declaration."} /></label>
        <label className="office-check office-wide"><input type="checkbox" name="termsAccepted" /> <LocalText text={"Learner acknowledged the paper form’s terms about adding or changing vehicle classes after registration."} /></label>
        <Field label="Date signed" name="signedOn" type="date" />
      </Section>
      <div className="office-actions">
        <span><LocalText text={"* Required"} /></span>
        <button className="dmt-secondary" type="button" disabled={busy} onClick={() => {
          if (!form.current) return;
          const values: Record<string,string> = {};
          new FormData(form.current).forEach((value,name) => { if (typeof value === 'string') values[name] = value; });
          onDraft({ ...values, ...(location && { locationLat:String(location.lat),locationLng:String(location.lng) }), packageId, hasLicence:String(hasLicence), requiresGs:String(requiresGs), requiresServiceLetter:String(requiresServiceLetter), otherDistrict:String(otherDistrict), discountRequested:String(discountRequested) });
        }}><LocalText text="Save application draft" /></button>
        <button type="submit" className="button-primary" disabled={busy}>
      {t(busy ? 'Saving…' : 'Save registration')} <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
