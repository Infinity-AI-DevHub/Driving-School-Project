'use client';

import Image from 'next/image';
import { BookOpen, CarFront, Clock3, Signpost } from 'lucide-react';
import { LearningAttachment, LearningVideo, LessonBody } from './learning-material';
import './learning.css';

type TopicCard = {title:string;explanation:string;sign:string|null;html?:string|null;mediaId?:string|null};
type QuestionCard = {question:string;options:string[];sign?:string|null;mediaId?:string|null;videoId?:string|null;youtubeUrl?:string|null};

export function Sign({ kind }: { kind: string }) {
  return <Image className="theory-sign-image" src={`/road-signs/library/${encodeURIComponent(kind)}`} width={120} height={120} alt="" unoptimized />;
}

export function LearningTopicHeader({title,category,readingLabel}:{title:string;category:string;readingLabel:string}) {
  return <header className="learning-topic-hero" data-kind={category}>
    <span className="learning-topic-icon">{category==='signs' ? <Signpost size={25} /> : category==='instructions' ? <CarFront size={25} /> : <BookOpen size={25} />}</span>
    <div><h1>{title}</h1><span><Clock3 size={15} />{readingLabel}</span></div>
  </header>;
}

export function LearningTopicCards({cards,category,preview=false}:{cards:TopicCard[];category:string;preview?:boolean}) {
  const scans=category==='signs' && cards.some(card=>card.sign?.startsWith('pdf-reference-'));
  return <div className={scans ? 'learning-sign-scans' : category==='signs' ? 'learning-sign-grid' : 'learning-grid'}>
    {cards.map((card,index)=><article className="card detail-card learning-lecture" key={`${card.sign ?? card.title}-${index}`}>
      {card.sign?.startsWith('pdf-reference-') ? <a href={`/road-signs/library/${encodeURIComponent(card.sign)}`} target="_blank" rel="noreferrer">
        <Image src={`/road-signs/library/${encodeURIComponent(card.sign)}`} width={1344} height={1900} alt={card.title} unoptimized />
      </a> : card.sign && <Sign kind={card.sign} />}
      <div>{card.html===undefined && <h3>{card.title}</h3>}{card.html!==undefined ? <LessonBody text={card.explanation} html={card.html} /> : card.explanation && <p>{card.explanation}</p>}{card.mediaId && <LearningAttachment id={card.mediaId} preview={preview} />}</div>
    </article>)}
  </div>;
}

export function LearningQuestionCard({question,index,total,questionLabel,choice,onChoice,disabled=false,preview=false}:{question:QuestionCard;index:number;total:number;questionLabel:string;choice?:number;onChoice:(choice:number)=>void;disabled?:boolean;preview?:boolean}) {
  return <section className="card detail-card learning-question-card">
    <p className="learning-question-count">{index+1} / {total} · {questionLabel}</p>
    <h2>{question.question}</h2>
    {question.sign && <Sign kind={question.sign} />}{question.mediaId && <LearningAttachment id={question.mediaId} preview={preview} />}
    <LearningVideo videoId={question.videoId} youtubeUrl={question.youtubeUrl} preview={preview} />
    <div className="learning-options">{question.options.map((option,position)=><button key={position} type="button" aria-pressed={choice===position} disabled={disabled} onClick={()=>onChoice(position)}><strong>{'ABCD'[position]}</strong><span>{option}</span></button>)}</div>
  </section>;
}

