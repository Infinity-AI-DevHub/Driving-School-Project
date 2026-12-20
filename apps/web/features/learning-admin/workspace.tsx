'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, ClipboardList, FileCode2, Folders, Plus, Trash2, Upload } from 'lucide-react';
import { apiRequest, handleSessionExpiry } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { LocalText, useLocale } from '../localization/locale';
import type { Catalog, VehicleClass } from '../pricing/catalog';
import { RichLessonEditor } from './editor';
import './workspace.css';

type Kind = 'category'|'theory'|'practical'|'exam';
type Medium = 'en'|'si'|'ta';
type VideoFieldsValue = { videoId?:string|null; youtubeUrl?:string|null };
type Question = VideoFieldsValue & { question:string; options:string[]; correct:number; explanation:string; mediaId:string|null; sign?:string|null };
type LessonCard = { title:string; explanation:string; sign:string|null };
type DashboardSignal = { image:string; group:string; title:string; meaning:string };
type Dashboard = { groups:string[]; signals:DashboardSignal[] };
type Entry = VideoFieldsValue & { id:number; revision:number; kind:Kind; title:string; medium:Medium; published:boolean;
  legacyNumber?:number; cards?:LessonCard[]; layout?:'theory'|'instructions'|'signs'; dashboard?:Dashboard;
  body?:string; format?:'html'|'text'; mediaId?:string|null; category?:number|null; classes?:string[]; questions?:Question[] };
const endpoint = '/staff/learning-catalog';
const kinds = [
  { kind:'category', name:'Topic category', Icon:Folders },
  { kind:'theory', name:'Theory lesson', Icon:BookOpen },
  { kind:'practical', name:'Practical material', Icon:FileCode2 },
  { kind:'exam', name:'Mock exam', Icon:ClipboardList },
] as const;

const initial = (kind:Kind):Entry => ({ id:0,revision:0,kind,title:'',medium:'en',published:false });
const emptyQuestion = ():Question => ({ question:'',options:['','','',''],correct:0,explanation:'',mediaId:null });

function AttachmentField({ value,onChange,busy,videoOnly=false }: { value:string|null|undefined; onChange:(id:string|null)=>void; busy:(active:boolean)=>void; videoOnly?:boolean }) {
  const { t } = useLocale();
  const [uploading,setUploading] = useState(false);
  const [error,setError] = useState('');
  return <div className="author-attachment">
    <label className="office-field">
      <span><Upload size={17} aria-hidden="true" /> <LocalText text={videoOnly ? "Upload video" : "Image or short video"} /></span>
      <input type="file" accept={videoOnly ? "video/mp4,video/webm" : "image/png,image/jpeg,image/webp,video/mp4,video/webm"} disabled={uploading} onChange={async (event) => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file) return;
        if (file.size > 10*1024*1024) { setError('Choose a file of 10 MB or less.'); input.value=''; return; }
        setError(''); setUploading(true); busy(true);
        try {
          const form = new FormData();
          form.append('file',file);
          const response = await fetch(`${process.env.NEXT_PUBLIC_API_ORIGIN ?? ''}/api/v1${endpoint}/media`,{
            method:'POST',credentials:'include',body:form,
          });
          handleSessionExpiry(response);
          if (!response.ok) throw new Error('Attachment upload failed. Check the file type and try again.');
          const { id } = await response.json() as { id:string };
          onChange(id);
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Attachment upload failed.'); }
        finally { input.value=''; setUploading(false); busy(false); }
      }} />
      <small><LocalText text={videoOnly ? "MP4 or WebM. Up to 10 MB." : "PNG, JPEG, WebP, MP4 or WebM. Up to 10 MB."} /></small>
    </label>
    {uploading && <p role="status"><LocalText text="Uploading…" /></p>}
    {value && <button type="button" disabled={uploading} className="dmt-secondary" onClick={() => onChange(null)}><LocalText text="Remove attachment" /></button>}
    {error && <p role="alert" className="staff-error">{t(error)}</p>}
  </div>;
}

