'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Printer, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { apiRequest } from '../../lib/api';
import { IdentityCard, type Card } from './digital-id';
import './bulk-identities.css';

export type PrintTarget = { id: string; kind: 'staff' | 'student' };
type PrintCard = PrintTarget & { card: Card };
export const printTargetKey = ({ kind, id }: PrintTarget) => `${kind}:${id}`;
export const maxPrintTargets = 50;
const stock = { width: 85.6, height: 53.98 };
const gap = 4;
const margin = 10;

export function BulkIdentities({ targets, onClose }: { targets: PrintTarget[]; onClose: () => void }) {
  const { t: translateInterface } = useLocale();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [cards, setCards] = useState<PrintCard[]>();
  const [error, setError] = useState('');
  const [width, setWidth] = useState('85.60');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [requested, setRequested] = useState<number | null>(null);
  const [copies, setCopies] = useState('1');

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    const body = { targets };
    void apiRequest<{ cards: PrintCard[] }>('/identity/owner/batch', { body }, controller.signal).then(({ cards }) => {
      if (!controller.signal.aborted) setCards(cards);
    }).catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [targets]);

  const landscape = orientation === 'landscape';
  const paper = landscape ? { width: 297, height: 210 } : { width: 210, height: 297 };
  const mm = Number(width);
  const scale = mm / stock.width;
  const height = stock.height * scale;
  const validSize = Number.isFinite(mm) && mm >= 60 && mm <= 180;
  const columns = validSize ? Math.floor((paper.width - 2 * margin + gap) / (mm + gap)) : 0;
  const rows = validSize ? Math.floor((paper.height - 2 * margin + gap) / (height + gap)) : 0;
  const capacity = columns * rows;
  const perSheet = Math.min(requested ?? capacity, capacity);
  const count = Number(copies);
  const validCopies = Number.isInteger(count) && count >= 1 && count <= 10 && targets.length * count <= 100;
  const printable = validCopies && perSheet > 0 ? cards?.flatMap((card) => Array.from({ length: count }, () => card)) : undefined;
  const sheets = printable && Array.from({ length: Math.ceil(printable.length / perSheet) },
    (_, index) => printable.slice(index * perSheet, (index + 1) * perSheet));
  const usedColumns = Math.min(columns, perSheet);
  const style = {
    '--print-paper-width': `${paper.width}mm`, '--print-paper-height': `${paper.height - 0.5}mm`,
    '--print-card-width': `${mm}mm`, '--print-card-height': `${height}mm`, '--print-card-scale': scale,
    '--print-columns': usedColumns, '--print-gap': `${gap}mm`, '--print-margin': `${margin}mm`,
  } as CSSProperties;

  function sheet(items: PrintCard[], key: number) {
    return <div className="bulk-id-paper" data-orientation={orientation} style={style} key={key}>
      {items.map(({ card, kind, id }, index) => <div className="bulk-id-slot" key={`${kind}:${id}:${index}`}>
        <IdentityCard card={card} kind={kind} />
      </div>)}
    </div>;
  }

  return <dialog ref={dialog} className="bulk-id-dialog" aria-labelledby={title} onClose={onClose}>
    <header className="section-heading"><div><h2 id={title}><LocalText text={"Bulk ID printing"} /></h2><p>{targets.length} <LocalText text={"selected"} /></p></div>
      <button type="button" className="dmt-secondary" aria-label={translateInterface("Close bulk printing")} onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
    </header>
    <div className="bulk-id-controls">
      <label className="office-field"><span><LocalText text={"Paper layout"} /></span><select value={orientation} onChange={(event) => setOrientation(event.target.value === 'landscape' ? 'landscape' : 'portrait')}>
        <option value="portrait"><LocalText text={"A4 portrait"} /></option><option value="landscape"><LocalText text={"A4 landscape"} /></option></select></label>
      <label className="office-field"><span><LocalText text={"Card width (mm)"} /></span><input type="number" min="60" max="180" step="0.01" value={width} onChange={(event) => setWidth(event.target.value)} /></label>
      <label className="office-field"><span><LocalText text={"Card height (mm)"} /></span><output aria-label={translateInterface("Card height (mm)")}>{validSize ? height.toFixed(2) : '—'}</output></label>
      <label className="office-field"><span><LocalText text={"Cards per sheet"} /></span><select value={requested === null || requested > capacity ? '' : requested} disabled={!capacity}
        onChange={(event) => setRequested(event.target.value ? Number(event.target.value) : null)}>
        <option value=""><LocalText text={"Maximum that fits"} />{capacity > 0 ? ` (${capacity})` : ''}</option>
        {Array.from({ length: capacity }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
      </select></label>
      <label className="office-field"><span><LocalText text={"Copies per person"} /></span><input type="number" min="1" max="10" step="1" value={copies} onChange={(event) => setCopies(event.target.value)} /></label>
      <button type="button" className="dmt-secondary" onClick={() => setWidth('85.60')}><LocalText text={"Reset to ID‑1 size"} /></button>
    </div>
    {!validSize && <p role="alert"><LocalText text={"Enter a width from 60 to 180 mm."} /></p>}
    {validSize && !capacity && <p role="alert"><LocalText text={"This card size does not fit the selected paper layout."} /></p>}
    {requested !== null && requested > capacity && capacity > 0 && <p><LocalText text={"Up to"} /> {capacity} <LocalText text={"cards fit at this size. The preview uses"} /> {capacity} <LocalText text={"per sheet."} /></p>}
    {!validCopies && <p role="alert"><LocalText text={"Enter 1 to 10 copies per person, with up to 100 cards per job."} /></p>}
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    {!cards && !error && <p role="status"><LocalText text={"Loading IDs…"} /></p>}
    {sheets?.length ? <>
      <div className="bulk-id-summary"><p role="status">{printable?.length} <LocalText text={"cards ·"} /> {sheets.length} {sheets.length === 1 ? 'sheet' : 'sheets'}<LocalText text={". Preview of sheet 1."} /></p>
        <button type="button" className="button-primary" onClick={() => window.print()}><Printer size={18} aria-hidden="true" /> <LocalText text={"Print sheets"} /></button>
      </div>
      <p className="bulk-id-note"><LocalText text={"Use Actual size (100%) and turn off browser headers and footers."} /></p>
      <div className="bulk-id-preview" tabIndex={0} aria-label={translateInterface("First print sheet preview")}>{sheet(sheets[0],0)}</div>
      {createPortal(<div className="digital-id-print-root bulk-id-print-root">{sheets.map(sheet)}</div>, document.body)}
    </> : null}
  </dialog>;
}
