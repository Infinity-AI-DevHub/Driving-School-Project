import { z } from 'zod';

export const documentType = z.enum(['photos','birth_certificate','nic_copy','licence_copy','medical_certificate','gs_certificate','service_letter']);
export type DocumentType = z.infer<typeof documentType>;
type Requirements = { hasLicence: boolean | number; requiresGs: boolean | number; requiresServiceLetter: boolean | number };

export function requiredDocuments(learner: Requirements): DocumentType[] {
  return documentType.options.filter((type) => {
    if (type === 'licence_copy') return Boolean(learner.hasLicence);
    if (type === 'gs_certificate') return Boolean(learner.requiresGs);
    if (type === 'service_letter') return Boolean(learner.requiresServiceLetter);
    return true;
  });
}
