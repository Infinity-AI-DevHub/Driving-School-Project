'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Ellipsis, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useId, useRef, type ReactNode } from 'react';
import './mobile-nav.css';

type Destination = { href: string; label: string; Icon: LucideIcon };

export function MobileNav({ destinations, primary, pathname, label, extra }: {
  destinations: Destination[]; primary: string[]; pathname: string; label: string; extra?: ReactNode;
}) {
  const { t } = useLocale();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = destinations.find((item) => item.href === pathname);
  const pinned = primary.flatMap((href) => destinations.filter((item) => item.href === href)).slice(0, 3);
  if (selected && !pinned.includes(selected)) pinned[2] = selected;
  const remaining = destinations.filter((item) => !pinned.includes(item));

  return <nav className="mobile-destination-nav" aria-label={t(label)}>
    {pinned.map(({ href, label, Icon }) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
      <Icon size={19} aria-hidden="true" /><span>{t(href === '/staff/vehicles' ? 'Handover' : label)}</span>
    </Link>)}
    <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <Ellipsis size={21} aria-hidden="true" /><span><LocalText text={"More"} /></span>
    </button>
    <dialog ref={dialog} className="mobile-destination-sheet" aria-labelledby={title} onClick={(event) => {
      if (event.target === event.currentTarget) dialog.current?.close();
    }}>
      <div className="mobile-destination-sheet-content">
        <header><h2 id={title}><LocalText text={"More destinations"} /></h2><button type="button" aria-label={t("Close menu")} onClick={() => dialog.current?.close()}><X size={20} aria-hidden="true" /></button></header>
        {remaining.map(({ href, label, Icon }) => <Link key={href} href={href} onClick={() => dialog.current?.close()}>
          <Icon size={20} aria-hidden="true" /><span>{t(label)}</span>
        </Link>)}
        {extra}
      </div>
    </dialog>
  </nav>;
}
