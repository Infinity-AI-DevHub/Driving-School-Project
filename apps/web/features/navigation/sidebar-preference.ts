'use client';
import { useSyncExternalStore } from 'react';

const eventName='ruwansiri-sidebar-preference';
const subscribe=(notify:()=>void)=>{window.addEventListener(eventName,notify);window.addEventListener('storage',notify);return()=>{window.removeEventListener(eventName,notify);window.removeEventListener('storage',notify);};};
export function useSidebarPreference(audience:'staff'|'student') {
  const key=`ruwansiri-sidebar-${audience}`;
  const collapsed=useSyncExternalStore(subscribe,()=>localStorage.getItem(key)==='collapsed',()=>false);
  function toggle(){localStorage.setItem(key,collapsed?'expanded':'collapsed');window.dispatchEvent(new Event(eventName));}
  return {collapsed,toggle};
}
