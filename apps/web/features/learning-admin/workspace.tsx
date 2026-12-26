'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, ClipboardList, FileCode2, Folders, Languages, Eye, Plus, Trash2, Upload } from 'lucide-react';
import { apiRequest, handleSessionExpiry } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { LocalText, useLocale } from '../localization/locale';
import type { Catalog, VehicleClass } from '../pricing/catalog';
import { RichLessonEditor } from './editor';
import { groupTopics, topicMedia, type Medium, type TopicLink } from './topic-groups';
import { LearningPreview } from './preview';
import './workspace.css';

type Kind = 'category'|'theory'|'practical'|'exam';
type VideoFieldsValue = { videoId?:string|null; youtubeUrl?:string|null };
type Question = VideoFieldsValue & { question:string; options:string[]; correct:number; explanation:string; mediaId:string|null; sign?:string|null };
type LessonCard = { title:string; explanation:string; sign:string|null };
type DashboardSignal = { image:string; group:string; title:string; meaning:string };
type Dashboard = { groups:string[]; signals:DashboardSignal[] };
export type Entry = VideoFieldsValue & { id:number; revision:number; kind:Kind; title:string; medium:Medium; published:boolean;
  legacyNumber?:number; cards?:LessonCard[]; layout?:'theory'|'instructions'|'signs'; dashboard?:Dashboard;
  body?:string; format?:'html'|'text'; mediaId?:string|null; category?:number|null; classes?:string[]; lessonTopic?:string|null; questions?:Question[] };
