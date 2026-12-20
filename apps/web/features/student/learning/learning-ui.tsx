'use client';

import Image from 'next/image';
import { ArrowLeft, ArrowRight, BookOpen, CarFront, Check, ChevronRight, ClipboardCheck, Clock3, FileQuestion, Signpost } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../../../lib/api';
import type { StudentProfile } from '../student-data';
import { ExamAttempts } from '../sections';
import { LearningAttachment, LearningVideo, LessonBody } from './learning-material';
import './learning.css';

type Medium = StudentProfile['learning']['medium'];
type StudyTab = 'theory' | 'instructions' | 'signs' | 'exams' | `custom-${number}`;
type Lecture = { id: number; title: string; videoId?:string|null; youtubeUrl?:string|null; category: Exclude<StudyTab,'exams'>; cards: { title: string; explanation: string; sign: string | null; html?:string|null; mediaId?:string|null }[] };
type Reading = { id: number; activeSeconds: number; readAt: string | null };
type Summary = { id: string; paperNumber: number; submittedAt: string | null; expiresAt: string; score: number | null };
type Overview = { medium: Medium; lectures: Lecture[]; reading: Reading[]; attempts: Summary[]; paperCount: number; categories?: {id:number;title:string}[]; papers?: {id:number;title:string|null}[]; questionCount: number; durationMinutes: number; passMark: number };
type Attempt = Summary & { title?:string; serverNow: string; answers: Record<string, number>; questions: { question: string; options: string[]; sign: string | null; mediaId?:string|null; videoId?:string|null; youtubeUrl?:string|null; correct?: number; explanation?: string }[] };

const copy = {
  en: {
    title: "Theory learning",
    intro: "Read the lessons and practise before your DMT written exam.",
    readingMaterials: "Reading materials",
    mockExams: "Mock exams",
    markRead: "Mark as read",
    read: "Read",
    back: "Back to learning",
    paper: "Paper",
    start: "Start exam",
    resume: "Resume exam",
    results: "View results",
    submit: "Submit exam",
    score: "Score",
    correctAnswer: "Correct answer",
    yourAnswer: "Your answer",
    unanswered: "Unanswered",
    previous: "Previous",
    next: "Next",
    activeReading: "Active reading",
    questions: "Questions",
    minutes: "Minutes",
    passMark: "Pass mark",
    submitConfirmation: "Submit this paper? You cannot change your answers afterward.",
    saving: "Saving…",
    review: "Review",
    resitMessage: "Theory practice reopens when the office schedules your next written exam.",
  },
  si: {
    title: "න්‍යාය අධ්‍යයනය",
    intro: "DMT ලිඛිත පරීක්ෂණයට පෙර පාඩම් කියවා පුහුණු වන්න.",
    readingMaterials: "කියවීමේ පාඩම්",
    mockExams: "ආදර්ශ විභාග",
    markRead: "කියවූ බව සලකුණු කරන්න",
    read: "කියවා ඇත",
    back: "පාඩම් වෙත ආපසු",
    paper: "ප්‍රශ්න පත්‍රය",
    start: "විභාගය අරඹන්න",
    resume: "විභාගය දිගටම කරන්න",
    results: "ප්‍රතිඵල බලන්න",
    submit: "පිළිතුරු භාර දෙන්න",
    score: "ලකුණු",
    correctAnswer: "නිවැරදි පිළිතුර",
    yourAnswer: "ඔබේ පිළිතුර",
    unanswered: "පිළිතුරු දී නැත",
    previous: "පෙර",
    next: "ඊළඟ",
    activeReading: "සක්‍රීයව කියවූ කාලය",
    questions: "ප්‍රශ්න",
    minutes: "මිනිත්තු",
    passMark: "සමත් ලකුණ",
    submitConfirmation: "පිළිතුරු භාර දෙන්නද? ඉන් පසු ඒවා වෙනස් කළ නොහැක.",
    saving: "සුරකිමින්…",
    review: "පිළිතුරු විමර්ශනය",
    resitMessage: "කාර්යාලය ඊළඟ ලිඛිත පරීක්ෂණය නියම කළ පසු න්‍යාය පුහුණුව නැවත විවෘත වේ.",
  },
  ta: {
    title: "கோட்பாட்டுக் கற்றல்",
    intro: "DMT எழுத்துத் தேர்வுக்கு முன் பாடங்களைப் படித்துப் பயிற்சி செய்யுங்கள்.",
    readingMaterials: "வாசிப்புப் பாடங்கள்",
    mockExams: "மாதிரித் தேர்வுகள்",
    markRead: "படித்ததாகக் குறியிடு",
    read: "படித்தவை",
    back: "கற்றலுக்குத் திரும்பு",
    paper: "வினாத்தாள்",
    start: "தேர்வைத் தொடங்கு",
    resume: "தேர்வைத் தொடர்",
    results: "முடிவுகளைப் பார்",
    submit: "தேர்வைச் சமர்ப்பி",
    score: "மதிப்பெண்",
    correctAnswer: "சரியான விடை",
    yourAnswer: "உங்கள் விடை",
    unanswered: "விடையளிக்கப்படவில்லை",
    previous: "முந்தையது",
    next: "அடுத்தது",
    activeReading: "செயலில் வாசித்த நேரம்",
    questions: "வினாக்கள்",
    minutes: "நிமிடங்கள்",
    passMark: "தேர்ச்சி மதிப்பெண்",
    submitConfirmation: "தேர்வைச் சமர்ப்பிக்கவா? பின்னர் விடைகளை மாற்ற முடியாது.",
    saving: "சேமிக்கிறது…",
    review: "விடைகளை மீள்பார்",
    resitMessage: "அடுத்த எழுத்துத் தேர்வை அலுவலகம் திட்டமிட்ட பின் பயிற்சி மீண்டும் திறக்கும்.",
  },
} as const;

