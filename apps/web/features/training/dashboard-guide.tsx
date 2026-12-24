'use client';

import { LocalText, useLocale } from '../localization/locale';

import { ChevronDown, Gauge, Search } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { LearningAttachment, LearningVideo } from '../student/learning/learning-material';
import './dashboard-guide.css';

type Signal = { image: string; group: string; title: string; meaning: string };
export type Guide = { title:string; groups: string[]; signals: Signal[]; mediaId?:string|null; videoId?:string|null; youtubeUrl?:string|null };

export function DashboardGuide({previewGuide}:{previewGuide?:Guide} = {}) {
  const { t: translateInterface } = useLocale();
  const panel = useId();
  const [open, setOpen] = useState(!!previewGuide);
  const [guide, setGuide] = useState<Guide|null|undefined>(previewGuide);
  const [group, setGroup] = useState(previewGuide?.groups[0] ?? '');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const search = query.trim().toLowerCase();
  const matching = guide?.signals.filter((signal) => search ?
    `${signal.title} ${signal.meaning}`.toLowerCase().includes(search) : signal.group === group);

  useEffect(() => {
    if (previewGuide) return;
    const controller = new AbortController();
    const refresh=()=>{if(!document.hidden)void apiRequest<{guide:Guide|null}>('/student/training/dashboard-guide',undefined,controller.signal)
      .then(({guide})=>{
        if(controller.signal.aborted)return;
        setGuide(guide);
        setGroup(current=>guide?.groups.includes(current)?current:guide?.groups[0]??'');
        setError('');
      }).catch((failure:Error)=>{if(!controller.signal.aborted){setGuide(undefined);setError(failure.message);}});};
    refresh();
    const timer=window.setInterval(refresh,15000);
    window.addEventListener('focus',refresh);
    return ()=>{controller.abort();window.clearInterval(timer);window.removeEventListener('focus',refresh);};
  }, [previewGuide]);
  if (guide === null || (!guide && !error)) return null;

  return <section className="card detail-card dashboard-guide">
    <button type="button" className="dashboard-guide-toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
      <span className="dashboard-guide-icon"><Gauge size={25} aria-hidden="true" /></span>
      <span><strong><LocalText text={guide?.title ?? "Dashboard lights"} /></strong><small><LocalText text={"Learn what the symbols mean before your next drive."} /></small></span>
      <ChevronDown size={19} aria-hidden="true" />
    </button>
    <div id={panel} hidden={!open}>
      {error ? <p role="alert">{translateInterface(error)}</p> : !guide ? <p role="status"><LocalText text={"Loading dashboard lights…"} /></p> : <>
        <p className="dashboard-guide-note"><LocalText text={"Symbols and colours can vary by vehicle. Check your vehicle handbook or ask your instructor if a light stays on."} /></p>
        {open && guide.mediaId && <LearningAttachment id={guide.mediaId} preview={!!previewGuide} />}
        {open && <LearningVideo videoId={guide.videoId} youtubeUrl={guide.youtubeUrl} preview={!!previewGuide} />}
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
