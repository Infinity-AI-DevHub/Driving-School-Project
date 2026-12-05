import type { ReactNode } from 'react';
import { LearnerShell } from '../../features/learner/shell';

export default function LearnerLayout({ children }: { children: ReactNode }) {
  return <LearnerShell>{children}</LearnerShell>;
}
