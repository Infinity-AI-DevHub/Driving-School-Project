import type { DmtRepository } from './dmt-repository';
import type { RegistrationRepository } from './repository';

export async function issuedCard(registrations: RegistrationRepository, dmt: DmtRepository, branchId: string, id: string) {
  const card = await registrations.getIssuedCard(branchId, id);
  const { details } = await dmt.get(branchId, id);
  const dates = (attempts: typeof details.written) => attempts
    .filter(({ result }) => result !== 'Cancelled').slice(0, 3).map(({ date }) => date);

  return {
    ...card,
    dmt: { reference: details.reference, writtenDates: dates(details.written), practicalDates: dates(details.practical), retestOn: details.retestOn },
  };
}