const studyLabels = {
  en: { tabs: ['Lessons', 'Driving tips', 'Road signs', 'Mock exams'], topicsRead: 'Topics read', continue: 'Continue learning', start: 'Start learning', answered: 'Answered', timeLeft: 'Time left', questions: 'Questions' },
  si: { tabs: ['පාඩම්', 'රිය පැදවීමේ උපදෙස්', 'මාර්ග සංඥා', 'ආදර්ශ විභාග'], topicsRead: 'කියවූ මාතෘකා', continue: 'අධ්‍යයනය දිගටම කරන්න', start: 'අධ්‍යයනය අරඹන්න', answered: 'පිළිතුරු දී ඇත', timeLeft: 'ඉතිරි කාලය', questions: 'ප්‍රශ්න' },
  ta: { tabs: ['பாடங்கள்', 'ஓட்டக் குறிப்புகள்', 'சாலைச் சின்னங்கள்', 'மாதிரித் தேர்வுகள்'], topicsRead: 'படித்த தலைப்புகள்', continue: 'கற்றலைத் தொடருங்கள்', start: 'கற்றலைத் தொடங்குங்கள்', answered: 'விடையளித்தவை', timeLeft: 'மீதமுள்ள நேரம்', questions: 'வினாக்கள்' },
} as const;

const studyTabs = [
  { id: 'theory', Icon: BookOpen },
  { id: 'instructions', Icon: CarFront },
  { id: 'signs', Icon: Signpost },
  { id: 'exams', Icon: ClipboardCheck },
] as const;

function duration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function Sign({ kind }: { kind: string }) {
  return <Image className="theory-sign-image" src={`/road-signs/library/${encodeURIComponent(kind)}`} width={120} height={120} alt="" unoptimized />;
}

const instructionLabels = {
  en: 'Driving instructions',
  si: 'රිය පැදවීමේ උපදෙස්',
  ta: 'வாகனம் ஓட்டும் வழிமுறைகள்',
};
const referenceLabels = { en: 'Road-sign reference', si: 'මාර්ග සංඥා නාමාවලිය', ta: 'சாலைச் சின்னக் கையேடு' };
const searchLabels = { en: 'Find a sign', si: 'සංඥාවක් සොයන්න', ta: 'சின்னத்தைத் தேடுங்கள்' };
const emptySigns = { en: 'No signs match that search.', si: 'සෙවුමට ගැළපෙන සංඥා නැත.', ta: 'தேடலுக்குப் பொருந்தும் சின்னங்கள் இல்லை.' };
const creditLabels = { en: 'Road sign image credits', si: 'මාර්ග සංඥා රූප මූලාශ්‍ර', ta: 'சாலைச் சின்னப் பட மூலங்கள்' };