const endpoint = '/staff/learning-catalog';
const translationEndpoint = '/staff/learning-translations';
type TranslationStatus = {
  enabled:boolean;
  jobs:{ sourceId:number; revision:number; status:'queued'|'running'|'completed'|'failed'; error:string|null }[];
  links:TopicLink[];
};
const languageNames:Record<Medium,string> = { en:'English',si:'Sinhala',ta:'Tamil' };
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
  const { language,t } = useLocale();
  const [account,setAccount] = useState<WorkspaceAccount>();
  const [entries,setEntries] = useState<Entry[]>([]);
  const [loaded,setLoaded] = useState(false);
  const [lessonTopics,setLessonTopics]=useState<{code:string;topics:string[]}[]>([]);
  const [classes,setClasses] = useState<VehicleClass[]>([]);
  const [entry,setEntry] = useState<Entry>();
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [search,setSearch] = useState('');
  const [filter,setFilter] = useState('all');
  const [preview,setPreview] = useState<Entry>();
  const [previewBusy,setPreviewBusy] = useState(false);
  const [busy,setBusy] = useState(false);
  const [translation,setTranslation] = useState<TranslationStatus>();
  const [autoTranslate,setAutoTranslate] = useState(true);
  const [translationError,setTranslationError] = useState('');
  const linkSignature = useRef<string | undefined>(undefined);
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
      const [items,catalog,curriculum] = await Promise.all([
        apiRequest<Entry[]>(endpoint,undefined,controller.signal),
        apiRequest<Catalog>('/pricing',undefined,controller.signal),
        apiRequest<{assignments:{code:string;groups:{groupId:string;childIds:string[]}[]}[];groups:{id:string;title:string;children:{id:string;title:string}[]}[]}>('/staff/training/curriculum',undefined,controller.signal),
      ]);
      if (!controller.signal.aborted) { setEntries(items);setClasses(catalog.vehicleClasses);setLoaded(true);
        setLessonTopics(curriculum.assignments.map(assignment=>({code:assignment.code,topics:assignment.groups.flatMap(choice=>{
          const group=curriculum.groups.find(item=>item.id===choice.groupId);
          if(!group)return [];
          return choice.childIds.length?group.children.filter(item=>choice.childIds.includes(item.id)).map(item=>`${group.title} (${item.title})`):[group.title];
        })}))); }
    })().catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (account?.role !== 'owner') return;
    const controller = new AbortController();
    let checking = false;
    async function refresh() {
      if (checking) return;
      checking = true;
      try {
        const status = await apiRequest<TranslationStatus>(translationEndpoint,undefined,controller.signal);
        if (controller.signal.aborted) return;
        const signature = JSON.stringify(status.links);
        if (linkSignature.current !== undefined && signature !== linkSignature.current) {
          const items = await apiRequest<Entry[]>(endpoint,undefined,controller.signal);
          if (!controller.signal.aborted) setEntries(items);
        }
        linkSignature.current = signature;
        setTranslation(status);
        setTranslationError('');
      } catch (failure) {
        if (!controller.signal.aborted) setTranslationError(failure instanceof Error ? failure.message : 'Translation is unavailable.');
      } finally { checking=false; }
    }
    void refresh();
    const timer=setInterval(() => void refresh(),5000);
    return () => { controller.abort();clearInterval(timer); };
  }, [account?.role]);

  async function queueTranslation(item:Entry) {
    await apiRequest(translationEndpoint,{body:{id:item.id,revision:item.revision}});
    setTranslation(current => current && ({ ...current,jobs:[...current.jobs.filter(job => job.sourceId!==item.id),{
      sourceId:item.id,revision:item.revision,status:'queued',error:null,
    }] }));
  }

  async function translate(item:Entry) {
    setBusy(true);setError('');setNotice('');
    try {
      await queueTranslation(item);
      setNotice('Translations queued. You can keep working while the server generates drafts.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Translation is unavailable.'); }
    finally { setBusy(false); }
  }

  const change = (fields:Partial<Entry>) => setEntry((current) => current && { ...current,...fields });

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry || busy || uploading) return;
    const { id,revision,kind,title,medium,published } = entry;
    const base = { kind,title,medium,published };
    const lesson = { classes:entry.classes ?? [],body:entry.body ?? '',format:entry.format ?? 'html',mediaId:entry.mediaId ?? null,videoId:entry.videoId ?? null,youtubeUrl:entry.youtubeUrl?.trim() || null };
    const payload = kind==='exam' ? { ...base,questions:entry.questions ?? [] } :
      kind==='theory' ? { ...base,...lesson,category:entry.category ?? null,cards:entry.cards,layout:entry.layout } :
      kind==='practical' ? { ...base,...lesson,lessonTopic:entry.lessonTopic ?? null,dashboard:entry.dashboard } : base;
    setBusy(true);setError('');setNotice('');
    try {
      const generate = !id && autoTranslate && !!translation?.enabled;
      const saved = await apiRequest<Entry>(id ? `${endpoint}/${id}/update` : generate ? `${translationEndpoint}/create` : endpoint,
        { body:id ? { entry:payload,revision } : payload });
      setEntries((items) => [...items.filter((item) => item.id!==saved.id),saved].sort((a,b) => a.id-b.id));
      setEntry(undefined);setPreview(undefined);
      setNotice('Learning entry saved.');
      if (generate) {
        setTranslation(current => current && ({ ...current,jobs:[...current.jobs,{
          sourceId:saved.id,revision:saved.revision,status:'queued',error:null,
        }] }));
        setNotice('Translations queued. You can keep working while the server generates drafts.');
      }
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save this entry.'); }
    finally { setBusy(false); }
  }

  async function remove(item:Entry) {
    if (busy || !window.confirm(t('Delete this learning entry?'))) return;
    setBusy(true);setError('');setNotice('');
    try {
      await apiRequest(`${endpoint}/${item.id}/delete`,{body:{ revision:item.revision }});
      const [items,status]=await Promise.all([apiRequest<Entry[]>(endpoint),apiRequest<TranslationStatus>(translationEndpoint)]);
      setEntries(items);setTranslation(status);linkSignature.current=JSON.stringify(status.links);
      setNotice('Learning entry deleted.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not delete this entry.'); }
    finally { setBusy(false); }
  }

  async function linkVersion(source:Entry,target:Entry) {
    setBusy(true);setError('');setNotice('');
    try {
      const linked=await apiRequest<TopicLink>(`${translationEndpoint}/link`,{body:{source:{id:source.id,revision:source.revision},target:{id:target.id,revision:target.revision}}});
      setTranslation(current=>current && ({...current,links:[...current.links,linked]}));
      setNotice('Language version linked.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not link language version.'); }
    finally { setBusy(false); }
  }

  const groups=groupTopics(entries,translation?.links ?? []);
  const standalone=groups.filter(group=>group.versions.length===1).map(group=>group.root);
  const categoryGroups=groups.filter(group=>group.root.kind==='category');
  const query=search.trim().toLocaleLowerCase();
  function sectionKey(item:Entry) {
    if (item.kind==='theory') {
      const category=categoryGroups.find(group=>group.versions.some(version=>version.id===item.category));
      return category ? `custom-${category.root.id}` : item.layout ?? 'theory';
    }
    return item.kind;
  }
  const sections=[
    {id:'theory',label:'Lessons'}, {id:'instructions',label:'Driving tips'}, {id:'signs',label:'Road signs'}, {id:'exam',label:'Mock exams'},
    {id:'practical',label:'Practical learning materials'}, {id:'category',label:'Topic categories'},
    ...categoryGroups.map(({root,versions})=>({id:`custom-${root.id}`,label:(versions.find(version=>version.medium===language) ?? root).title})),
  ];
  const visible=groups.filter(group=>(filter==='all' || sectionKey(group.root)===filter) && group.versions.some(version=>version.title.toLocaleLowerCase().includes(query)));

  async function openPreview(item:Entry) {
    setPreviewBusy(true);setError('');
    try {
      const urls=[item.youtubeUrl ?? '',...(item.questions ?? []).map(question=>question.youtubeUrl ?? '')];
      const result=await apiRequest<{html?:string;youtubeUrls:(string|null)[]}>(`${endpoint}/preview`,{body:{html:item.format==='html' ? item.body ?? '' : undefined,youtubeUrls:urls}});
      setPreview({...item,body:item.format==='html' ? result.html : item.body,youtubeUrl:result.youtubeUrls[0],questions:item.questions?.map((question,index)=>({...question,youtubeUrl:result.youtubeUrls[index+1]}))});
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not load preview.'); }
    finally { setPreviewBusy(false); }
  }
  function startEntry(kind:Kind) {
    let next=initial(kind);
    if (kind==='theory') {
      const selected=categoryGroups.find(group=>filter===`custom-${group.root.id}`);
      const category=selected && (selected.versions.find(version=>version.medium==='en') ?? selected.root);
      if (category) next={...next,medium:category.medium,category:category.id};
      else if (filter==='instructions' || filter==='signs') next={...next,layout:filter};
    }
    setEntry(next);setPreview(undefined);setAutoTranslate(true);setError('');setNotice('');
  }

  useEffect(()=>{ if (preview) document.querySelector('.author-preview')?.scrollIntoView({block:'start',behavior:'smooth'}); },[preview]);
  function edit(item:Entry) { setEntry(item);setPreview(undefined);setError('');setNotice(''); }

  return <OperationsShell account={account} loading={!account && !error} title="Learning materials" description="Manage theory lessons, practical materials and mock exams.">
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
    {notice && <p role="status" className="office-notice">{t(notice)}</p>}
    {preview && <LearningPreview entry={preview} category={preview.category ? 'custom' : preview.layout ?? 'theory'} close={()=>setPreview(undefined)} /> }
    {!account && !error && <p role="status"><LocalText text="Loading learning materials…" /></p>}
    {account?.role !== 'owner' ? account && <p><LocalText text="Only the owner can manage learning materials." /></p> :
      entry ? <form className="card office-section author-form" key={`${entry.kind}-${entry.id}`} onSubmit={(event) => void save(event)}>
        <div className="section-heading"><h2><LocalText text={kinds.find(({kind}) => kind===entry.kind)!.name} /></h2>
          <div className="author-toolbar"><button type="button" disabled={busy || uploading || previewBusy} onClick={()=>void openPreview(entry)}><Eye size={17} aria-hidden="true" /> <LocalText text="Preview as student" /></button>
          <button type="button" className="dmt-secondary" disabled={busy || uploading} onClick={() => { setError('');setEntry(undefined);setPreview(undefined); }}><LocalText text="Back to materials" /></button></div>
        </div>
        <div className="author-fields">
          <label className="office-field"><span><LocalText text="Title" /></span>
            <input value={entry.title} maxLength={180} required onChange={(event) => change({title:event.target.value})} />
          </label>
          <label className="office-field"><span><LocalText text="Language" /></span>
            <select value={entry.medium} disabled={entry.legacyNumber !== undefined || !!entry.dashboard || !!translation?.links.some(link => link.sourceId===entry.id || link.targetId===entry.id)} onChange={(event) => change({medium:event.target.value as Medium,category:null})}>
              <option value="en">{t('English')}</option><option value="si">{t('Sinhala')}</option><option value="ta">{t('Tamil')}</option>
            </select>
          </label>
        </div>
        {entry.kind==='theory' && <label className="office-field"><span><LocalText text="Student category" /></span>
          <select aria-label={t('Student category')} value={entry.category ? `custom-${entry.category}` : entry.layout ?? 'theory'} onChange={event=>{
            const value=event.target.value;
            if (value.startsWith('custom-')) change({category:Number(value.slice(7)),layout:'theory'});
            else change({category:null,layout:value as 'theory'|'instructions'|'signs'});
          }}>
            <option value="theory">{t('Lessons')}</option><option value="instructions">{t('Driving tips')}</option><option value="signs">{t('Road signs')}</option>
            {entries.filter(item=>item.kind==='category' && item.medium===entry.medium).map(item=><option key={item.id} value={`custom-${item.id}`}>{item.title}</option>)}
          </select>
        </label>}
        {(entry.kind==='theory' || entry.kind==='practical') && <fieldset className="author-classes">
          <legend><LocalText text="Vehicle classes" /></legend>
          {entry.kind==='theory' || entry.dashboard
            ? <p><LocalText text="Leave all classes unchecked to make this material available to every vehicle class." /></p>
            : null}
          {entry.kind==='practical' && <label className="office-field"><span><LocalText text="Practical curriculum topic" /></span><select value={entry.lessonTopic??''} onChange={event=>change({lessonTopic:event.target.value||null})}>
            <option value=""><LocalText text="Select topic" /></option>
            {[...new Set([...(entry.lessonTopic?[entry.lessonTopic]:[]),...lessonTopics.filter(item=>!entry.classes?.length||entry.classes.includes(item.code)).flatMap(item=>item.topics)])].map(topic=><option key={topic} value={topic}>{topic}</option>)}
          </select></label>}
          {classes.map(({code,label,active}) => (active || entry.classes?.includes(code)) && <label key={code}>
            <input type="checkbox" checked={entry.classes?.includes(code) ?? false} onChange={(event) => change({
              classes:event.target.checked ? [...(entry.classes ?? []),code] : (entry.classes ?? []).filter((value) => value!==code),
            })} /> {code}: {label}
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
        {!entry.id && <div className="author-translation-settings">
          <label className="author-publish"><input type="checkbox" checked={autoTranslate && !!translation?.enabled} disabled={!translation?.enabled}
            onChange={event => setAutoTranslate(event.target.checked)} /> <Languages size={18} aria-hidden="true" /> <LocalText text="Automatically generate the other two languages" /></label>
          <small><LocalText text={translation?.enabled ? 'Translations are saved as editable drafts. Review them before publishing.' : 'Translation is unavailable. Check the server setup.'} /></small>
        </div>}
        <button className="button-primary" type="submit" disabled={busy || uploading}><LocalText text="Save learning entry" /></button>
      </form> : <>
        <section className="card office-section">
          <h2><LocalText text="Add learning content" /></h2>
          <div className="author-chooser">{kinds.map(({kind,name,Icon}) => <button type="button" key={kind} className="dmt-secondary"
            onClick={() => startEntry(kind)}><Icon size={22} aria-hidden="true" /><LocalText text={name} /></button>)}</div>
        </section>
        <section className="card office-section">
          <h2><LocalText text="Published materials and drafts" /></h2>
          {translationError && <p role="alert" className="staff-error">{t(translationError)}</p>}
          {translation && !translation.enabled && <p className="office-notice"><LocalText text="Translation is unavailable. Check the server setup." /></p>}
          {translation?.enabled && <p className="author-translation-hint"><Languages size={18} aria-hidden="true" /> <LocalText text="Translations are saved as editable drafts. Review them before publishing." /></p>}
          <div className="author-fields">
            <label className="office-field"><span><LocalText text="Find content" /></span>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>

          </div>
          <nav className="author-category-tabs" aria-label={t('Student category')}>
            {[{id:'all',label:'All content'},...sections].map(section=><button type="button" key={section.id} aria-pressed={filter===section.id} onClick={()=>setFilter(section.id)}>{section.id.startsWith('custom-') ? section.label : t(section.label)}</button>)}
          </nav>
          {!loaded || !translation ? <p role="status"><LocalText text="Loading learning materials…" /></p> : <div className="author-topic-library">
            <p className="author-topic-count"><strong>{visible.length}</strong> <LocalText text="Topics" /> · {visible.reduce((count,group)=>count+group.versions.length,0)} <LocalText text="Language versions" /></p>
            {visible.length===0 && <p className="author-topic-empty"><LocalText text="No matching learning materials." /></p>}
            {sections.map(section=>{
              const topics=visible.filter(group=>sectionKey(group.root)===section.id);
              if (!topics.length) return null;
              return <section key={section.id} className="author-topic-section">
                <h3>{section.id.startsWith('custom-') ? section.label : t(section.label)} <span>{topics.length}</span></h3>
                {topics.map(({root,versions})=>{
                  const preferred=versions.find(version=>version.medium===language) ?? versions.find(version=>version.medium==='en') ?? root;
                  const job=translation.jobs.find(job=>job.sourceId===root.id);
                  const translating=job?.status==='queued' || job?.status==='running';
                  return <article key={root.id} className="author-topic-card">
                    <header className="author-topic-heading">
                      <div><h4 lang={preferred.medium}>{preferred.title}</h4><small>{root.legacyNumber!==undefined && `#${root.legacyNumber} · `}{versions.length}/3 <LocalText text="Language versions" /></small></div>
                      {versions.length===3 ? <span className="author-topic-complete"><LocalText text="All languages available" /></span> : translation.enabled && <button type="button" className="dmt-secondary" disabled={busy || translating} onClick={()=>void translate(root)}><Languages size={16} aria-hidden="true" /> <LocalText text={job?.status==='failed' ? 'Retry translations' : 'Generate translations'} /></button>}
                    </header>
                    {translating && <p role="status" className="author-topic-job"><LocalText text={job?.status==='queued' ? 'Translation queued' : 'Translating…'} /></p>}
                    {job?.status==='failed' && <p role="alert" className="author-translation-error">{t(job.error ?? 'Translation is unavailable.')}</p>}
                    <div className="author-topic-versions">
                      {topicMedia.map(medium=>{
                        const version=versions.find(item=>item.medium===medium);
                        const candidates=standalone.filter(item=>item.kind===root.kind && item.medium===medium && item.id!==root.id && !translation.jobs.some(job=>job.sourceId===item.id && ['queued','running'].includes(job.status)));
                        return <div key={medium} className={`author-language-card${version ? '' : ' author-language-missing'}`}>
                          <div className="author-language-heading"><span className="author-language-code">{medium.toUpperCase()}</span><strong>{t(languageNames[medium])}</strong>{version && <span className={`author-language-status${version.published ? ' is-published' : ''}`}>{t(version.published ? 'Published' : 'Draft')}</span>}</div>
                          {version ? <><p className="author-language-title" lang={medium}>{version.title}</p>{version.kind==='theory' && sectionKey(version)!==sectionKey(root) && <small className="author-version-location">{t('Student category')} · {sections.find(section=>section.id===sectionKey(version))?.label ?? t('Lessons')}</small>}<div className="author-toolbar"><button type="button" disabled={busy || previewBusy} onClick={()=>void openPreview(version)}><Eye size={16} aria-hidden="true" /> <LocalText text="Preview" /></button><button type="button" disabled={busy} onClick={()=>edit(version)}><LocalText text="Edit" /></button><button type="button" disabled={busy} onClick={()=>void remove(version)} aria-label={`${t('Delete')} ${version.title}`}><Trash2 size={16} aria-hidden="true" /> <LocalText text="Delete" /></button></div></> : <>
                            <p className="author-language-title"><LocalText text="Not added" /></p>
                            {candidates.length>0 && !translating && <form className="author-link-version" onSubmit={event=>{event.preventDefault();const targetId=Number(new FormData(event.currentTarget).get('target'));const target=candidates.find(item=>item.id===targetId);if (target) void linkVersion(root,target);}}>
                              <select name="target" required aria-label={`${t('Link existing version')} · ${t(languageNames[medium])}`} defaultValue=""><option value="">{t('Select existing version')}</option>{candidates.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select>
                              <button className="dmt-secondary" type="submit" disabled={busy}><LocalText text="Link existing version" /></button>
                            </form>}
                          </>}
                        </div>;
                      })}
                    </div>
                  </article>;
                })}
              </section>;
            })}
          </div>}
        </section>
      </>}
  </OperationsShell>;
}
