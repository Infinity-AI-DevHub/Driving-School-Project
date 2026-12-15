
import { LocalText } from '../../../features/localization/locale';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { Lessons } from '../../../features/learner/lessons';
import { Theory } from '../../../features/learner/theory';
import { Profile, Progress } from '../../../features/learner/records';

const sections = {
  lessons: () => <Suspense fallback={<h1><LocalText text={"My lessons"} /></h1>}><Lessons /></Suspense>,
  theory: Theory,
  progress: Progress,
  profile: Profile,
};

export function generateStaticParams() {
  return Object.keys(sections).map((section) => ({ section }));
}

export const dynamicParams = false;

export default async function LearnerSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!Object.hasOwn(sections, section)) notFound();

  const Section = sections[section as keyof typeof sections];
  return <Section />;
}
