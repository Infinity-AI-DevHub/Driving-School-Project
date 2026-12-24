'use client';

import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { apiRequest, handleSessionExpiry } from '../../../lib/api';
import { LocalText, useLocale } from '../../localization/locale';
import './learning.css';

const api = `${process.env.NEXT_PUBLIC_API_ORIGIN ?? ''}/api/v1`;

export function LessonBody({ text,html }: { text?:string; html?:string|null }) {
  return html ? <div className="learning-authored-body" dangerouslySetInnerHTML={{ __html:html }} /> :
    text ? <p className="learning-authored-text">{text}</p> : null;
}

export function LearningAttachment({ id,preview=false }: { id:string; preview?:boolean }) {
  const url = `${api}/${preview ? 'staff/learning-catalog' : 'student/learning'}/media/${encodeURIComponent(id)}`;
  const [kind,setKind] = useState<{ url:string; value:'image'|'video'|'unavailable' }>();
  useEffect(() => {
    const controller = new AbortController();
    void fetch(url,{ method:'HEAD',credentials:'include',signal:controller.signal }).then((response) => {
      handleSessionExpiry(response, controller.signal);
      const mime = response.headers.get('Content-Type') ?? '';
      if (!controller.signal.aborted) setKind({ url,value:response.ok && mime.startsWith('image/') ? 'image' :
        response.ok && mime.startsWith('video/') ? 'video' : 'unavailable' });
    }).catch(() => { if (!controller.signal.aborted) setKind({ url,value:'unavailable' }); });
    return () => controller.abort();
  }, [url]);
  if (kind?.url !== url) return <p role="status"><LocalText text="Loading attachment…" /></p>;
  if (kind.value === 'video') return <video className="learning-authored-media" controls playsInline preload="metadata" src={url} />;
  if (kind.value === 'image') {
    // The authenticated API streams the image directly to the student's browser.
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="learning-authored-media" src={url} alt="" loading="lazy" />;
  }
  return <p><LocalText text="Attachment unavailable." /></p>;
}

export function LearningVideo({ videoId,youtubeUrl,preview=false }: { videoId?:string|null; youtubeUrl?:string|null; preview?:boolean }) {
  const { t } = useLocale();
  const id = /^https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})$/.exec(youtubeUrl ?? '')?.[1];
  if (!videoId && !id) return null;
  return <div className="learning-videos">
    {videoId && <LearningAttachment id={videoId} preview={preview} />}
    {id && <iframe className="learning-youtube-player" title={t("YouTube learning video")}
      src={`https://www.youtube-nocookie.com/embed/${id}?playsinline=1`}
      loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin" />}
  </div>;
}

type PracticalMaterial = { id:number; title:string; body:string; format:'text'|'html'; mediaId:string|null; videoId?:string|null; youtubeUrl?:string|null };

export function PracticalMaterialCard({ item,preview=false }: { item:PracticalMaterial; preview?:boolean }) {
  return <details className="card detail-card learning-lecture" open={preview || undefined}>
    <summary className="heading-with-icon"><BookOpen size={20} aria-hidden="true" />{item.title}</summary>
    <LessonBody {...(item.format==='html' ? { html:item.body } : { text:item.body })} />
    {item.mediaId && <LearningAttachment id={item.mediaId} preview={preview} />}
    <LearningVideo videoId={item.videoId} youtubeUrl={item.youtubeUrl} preview={preview} />
  </details>;
}

export function PracticalMaterials() {
  const [entries,setEntries] = useState<PracticalMaterial[]>([]);
  const [error,setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const refresh=()=>{if(!document.hidden)void apiRequest<PracticalMaterial[]>('/student/learning/practical',undefined,controller.signal).then(items=>{
      if(!controller.signal.aborted){setEntries(items);setError(false);}
    }).catch(()=>{if(!controller.signal.aborted){setEntries([]);setError(true);}});};
    refresh();
    const timer=window.setInterval(refresh,15000);
    window.addEventListener('focus',refresh);
    return ()=>{controller.abort();window.clearInterval(timer);window.removeEventListener('focus',refresh);};
  }, []);
  if (error) return <p role="status"><LocalText text="Practical learning materials could not be loaded." /></p>;
  if (!entries.length) return null;
  return <section className="learning-material-group">
    <h2><LocalText text="Practical learning materials" /></h2>
    <div className="learning-grid">
      {entries.map(item=><PracticalMaterialCard key={item.id} item={item} />)}
    </div>
  </section>;
}
