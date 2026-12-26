'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import { LocalText, useLocale } from '../localization/locale';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { ReceiptEvidence } from './receipt-evidence';
import { Amount, Field } from './forms';

type Branch = {id:string;name:string};
type ExpenseOptions = {
  accounts:{id:string;name:string}[];
  categories:{code:string;name:string;requiresVehicle:boolean}[];
  vehicles:{id:string;plate:string}[];
};

export function ExpenseWorkspace() {
  const { t } = useLocale();
  const [actor,setActor] = useState<WorkspaceAccount>();
  const [branches,setBranches] = useState<Branch[]>([]);
  const [branch,setBranch] = useState('');
  const [options,setOptions] = useState<ExpenseOptions>();
  const [error,setError] = useState('');
  const accessible=actor && ['owner','front_desk','main_office'].includes(actor.role);

  useEffect(()=>{
    const controller=new AbortController();
    async function load() {
      const account=await apiRequest<WorkspaceAccount>('/staff/me',undefined,controller.signal);
      if (controller.signal.aborted) return;
      setActor(account);
      if (!['owner','front_desk','main_office'].includes(account.role)) return;
      const list=await apiRequest<Branch[]>('/staff/branches',undefined,controller.signal);
      if (!controller.signal.aborted){setBranches(list);setBranch(list[0]?.id ?? '');}
    }
    void load().catch(failure=>{if(!controller.signal.aborted)setError(failure.message);});
    return ()=>controller.abort();
  },[]);

  useEffect(()=>{
    if (!branch) return;
    const controller=new AbortController();
    void apiRequest<ExpenseOptions>(`/staff/finance/branch-expenses/${branch}`,undefined,controller.signal)
      .then(value=>{if(!controller.signal.aborted)setOptions(value);})
      .catch(failure=>{if(!controller.signal.aborted)setError(failure.message);});
    return ()=>controller.abort();
  },[branch]);

  return <OperationsShell account={actor} loading={!actor && !error} title="Expenses" description="Record branch expenses with receipt evidence.">
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
    {actor && !accessible && <p><LocalText text="Expense recording is limited to your assigned branch." /></p>}
    {accessible && <section className="card office-section office-form">
      <h2><LocalText text="Record an expense" /></h2>
      {branches.length>0 && <Field label="Branch"><select value={branch} disabled={branches.length===1}
        onChange={event=>{setOptions(undefined);setError('');setBranch(event.target.value);}}>
        {branches.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select></Field>}
      {branch && options && <ExpenseForm key={branch} branch={branch} options={options} />}
    </section>}
  </OperationsShell>;
}

function ExpenseForm({branch,options}:{branch:string;options:ExpenseOptions}) {
  const {t}=useLocale();
  const requestId=useRef('');
  const [jpeg,setJpeg]=useState('');
  const [category,setCategory]=useState('');
  const [busy,setBusy]=useState(false);
  const [preparing,setPreparing]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const selected=options.categories.find(item=>item.code===category);

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || preparing || !jpeg) return;
    const form=event.currentTarget;
    const data=new FormData(form);
    requestId.current ||= crypto.randomUUID();
    setBusy(true);setError('');setNotice('');
    try {
      await apiRequest(`/staff/finance/branch-expenses/${branch}`,{body:{
        id:requestId.current,date:data.get('date'),category,account:data.get('account'),amount:Math.round(Number(data.get('amount'))*100),
        description:data.get('description'),reference:data.get('reference'),counterparty:data.get('counterparty'),
        vehicle:data.get('vehicle') || null,receipt:jpeg,
      }});
      requestId.current='';
      form.reset();setJpeg('');setCategory('');
      setNotice('Expense and receipt recorded.');
    } catch (failure) {setError(failure instanceof Error ? failure.message : 'Could not save expense.');}
    finally {setBusy(false);}
  }

  if (!options.accounts.length) return <p><LocalText text="Ask the owner to set up a cash or bank account for this branch in Finance." /></p>;

  return <form className="office-form" onSubmit={save} aria-busy={busy || preparing}>
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
    {notice && <p role="status">{t(notice)}</p>}
    <fieldset className="office-fields" disabled={busy}>
      <Field label="Expense date"><input type="date" name="date" defaultValue={new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Colombo',dateStyle:'short'}).format()} required /></Field>
      <Field label="Category"><select value={category} onChange={event=>setCategory(event.target.value)} required>
        <option value="">{t('Select an option')}</option>
        {options.categories.map(item=><option key={item.code} value={item.code}>{t(item.name)}</option>)}
      </select></Field>
      <Field label="Vehicle"><select name="vehicle" required={selected?.requiresVehicle}>
        <option value="">{t('Select an option')}</option>
        {options.vehicles.map(item=><option key={item.id} value={item.id}>{item.plate}</option>)}
      </select></Field>
      <Field label="Account"><select name="account" defaultValue={options.accounts.length===1 ? options.accounts[0].id : ''} required>
        <option value="">{t('Select an option')}</option>
        {options.accounts.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select></Field>
      <Amount />
      <Field label="Description"><input name="description" maxLength={250} required /></Field>
      <Field label="Receipt reference"><input name="reference" maxLength={150} /></Field>
      <Field label="Payee"><input name="counterparty" maxLength={150} /></Field>
    </fieldset>
    <ReceiptEvidence jpeg={jpeg} onChange={setJpeg} onPreparing={setPreparing} disabled={busy || preparing} />
    <button type="submit" className="button-primary" disabled={busy || preparing || !jpeg}><LocalText text="Save expense" /></button>
  </form>;
}
