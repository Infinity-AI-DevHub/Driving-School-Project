'use client';

import { CarFront, Gem, IdCard, Medal, ScanLine, X } from 'lucide-react';
import Image from 'next/image';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useId, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { instructorTitles, type InstructorTitle } from './instructor-titles';
import './digital-id.css';

const badgeLabels = { assistant: 'Silver', instructor: 'Gold', senior: 'Diamond' } as const;
const roles = { instructor: 'Instructor', front_desk: 'Front-desk officer', main_office: 'Main office employee', owner: 'Owner' } as const;
type Card = { qr: string; name: string; reference?: string; branch?: string; role?: keyof typeof roles; portrait?: string; categories?: string[]; instructorTitle?: InstructorTitle | null };

function StudentIdCard({ card, initials }: { card: Card; initials: string | undefined }) {
  return <article className="student-eid">
    <header className="student-eid-brand">
      <span className="student-eid-mark"><CarFront size={23} aria-hidden="true" /></span>
      <span><strong>Ruwansiri</strong><small>Driving School</small></span>
    </header>
    <section className="student-eid-holder">
      <div className="student-eid-portrait">
        {card.portrait ? <Image src={`data:image/jpeg;base64,${card.portrait}`} width={200} height={200}
          alt={`Portrait of ${card.name}`} unoptimized /> : <span aria-hidden="true">{initials}</span>}
      </div>
      <div className="student-eid-name">
        <span>Student identity card</span>
        <h3>{card.name}</h3>
        {card.reference && <p>{card.reference}</p>}
      </div>
      <dl className="student-eid-facts">
        {card.branch && <div><dt>Branch</dt><dd>{card.branch}</dd></div>}
        <div><dt>Vehicle categories</dt><dd className="student-eid-categories">
          {card.categories?.length ? card.categories.map((category) => <span key={category}>{category}</span>) : 'None recorded'}
        </dd></div>
      </dl>
    </section>
    <figure className="student-eid-verify digital-id-code">
      <QRCodeSVG value={card.qr} size={132} marginSize={4} title="Digital student ID QR code" />
      <figcaption><ScanLine size={19} aria-hidden="true" /><strong>Lesson attendance</strong><span>Show this code to your instructor.</span></figcaption>
    </figure>
  </article>;
}

export function DigitalId({ kind, label = 'Digital ID', className = 'training-link-button', autoOpen = false }: {
  kind: 'student' | 'staff'; label?: string; className?: string; autoOpen?: boolean;
}) {
  const title = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [card, setCard] = useState<Card>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const heading = kind === 'staff' ? 'Digital employee ID' : 'Digital student ID';

  async function openCard() {
    dialog.current?.showModal();
    if (loading) return;
    setCard(undefined);
    setError('');
    setLoading(true);
    try {
      setCard(await apiRequest<Card>(`/${kind}/digital-id`));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not open the ID.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (autoOpen && !opened.current) {
      opened.current = true;
      trigger.current?.click();
    }
  }, [autoOpen]);

  const initials = card?.name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase();

  const rank = card?.role === 'instructor' ? card.instructorTitle ?? 'instructor' : undefined;
  const jobTitle = rank ? instructorTitles[rank] : card?.role ? roles[card.role] : 'Employee';

  return <>
    <button ref={trigger} type="button" className={className} aria-haspopup="dialog" aria-label={label} onClick={() => void openCard()}>
      <IdCard size={19} aria-hidden="true" /> <span>{label}</span>
    </button>
    <dialog ref={dialog} className="digital-id-dialog" aria-labelledby={title} data-kind={kind}>
      <div className="digital-id-content">
        <header className="digital-id-toolbar">
          <h2 id={title}>{heading}</h2>
          <form method="dialog"><button type="submit" aria-label="Close ID"><X size={20} aria-hidden="true" /></button></form>
        </header>
        {card ? kind === 'student' ? <StudentIdCard card={card} initials={initials} /> :
          <article className="digital-id-card" data-instructor-title={rank}>
            <header className="digital-id-card-head">
              <span className="digital-id-emblem"><CarFront size={26} aria-hidden="true" /></span>
              <div className="digital-id-brand">
                <strong>Ruwansiri Driving School</strong>
                <span>Employee identity card</span>
              </div>
            </header>
            <div className="digital-id-holder">
              <div className="digital-id-photo">
                {card.portrait ? <Image className="digital-id-portrait" src={`data:image/jpeg;base64,${card.portrait}`} width={200} height={200}
                  alt={`Portrait of ${card.name}`} unoptimized /> : <span className="digital-id-avatar" aria-hidden="true">{initials}</span>}
              </div>
              <div className="digital-id-person">
                <h3>{card.name}</h3>
                <dl className="digital-id-facts">
                  {card.reference && <div><dt>Registration number</dt><dd className="digital-id-reference">{card.reference}</dd></div>}
                  {card.branch && <div><dt>Branch</dt><dd>{card.branch}</dd></div>}
                  {card.role && <div><dt>{rank ? 'Job title' : 'Role'}</dt><dd>{jobTitle}</dd></div>}
                  {card.role === 'instructor' && <div>
                    <dt>Vehicle categories</dt>
                    <dd className="digital-id-categories">
                      {card.categories?.length ? card.categories.map((category) => <span key={category}>{category}</span>) :
                        'No categories assigned'}
                    </dd>
                  </div>}
                </dl>
              </div>
              <figure className="digital-id-code">
                <QRCodeSVG value={card.qr} size={132} marginSize={4} title={heading + ' QR code'} />
                <figcaption>Employee verification</figcaption>
              </figure>
            </div>
            <footer className="digital-id-card-foot">
              <strong>{jobTitle}</strong>
              {rank ? <span className="digital-id-rank-badge">
                {rank === 'senior' ? <Gem size={17} aria-hidden="true" /> : <Medal size={16} aria-hidden="true" />}
                {badgeLabels[rank]}
              </span> : <span>Digital ID</span>}
            </footer>
          </article> : error ? <p role="alert">{error}</p> : <p role="status">Opening your ID…</p>}
      </div>
    </dialog>
  </>;
}
