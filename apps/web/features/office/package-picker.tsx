'use client';

import { LocalText, useLocale } from '../localization/locale';

import { CarFront, Check, ChevronDown, Search } from 'lucide-react';
import { useRef, useState } from 'react';
import { lkr, type Catalog, type TrainingPackage } from '../pricing/catalog';
import './package-picker.css';

const filters = [
  ['all', 'All packages'],
  ['single', 'Single vehicle'],
  ['bundle', 'Bundles'],
] as const;

function LessonChips({ item }: { item: TrainingPackage }) {
  return <span className="package-lesson-chips">
    {item.lessons.map(({ code, lessons }) => <span key={code}><b>{code}</b> {lessons} {lessons === 1 ? 'lesson' : 'lessons'}</span>)}
  </span>;
}

export function PackagePicker({ catalog, selected, onSelect, invalid }: {
  catalog: Catalog;
  selected?: TrainingPackage;
  onSelect: (id: string) => void;
  invalid: boolean;
}) {
  const { t: translateInterface } = useLocale();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('single');
  const [query, setQuery] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const packages = catalog.packages.filter(({ available }) => available);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = packages.filter((item) => {
    const searchable = [item.label, ...item.lessons.flatMap(({ code }) => [
      code, catalog.vehicleClasses.find((entry) => entry.code === code)?.label ?? '',
    ])].join(' ').toLowerCase();
    return (filter === 'all' || (item.lessons.length === 1) === (filter === 'single')) &&
      terms.every((term) => searchable.includes(term));
  });

  if (!packages.length) return <p className="office-wide"><LocalText text={"No training packages are available."} /></p>;

  return <div className="package-picker office-wide" onKeyDown={(event) => {
    if (event.key !== 'Escape' || !open || event.defaultPrevented) return;
    event.preventDefault();
    setOpen(false);
    trigger.current?.focus();
  }}>
    <button id="training-package-trigger" ref={trigger} type="button" className="package-trigger" aria-expanded={open}
      aria-controls="training-package-options" aria-describedby={invalid ? 'training-package-error' : undefined}
      onClick={() => {
        if (!open) {
          setFilter(selected ? selected.lessons.length === 1 ? 'single' : 'bundle' : packages.some((item) => item.lessons.length === 1) ? 'single' : 'all');
          setQuery('');
        }
        setOpen(!open);
      }}>
      <span className="package-trigger-icon">{selected ? <Check aria-hidden="true" /> : <CarFront aria-hidden="true" />}</span>
      <span className="package-trigger-copy">
        <strong>{selected?.label ?? <LocalText text="Choose a training package" />}</strong>
        {selected ? <LessonChips item={selected} /> : <small><LocalText text={"Compare lesson counts and fees"} /></small>}
      </span>
      <span className="package-trigger-action">{selected && <span><LocalText text={"Change"} /></span>}<ChevronDown size={19} aria-hidden="true" /></span>
    </button>
    {invalid && <p id="training-package-error" className="staff-error" role="alert"><LocalText text={"Choose a training package before saving."} /></p>}
    <div id="training-package-options" className="package-options" hidden={!open}>
      <div className="package-toolbar">
        <div className="package-filters" role="group" aria-label={translateInterface("Package type")}>
          {filters.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
        <label className="package-search"><Search size={17} aria-hidden="true" />
          <input aria-label={translateInterface("Search packages")} placeholder={translateInterface("Search vehicle or class")} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      <p className="package-count" role="status">{matches.length} {matches.length === 1 ? 'package' : 'packages'}</p>
      {matches.length ? <ul className="package-grid" aria-label={translateInterface("Available training packages")}>
        {matches.map((item) => <li key={item.id}>
          <button type="button" className="package-card" aria-pressed={selected?.id === item.id} onClick={() => {
            onSelect(item.id);
            setOpen(false);
            trigger.current?.focus();
          }}>
            <span className="package-card-title">{item.label}{selected?.id === item.id && <Check size={17} aria-hidden="true" />}</span>
            <LessonChips item={item} />
            <span className="package-card-price">{lkr(item.trainingCharge + item.governmentCharge)}</span>
          </button>
        </li>)}
      </ul> : <p className="package-empty"><LocalText text={"No packages match. Try another vehicle or package type."} /></p>}
    </div>
  </div>;
}
