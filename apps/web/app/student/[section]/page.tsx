export const dynamicParams = false;

export function generateStaticParams() {
  return ['lessons', 'theory', 'progress', 'profile'].map((section) => ({ section }));
}

export default function StudentSectionPage() {
  return null;
}
