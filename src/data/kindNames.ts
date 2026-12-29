import type { Kind } from '../engine/company.ts'

// What to call several companies in the same business, such as "other banks".
export const kindNames: Record<Kind, string> = {
  bank: 'banks', it: 'IT companies', group: 'big groups', oil: 'oil producers', pharma: 'medicine companies',
}
