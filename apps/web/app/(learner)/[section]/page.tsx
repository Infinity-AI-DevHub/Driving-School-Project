import { notFound, redirect } from 'next/navigation';

const sections = ['lessons', 'theory', 'progress', 'profile'];

export function generateStaticParams() {
  return sections.map(section => ({ section }));
}

export const dynamicParams = false;

export default async function LearnerSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sections.includes(section)) notFound();
  redirect(`/student/${section}`);
}
