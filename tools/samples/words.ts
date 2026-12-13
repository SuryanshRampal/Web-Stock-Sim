// The written parts of the two hand-made sample reports. Every figure is passed in from
// the accounts, so the words can't disagree with the tables.
//
// Like real letters to shareholders, each one tells the story the bank wants to tell.
// Anything it leaves out can still be found in the tables and notes.

import type { YearView } from '../../src/files/bankPages.ts'
import { crore, percent, rupees, type Words } from '../../src/files/pages.ts'

interface Facts {
  profit: string; profitGrowth: string; loanGrowth: string; depositGrowth: string; dividend: string
  badLoans: string; cover: string; margin: string; lowCost: string; lowCostBefore: string
  unsecured: string; unsecuredTwoYearsAgo: string; loansToDeposits: string; newBadLoans: string; newBadLoansBefore: string
  coreCapital: string; coreCapitalBefore: string; returnOnEquity: string; costToIncome: string; costToIncomeBefore: string
}

interface Sample {
  motto: string
  letterTitle: string
  letter: (f: Facts) => string[]
  risks: (f: Facts) => [string, string][]
  loanMix: Record<string, number>
}

export function writeWords(sample: Sample, [twoAgo, last, now]: YearView[]): Words {
  const one = percent(1)
  const two = percent(2)
  const growth = (after: number, before: number) => one((after / before - 1) * 100)
  const [r24, r25, r26] = [twoAgo.ratios, last.ratios, now.ratios]
  const facts: Facts = {
    profit: crore(now.year.profit), profitGrowth: growth(now.year.profit, last.year.profit),
    loanGrowth: growth(now.year.grossLoans, last.year.grossLoans),
    depositGrowth: growth(now.year.sheet.deposits, last.year.sheet.deposits),
    dividend: rupees(r26.dividend), badLoans: two(r26.badLoans), cover: one(r26.cover), margin: two(r26.margin),
    lowCost: one(r26.lowCost), lowCostBefore: one(r25.lowCost),
    unsecured: one(r26.unsecured), unsecuredTwoYearsAgo: one(r24.unsecured), loansToDeposits: one(r26.loansToDeposits),
    newBadLoans: two(r26.newBadLoans), newBadLoansBefore: two(r25.newBadLoans),
    coreCapital: one(r26.coreCapital), coreCapitalBefore: one(r25.coreCapital), returnOnEquity: one(r26.returnOnEquity),
    costToIncome: one(r26.costToIncome), costToIncomeBefore: one(r25.costToIncome),
  }
  return { motto: sample.motto, letterTitle: sample.letterTitle, letter: sample.letter(facts), risks: sample.risks(facts) }
}

export const hdbcSample: Sample = {
  motto: 'Steady by choice',
  letterTitle: 'We chose to grow at a pace we can explain',
  letter: (f) => [
    'Dear shareholders,',
    `Your bank earned a profit of ₹${f.profit} crore this year, ${f.profitGrowth} more than last year. The Board recommends a dividend of ₹${f.dividend} a share.`,
    `Our loans grew ${f.loanGrowth}. Some of our competitors grew much faster, and we are often asked why we did not. Demand for personal loans was strong all year, but at the prices on offer we did not think we were being paid enough for the risk. So we let some of that business go.`,
    `Deposits were harder to win. Savers moved money out of savings accounts and into fixed deposits that pay more, and our share of low-cost deposits slipped from ${f.lowCostBefore} to ${f.lowCost}. We expect this pressure to continue.`,
    `Bad loans ended the year at ${f.badLoans} of all loans. We have already set aside ${f.cover} of their value, a little more than last year. In a good year this looks too careful. We would rather have the money ready before it is needed.`,
    'We do not know what the coming year holds for interest rates or oil prices. We have tried to build a bank that does not depend on guessing them correctly.',
    'Thank you for your trust.',
  ],
  risks: (f) => [
    ['Borrowers may not repay.', `New bad loans were ${f.newBadLoans} of all loans this year, ${f.newBadLoans === f.newBadLoansBefore ? 'the same as' : `compared with ${f.newBadLoansBefore}`} last year. A weak economy would raise this.`],
    ['Deposits may cost more.', `Low-cost deposits are ${f.lowCost} of the total and have been falling. If this continues, our lending margin will shrink.`],
    ['Interest rates may change.', 'When rates fall, what we earn on loans drops sooner than what we pay on fixed deposits.'],
    ['We may grow too slowly.', 'Faster competitors could win customers who are hard to win back later.'],
  ],
  loanMix: { 'Home loans': 37, 'Vehicle loans': 14, 'Small businesses': 20, Companies: 29 },
}

export const icidiSample: Sample = {
  motto: 'Growing faster, together',
  letterTitle: 'A record year, and we are just getting started',
  letter: (f) => [
    'Dear shareholders,',
    `This was the best year in your bank’s recent history. Profit rose ${f.profitGrowth} to a record ₹${f.profit} crore, and the Board recommends a higher dividend of ₹${f.dividend} a share.`,
    `Our loans grew ${f.loanGrowth}, our fastest pace in three years. Millions of young Indians are borrowing for the first time, and we want to be the bank they remember. Personal loans and credit cards are now ${f.unsecured} of our loans, and most are approved on a phone within minutes.`,
    `That growth is also profitable. Our lending margin improved to ${f.margin}. Costs fell from ${f.costToIncomeBefore} to ${f.costToIncome} of income, as more of our customers moved to the app.`,
    `Bad loans remain well under control at ${f.badLoans} of all loans, and our return on equity was a healthy ${f.returnOnEquity}.`,
    'We enter the new year with strong momentum. India’s appetite for credit is still young, and we intend to lead.',
    'Thank you for growing with us.',
  ],
  risks: (f) => [
    ['Borrowers may not repay.', `Personal loans and cards have no property or vehicle behind them. They are now ${f.unsecured} of our loans, up from ${f.unsecuredTwoYearsAgo} two years ago. New bad loans were ${f.newBadLoans} of all loans, compared with ${f.newBadLoansBefore} last year.`],
    ['Deposits may not keep up with lending.', `Our loans now equal ${f.loansToDeposits} of our deposits. Low-cost deposits fell from ${f.lowCostBefore} to ${f.lowCost} of the total.`],
    ['We may need more capital.', `Core capital fell from ${f.coreCapitalBefore} to ${f.coreCapital} as loans grew. If growth continues at this pace, we may need to issue new shares.`],
    ['Interest rates may change.', 'Higher rates raise what we pay for deposits and make it harder for some customers to repay.'],
  ],
  loanMix: { 'Home loans': 34, 'Vehicle loans': 13, 'Small businesses': 24, Companies: 29 },
}
