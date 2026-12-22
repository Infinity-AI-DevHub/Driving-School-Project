export type ExamAttempt = { date: string; result: 'Scheduled' | 'Passed' | 'Failed' | 'Absent' | 'Cancelled'; marks?: number; reason?: string };

export type StudentProfile = {
  name: string;
  learning: { medium: 'en' | 'si' | 'ta'; mode: 'study' | 'awaiting_retest' | 'passed' };
  branch: string;
  vehicleClasses: string;
  registeredOn: string;
  reference: string;
  cardIssued: boolean;
  payments?: { total: number | null; paid: number; balance: number | null };
  licenceIssuedOn?: string | null;
  exams: { written: ExamAttempt[]; practical: ExamAttempt[]; retestOn: string | null };
};
