import { LearningAdmin } from '../../../features/learning-admin/workspace';

// Serve current application assets on each visit after a deployment.
export const dynamic = 'force-dynamic';

export const metadata = { title:'Learning materials | Ruwansiri Driving School' };
export default function LearningPage() {
  return <LearningAdmin />;
}
