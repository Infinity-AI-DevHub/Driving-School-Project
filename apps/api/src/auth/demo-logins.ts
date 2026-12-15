import { config } from '../infrastructure/config';

const staffAliases = new Map([
  ['admin', 'owner@ruwansiri.example'],
  ['front_desk', 'front-desk@ruwansiri.example'],
  ['main_office', 'main-office@ruwansiri.example'],
  ['instructor', 'instructor@ruwansiri.example'],
]);

const studentAliases = new Map([
  ['student', '700000051'],
  ['practical_student', '0700000912'],
]);

export function staffLoginIdentifier(value: string) {
  return config.DEMO_LOGIN_ENABLED === 'true' ? staffAliases.get(value.trim().toLowerCase()) ?? value : value;
}

export function studentLoginIdentifier(value: string) {
  return config.DEMO_LOGIN_ENABLED === 'true' ? studentAliases.get(value.trim().toLowerCase()) ?? value : value;
}