function VideoFields({ value,change,busy }: { value:VideoFieldsValue; change:(fields:VideoFieldsValue)=>void; busy:(active:boolean)=>void }) {
  return <fieldset className="author-video-fields">
    <legend><LocalText text="Learning video" /></legend>
    <AttachmentField videoOnly value={value.videoId} onChange={videoId => change({videoId})} busy={busy} />
    <label className="office-field"><span><LocalText text="YouTube video link" /></span>
      <input type="url" maxLength={500} placeholder="https://www.youtube.com/watch?v=…" value={value.youtubeUrl ?? ''}
        onChange={event => change({youtubeUrl:event.target.value || null})} />
      <small><LocalText text="Students can play the linked video inside the learning material. Use a YouTube video that allows embedding." /></small>
    </label>
  </fieldset>;
}

function LessonEditor({ entry,change,busy }: { entry:Entry; change:(fields:Partial<Entry>)=>void; busy:(active:boolean)=>void }) {
  const [source,setSource] = useState(false);
  const [error,setError] = useState('');
  const body = entry.body ?? '';
  const html = entry.format === 'text' ? body.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').split('\n').map((line) => `<p>${line}</p>`).join('') : body;
  return <>
    <div className="author-toolbar">
      <button type="button" aria-pressed={!source} onClick={() => setSource(false)}><LocalText text="Visual editor" /></button>
      <button type="button" aria-pressed={source} onClick={() => setSource(true)}><LocalText text="HTML source" /></button>
      <label className="dmt-secondary author-import"><LocalText text="Import HTML" /><input type="file" accept=".html,.htm,text/html"
        onChange={async (event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          if (!file) return;
          setError('');
          if (file.size > 200_000) { setError('The HTML file is too large.'); input.value=''; return; }
          try {
            const contents = await file.text();
            const document = new DOMParser().parseFromString(contents,'text/html');
            const imported = document.body.innerHTML;
            if (!imported.trim() || imported.length > 50_000) throw new Error('Import an HTML file with up to 50,000 characters of content.');
            change({ body:imported,format:'html' });
            setSource(true);
          } catch (failure) { setError(failure instanceof Error ? failure.message : 'HTML import failed.'); }
          finally { input.value=''; }
        }} /></label>
    </div>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {source ? <label className="office-field"><span><LocalText text="HTML source" /></span>
      <textarea rows={12} maxLength={50_000} value={html} onChange={(event) => change({ body:event.target.value,format:'html' })} />
    </label> : <RichLessonEditor content={html} onChange={(value) => change({ body:value,format:'html' })} />}
    <AttachmentField value={entry.mediaId} onChange={(mediaId) => change({mediaId})} busy={busy} />
  </>;
}

function ImportedLessonEditor({ entry,change,busy }: { entry:Entry; change:(fields:Partial<Entry>)=>void; busy:(active:boolean)=>void }) {
  const cards = entry.cards ?? [];
  function edit(index:number, fields:Partial<LessonCard>) {
    change({ cards:cards.map((card,position) => position===index ? { ...card,...fields } : card) });
  }
  return <section className="author-exam">
    <div className="section-heading"><h3><LocalText text="Lesson cards" /></h3>
      <button type="button" className="dmt-secondary" onClick={() => change({cards:[...cards,{title:'',explanation:'',sign:null}]})}>
        <LocalText text="Add card" />
      </button>
    </div>
    {cards.map((card,index) => <details className="card office-section" key={index}>
      <summary>{card.title || index+1}</summary>
      <label className="office-field"><span><LocalText text="Title" /></span>
        <input value={card.title} maxLength={180} onChange={(event) => edit(index,{ title:event.target.value })} />
      </label>
      <label className="office-field"><span><LocalText text="Explanation" /></span>
        <textarea value={card.explanation} rows={3} maxLength={6000} onChange={(event) => edit(index,{ explanation:event.target.value })} />
      </label>
      <label className="office-field"><span><LocalText text="Road sign image filename" /></span>
        <input value={card.sign ?? ''} onChange={(event) => edit(index,{ sign:event.target.value || null })} />
      </label>
      <button type="button" className="dmt-secondary" onClick={() => change({cards:cards.filter((_,position) => position!==index)})}>
        <LocalText text="Remove card" />
      </button>
    </details>)}
    <AttachmentField value={entry.mediaId} onChange={(mediaId) => change({mediaId})} busy={busy} />
  </section>;
}

