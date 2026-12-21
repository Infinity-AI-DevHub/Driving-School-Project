'use client';

import { LocalText, useLocale } from '../localization/locale';

import { ArrowRight, BookOpen, CarFront, Check, ClipboardCheck, Fuel, Gauge, IdCard, KeyRound, MoreHorizontal, QrCode, ScanLine, UserRound, Wrench } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { BranchPicker, OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { DigitalId } from '../identity/digital-id';
import { HandoverExpenses } from './handover-expenses';
import { AttendanceScanner } from '../training/attendance-scanner';
import { slotTime } from '../training/training-data';
import '../training/training.css';
import './handover.css';

const purposes = [
  { name: 'Teaching', icon: BookOpen },
  { name: 'Maintenance', icon: Gauge },
  { name: 'Repair', icon: Wrench },
  { name: 'Refuelling', icon: Fuel },
  { name: 'Other', icon: MoreHorizontal },
] as const;

type Branch = { id: string; name: string };
type Account = WorkspaceAccount & { id: string };
type Request = {
  id: string; driverId: string; driver: string; plate: string; purpose: string; learner: string | null;
  notes: string | null; receipt: string | null; released: number; returned: number; requestedAt: string;
  releasedBy: string | null; returnedBy: string | null; releasedAt: string | null; returnedAt: string | null;
};
type HandoverData = {
  bookings: { id: string; vehicleId: string; startsAt: string; learner: string }[];
  requests: Request[];
  vehicles: { id: string; plate: string; category: string; busy: number; shared?:number }[];
};

export function HandoverWorkspace() {
  const { t: translateInterface } = useLocale();
  const [account, setAccount] = useState<Account>();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branch, setBranch] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      apiRequest<Account>('/staff/me', undefined, controller.signal),
      apiRequest<Branch[]>('/staff/branches', undefined, controller.signal),
    ]).then(([identity, items]) => { setAccount(identity); setBranches(items); const requested = new URLSearchParams(window.location.search).get('branch'); setBranch(items.find(({ id }) => id === requested)?.id ?? items[0]?.id ?? ''); })
      .catch((error: Error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);

  return <OperationsShell account={account} loading={!account && !error} title={translateInterface("Vehicle handover")} description="Request, release and return branch vehicles."
    tools={branches.length ? <BranchPicker fixed={account?.role === 'front_desk'} branches={branches} value={branch} onChange={setBranch} /> : undefined}>
    {error ? <p role="alert">{translateInterface(error)}</p> : account && branch ? <HandoverBranch key={branch} account={account} branch={branch} /> :
      <p role="status">{account ? 'No branches available.' : 'Opening vehicle handover…'}</p>}
  </OperationsShell>;
}

