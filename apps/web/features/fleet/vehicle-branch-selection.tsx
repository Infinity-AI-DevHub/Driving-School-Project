'use client';

import { LocalText } from '../localization/locale';

type Branch = { id:string; name:string };

export function VehicleBranchSelection({ branches,value,onChange,disabled }: {
  branches:Branch[]; value:string[]; onChange:(ids:string[])=>void; disabled?:boolean;
}) {
  return <fieldset className="staff-branches office-form" disabled={disabled}>
    <legend><LocalText text="Vehicle branch availability" /></legend>
    <label className="office-check"><input type="radio" checked={!value.length} onChange={() => onChange([])} />
      <LocalText text="Available to all branches" />
    </label>
    <label className="office-check"><input type="radio" checked={value.length>0} disabled={!branches.length}
      onChange={() => onChange(value.length ? value : [branches[0].id])} />
      <LocalText text="Selected branches only" />
    </label>
    {value.length>0 && <div className="office-fields">
      {branches.map(branch=><label key={branch.id} className="office-check">
        <input type="checkbox" checked={value.includes(branch.id)} disabled={value.length===1 && value.includes(branch.id)}
          onChange={event=>onChange(event.target.checked ? [...value,branch.id] : value.filter(id=>id!==branch.id))} />
        {branch.name}
      </label>)}
    </div>}
  </fieldset>;
}
