'use client';

import { LocalText, useLocale } from '../localization/locale';

import { ChevronDown, Gauge, Search } from 'lucide-react';
import Image from 'next/image';
import { useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import './dashboard-guide.css';

type Signal = { image: string; group: string; title: string; meaning: string };
type Guide = { groups: string[]; signals: Signal[] };

export function DashboardGuide() {
  const { t: translateInterface } = useLocale();
  const panel = useId();
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState<Guide>();
  const [group, setGroup] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const search = query.trim().toLowerCase();
  const matching = guide?.signals.filter((signal) => search ?
    `${signal.title} ${signal.meaning}`.toLowerCase().includes(search) : signal.group === group);

  async function toggle() {
    setOpen(!open);
    if (open || guide) return;
    setError('');
    try {
      const content = await apiRequest<Guide>('/student/training/dashboard-guide');
      setGuide(content);
      setGroup(content.groups[0] ?? '');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open the guide.');
    }
  }

  return <section className="card detail-card dashboard-guide">
    <button type="button" className="dashboard-guide-toggle" aria-expanded={open} aria-controls={panel} onClick={() => void toggle()}>
      <span className="dashboard-guide-icon"><Gauge size={25} aria-hidden="true" /></span>
      <span><strong><LocalText text={"Dashboard lights"} /></strong><small><LocalText text={"Learn what the symbols mean before your next drive."} /></small></span>
      <ChevronDown size={19} aria-hidden="true" />
    </button>
    <div id={panel} hidden={!open}>
      {error ? <p role="alert">{translateInterface(error)} <LocalText text={"Close and reopen the guide to try again."} /></p> : !guide ? <p role="status"><LocalText text={"Loading dashboard lights…"} /></p> : <>
        <p className="dashboard-guide-note"><LocalText text={"Symbols and colours can vary by vehicle. Check your vehicle handbook or ask your instructor if a light stays on."} /></p>
        <label className="dashboard-guide-search">
          <span><LocalText text={"Find a dashboard light"} /></span>
          <span><Search size={18} aria-hidden="true" /><input type="search" value={query} placeholder={translateInterface("Search all lights, e.g. oil pressure")} onChange={(event) => setQuery(event.target.value)} /></span>
        </label>
        {!search && <div className="dashboard-guide-groups" role="group" aria-label={translateInterface("Dashboard light categories")}>
          {guide.groups.map((item) => <button key={item} type="button" aria-pressed={group === item} onClick={() => setGroup(item)}>{item}</button>)}
        </div>}
        {matching?.length ? <div className="dashboard-guide-grid">
          {matching.map(({ image, title, meaning }) => <article className="dashboard-guide-signal" key={image}>
            <Image src={`/dashboard-lights/${image}.jpg`} width={66} height={66} alt="" unoptimized />
            <div><h3>{title}</h3><p>{meaning}</p></div>
          </article>)}
        </div> : <p role="status"><LocalText text={"No dashboard lights match that search."} /></p>}
      </>}
    </div>
  </section>;
}