function HandoverBranch({ account, branch }: { account: Account; branch: string }) {
  const { t: translateInterface } = useLocale();
  const endpoint = `/staff/vehicle-handover/${branch}`;
  const [data, setData] = useState<HandoverData>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [vehicle, setVehicle] = useState('');
  const [autoId, setAutoId] = useState('');
  const [purpose, setPurpose] = useState<(typeof purposes)[number]['name']>('Teaching');
  const [booking, setBooking] = useState('');
  const [notes, setNotes] = useState('');
  const [scan, setScan] = useState<{ id: string; qr: string; action: 'release' | 'return' }>();
  const [driverView, setDriverView] = useState<'request' | 'handovers'>('request');
  const [view, setView] = useState<'active' | 'history' | 'out'>(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('out') ? 'out' : 'active');
  const [label, setLabel] = useState('');
  const driver = account.role === 'instructor' || account.role === 'owner';
  const office = account.role !== 'instructor';
  const refresh = useCallback(async (signal?: AbortSignal) => {
    setData(await apiRequest<HandoverData>(endpoint, undefined, signal));
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    function load() {
      if (document.visibilityState !== 'visible') return;
      void refresh(controller.signal).catch((error: Error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    }
    load();
    const timer = window.setInterval(load, 10000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [refresh]);

  const captureEmployee = useCallback((qr: string) => {
    if (/^ruwansiri:employee:[a-f0-9]{48}$/.test(qr)) {
      setError('');
      setScan((current) => current && { ...current, qr });
    } else {
      setScan(undefined);
      setError('Scan the employee ID for this handover.');
    }
  }, []);

  async function run(work: () => Promise<void>, message: string) {
    setBusy(true); setError(''); setNotice('');
    try { await work(); setNotice(message); }
    catch (error) { setError(error instanceof Error ? error.message : 'The action could not be completed.'); }
    finally { setBusy(false); }
  }

  const active = data?.requests.filter(({ returned }) => !returned) ?? [];
  const history = data?.requests.filter(({ returned }) => returned) ?? [];
  const vehicles = data?.vehicles ?? [];
  const eligibleVehicles = vehicles.filter((item) => purpose !== 'Teaching' || data?.bookings.some(({ vehicleId }) => vehicleId === item.id));
  const matchedVehicle = vehicles.find(({ id }) => id === label);
  const bookings = data?.bookings.filter(({ vehicleId }) => vehicle === vehicleId) ?? [];
  const selectedVehicle = eligibleVehicles.find(({ id, busy }) => id === vehicle && !busy);
  const selectedBooking = bookings.find(({ id }) => id === booking);
  const ready = selectedVehicle && (purpose === 'Teaching' ? selectedBooking : notes.trim());

  return <div className="handover-stack">
    <section className="staff-feature-banner">
      <div><h2>{translateInterface(office ? 'Branch key desk' : 'Your vehicle requests')}</h2>
        <p>{translateInterface(office ? 'Verify the employee ID and confirm before handing over keys.' : 'Choose an eligible vehicle and show your digital employee ID at the key desk.')}</p></div>
      <span className="staff-feature-mark"><KeyRound size={29} aria-hidden="true" /></span>
    </section>
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
    {data && !office && <div className="staff-segments" role="group" aria-label={translateInterface("Vehicle workspace")}>
      <button type="button" aria-pressed={driverView === 'request'} onClick={() => setDriverView('request')}><LocalText text={"Request a vehicle"} /></button>
      <button type="button" aria-pressed={driverView === 'handovers'} onClick={() => setDriverView('handovers')}><LocalText text={"My handovers ·"} /> {active.length}</button>
    </div>}
    {data && <div className={office ? 'handover-columns' : 'handover-stack'}>
      {(office || driverView === 'request') && <div className="handover-stack">
        {driver && <form className="checkout-flow" onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          void run(async () => {
            const { id } = await apiRequest<{ id: string }>(endpoint, {
              body: { vehicle, purpose, ...(purpose === 'Teaching' && { booking }), notes },
            });
            setVehicle('');
            setBooking('');
            setNotes('');
            setPurpose('Teaching');
            setView('active');
            setDriverView('handovers');
            await refresh();
            setAutoId(id);
          }, 'Request sent. Show your digital employee ID at the key desk.');
        }}>
          <section className="checkout-panel">
            <h2><LocalText text={"What’s the trip for?"} /></h2>
            <div className="checkout-purpose" role="group" aria-label={translateInterface("Trip purpose")}>
              {purposes.map(({ name, icon: Icon }) => <button type="button" key={name} aria-pressed={purpose === name} onClick={() => {
                if (purpose === name) return;
                setPurpose(name);
                setVehicle('');
                setBooking('');
                setNotes('');
              }}><Icon size={23} aria-hidden="true" /><span>{translateInterface(name)}</span>{purpose === name && <Check className="checkout-check" size={15} aria-hidden="true" />}</button>)}
            </div>
          </section>
          <section className="checkout-panel">
            <h2><LocalText text={"Choose an eligible vehicle"} /></h2>
            {eligibleVehicles.length ? <div className="checkout-options" role="group" aria-label={translateInterface("Eligible vehicles")}>
              {eligibleVehicles.map((item) => <button type="button" className="checkout-choice" key={item.id}
                aria-pressed={vehicle === item.id && !item.busy} disabled={Boolean(item.busy)} onClick={() => { setVehicle(item.id); setBooking(''); }}>
                <span className="checkout-choice-icon"><CarFront size={22} aria-hidden="true" /></span>
                <span className="checkout-choice-text"><strong>{item.plate}</strong><small><LocalText text={"Class"} /> {item.category} · {translateInterface(item.busy ? 'Unavailable' : 'Available')}{Boolean(item.shared) && <> · {translateInterface('Available to all branches')}</>}</small></span>
                <span className="checkout-select-mark">{vehicle === item.id && !item.busy && <Check size={14} aria-hidden="true" />}</span>
              </button>)}
            </div> : <p className="handover-empty">{translateInterface(purpose === 'Teaching' ? 'No vehicles are linked to an upcoming lesson.' : 'No eligible vehicles at this branch.')}</p>}
          </section>
          {selectedVehicle && <section className="checkout-panel">
            {purpose === 'Teaching' ? <>
              <h2><LocalText text={"Link the lesson"} /></h2>
              <div className="checkout-options" role="group" aria-label={translateInterface("Booked lessons")}>
                {bookings.map((item) => <button type="button" className="checkout-choice" key={item.id} aria-pressed={booking === item.id} onClick={() => setBooking(item.id)}>
                  <span className="checkout-choice-icon"><UserRound size={21} aria-hidden="true" /></span>
                  <span className="checkout-choice-text"><strong>{item.learner}</strong><small>{slotTime(item.startsAt)}</small></span>
                  <span className="checkout-select-mark">{booking === item.id && <Check size={14} aria-hidden="true" />}</span>
                </button>)}
              </div>
              <details className="checkout-notes"><summary><LocalText text={"Add a note (optional)"} /></summary>
                <textarea aria-label={translateInterface("Trip notes")} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
              </details>
            </> : <>
              <h2><LocalText text={"Trip details"} /></h2>
              <label className="office-field"><span><LocalText text={"Reason and notes"} /></span>
                <textarea maxLength={500} required value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={translateInterface("Tell the key desk where you’re taking the vehicle.")} />
              </label>
            </>}
          </section>}
          <div className="checkout-confirm">
            <span className="checkout-choice-icon"><IdCard size={23} aria-hidden="true" /></span>
            <div><strong>{selectedVehicle ? `${selectedVehicle.plate} · ${translateInterface(purpose)}` : translateInterface('Show your ID at the key desk')}</strong>
              <small>{translateInterface(selectedVehicle ? 'Your employee ID opens after you request checkout.' : 'Choose a vehicle to get started.')}</small></div>
            <button className="button-primary" disabled={!ready || busy} type="submit">{translateInterface(busy ? 'Sending…' : 'Request checkout')}<ArrowRight size={17} aria-hidden="true" /></button>
          </div>
        </form>}
        {office && <section id="scan-employee-id" className="card office-section handover-stack">
          <h2><QrCode size={22} aria-hidden="true" /> <LocalText text={"Vehicle QR labels"} /></h2>
          <label className="office-field"><span><LocalText text={"Vehicle"} /></span><select value={label} onChange={(event) => setLabel(event.target.value)}>
            <option value=""><LocalText text={"Choose a vehicle"} /></option>{vehicles.map((item) => <option key={item.id} value={item.id}>{item.plate}</option>)}
          </select></label>
          {matchedVehicle && <div className="handover-qr">
            <strong>{matchedVehicle.plate}</strong>
            <QRCodeSVG value={`ruwansiri:vehicle:${matchedVehicle.id}`} size={180} marginSize={4} title={translateInterface("Vehicle QR label")} />
            <button type="button" className="training-link-button" onClick={(event) => {
              const card = event.currentTarget.closest('.handover-qr');
              if (!card) return;
              const svg = card.querySelector('svg');
              if (!svg) return;
              const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = `${matchedVehicle.plate}-vehicle-qr.svg`;
              link.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}><LocalText text={"Download label"} /></button>
          </div>}
        </section>}
      </div>}
      {(office || driverView === 'handovers') && <section id="active-handovers" className="card office-section handover-stack">
        <h2><ClipboardCheck size={22} aria-hidden="true" /> <LocalText text={"Handovers"} /></h2>
        <div className="staff-segments" role="group" aria-label={translateInterface("Handover status")}>
          <button type="button" aria-pressed={view === 'active'} onClick={() => setView('active')}><LocalText text={"Active ·"} /> {active.length}</button>
          <button type="button" aria-pressed={view === 'history'} onClick={() => { setView('history'); setScan(undefined); }}><LocalText text={"Returned ·"} /> {history.length}</button>
        </div>
        {view === 'out' && <p><LocalText text="Vehicles out" /></p>}
        {!(view === 'out' ? active.filter(({ released }) => released) : view === 'active' ? active : history).length && <p className="handover-empty">{translateInterface(view !== 'history' ? 'No active handovers at this branch.' : 'No returns recorded yet.')}</p>}
        {(view === 'out' ? active.filter(({ released }) => released) : view === 'active' ? active : history).map((item) => {
          const action = item.released ? 'return' : 'release';
          const currentScan = scan?.id === item.id && scan.action === action ? scan : undefined;
          return <article className="handover-item handover-stack" key={item.id}>
          <div className="handover-item-heading"><h3>{item.plate}</h3><span className="handover-state" data-released={Boolean(item.released)}>{item.returned ? 'Returned' : item.released ? 'Keys released' : 'Awaiting ID scan'}</span></div>
          <p><strong>{item.driver}</strong> · <LocalText text={item.purpose} />{item.learner && ` · ${item.learner}`}</p>
          <small>{slotTime(item.requestedAt)}</small>
          {item.notes && <p>{item.notes}</p>}
          {item.receipt && <p><LocalText text={"Receipt:"} /> {item.receipt}</p>}
          {item.releasedAt && <small><LocalText text={"Released by"} /> {item.releasedBy} · {slotTime(item.releasedAt)}</small>}
          {item.returnedAt && <small><LocalText text={"Returned to"} /> {item.returnedBy} · {slotTime(item.returnedAt)}</small>}
          {!item.returned && item.driverId === account.id &&
            <DigitalId kind="staff" autoOpen={autoId === item.id}
              label={item.released ? 'Show ID for return' : 'Show digital employee ID'} className="button-primary" />}
          {!item.returned && office && item.driverId !== account.id && <>
            <button type="button" className="training-link-button" onClick={() => setScan(currentScan ? undefined : { id: item.id, qr: '', action })}>
              <ScanLine size={18} aria-hidden="true" /> {currentScan ? 'Close scanner' : item.released ? 'Scan ID for return' : 'Scan ID for key release'}
            </button>
            {currentScan && (currentScan.qr ? <>
              <p role="status">{item.released ? 'Employee ID captured. Confirm the vehicle and keys have been returned.' : 'Employee ID captured. Confirm the key handover.'}</p>
              <button type="button" className="button-primary" disabled={busy} onClick={() => void run(async () => {
                await apiRequest(`${endpoint}/${item.id}/${currentScan.action}`, { body: { qr: currentScan.qr } });
                setScan(undefined); await refresh();
              }, item.released ? 'Vehicle return recorded.' : 'Handover confirmed. Keys can be released.')}>
                {item.released ? 'Confirm vehicle return' : 'Confirm key release'}
              </button>
            </> : <AttendanceScanner onCode={captureEmployee} prompt="Point the camera at the driver’s digital employee ID." />)}
          </>}
          {Boolean(item.released) && <HandoverExpenses endpoint={`${endpoint}/${item.id}/expenses`} canLink={account.role === 'front_desk' || account.role === 'owner'} />}
        </article>;
        })}
      </section>}
    </div>}
  </div>;
}
