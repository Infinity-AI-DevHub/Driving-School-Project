import type { DmtRepository } from './dmt-repository';
import type { RegistrationRepository } from './repository';

export async function issuedCard(registrations: RegistrationRepository, dmt: DmtRepository, branchId: string, id: string) {
  const card = await registrations.getIssuedCard(branchId, id);
  const [{details},payments] = await Promise.all([dmt.get(branchId,id),registrations.cardPayments(id)]);
  const dates = (attempts: typeof details.written) => attempts
    .filter(({ result }) => result !== 'Cancelled').slice(0, 3).map(({ date }) => date);

  return {
    ...card,payments,
    dmt: { reference: details.mtNumber ?? details.reference, permitNumber:details.permitNumber ?? null, writtenDates: dates(details.written), practicalDates: dates(details.practical), retestOn: details.retestOn },
  };
}