export function LearningUi({ student, refreshAccess }: { student: StudentProfile; refreshAccess: () => void }) {
  const medium = student.learning.medium;
  const t = copy[medium];
  const labels = studyLabels[medium];
  const [tab, setTab] = useState<StudyTab>('theory');
  const [data, setData] = useState<Overview | null>(null);
  const [signSearch, setSignSearch] = useState('');
  const [lesson, setLesson] = useState<Lecture | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [deadline, setDeadline] = useState(0);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 403) {
      setBlocked(true);
      setData(null);
      setLesson(null);
      setAttempt(null);
      refreshAccess();
    }
    setError(error instanceof Error ? error.message : 'Could not load theory practice.');
  }, [refreshAccess]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const overview = await apiRequest<Overview>('/student/learning', undefined, signal);
    setData(overview);
  }, []);

  useEffect(() => {
    if (student.learning.mode !== 'study') return;
    const controller = new AbortController();
    void apiRequest<Overview>('/student/learning', undefined, controller.signal).then(setData).catch((error) => {
      if (!controller.signal.aborted) handleError(error);
    });
    return () => controller.abort();
  }, [handleError, student.learning.mode]);

  const recordReading = useCallback(async (id: number, read: boolean, signal?: AbortSignal) => {
    const entry = await apiRequest<Reading>('/student/learning/read', { body: { id, read } }, signal);
    setData((current) => current && { ...current, reading: [...current.reading.filter((item) => item.id !== id), entry] });
  }, []);

  useEffect(() => {
    if (!lesson || blocked || student.learning.mode !== 'study') return;
    const controller = new AbortController();
    let lastActivity = performance.now();
    function activity() { lastActivity = performance.now(); }
    function pulse() {
      if (document.visibilityState === 'visible' && document.hasFocus() && performance.now() - lastActivity < 60000 && lesson) {
        void recordReading(lesson.id, false, controller.signal).catch((error) => {
          if (!controller.signal.aborted) handleError(error);
        });
      }
    }
    pulse();
    const timer = window.setInterval(pulse, 15000);
    const events = ['pointerdown', 'keydown', 'scroll', 'focus'] as const;
    for (const event of events) window.addEventListener(event, activity, true);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      for (const event of events) window.removeEventListener(event, activity, true);
    };
  }, [lesson, blocked, student.learning.mode, recordReading, handleError]);

  const showAttempt = useCallback((item: Attempt, receivedAt: number) => {
    const milliseconds = new Date(item.expiresAt).getTime() - new Date(item.serverNow).getTime();
    setDeadline(receivedAt + milliseconds);
    setRemaining(Math.max(0, Math.ceil(milliseconds / 1000)));
    setAttempt(item);
  }, []);

  useEffect(() => {
    if (!attempt || attempt.submittedAt || blocked || student.learning.mode !== 'study') return;
    if (remaining === 0 && !busy && !error) {
      const controller = new AbortController();
      apiRequest<Attempt>(`/student/learning/attempts/${attempt.id}`, undefined, controller.signal)
        .then((item) => showAttempt(item, performance.now()))
        .catch((error) => { if (!controller.signal.aborted) handleError(error); });
      return () => controller.abort();
    }
    if (remaining === 0) return;
    const timer = window.setInterval(() => setRemaining(Math.max(0, Math.ceil((deadline - performance.now()) / 1000))), 500);
    return () => window.clearInterval(timer);
  }, [attempt, deadline, remaining, busy, error, handleError, showAttempt, blocked, student.learning.mode]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await work(); } catch (error) { handleError(error); } finally { setBusy(false); }
  }

  function openPaper(paper: number, id?: string) {
    void run(async () => {
      const item = id ? await apiRequest<Attempt>(`/student/learning/attempts/${id}`) :
        await apiRequest<Attempt>('/student/learning/papers', { body: { paper } });
      setIndex(0);
      showAttempt(item, performance.now());
      window.scrollTo({ top: 0 });
    });
  }

  function openLesson(item: Lecture) {
    setError('');
    setSignSearch('');
    setLesson(item);
    window.scrollTo({ top: 0 });
  }

  function backToLearning() {
    setLesson(null);
    setAttempt(null);
    setError('');
    window.scrollTo({ top: 0 });
    void load().catch(handleError);
  }

  const visibleCards = lesson?.cards.filter(({ title }) =>
    lesson.category !== 'signs' || title.toLocaleLowerCase().includes(signSearch.trim().toLocaleLowerCase()),
  ) ?? [];
  const reading = data?.reading.find(({ id }) => id === lesson?.id);
  const current = attempt?.questions[index];
  const completed = data?.reading.filter(({ readAt }) => readAt).length ?? 0;
  const nextLesson = data?.lectures.find((item) => !data.reading.some(({ id, readAt }) => id === item.id && readAt));
  const answered = attempt ? Object.keys(attempt.answers).length : 0;
  function goToQuestion(position: number) {
    setIndex(position);
    window.scrollTo({ top: 0 });
  }

  const studyTitle = tab === 'theory' ? t.readingMaterials : tab === 'instructions' ? instructionLabels[medium] : tab === 'signs' ? referenceLabels[medium] : data?.categories?.find(({id}) => tab === `custom-${id}`)?.title ?? t.readingMaterials;
  if (student.learning.mode === 'passed' || blocked) return <section className="card detail-card"><h1>DMT written exam</h1><ExamAttempts title="Written exam" attempts={student.exams.written} /></section>;

  return (
    <div className="learning-workspace" lang={student.learning.medium}>
      {!data && !lesson && !attempt && <div className="page-heading"><h1>{t.title}</h1><p>{t.intro}</p></div>}
      {error && <p role="alert" className="learning-error">{error}</p>}
      {student.learning.mode === 'awaiting_retest' ? <section className="card detail-card"><p>{t.resitMessage}</p></section> :
        lesson ? <>
          <button className="learning-secondary learning-back" onClick={backToLearning}><ArrowLeft size={17} />{t.back}</button>
          <header className="learning-topic-hero" data-kind={lesson.category}>
            <span className="learning-topic-icon">{lesson.category === 'signs' ? <Signpost size={25} /> :
              lesson.category === 'instructions' ? <CarFront size={25} /> : <BookOpen size={25} />}</span>
            <div><h1>{lesson.title}</h1><span><Clock3 size={15} />{t.activeReading} · {duration(reading?.activeSeconds ?? 0)}</span></div>
          </header>
          <LearningVideo videoId={lesson.videoId} youtubeUrl={lesson.youtubeUrl} />
          {lesson.category === 'signs' && <label className="office-field learning-sign-search">
            <span>{searchLabels[student.learning.medium]}</span>
            <input type="search" value={signSearch} onChange={(event) => setSignSearch(event.target.value)} />
          </label>}
          <div className={lesson.category === 'signs' ? 'learning-sign-grid' : 'learning-grid'}>
            {visibleCards.map((card) => <article className="card detail-card learning-lecture" key={card.sign ?? card.title}>
              {card.sign && <Sign kind={card.sign} />}
              <div>{card.html === undefined && <h3>{card.title}</h3>}{card.html !== undefined ? <LessonBody text={card.explanation} html={card.html} /> : card.explanation && <p>{card.explanation}</p>}{card.mediaId && <LearningAttachment id={card.mediaId} />}</div>
            </article>)}
          </div>
          {visibleCards.length === 0 && <p>{emptySigns[student.learning.medium]}</p>}
          <button className="button-primary learning-mark-read" type="button" disabled={busy || !!reading?.readAt}
            onClick={() => void run(() => recordReading(lesson.id, true))}><Check size={18} />{reading?.readAt ? t.read : t.markRead}</button>
        </> : attempt ? <>
          <button className="learning-secondary learning-back" onClick={backToLearning}><ArrowLeft size={17} />{t.back}</button>
          {attempt.submittedAt ? <>
            <header className="learning-result">
              <span className="learning-result-score" aria-hidden="true">{attempt.score}<small> / {attempt.questions.length}</small></span>
              <div><h1>{attempt.title ?? `${t.paper} ${attempt.paperNumber}`} · {t.score} {attempt.score} / {attempt.questions.length}</h1><p>{t.passMark} {data?.passMark ?? 30} / {attempt.questions.length}</p></div>
            </header>
            <h2>{t.review}</h2>
            {attempt.questions.flatMap((item, position) => item.correct === undefined ? [] : [
              <article key={position} className="card detail-card learning-review-item">
                <h3>{position + 1}. {item.question}</h3>
                {item.sign && <Sign kind={item.sign} />}{item.mediaId && <LearningAttachment id={item.mediaId} />}
                <LearningVideo videoId={item.videoId} youtubeUrl={item.youtubeUrl} />
                <p>{t.yourAnswer} · {attempt.answers[position] === undefined ? t.unanswered : item.options[attempt.answers[position]]}</p>
                <p><strong>{t.correctAnswer}</strong> · {item.options[item.correct]}</p>
                <p>{item.explanation}</p>
              </article>,
            ])}
          </> : current && <>
            <div className="learning-exam-bar">
              <div><h1>{attempt.title ?? `${t.paper} ${attempt.paperNumber}`}</h1><small>{answered} / {attempt.questions.length} · {labels.answered}</small></div>
              <span className="learning-timer" role="timer" aria-label={labels.timeLeft} data-urgent={remaining <= 300}><Clock3 size={19} /> {duration(remaining)}</span>
            </div>
            <div className="learning-exam-layout">
              <div className="learning-exam-main">
                <section className="card detail-card learning-question-card">
                  <p className="learning-question-count">{index + 1} / {attempt.questions.length} · {labels.questions}</p>
                  <h2>{current.question}</h2>
                  {current.sign && <Sign kind={current.sign} />}{current.mediaId && <LearningAttachment id={current.mediaId} />}
                  <LearningVideo videoId={current.videoId} youtubeUrl={current.youtubeUrl} />
                  <div className="learning-options">
                    {current.options.map((option, choice) => (
                      <button key={choice} type="button" aria-pressed={attempt.answers[index] === choice} disabled={busy || remaining === 0}
                        onClick={() => void run(async () => showAttempt(await apiRequest<Attempt>(
                          `/student/learning/attempts/${attempt.id}/answer`, { body: { question: index, choice } },
                        ), performance.now()))}><strong>{'ABCD'[choice]}</strong><span>{option}</span></button>
                    ))}
                  </div>
                </section>
                <div className="learning-exam-actions">
                  <button className="learning-secondary" onClick={() => goToQuestion(index - 1)} disabled={index === 0}><ArrowLeft size={16} />{t.previous}</button>
                  <button className="learning-secondary" onClick={() => goToQuestion(index + 1)} disabled={index === attempt.questions.length - 1}>{t.next}<ArrowRight size={16} /></button>
                  <button className="button-primary" disabled={busy} onClick={() => {
                    if (window.confirm(t.submitConfirmation)) void run(async () => showAttempt(await apiRequest<Attempt>(
                      `/student/learning/attempts/${attempt.id}/submit`, { method: 'POST' },
                    ), performance.now()));
                  }}>{busy ? t.saving : t.submit}</button>
                </div>
              </div>
              <aside className="card detail-card learning-exam-palette" aria-label={labels.questions}>
                <h2>{labels.questions}</h2>
                <div className="learning-question-grid">
                  {attempt.questions.map((item, position) => <button type="button" key={item.question} aria-current={index === position ? 'step' : undefined}
                    data-answered={attempt.answers[position] !== undefined} onClick={() => goToQuestion(position)}>{position + 1}</button>)}
                </div>
              </aside>
            </div>
          </>}
        </> : data && <>
          <section className="learning-welcome">
            <div className="learning-welcome-copy">
              <h1>{t.title}</h1><p>{t.intro}</p>
              <button className="button-primary learning-welcome-action" type="button" onClick={() => {
                if (nextLesson) { setTab(nextLesson.category); openLesson(nextLesson); }
                else setTab('exams');
              }}>
                {nextLesson ? completed ? labels.continue : labels.start : t.mockExams}<ArrowRight size={18} />
              </button>
            </div>
            <div className="learning-welcome-art" aria-hidden="true">
              <span><Sign kind="LK_road_sign_PRS-01.svg.webp" /></span>
              <span><Sign kind="LK_road_sign_MNS-03.svg.webp" /></span>
              <span><Sign kind="LK_Road_sign_DWS-33.svg.webp" /></span>
            </div>
          </section>
          <div className="learning-progress card">
            <span className="learning-progress-icon"><ClipboardCheck size={23} aria-hidden="true" /></span>
            <div><strong>{labels.topicsRead}</strong><progress value={completed} max={data.lectures.length} aria-label={labels.topicsRead} /></div>
            <strong>{completed} / {data.lectures.length}</strong>
          </div>
          <div className="learning-tabs" role="group" aria-label={t.title}>
            {studyTabs.map(({ id, Icon }, index) => (
              <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
                <Icon size={19} aria-hidden="true" />{labels.tabs[index]}
              </button>
            ))}
            {data.categories?.map(({id,title}) => <button type="button" key={id} aria-pressed={tab===`custom-${id}`}
              onClick={() => setTab(`custom-${id}`)}><BookOpen size={19} aria-hidden="true" />{title}</button>)}
          </div>
          {tab !== 'exams' ? <section className="learning-material-group" data-kind={tab}>
            <h2>{studyTitle}</h2>
            <div className="learning-grid">
              {data.lectures.filter((item) => item.category === tab).map((item) => {
                const progress = data.reading.find(({ id }) => id === item.id);
                const illustration = item.cards.find(({ sign }) => sign)?.sign;
                const Icon = tab === 'instructions' ? CarFront : tab === 'signs' ? Signpost : BookOpen;
                return <button type="button" key={item.id} className="card learning-tile" onClick={() => openLesson(item)}>
                  <span className="learning-tile-icon">{illustration ? <Sign kind={illustration} /> : <Icon size={24} aria-hidden="true" />}</span>
                  <span className="learning-tile-copy">
                    <strong>{item.title}</strong>
                    <small>{progress?.readAt && <><Check size={14} aria-hidden="true" />{t.read}</>}
                      {!!progress?.activeSeconds && <><Clock3 size={14} aria-hidden="true" />{duration(progress.activeSeconds)}</>}</small>
                  </span>
                  <ChevronRight className="learning-tile-arrow" size={19} aria-hidden="true" />
                </button>;
              })}
            </div>
          </section> : <section className="learning-material-group">
            <h2>{t.mockExams}</h2>
            <div className="learning-exam-facts">
              <span><FileQuestion size={17} />{data.questionCount} {t.questions}</span>
              <span><Clock3 size={17} />{data.durationMinutes} {t.minutes}</span>
              <span><Check size={17} />{t.passMark} {data.passMark}</span>
            </div>
            <div className="learning-grid">
              {(data.papers ?? Array.from({ length:data.paperCount },(_,index) => ({ id:index+1,title:null }))).map(({ id:number,title }) => {
                const latest = data.attempts.find((item) => item.paperNumber === number);
                return <section className="card detail-card learning-paper" key={number}>
                  <h3 className="heading-with-icon"><span className="learning-paper-icon"><FileQuestion size={22} /></span>{title ?? `${t.paper} ${number}`}</h3>
                  {latest?.score != null && <p>{t.score} {latest.score} / {data.questionCount}</p>}
                  <div className="learning-exam-actions">
                    <button type="button" className="button-primary" disabled={busy} onClick={() => openPaper(number, latest && !latest.submittedAt ? latest.id : undefined)}>
                      {latest && !latest.submittedAt ? t.resume : t.start}
                    </button>
                    {latest?.submittedAt && <button type="button" className="learning-secondary" disabled={busy} onClick={() => openPaper(number, latest.id)}>{t.results}</button>}
                  </div>
                </section>;
              })}
            </div>
          </section>}
          <ExamAttempts title={student.learning.medium === 'si' ? 'නිල ලිඛිත පරීක්ෂණය' : student.learning.medium === 'ta' ? 'உத்தியோகபூர்வ எழுத்துத் தேர்வு' : 'Official written exam'} attempts={student.exams.written} medium={student.learning.medium} />
        </>}
      {student.learning.mode === 'study' && <a className="text-link learning-credits" href="/road-signs/credits.html">{creditLabels[student.learning.medium]}</a>}
    </div>
  );
}
