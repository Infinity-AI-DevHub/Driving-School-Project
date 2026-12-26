'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

export function useListReturn(active:boolean,close:()=>void) {
  const saved = useRef<{ id:string; top:number; scroll:number; button:HTMLElement }>(null);

  useEffect(()=>{
    if (!active) return;
    const back = (event:Event) => {event.preventDefault();close();};
    window.addEventListener('ruwansiri:portal-back',back);
    return ()=>window.removeEventListener('ruwansiri:portal-back',back);
  },[active,close]);

  useLayoutEffect(()=>{
    if (!saved.current) return;
    if (active) {
      window.scrollTo({top:0,behavior:'instant'});
      return;
    }
    const {id,top,scroll,button}=saved.current;
    const row=document.getElementById(id);
    window.scrollTo({top:row ? window.scrollY+row.getBoundingClientRect().top-top : scroll,behavior:'instant'});
    if (button.isConnected) button.focus({preventScroll:true});
    else row?.querySelector<HTMLElement>('[data-list-return-focus]')?.focus({preventScroll:true});
    saved.current=null;
  },[active]);

  return (id:string,button:HTMLElement) => {
    const row = document.getElementById(id);
    saved.current={id,top:row?.getBoundingClientRect().top ?? 0,scroll:window.scrollY,button};
  };
}
