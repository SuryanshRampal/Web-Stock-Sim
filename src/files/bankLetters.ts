// Writes the letter, title and risks for a bank's annual report. Every sentence is
// chosen by what the accounts say, so the words are always true.
//
// The boss decides what to mention. A plain boss brings up bad news. A proud boss
// leaves it out, as many real ones do, and it has to be found in the tables. Neither
// style says anything about how healthy the bank is.

import type { Bank } from '../engine/bank.ts'
import type { Economy } from '../engine/economy.ts'
import { randomWhole, type RandomSource } from '../engine/random.ts'
import type { Report, YearView } from './bankPages.ts'
import { crore, percent, rupees, type Look, type Words } from './pages.ts'

const one = percent(1)
const two = percent(2)

// The years are the three shown in the report, oldest first.
function writeBankWords(bank: Bank, economy: Economy, yearIndex: number, years: YearView[]): Words {
  const [oldest, last, now] = years
  // The same bank and year always get the same wording.
  const random: RandomSource = { randomState: bank.opening.grossLoans + yearIndex * 1000 }
  const pick = <T>(choices: T[]) => choices[randomWhole(random, 0, choices.length - 1)]

  const lastQuarter = yearIndex * 4 + 3
  const r = now.ratios
  const before = last.ratios
  const profit = now.year.profit
  const profitChange = (profit / last.year.profit - 1) * 100
  const profitRose = profit > last.year.profit
  const loanGrowth = (now.year.grossLoans / last.year.grossLoans - 1) * 100
  const badLoansChange = r.badLoans - before.badLoans
  const coverChange = r.cover - before.cover
  const lateShare = (i: number) => (bank.lateLoans[i] / bank.quarters[i].grossLoans) * 100
  const late = lateShare(lastQuarter)
  const lateBefore = lateShare(lastQuarter - 4)
  const oneOff = now.year.oneOff
  const bigFailure = bank.bigFailures.slice(lastQuarter - 3, lastQuarter + 1).reduce((a, b) => a + b, 0)
  const rate = economy.quarters[lastQuarter].interestRate
  const rateBefore = economy.quarters[lastQuarter - 4].interestRate
  const slowEconomy = economy.quarters[lastQuarter].growth < 6
  const fast = loanGrowth > 17
  const companyShare = (bank.loanMix.Companies * (100 - r.unsecured)) / 100

  return bank.bossStyle === 'plain' ? plain() : proud()

  function plain(): Words {
    const title = !profitRose ? 'A harder year, and what it showed us'
      : fast ? 'We grew quickly, and that needs watching'
      : badLoansChange < -0.15 ? 'Slowly putting things right'
      : pick(['We would rather be careful than quick', 'A year of ordinary, patient work'])

    const letter = ['Dear shareholders,']
    letter.push([
      profit < 0
        ? `Your bank made a loss of ₹${crore(-profit)} crore this year.`
        : `Your bank earned a profit of ₹${crore(profit)} crore this year, ${one(Math.abs(profitChange))} ${profitRose ? 'more' : 'less'} than last year.`,
      oneOff > 0 && `This includes ₹${crore(oneOff)} crore, before tax, from selling a stake in our insurance business. That will not be repeated.`,
      r.dividend > 0 ? `The Board recommends a dividend of ₹${rupees(r.dividend)} a share.` : 'The Board has decided not to pay a dividend.',
    ].filter(Boolean).join(' '))

    letter.push(
      fast ? `Our loans grew ${one(loanGrowth)}, much faster than the economy. It takes two or three years to find out how good new loans are, so please don’t judge these by one year’s profit.`
      : loanGrowth < 9 ? `Our loans grew only ${one(loanGrowth)}. Some of our competitors grew faster. We lent less because we wanted to be surer of being repaid.`
      : `Our loans grew ${one(loanGrowth)}. ${pick(['We are often asked why we don’t grow faster. Lending money is easy. Getting it back is the hard part.', 'That is a pace we think we can manage well.'])}`)

    letter.push([
      bigFailure > 0 && `One large company failed during the year, owing us ₹${crore(bigFailure)} crore. We did not see it coming.`,
      badLoansChange > 0.08 ? `Bad loans rose from ${two(before.badLoans)} to ${two(r.badLoans)} of all loans.`
      : badLoansChange < -0.08 ? `Bad loans fell from ${two(before.badLoans)} to ${two(r.badLoans)} of all loans.`
      : `Bad loans were ${two(r.badLoans)} of all loans, about the same as last year.`,
      late - lateBefore > 0.2 && `${badLoansChange > 0.08 ? 'Loans with late payments also rose' : 'But loans with late payments rose'}, to ${two(late)} of all loans. Some of these may turn bad.`,
      coverChange < -1.5 ? `We have set aside ${one(r.cover)} of the value of our bad loans, down from ${one(before.cover)}. That leaves us with less protection.`
      : coverChange > 1.5 ? `We raised the money set aside for them from ${one(before.cover)} to ${one(r.cover)} of their value. That lowers profit today, but makes us safer.`
      : `We have set aside ${one(r.cover)} of the value of our bad loans.`,
    ].filter(Boolean).join(' '))

    letter.push([
      rate > rateBefore ? `The Reserve Bank raised its main rate from ${two(rateBefore)} to ${two(rate)} over the year. Our customers pay more for their loans, and some will find that hard.`
      : rate < rateBefore ? `The Reserve Bank cut its main rate from ${two(rateBefore)} to ${two(rate)} over the year. We earn less on loans soon after a cut, while our deposits take longer to get cheaper.`
      : `The Reserve Bank’s main rate ended the year where it began, at ${two(rate)}.`,
      slowEconomy && 'The economy also slowed, which makes it harder for people to repay.',
    ].filter(Boolean).join(' '))

    letter.push(pick(['We can’t tell you what next year will bring. We can only tell you what we did with your money this year.', 'We don’t know what interest rates or oil prices will do next. We try to run a bank that doesn’t depend on guessing them.']))
    letter.push('Thank you for your trust.')
    return { motto: pick(['Steady by choice', 'Careful with your money', 'Banking, explained plainly']), letterTitle: title, letter, risks: risks() }
  }

  function proud(): Words {
    const best = profit > last.year.profit && profit > oldest.year.profit
    const title = !profitRose ? pick(['Building for the next ten years', 'Investing in tomorrow'])
      : fast ? 'A bigger bank for a bigger India'
      : badLoansChange < -0.15 ? 'Our comeback is under way'
      : pick(['Another year of progress', 'Moving forward with confidence'])

    const letter = ['Dear shareholders,']
    const dividend = r.dividend > before.dividend ? `a higher dividend of ₹${rupees(r.dividend)} a share` : `a dividend of ₹${rupees(r.dividend)} a share`
    letter.push([
      profitRose ? `This was a strong year for your bank. Profit rose ${one(profitChange)} to ₹${crore(profit)} crore${best ? ', our highest in three years' : ''}.`
      : profit > 0 ? `This was a year of building for the future, and your bank earned a profit of ₹${crore(profit)} crore.`
      : 'This was a year of building for the future.',
      r.dividend > 0 && `The Board recommends ${dividend}.`,
    ].filter(Boolean).join(' '))

    letter.push(fast
      ? `Our loans grew ${one(loanGrowth)}. Millions of Indians are borrowing for the first time, and we want to be the bank they remember. Personal loans and credit cards are now ${one(r.unsecured)} of our loans.`
      : `Our loans grew ${one(loanGrowth)}, as families and businesses across the country chose us.`)

    // Mentions only what got better, strongest first.
    const better = [
      { by: (r.margin - before.margin) * 10, text: `Our lending margin improved to ${two(r.margin)}.` },
      { by: before.costToIncome - r.costToIncome, text: `Running costs fell from ${one(before.costToIncome)} to ${one(r.costToIncome)} of income.` },
      { by: r.returnOnEquity - before.returnOnEquity, text: `Return on equity rose to ${one(r.returnOnEquity)}.` },
      { by: r.lowCost - before.lowCost, text: `Low-cost deposits rose to ${one(r.lowCost)} of the total.` },
      { by: coverChange / 3, text: `We have now set aside ${one(r.cover)} of the value of our bad loans, up from ${one(before.cover)}.` },
      { by: r.coreCapital - before.coreCapital, text: `Our core capital grew stronger, to ${one(r.coreCapital)}.` },
    ].filter((item) => item.by > 0.15).sort((a, b) => b.by - a.by).slice(0, 2)
    letter.push(better.length > 0
      ? `We are proud of how this was done. ${better.map((item) => item.text).join(' ')}`
      : 'Our teams worked hard for customers in a changing market, and we thank every one of them.')

    letter.push(
      badLoansChange < -0.08 ? `The quality of our loans improved too. Bad loans fell from ${two(before.badLoans)} to ${two(r.badLoans)} of all loans.`
      : r.badLoans < 2.4 ? `Bad loans remain well under control, at ${two(r.badLoans)} of all loans.`
      : `We are dealing firmly with problem loans, which ended the year at ${two(r.badLoans)} of all loans.`)
    if (profitRose && (slowEconomy || rate > rateBefore)) {
      letter.push(`We did all this in a year when ${slowEconomy ? 'the economy slowed' : 'interest rates rose'}.`)
    }
    letter.push(pick(['We enter the new year with energy and ambition. India’s story is still young, and we intend to be at the heart of it.', 'The best is still ahead of us, and we are ready for it.']))
    letter.push('Thank you for growing with us.')
    return { motto: pick(['Growing faster, together', 'Leading the way', 'Made for a bigger India']), letterTitle: title, letter, risks: risks() }
  }

  // Both styles have to list their main risks, so this page is always worth reading.
  function risks(): Words['risks'] {
    const compared = two(r.newBadLoans) === two(before.newBadLoans) ? 'the same as last year' : `compared with ${two(before.newBadLoans)} last year`
    const all: { when: boolean; risk: [string, string] }[] = [
      { when: true, risk: ['Borrowers may not repay.', `${r.unsecured > 15 ? `Personal loans and cards have no property or vehicle behind them. They are ${one(r.unsecured)} of our loans, compared with ${one(oldest.ratios.unsecured)} two years ago. ` : ''}New bad loans were ${two(r.newBadLoans)} of all loans, ${compared}.`] },
      { when: r.loansToDeposits > 85.5, risk: ['Deposits may not keep up with lending.', `Our loans now equal ${one(r.loansToDeposits)} of our deposits, compared with ${one(oldest.ratios.loansToDeposits)} two years ago.`] },
      { when: r.coreCapital < 13.5 || oldest.ratios.coreCapital - r.coreCapital > 1.5, risk: ['We may need more capital.', `Core capital was ${one(r.coreCapital)}, compared with ${one(oldest.ratios.coreCapital)} two years ago. If it falls much further, we will have to lend more slowly or issue new shares.`] },
      { when: oldest.ratios.lowCost - r.lowCost > 1, risk: ['Deposits may cost more.', `Low-cost deposits fell from ${one(oldest.ratios.lowCost)} to ${one(r.lowCost)} of the total in two years. Fixed deposits cost us much more.`] },
      { when: true, risk: ['A large borrower may fail.', `Loans to companies are ${one(companyShare)} of our lending. One big failure can wipe out much of a quarter’s profit, and there may be no warning.`] },
      { when: true, risk: ['Interest rates may change.', 'Higher rates make it harder for customers to repay. Lower rates cut what we earn on loans sooner than what we pay on fixed deposits.'] },
      { when: true, risk: ['We may grow too slowly.', 'Faster competitors could win customers who are hard to win back later.'] },
    ]
    return all.filter((item) => item.when).slice(0, 4).map((item) => item.risk)
  }
}

// Puts everything together for one of the game's banks.
export function makeBankReport(bank: Bank, economy: Economy, look: Look, yearIndex: number): Report {
  return {
    accounts: bank,
    look,
    loanMix: bank.loanMix,
    words: (years) => writeBankWords(bank, economy, yearIndex, years),
    details: { lateLoans: bank.lateLoans, bigFailures: bank.bigFailures, owners: bank.owners },
  }
}
