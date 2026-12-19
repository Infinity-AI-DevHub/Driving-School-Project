import { z } from 'zod';

export const locationPin = z.object({
  lat: z.number().min(5.8).max(10),
  lng: z.number().min(79.4).max(82),
}).strict();