function DashboardEditor({ dashboard,change }: { dashboard:Dashboard; change:(value:Dashboard)=>void }) {
  function edit(index:number, fields:Partial<DashboardSignal>) {
    change({ ...dashboard,signals:dashboard.signals.map((signal,position) => position===index ? { ...signal,...fields } : signal) });
  }
  return <section className="author-exam">
    <label className="office-field"><span><LocalText text="Dashboard categories (one per line)" /></span>
      <textarea rows={6} value={dashboard.groups.join('\n')} onChange={(event) => change({ ...dashboard,groups:event.target.value.split('\n') })} />
    </label>
    <div className="section-heading"><h3><LocalText text="Dashboard lights" /></h3>
      <button type="button" className="dmt-secondary" onClick={() => change({ ...dashboard,signals:[...dashboard.signals,{
        image:'',group:dashboard.groups[0] ?? '',title:'',meaning:'',
      }] })}><LocalText text="Add dashboard light" /></button>
    </div>
    {dashboard.signals.map((signal,index) => <details className="card office-section" key={index}>
      <summary>{signal.title || index+1}</summary>
      <label className="office-field"><span><LocalText text="Title" /></span>
        <input value={signal.title} maxLength={180} onChange={(event) => edit(index,{title:event.target.value})} />
      </label>
      <label className="office-field"><span><LocalText text="Topic category" /></span>
        <select value={signal.group} onChange={(event) => edit(index,{ group:event.target.value })}>
          <option value="">—</option>
          {[...new Set(dashboard.groups.filter(Boolean))].map((group) => <option key={group}>{group}</option>)}
        </select>
      </label>
      <label className="office-field"><span><LocalText text="Dashboard image filename without extension" /></span>
        <input value={signal.image} onChange={(event) => edit(index,{image:event.target.value})} />
      </label>
      <label className="office-field"><span><LocalText text="Explanation" /></span>
        <textarea rows={3} maxLength={6000} value={signal.meaning} onChange={(event) => edit(index,{meaning:event.target.value})} />
      </label>
      <button type="button" className="dmt-secondary" onClick={() => change({ ...dashboard,signals:dashboard.signals.filter((_,position) => position!==index) })}>
        <LocalText text="Remove dashboard light" />
      </button>
    </details>)}
  </section>;
}

