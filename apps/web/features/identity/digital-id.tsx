'use client';

import { LocalText, useLocale } from '../localization/locale';

import { CarFront, Gem, IdCard, Medal, Printer, X } from 'lucide-react';
import Image from 'next/image';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiRequest } from '../../lib/api';
import { instructorTitles, type InstructorTitle } from './instructor-titles';
import './digital-id.css';

const badgeLabels = { assistant: 'Silver', instructor: 'Gold', senior: 'Diamond' } as const;
const roles = { instructor: 'Instructor', front_desk: 'Front-desk officer', main_office: 'Main office employee', owner: 'Owner' } as const;
export type Card = { qr: string; name: string; reference?: string; branch?: string; role?: keyof typeof roles; portrait?: string; categories?: string[]; instructorTitle?: InstructorTitle | null };

export function IdentityCard({ card, kind }: { card: Card; kind: 'staff' | 'student' }) {
  const { t } = useLocale();
  const student = kind === 'student';
  const initials = card.name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase();
  const rank = card.role === 'instructor' ? card.instructorTitle ?? 'instructor' : undefined;
  const title = rank ? instructorTitles[rank] : card.role ? roles[card.role] : 'Employee';
  const Badge = rank === 'senior' ? Gem : Medal;
  const nameLength = Array.from(card.name).length;
  return <article className="digital-id-card" data-card-kind={kind} data-instructor-title={rank} aria-label={t(student ? 'Student identity card' : 'Employee identity card')}>
    <header className="digital-id-card-head">
      <span className="digital-id-emblem"><CarFront size={18} aria-hidden="true" /></span>
      <div className="digital-id-brand"><strong><LocalText text={"Ruwansiri Driving School"} /></strong><span>{t(student ? 'Student identity card' : 'Employee identity card')}</span></div>
    </header>
    <div className="digital-id-holder">
      <div className="digital-id-photo">
        {card.portrait ? <Image src={`data:image/jpeg;base64,${card.portrait}`} width={200} height={200} alt={t('Portrait of {name}').replace('{name}', () => card.name)} unoptimized /> :
          <span aria-hidden="true">{initials}</span>}
      </div>
      <div className="digital-id-person">
        <h3 title={card.name} data-name-size={nameLength > 90 ? 'small' : nameLength > 32 ? 'medium' : 'normal'}>{card.name}</h3>
        <dl className="digital-id-facts">
          {student ? <>
            {card.reference && <div><dt><LocalText text={"Registration"} /></dt><dd>{card.reference}</dd></div>}
            {card.branch && <div><dt><LocalText text={"Branch"} /></dt><dd title={card.branch}>{card.branch}</dd></div>}
          </> : <div><dt>{t(rank ? 'Job title' : 'Role')}</dt><dd>{t(title)}</dd></div>}
          {(student || rank) && <div><dt><LocalText text={"Vehicle categories"} /></dt>
            <dd className="digital-id-categories" title={card.categories?.join(' · ')}>{card.categories?.join(' · ') || t('None assigned')}</dd></div>}
        </dl>
      </div>
      <figure className="digital-id-code">
        <QRCodeSVG value={card.qr} size={80} marginSize={4} title={t(student ? 'Student ID QR code' : 'Employee ID QR code')} />
        <figcaption>{t(student ? 'Attendance QR' : 'Verification QR')}</figcaption>
      </figure>
    </div>
    <footer className="digital-id-card-foot">
      <strong>{t(student ? 'Student' : title)}</strong>
      {rank ? <span className="digital-id-rank-badge"><Badge size={12} aria-hidden="true" />{t(badgeLabels[rank])}</span> : <span><LocalText text={"Digital ID"} /></span>}
    </footer>
  </article>;
}

export function DigitalId({ kind, label = 'Digital ID', className = 'training-link-button', autoOpen = false, accountId }: {
  kind: 'student' | 'staff'; label?: string; className?: string; autoOpen?: boolean; accountId?: string;
}) {
  const { t } = useLocale();
  const title = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [card, setCard] = useState<Card>();
  const [error, setError] = useState('');
  const heading = kind === 'staff' ? 'Digital employee ID' : 'Digital student ID';

  async function openCard() {
    dialog.current?.showModal();
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setCard(undefined);
    setError('');
    try {
      const endpoint = accountId ? `/identity/owner/${kind}/${encodeURIComponent(accountId)}` : `/${kind}/digital-id`;
      const result = await apiRequest<Card>(endpoint, undefined, controller.signal);
      if (!controller.signal.aborted) setCard(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not open the ID.');
    }
  }

  useEffect(() => {
    if (autoOpen && !opened.current) {
      opened.current = true;
      trigger.current?.click();
    }
  }, [autoOpen]);

  useEffect(() => () => request.current?.abort(), []);

  return <>
    <button ref={trigger} type="button" className={className} aria-haspopup="dialog" aria-label={t(label)} onClick={() => void openCard()}>
      {accountId ? <Printer size={17} aria-hidden="true" /> : <IdCard size={19} aria-hidden="true" />} <span>{t(label)}</span>
    </button>
    <dialog ref={dialog} className="digital-id-dialog" aria-labelledby={title} onClose={() => {
      request.current?.abort();
      setCard(undefined);
    }}>
      <div className="digital-id-content">
        <header className="digital-id-toolbar">
          <h2 id={title}>{t(heading)}</h2>
          <form method="dialog"><button type="submit" aria-label={t("Close ID")}><X size={19} aria-hidden="true" /></button></form>
        </header>
        {card ? <>
          <div className="digital-id-viewport" tabIndex={0} aria-label={t("Fixed-size ID card preview")}><IdentityCard card={card} kind={kind} /></div>
          <p className="digital-id-pan-note"><LocalText text={"Swipe across to see the full card."} /></p>
          <div className="digital-id-actions">
            <p><LocalText text={"Print at actual size (100%)."} /></p>
            <button type="button" className="button-primary" onClick={() => window.print()}><Printer size={17} aria-hidden="true" /> <LocalText text={"Print ID"} /></button>
          </div>
          {createPortal(<div className="digital-id-print-root"><IdentityCard card={card} kind={kind} /></div>, document.body)}
        </> : error ? <p role="alert">{t(error)}</p> : <p role="status"><LocalText text={"Opening your ID…"} /></p>}
      </div>
    </dialog>
  </>;
}
