'use client';

import { LocalText, useLocale } from '../localization/locale';
import { ArrowDown, ArrowUp, BookOpen, Check, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import './training.css';

type Topic = {id:string;title:string};
type Group = Topic & {children:Topic[]};
type Choice = {groupId:string;childIds:string[]};
type Assignment = {code:string;groups:Choice[]};
type Catalogue = {
  revision:number;sourceVersion:string;groups:Group[];assignments:Assignment[];
  classes:{code:string;label:string;active:number}[];
};
const endpoint='/staff/training/curriculum';
const newTopic=():Topic=>({id:crypto.randomUUID(),title:''});

function move<T>(items:T[],index:number,direction:number) {
  const next=[...items];
  const target=index+direction;
  if(target>=0&&target<next.length) [next[index],next[target]]=[next[target],next[index]];
  return next;
}

export function CurriculumWorkspace() {
  const {t}=useLocale();
  const [account,setAccount]=useState<WorkspaceAccount>();
  const [catalogue,setCatalogue]=useState<Catalogue>();
  const [draft,setDraft]=useState<Catalogue>();
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [tab,setTab]=useState<'topics'|'classes'>('topics');
  const [code,setCode]=useState('');
  const [expanded,setExpanded]=useState<string>();
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try{
        const actor=await apiRequest<WorkspaceAccount>('/staff/me',undefined,controller.signal);
        setAccount(actor);
        if(actor.role==='owner'){
          const data=await apiRequest<Catalogue>(endpoint,undefined,controller.signal);
          setCatalogue(data);setDraft(data);setExpanded(data.groups[0]?.id);
        }
      }catch(failure){if(!controller.signal.aborted)setError(failure instanceof Error?failure.message:'Could not load curricula.');}
    }
    void load();
    return ()=>controller.abort();
  },[]);
  const selected=draft?.classes.find(item=>item.code===code)??draft?.classes[0];
  const changed=!!draft&&!!catalogue&&JSON.stringify(draft)!==JSON.stringify(catalogue);
  const assignments=draft?.assignments.find(item=>item.code===selected?.code)?.groups??[];

  function editGroup(id:string,update:(group:Group)=>Group){
    setDraft(current=>current&&({...current,groups:current.groups.map(group=>group.id===id?update(group):group)}));
    setNotice('');
  }
  function removeGroup(id:string){
    if(!window.confirm(t('Delete this main topic and all its subtopics?')))return;
    setDraft(current=>current&&({...current,groups:current.groups.filter(group=>group.id!==id),
      assignments:current.assignments.map(item=>({...item,groups:item.groups.filter(group=>group.groupId!==id)}))}));
    setNotice('');
  }
  function removeChild(groupId:string,childId:string){
    if(!window.confirm(t('Delete this subtopic from the catalogue and vehicle classes?')))return;
    setDraft(current=>current&&({...current,groups:current.groups.map(group=>group.id===groupId?{...group,children:group.children.filter(child=>child.id!==childId)}:group),
      assignments:current.assignments.map(item=>({...item,groups:item.groups.map(group=>group.groupId===groupId?{...group,childIds:group.childIds.filter(id=>id!==childId)}:group)}))}));
    setNotice('');
  }
  function setChoices(groups:Choice[]){
    if(!selected)return;
    setDraft(current=>current&&({...current,assignments:[...current.assignments.filter(item=>item.code!==selected.code),{code:selected.code,groups}]}));
    setNotice('');
  }
  async function save(){
    if(!draft)return;
    setBusy(true);setError('');setNotice('');
    try{
      const {revision,sourceVersion,groups,assignments}=draft;
      await apiRequest(endpoint,{body:{revision,sourceVersion,groups,assignments}});
      const saved=await apiRequest<Catalogue>(endpoint);
      setCatalogue(saved);setDraft(saved);setNotice('Practical curriculum saved.');
    }catch(failure){setError(failure instanceof Error?failure.message:'The curriculum could not be saved.');}
    finally{setBusy(false);}
  }
  async function reload(){
    if(changed&&!window.confirm(t('Discard unsaved curriculum changes?')))return;
    setBusy(true);setError('');
    try{const saved=await apiRequest<Catalogue>(endpoint);setCatalogue(saved);setDraft(saved);}
    catch(failure){setError((failure as Error).message);}finally{setBusy(false);}
  }

  return <OperationsShell account={account} loading={!account&&!error} title={t('Practical curriculum')} description="Manage main topics, subtopics and vehicle class assignments."
    tools={<Link href="/staff/training" className="dmt-secondary"><LocalText text="Back to practical training" /></Link>}>
    {error&&<p role="alert" className="staff-error">{t(error)}</p>}
    {notice&&<p role="status" className="office-notice">{t(notice)}</p>}
    {account&&account.role!=='owner'?<p role="alert"><LocalText text="Only owners can manage the practical curriculum." /></p>:draft?<>
      <section className="card office-section curriculum-toolbar">
        <div className="staff-segments" role="group" aria-label={t('Curriculum management')}>
          <button type="button" aria-pressed={tab==='topics'} onClick={()=>setTab('topics')}><BookOpen size={18}/><LocalText text="Topic library" /></button>
          <button type="button" aria-pressed={tab==='classes'} onClick={()=>setTab('classes')}><LocalText text="Vehicle class assignments" /></button>
        </div>
        <div className="curriculum-templates">
          {changed&&<span className="operations-status" data-tone="pending"><LocalText text="Unsaved changes" /></span>}
          <button className="button-primary" disabled={busy||(!changed&&draft.revision>0)} onClick={()=>void save()}><Check size={17}/><LocalText text="Save curriculum" /></button>
          <button className="dmt-secondary" disabled={busy} onClick={()=>void reload()}><LocalText text="Reload saved curriculum" /></button>
        </div>
      </section>
      {tab==='topics'?<section className="card office-section curriculum-library">
        <div className="section-heading"><div><h2><LocalText text="Main topics" /></h2><p>{draft.groups.length} <LocalText text="main topics" /> · {draft.groups.reduce((sum,group)=>sum+group.children.length,0)} <LocalText text="subtopics" /></p></div>
          <button className="button-primary" disabled={busy||draft.groups.length>=100} onClick={()=>{const group={...newTopic(),children:[]};setDraft({...draft,groups:[...draft.groups,group]});setExpanded(group.id);}}><Plus size={17}/><LocalText text="Add main topic" /></button></div>
        {draft.groups.map((group,index)=><article className="curriculum-group" key={group.id}>
          <div className="curriculum-group-header">
            <button type="button" className="curriculum-topic-toggle" aria-expanded={expanded===group.id} onClick={()=>setExpanded(expanded===group.id?undefined:group.id)}>
              <strong>{index+1}. {group.title||t('New main topic')}</strong><small>{group.children.length} <LocalText text="subtopics" /> · {draft.assignments.filter(item=>item.groups.some(choice=>choice.groupId===group.id)).length} <LocalText text="vehicle classes" /></small></button>
            <button type="button" className="dmt-secondary" disabled={busy||index===0} aria-label={t('Move up')} onClick={()=>setDraft({...draft,groups:move(draft.groups,index,-1)})}><ArrowUp size={16}/></button>
            <button type="button" className="dmt-secondary" disabled={busy||index===draft.groups.length-1} aria-label={t('Move down')} onClick={()=>setDraft({...draft,groups:move(draft.groups,index,1)})}><ArrowDown size={16}/></button>
            <button type="button" className="dmt-secondary curriculum-delete" disabled={busy} aria-label={t('Delete main topic')} onClick={()=>removeGroup(group.id)}><Trash2 size={17}/></button>
          </div>
          {expanded===group.id&&<div className="curriculum-group-body">
            <label className="office-field"><span><LocalText text="Main topic name" /></span><input autoFocus value={group.title} maxLength={180} disabled={busy} onChange={e=>editGroup(group.id,item=>({...item,title:e.target.value}))}/></label>
            <h3><LocalText text="Subtopics" /></h3>
            {group.children.map((child,childIndex)=><div className="curriculum-child" key={child.id}>
              <label className="office-field"><span>{childIndex+1}. <LocalText text="Subtopic name" /></span><input value={child.title} maxLength={180} disabled={busy} onChange={e=>editGroup(group.id,item=>({...item,children:item.children.map(entry=>entry.id===child.id?{...entry,title:e.target.value}:entry)}))}/></label>
              <button type="button" className="dmt-secondary" disabled={busy||childIndex===0} aria-label={t('Move up')} onClick={()=>editGroup(group.id,item=>({...item,children:move(item.children,childIndex,-1)}))}><ArrowUp size={16}/></button>
              <button type="button" className="dmt-secondary" disabled={busy||childIndex===group.children.length-1} aria-label={t('Move down')} onClick={()=>editGroup(group.id,item=>({...item,children:move(item.children,childIndex,1)}))}><ArrowDown size={16}/></button>
              <button type="button" className="dmt-secondary curriculum-delete" disabled={busy} aria-label={t('Delete subtopic')} onClick={()=>removeChild(group.id,child.id)}><Trash2 size={17}/></button>
            </div>)}
            <button type="button" className="dmt-secondary" disabled={busy||group.children.length>=100} onClick={()=>editGroup(group.id,item=>({...item,children:[...item.children,newTopic()]}))}><Plus size={16}/><LocalText text="Add subtopic" /></button>
          </div>}
        </article>)}
      </section>:<div className="curriculum-workspace">
        <section className="card office-section curriculum-classes"><h2><LocalText text="Vehicle classes" /></h2>
          {draft.classes.map(item=><button key={item.code} type="button" className="dmt-secondary" aria-pressed={selected?.code===item.code} onClick={()=>setCode(item.code)}><strong>{item.code} · {item.label}</strong><small>{draft.assignments.find(entry=>entry.code===item.code)?.groups.length??0} <LocalText text="main topics" /></small></button>)}
        </section>
        <section className="card office-section curriculum-editor">
          <h2><BookOpen size={19}/>{selected?.code} · {selected?.label}</h2>
          <p><LocalText text="Select main topics and applicable subtopics for this vehicle class." /></p>
          {([...assignments.map(choice=>draft.groups.find(group=>group.id===choice.groupId)).filter((group):group is Group=>!!group),...draft.groups.filter(group=>!assignments.some(choice=>choice.groupId===group.id))]).map(group=>{
            const choice=assignments.find(item=>item.groupId===group.id);
            const position=assignments.findIndex(item=>item.groupId===group.id);
            return <article className="curriculum-group" key={group.id}>
              <div className="curriculum-group-header">
                <label className="office-check curriculum-assignment-title"><input type="checkbox" checked={!!choice} disabled={busy} onChange={e=>setChoices(e.target.checked?[...assignments,{groupId:group.id,childIds:group.children.map(child=>child.id)}]:assignments.filter(item=>item.groupId!==group.id))}/><strong>{group.title||t('New main topic')}</strong></label>
                {choice&&<><button type="button" className="dmt-secondary" disabled={busy||position===0} aria-label={t('Move up')} onClick={()=>setChoices(move(assignments,position,-1))}><ArrowUp size={16}/></button><button type="button" className="dmt-secondary" disabled={busy||position===assignments.length-1} aria-label={t('Move down')} onClick={()=>setChoices(move(assignments,position,1))}><ArrowDown size={16}/></button></>}
              </div>
              {choice&&group.children.length>0&&<div className="curriculum-group-body">
                {group.children.map(child=><label className="office-check" key={child.id}><input type="checkbox" disabled={busy} checked={choice.childIds.includes(child.id)} onChange={e=>{
                  const included=new Set(choice.childIds);if(e.target.checked)included.add(child.id);else included.delete(child.id);
                  setChoices(assignments.map(item=>item.groupId===group.id?{...item,childIds:group.children.filter(entry=>included.has(entry.id)).map(entry=>entry.id)}:item));
                }}/>{child.title||t('New subtopic')}</label>)}
              </div>}
            </article>;
          })}
        </section>
      </div>}
    </>:!error&&<p role="status"><LocalText text="Loading vehicle classes…" /></p>}
  </OperationsShell>;
}