function ExamEditor({ entry,entries,change,busy }: { entry:Entry; entries:Entry[]; change:(fields:Partial<Entry>)=>void; busy:(active:boolean)=>void }) {
  const { t } = useLocale();
  const questions = entry.questions ?? [];
  const [selected,setSelected] = useState(0);
  const [reuse,setReuse] = useState('');
  const [reuseQuestion,setReuseQuestion] = useState('');
  const [uploadCount,setUploadCount] = useState(0);
  const uploading = uploadCount > 0;
  const setUploading = (active:boolean) => setUploadCount(count => Math.max(0,count+(active?1:-1)));
  const question = questions[selected];
  const content = entries.find((item) => String(item.id)===reuse)?.questions ?? [];
  function edit(fields:Partial<Question>) {
    change({questions:questions.map((item,index) => index===selected ? { ...item,...fields } : item)});
  }
  function move(offset:number) {
    const next = selected+offset;
    const list = [...questions];
    [list[selected],list[next]] = [list[next],list[selected]];
    change({questions:list}); setSelected(next);
  }
  return <section className="author-exam">
    <div className="section-heading"><h3><LocalText text="Questions" /> · {questions.length}/40</h3>
      <button type="button" className="dmt-secondary" disabled={uploading || questions.length>=40} onClick={() => {
        change({questions:[...questions,emptyQuestion()]});setSelected(questions.length);
      }}><Plus size={16} /> <LocalText text="Add question" /></button>
    </div>
    <div className="author-toolbar">
      <select aria-label={t('Reuse questions from another exam')} value={reuse} onChange={(event) => { setReuse(event.target.value);setReuseQuestion(''); }}>
        <option value="">{t('Reuse questions from another exam')}</option>
        {entries.filter((item) => item.kind==='exam' && item.id!==entry.id && item.medium===entry.medium && item.questions?.length)
          .map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      {content.length>0 && <select aria-label={t('Question to copy')} value={reuseQuestion}
        onChange={(event) => setReuseQuestion(event.target.value)}>
        <option value="">{t('All questions')}</option>
        {content.map((item,index) => <option key={index} value={index}>{index+1}. {item.question.slice(0,75)}</option>)}
      </select>}
      <button type="button" disabled={uploading || !content.length || questions.length+(reuseQuestion ? 1 : content.length)>40} onClick={() => {
        const selectedQuestions = reuseQuestion ? [content[Number(reuseQuestion)]] : content;
        change({questions:[...questions,...selectedQuestions]});setSelected(questions.length);
      }}><LocalText text="Copy questions" /></button>
    </div>
    {questions.length>0 && <div className="author-question-tabs" role="group" aria-label={t('Select question')}>
      {questions.map((_,index) => <button type="button" key={index} disabled={uploading} aria-pressed={selected===index}
        onClick={() => setSelected(index)}>{index+1}</button>)}
    </div>}
    {question && <fieldset className="card office-section author-question" key={selected} disabled={uploading}>
      <label className="office-field"><span><LocalText text="Question" /></span>
        <textarea rows={3} maxLength={500} value={question.question} onChange={(event) => edit({ question:event.target.value })} />
      </label>
      <fieldset>
        <legend><LocalText text="Answer options and correct choice" /></legend>
        {question.options.map((answer,index) => <div className="author-answer" key={index}>
          <label><input type="radio" name="correct" checked={question.correct===index} onChange={() => edit({ correct:index })} /> {'ABCD'[index]}</label>
          <input maxLength={250} aria-label={`${t('Answer option')} ${'ABCD'[index]}`} value={answer}
            onChange={(event) => edit({ options:question.options.map((value,position) => index===position ? event.target.value : value) })} />
        </div>)}
      </fieldset>
      <label className="office-field"><span><LocalText text="Answer explanation" /></span>
        <textarea rows={2} maxLength={500} value={question.explanation} onChange={(event) => edit({ explanation:event.target.value })} />
      </label>
      {question.sign !== undefined && <label className="office-field"><span><LocalText text="Road sign image filename" /></span>
        <input value={question.sign ?? ''} onChange={(event) => edit({sign:event.target.value || null})} />
      </label>}
      <AttachmentField value={question.mediaId} onChange={(mediaId) => edit({mediaId})}
        busy={(active) => { setUploading(active);busy(active); }} />
      <VideoFields value={question} change={edit} busy={(active) => { setUploading(active);busy(active); }} />
      <div className="author-toolbar">
        <button type="button" disabled={uploading || selected===0} onClick={() => move(-1)}><LocalText text="Move earlier" /></button>
        <button type="button" disabled={uploading || selected===questions.length-1} onClick={() => move(1)}><LocalText text="Move later" /></button>
        <button type="button" disabled={uploading} onClick={() => {
          change({questions:questions.filter((_,index) => index!==selected)});setSelected(Math.max(0,selected-1));
        }}><LocalText text="Remove question" /></button>
      </div>
    </fieldset>}
  </section>;
}

export function LearningAdmin() {
  const { t } = useLocale();
  const [account,setAccount] = useState<WorkspaceAccount>();
  const [entries,setEntries] = useState<Entry[]>([]);
  const [classes,setClasses] = useState<VehicleClass[]>([]);
  const [entry,setEntry] = useState<Entry>();
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [search,setSearch] = useState('');
  const [filter,setFilter] = useState<Kind|'all'>('all');
  const [busy,setBusy] = useState(false);
  const [uploadCount,setUploadCount] = useState(0);
  const uploading = uploadCount > 0;
  const setUploading = (active:boolean) => setUploadCount(count => Math.max(0,count+(active?1:-1)));

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const actor = await apiRequest<WorkspaceAccount>('/staff/me',undefined,controller.signal);
      if (controller.signal.aborted) return;
      setAccount(actor);
      if (actor.role !== 'owner') return;
      const [items,catalog] = await Promise.all([
        apiRequest<Entry[]>(endpoint,undefined,controller.signal),
        apiRequest<Catalog>('/pricing',undefined,controller.signal),
      ]);
      if (!controller.signal.aborted) { setEntries(items);setClasses(catalog.vehicleClasses); }
    })().catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);
  const change = (fields:Partial<Entry>) => setEntry((current) => current && { ...current,...fields });

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry || busy || uploading) return;
    const { id,revision,kind,title,medium,published } = entry;
    const base = { kind,title,medium,published };
    const lesson = { body:entry.body ?? '',format:entry.format ?? 'html',mediaId:entry.mediaId ?? null,videoId:entry.videoId ?? null,youtubeUrl:entry.youtubeUrl?.trim() || null };
    const payload = kind==='exam' ? { ...base,questions:entry.questions ?? [] } :
      kind==='theory' ? { ...base,...lesson,category:entry.category ?? null,cards:entry.cards,layout:entry.layout } :
      kind==='practical' ? { ...base,...lesson,classes:entry.classes ?? [],dashboard:entry.dashboard } : base;
    setBusy(true);setError('');setNotice('');
    try {
      const saved = await apiRequest<Entry>(id ? `${endpoint}/${id}/update` : endpoint,
        { body:id ? { entry:payload,revision } : payload });
      setEntries((items) => [...items.filter((item) => item.id!==saved.id),saved].sort((a,b) => a.id-b.id));
      setEntry(undefined);
      setNotice('Learning entry saved.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save this entry.'); }
    finally { setBusy(false); }
  }

  async function remove(item:Entry) {
    if (busy || !window.confirm(t('Delete this learning entry?'))) return;
    setBusy(true);setError('');setNotice('');
    try {
      await apiRequest(`${endpoint}/${item.id}/delete`,{body:{ revision:item.revision }});
      setEntries((items) => items.filter(({id}) => id!==item.id));
      setNotice('Learning entry deleted.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not delete this entry.'); }
    finally { setBusy(false); }
  }

  return <OperationsShell account={account} title="Learning materials" description="Manage theory lessons, practical materials and mock exams.">
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
    {notice && <p role="status" className="office-notice">{t(notice)}</p>}
    {!account && !error && <p role="status"><LocalText text="Loading learning materials…" /></p>}
    {account?.role !== 'owner' ? account && <p><LocalText text="Only the owner can manage learning materials." /></p> :
      entry ? <form className="card office-section author-form" key={`${entry.kind}-${entry.id}`} onSubmit={(event) => void save(event)}>
        <div className="section-heading"><h2><LocalText text={kinds.find(({kind}) => kind===entry.kind)!.name} /></h2>
          <button type="button" className="dmt-secondary" disabled={busy || uploading} onClick={() => { setError('');setEntry(undefined); }}><LocalText text="Back to materials" /></button>
        </div>
        <div className="author-fields">
          <label className="office-field"><span><LocalText text="Title" /></span>
            <input value={entry.title} maxLength={180} required onChange={(event) => change({title:event.target.value})} />
          </label>
          <label className="office-field"><span><LocalText text="Language" /></span>
            <select value={entry.medium} disabled={entry.legacyNumber !== undefined || !!entry.dashboard} onChange={(event) => change({medium:event.target.value as Medium,category:null})}>
              <option value="en">{t('English')}</option><option value="si">{t('Sinhala')}</option><option value="ta">{t('Tamil')}</option>
            </select>
          </label>
        </div>
        {entry.kind==='theory' && <label className="office-field"><span><LocalText text="Topic category" /></span>
          <select value={entry.category ?? ''} onChange={(event) => change({ category:Number(event.target.value)||null })}>
            <option value="">{t(entry.layout === 'signs' ? 'Road signs' : entry.layout === 'instructions' ? 'Driving instructions' : 'Theory learning')}</option>
            {entries.filter((item) => item.kind==='category' && item.medium===entry.medium).map((item) =>
              <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>}
        {entry.kind==='practical' && <fieldset className="author-classes">
          <legend><LocalText text="Vehicle classes" /></legend>
          {classes.map(({code,label,active}) => (active || entry.classes?.includes(code)) && <label key={code}>
            <input type="checkbox" checked={entry.classes?.includes(code) ?? false} onChange={(event) => change({
              classes:event.target.checked ? [...(entry.classes ?? []),code] : (entry.classes ?? []).filter((value) => value!==code),
            })} /> {label}
          </label>)}
        </fieldset>}
        {entry.cards ? <ImportedLessonEditor entry={entry} change={change} busy={setUploading} /> :
          entry.dashboard ? <><DashboardEditor dashboard={entry.dashboard} change={(dashboard) => change({dashboard})} /><AttachmentField value={entry.mediaId} onChange={mediaId => change({mediaId})} busy={setUploading} /></> :
          (entry.kind==='theory' || entry.kind==='practical') && <LessonEditor entry={entry} change={change} busy={setUploading} />}
        {(entry.kind==='theory' || entry.kind==='practical') && <VideoFields value={entry} change={change} busy={setUploading} />}
        {entry.kind==='exam' && <ExamEditor entry={entry} entries={entries} change={change} busy={setUploading} />}
        <label className="author-publish"><input type="checkbox" checked={entry.published} onChange={(event) => change({published:event.target.checked})} />
          <LocalText text="Publish for students" />
        </label>
        <button className="button-primary" type="submit" disabled={busy || uploading}><LocalText text="Save learning entry" /></button>
      </form> : <>
        <section className="card office-section">
          <h2><LocalText text="Add learning content" /></h2>
          <div className="author-chooser">{kinds.map(({kind,name,Icon}) => <button type="button" key={kind} className="dmt-secondary"
            onClick={() => { setEntry(initial(kind));setError('');setNotice(''); }}><Icon size={22} aria-hidden="true" /><LocalText text={name} /></button>)}</div>
        </section>
        <section className="card office-section">
          <h2><LocalText text="Published materials and drafts" /></h2>
          <div className="author-fields">
            <label className="office-field"><span><LocalText text="Find content" /></span>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <label className="office-field"><span><LocalText text="Content type" /></span>
              <select value={filter} onChange={(event) => setFilter(event.target.value as Kind|'all')}>
                <option value="all">{t('All content')}</option>
                {kinds.map(({kind,name}) => <option key={kind} value={kind}>{t(name)}</option>)}
              </select>
            </label>
          </div>
          <ul className="staff-list">
            {entries.filter((item) => (filter==='all' || filter===item.kind) && item.title.toLowerCase().includes(search.trim().toLowerCase())).map((item) =>
              <li key={item.id}><div><strong>{item.title}</strong><small>{t(item.published ? 'Published' : 'Draft')} · {item.medium.toUpperCase()}{item.legacyNumber !== undefined && ` · #${item.legacyNumber}`}</small></div>
                <div className="author-toolbar">
                  <button type="button" disabled={busy} onClick={() => { setEntry(item);setError('');setNotice(''); }}><LocalText text="Edit" /></button>
                  <button type="button" disabled={busy} onClick={() => void remove(item)}><Trash2 size={16} aria-hidden="true" /> <LocalText text="Delete" /></button>
                </div></li>)}
          </ul>
        </section>
      </>}
  </OperationsShell>;
}
