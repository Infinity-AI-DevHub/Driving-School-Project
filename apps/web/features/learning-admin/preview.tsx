'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, X } from 'lucide-react';
import { LocalText, useLocale } from '../localization/locale';
import { LearningTopicHeader, LearningTopicCards, LearningQuestionCard } from '../student/learning/learning-display';
import { LearningVideo, PracticalMaterialCard } from '../student/learning/learning-material';
import { DashboardGuide, type Guide } from '../training/dashboard-guide';
import type { Entry } from './workspace';

const previewLabels={
  en:{reading:'Active reading',questions:'Questions',minutes:'Minutes'},
  si:{reading:'සක්‍රීයව කියවූ කාලය',questions:'ප්‍රශ්න',minutes:'මිනිත්තු'},
  ta:{reading:'செயலில் வாசித்த நேரம்',questions:'வினாக்கள்',minutes:'நிமிடங்கள்'},
};

export function LearningPreview({entry,category,close}:{entry:Entry;category:string;close:()=>void}) {
  const {t}=useLocale();
  const labels=previewLabels[entry.medium];
  const [index,setIndex]=useState(0);
  const [choices,setChoices]=useState<Record<number,number>>({});
  const [signSearch,setSignSearch]=useState('');
  const [mobile,setMobile]=useState(false);
  const title=entry.title || t('Untitled material');
  const cards=entry.cards?.map((card,index)=>({...card,mediaId:index===0 ? entry.mediaId : undefined})) ?? [{title,explanation:entry.format==='text' ? entry.body ?? '' : '',html:entry.format==='html' ? entry.body ?? '' : null,sign:null,mediaId:entry.mediaId}];
  const questions=entry.questions ?? [];
  const question=questions[index];
  const guide:Guide|undefined=entry.dashboard && {...entry.dashboard,title,mediaId:entry.mediaId,videoId:entry.videoId,youtubeUrl:entry.youtubeUrl};
  return <section className="card office-section author-preview" aria-label={t('Student preview')}>
    <header className="author-preview-toolbar"><div><h2><Eye size={21} aria-hidden="true" /> <LocalText text="Student preview" /></h2><p><LocalText text="Preview only. Learning progress and exam results are unaffected." /></p></div>
      <div className="author-toolbar"><button type="button" aria-pressed={!mobile} onClick={()=>setMobile(false)}><LocalText text="Desktop" /></button><button type="button" aria-pressed={mobile} onClick={()=>setMobile(true)}><LocalText text="Mobile" /></button><button type="button" onClick={close}><X size={17} aria-hidden="true" /> <LocalText text="Close preview" /></button></div>
    </header>
    <div className="author-preview-viewport" data-mobile={mobile}><div className="learning-workspace" lang={entry.medium}>
      {entry.kind==='category' ? <section className="learning-material-group"><div className="learning-tabs"><button type="button" aria-pressed="true">{title}</button></div><h2>{title}</h2></section> :
        entry.kind==='theory' ? <>
          <LearningTopicHeader title={title} category={category} readingLabel={`${labels.reading} · 0:00`} />
          <LearningVideo videoId={entry.videoId} youtubeUrl={entry.youtubeUrl} preview />
          {category==='signs' && <label className="office-field learning-sign-search"><span><LocalText text="Find a sign" /></span><input value={signSearch} type="search" onChange={event=>setSignSearch(event.target.value)} /></label>}
          <LearningTopicCards cards={category==='signs' ? cards.filter(card=>card.title.toLocaleLowerCase().includes(signSearch.trim().toLocaleLowerCase())) : cards} category={category} preview />
        </> : entry.kind==='practical' ? guide ? <DashboardGuide previewGuide={guide} /> : <section className="learning-material-group"><h2><LocalText text="Practical learning materials" /></h2><div className="learning-grid"><PracticalMaterialCard item={{id:entry.id,title,body:entry.body ?? '',format:entry.format ?? 'html',mediaId:entry.mediaId ?? null,videoId:entry.videoId,youtubeUrl:entry.youtubeUrl}} preview /></div></section> : <>
          <div className="learning-exam-bar"><div><h1>{title}</h1><small>{questions.length} {labels.questions}</small></div><span className="learning-timer">60:00</span></div>
          {question ? <div className="learning-exam-layout"><div className="learning-exam-main"><LearningQuestionCard question={question} index={index} total={questions.length} questionLabel={labels.questions} choice={choices[index]} onChoice={choice=>setChoices(previous=>({...previous,[index]:choice}))} preview />
            <div className="learning-exam-actions"><button type="button" className="learning-secondary" disabled={index===0} onClick={()=>setIndex(index-1)}><ArrowLeft size={16} /> <LocalText text="Previous" /></button><button type="button" className="learning-secondary" disabled={index===questions.length-1} onClick={()=>setIndex(index+1)}><LocalText text="Next" /> <ArrowRight size={16} /></button></div>
          </div><aside className="card detail-card learning-exam-palette"><h2>{labels.questions}</h2><div className="learning-question-grid">{questions.map((_,position)=><button type="button" key={position} aria-current={index===position ? 'step' : undefined} data-answered={choices[position]!==undefined} onClick={()=>setIndex(position)}>{position+1}</button>)}</div></aside></div> : <p><LocalText text="Add questions to preview this exam." /></p>}
        </>}
    </div></div>
  </section>;
}
