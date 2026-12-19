export const media = ['en', 'si', 'ta'] as const;
export type Medium = typeof media[number];

export const questionCount = 40;
export const examMinutes = 60;
export const passMark = 30;
