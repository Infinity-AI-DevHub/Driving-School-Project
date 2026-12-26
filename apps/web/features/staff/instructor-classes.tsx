import { LocalText } from '../localization/locale';

export type InstructorVehicleClass = { code:string; label:string; active:number };

export function InstructorClasses({ classes, selected=[] }: { classes:InstructorVehicleClass[]; selected?:string[] }) {
  return <fieldset className="staff-branches">
    <legend><LocalText text="Vehicle classes taught" /></legend>
    {classes.filter(({code,active})=>active || selected.includes(code)).map(({code,label})=>
      <label key={code} className="office-check">
        <input type="checkbox" name="classCodes" value={code} defaultChecked={selected.includes(code)} />
        {code}: <LocalText text={label} />
      </label>)}
  </fieldset>;
}
