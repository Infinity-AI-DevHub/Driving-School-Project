export const instructorTitles = {
  assistant: 'Assistant Instructor',
  instructor: 'Instructor',
  senior: 'Senior Instructor',
} as const;

export type InstructorTitle = keyof typeof instructorTitles;
