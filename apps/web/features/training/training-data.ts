export type TopicGroup = {id:string;title:string;children:{id:string;title:string;label:string}[]};
export type Plan = {
  code: string; label: string; lessons: number; paid: number; remaining: number;
  instructor: string | null; vehicle: string | null; instructorId: string | null; vehicleId: string | null;
};
export type DrivingPeriod = { id: string; topic: string; startedAt: string; endedAt: string | null; comments: string | null };
export type Booking = {
  plannedTopic?:string|null;
  periods?: DrivingPeriod[];
  id: string; registrationId?:string; vehicleId?:string; actualStart?:string|null; actualEnd?:string|null; manual?:number; slotId: string; cancelled: number; moved: number; canMove: number; classCode: string; instructor: string; instructorId: string; student: string; vehicle: string;
  startsAt: string; started: number; completed: number; canScan: number; topics: string[] | null; score: number | null; comments: string | null;
};

const formatter = new Intl.DateTimeFormat('en-LK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo' });
export function slotTime(iso: string) { return formatter.format(new Date(iso)); }
