'use client';

import { LocalText, useLocale } from '../localization/locale';

import { BookOpen, Check, Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import './training.css';

type Curriculum = { code: string; label: string; active: number; revision: number; topics: string[] };
type Catalogue = { classes: Curriculum[]; templates: string[] };
const endpoint = '/staff/training/curriculum';

export function CurriculumWorkspace() {
  const { t: translateInterface } = useLocale();
  const [account, setAccount] = useState<WorkspaceAccount>();
  const [catalogue, setCatalogue] = useState<Catalogue>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [code, setCode] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const actor = await apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal);
        setAccount(actor);
        if (actor.role === 'owner') setCatalogue(await apiRequest<Catalogue>(endpoint, undefined, controller.signal));
      } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load curricula.'); }
    }
    void load();
    return () => controller.abort();
  }, []);

  const selected = catalogue?.classes.find((item) => item.code === code) ?? catalogue?.classes[0];
  return <OperationsShell account={account} loading={!account && !error} title={translateInterface("Practical curriculum")} description="Choose the lesson topics instructors can record for each vehicle class."
    tools={<Link href="/staff/training" className="dmt-secondary"><LocalText text={"Back to practical training"} /></Link>}>
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    {notice && <p role="status" className="office-notice">{translateInterface(notice)}</p>}
    {account && account.role !== 'owner' ? <p role="alert"><LocalText text={"Only owners can manage the practical curriculum."} /></p> : selected && catalogue ?
      <div className="curriculum-workspace">
        <section className="card office-section curriculum-classes">
          <h2><LocalText text={"Vehicle classes"} /></h2>
          {catalogue.classes.map((item) => <button key={item.code} type="button" className="dmt-secondary" aria-pressed={selected.code === item.code} onClick={() => { setCode(item.code); setNotice(''); }}>
            <strong>{item.code} · {item.label}</strong><small>{item.topics.length} <LocalText text={"topics"} />{!item.active && ' · Inactive'}</small>
          </button>)}
        </section>
        <CurriculumEditor key={`${selected.code}:${selected.revision}`} item={selected} templates={catalogue.templates}
          onSaved={(topics) => {
            setCatalogue((current) => current && { ...current, classes: current.classes.map((item) =>
              item.code === selected.code ? { ...item, topics, revision: selected.revision + 1 } : item) });
            setNotice(`Curriculum saved for class ${selected.code}.`);
          }}
          onReload={async () => setCatalogue(await apiRequest<Catalogue>(endpoint))} />
      </div> : !error && <p role="status">{catalogue ? 'Add a vehicle class in Pricing to start.' : 'Loading vehicle classes…'}</p>}
  </OperationsShell>;
}

function CurriculumEditor({ item, templates, onSaved, onReload }: {
  item: Curriculum; templates: string[]; onSaved: (topics: string[]) => void; onReload: () => Promise<void>;
}) {
  const { t: translateInterface } = useLocale();
  const [draft, setDraft] = useState(item.topics.join('\n'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const topics = draft.split('\n').map((line) => line.trim()).filter(Boolean);
  const included = new Set(topics.map((topic) => topic.toLowerCase()));
  const available = templates.filter((topic) => !included.has(topic.toLowerCase()));
  const changed = JSON.stringify(topics) !== JSON.stringify(item.topics);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The curriculum could not be saved.'); }
    finally { setBusy(false); }
  }
  return <form className="card office-section curriculum-editor" onSubmit={(event) => {
    event.preventDefault();
    void run(async () => {
      if (!topics.length || topics.length > 40 || topics.some((topic) => topic.length > 180) || included.size !== topics.length) {
        throw new Error('Enter 1–40 unique topics, with up to 180 characters per topic.');
      }
      await apiRequest(`${endpoint}/${encodeURIComponent(item.code)}`, { body: { revision: item.revision, topics } });
      onSaved(topics);
    });
  }}>
    <h2><BookOpen size={19} aria-hidden="true" />{item.code} · {item.label}</h2>
    <label className="office-field"><span><LocalText text={"Lesson topics in order"} /></span>
      <textarea value={draft} rows={12} maxLength={7240} disabled={busy} onChange={(event) => setDraft(event.target.value)} /></label>
    <p><LocalText text={"Use one line per topic. Add, edit, remove, or reorder lines to match this class."} /></p>
    {!!available.length && <details><summary><LocalText text={"Add a topic from the supplied list"} /></summary>
      <div className="curriculum-templates">{available.map((topic) => <button key={topic} type="button" className="dmt-secondary" disabled={busy || topics.length >= 40}
        onClick={() => setDraft([...topics, topic].join('\n'))}><Plus size={15} aria-hidden="true" /><LocalText text={topic} /></button>)}</div>
    </details>}
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    <div className="curriculum-templates">
      <button className="button-primary" disabled={busy || !changed}><Check size={17} aria-hidden="true" /> <LocalText text={"Save curriculum"} /></button>
      {error && <button type="button" className="dmt-secondary" disabled={busy} onClick={() => void run(onReload)}><LocalText text={"Reload saved curriculum"} /></button>}
    </div>
  </form>;
}
