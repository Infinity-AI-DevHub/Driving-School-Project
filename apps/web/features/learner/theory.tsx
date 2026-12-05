'use client';

import { ArrowRight, BookOpen, CheckCircle2 } from 'lucide-react';
import { ExamAttempts } from '../student/sections';
import type { ExamAttempt } from '../student/student-data';
import { useState } from 'react';

const questions = [
  { prompt: 'What should you do before changing lanes?', answers: ['Check mirrors and blind spot, signal and move when safe', 'Signal only after moving', 'Rely on other drivers to slow down'], correct: 0, explanation: 'Check for traffic around you and signal your intention before moving when there is a safe gap.' },
  { prompt: 'How should you adjust your following distance in heavy rain?', answers: ['Keep the same distance', 'Increase the distance', 'Reduce the distance'], correct: 1, explanation: 'Wet roads can increase stopping distances. Allow more space to react and brake safely.' },
  { prompt: 'When should you fasten your seat belt?', answers: ['Only on a main road', 'After leaving the parking area', 'Before the vehicle moves'], correct: 2, explanation: 'Fasten your seat belt before setting off and check that passengers have done the same.' },
];

export function Theory({ written }: { written?: ExamAttempt[] } = {}) {
  const [step, setStep] = useState(-1);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const question = questions[step];
  const score = answers.filter((answer, index) => answer === questions[index].correct).length;

  return (
    <div className="detail-layout">
      <div className="page-heading"><h1>Theory</h1><p>Review road safety and the written exam requirements.</p></div>
      {step === -1 && (
        <>
          <section className="card detail-card">
            <span className="tile-icon purple"><BookOpen size={23} /></span>
            <h2>Road safety practice</h2>
            <p>Try three sample questions and review the explanations after submitting.</p>
            <button className="button-primary" onClick={() => setStep(0)}>Start sample quiz <ArrowRight size={16} /></button>
          </section>
          {written ? <ExamAttempts title="Written exam" attempts={written} /> : <section className="card detail-card">
            <h2>Written exam</h2>
            <p className="exam-state"><CheckCircle2 size={18} /> Passed in this sample account</p>
            <p>The full practice exam contains 40 questions with a pass mark of 30. Access closes after the official written exam is passed.</p>
          </section>}
        </>
      )}
      {question && (
        <form className="card detail-card" key={step} onSubmit={(event) => {
          event.preventDefault();
          if (selected === null) return;
          setAnswers([...answers, selected]);
          setSelected(null);
          setStep(step + 1);
        }}>
          <p className="quiz-count">Question {step + 1} of {questions.length}</p>
          <fieldset className="quiz-options">
            <legend>{question.prompt}</legend>
            {question.answers.map((answer, index) => (
              <label key={answer}><input type="radio" name="answer" checked={selected === index} onChange={() => setSelected(index)} />{answer}</label>
            ))}
          </fieldset>
          <button className="button-primary" disabled={selected === null}>{step + 1 === questions.length ? 'See results' : 'Next question'} <ArrowRight size={16} /></button>
        </form>
      )}
      {step === questions.length && (
        <section className="card detail-card">
          <h2>Sample score: {score} / {questions.length}</h2>
          <ol className="quiz-review">
            {questions.map((item, index) => (
              <li key={item.prompt}>
                <strong>{item.prompt}</strong><p>Your answer: {item.answers[answers[index]]}</p>
                <p><strong>{answers[index] === item.correct ? 'Correct.' : `Correct answer: ${item.answers[item.correct]}.`}</strong> {item.explanation}</p>
              </li>
            ))}
          </ol>
          <button className="button-primary" onClick={() => { setAnswers([]); setStep(0); }}>Try again</button>
        </section>
      )}
    </div>
  );
}
