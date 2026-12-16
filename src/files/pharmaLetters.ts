// Writes the letter, title and risks for a medicine company's annual report. Every sentence
// is chosen by what the accounts say, so the words are always true.
//
// As with the other companies, a plain boss brings up bad news, and a proud boss leaves it
// out for you to find in the tables. Neither style says how healthy the company is.

import { getPharmaWorkYears, type PharmaCompany, type PharmaWork } from '../engine/pharmaCompany.ts'
import { randomWhole, type RandomSource } from '../engine/random.ts'
import { moreOrLess, one, whole, type IndustryReport, type YearView } from './industryPages.ts'
import { crore, rupees, type Look, type Words } from './pages.ts'
import { daysToPay, pharmaBusiness, researchShare } from './pharmaPages.ts'

// The years are the three shown in the report, oldest first.
function writePharmaWords(company: PharmaCompany, yearIndex: number, years: YearView[]): Words {
  const [oldest, last, now] = years
  const [oldestWork, lastWork, work] = getPharmaWorkYears(company).slice(yearIndex - 2, yearIndex + 1)
  // The same company and year always get the same wording.
  const random: RandomSource = { randomState: company.opening.sheet.equity + yearIndex * 1000 }
  const pick = <T>(choices: T[]) => choices[randomWhole(random, 0, choices.length - 1)]

  const r = now.ratios
  const { profit, oneOff, revenue, income } = now.year
  const inYear = (amounts: number[]) => amounts.slice(yearIndex * 4, yearIndex * 4 + 4).reduce((total, amount) => total + amount, 0)
  const sentBack = inYear(company.writeOffs)
  const failed = inYear(company.failures)
  const approval = inYear(company.approvals) > 0
  const factoryTrouble = inYear(company.factoryCuts) > 0
  const copied = inYear(company.copied) > 0
  const profitChange = (profit / last.year.profit - 1) * 100
  const profitRose = profit > last.year.profit
  const salesChange = (revenue / last.year.revenue - 1) * 100
  const usChange = (work.dollars / lastWork.dollars - 1) * 100
  const indiaChange = (income.India / last.year.income.India - 1) * 100
  const ownNewChange = (income['The US, new medicines of our own'] / last.year.income['The US, new medicines of our own'] - 1) * 100
  const research = researchShare(work, now.year)
  const researchChange = research - researchShare(lastWork, last.year)
  const days = daysToPay(now.year, 4)
  const daysChange = days - daysToPay(last.year, 4)
  const leansOnOne = work.biggestShare > 13

  return company.bossStyle === 'plain' ? plain() : proud()

  function plain(): Words {
    const title = copied ? 'The end of a very good medicine'
      : leansOnOne && profitRose ? 'One medicine did much of the work'
      : work.problems > lastWork.problems + 3 ? 'Our factories have to do better'
      : researchChange > 0.5 ? 'Paying today for tomorrow’s medicines'
      : !profitRose ? 'A harder year'
      : pick(['Steady work, and patience', 'An honest look at the year'])

    const letter = ['Dear shareholders,']
    letter.push([
      `Your company earned a profit of ₹${crore(profit)} crore this year, ${moreOrLess(profitChange)}. Revenue was ${moreOrLess(salesChange)}.`,
      oneOff > 0 && `The profit includes ₹${crore(oneOff)} crore, before tax, from a sale that will not be repeated.`,
      r.dividend > 0 && `The Board recommends a dividend of ₹${rupees(r.dividend)} a share.`,
    ].filter(Boolean).join(' '))

    letter.push([
      `Sales in India were ${moreOrLess(indiaChange)}. In the US, we sold medicines worth $${whole(work.dollars)} million, ${moreOrLess(usChange)}.`,
      copied ? 'Other companies may now copy our biggest medicine there. The extra profit it brought us is going, and it will not come back.'
        : leansOnOne && `One copied medicine brought in ${one(work.biggestShare)} of our US sales. When more companies are allowed to sell it, most of that will disappear.`,
    ].filter(Boolean).join(' '))

    letter.push([
      `We spent ₹${crore(work.research)} crore on research, or ${one(research)} of our revenue.`,
      researchChange < -0.3 && 'That is a smaller share than last year. It helped this year’s profit, and it means fewer new medicines later.',
      researchChange > 0.3 && 'That is a larger share than last year. It lowers our profit now, and most of it won’t pay off for years, if it ever does.',
      approval && 'The US regulator approved an important new medicine of ours.',
      failed > 0 && `We also gave up on a medicine that failed in testing. That cost ₹${crore(failed)} crore.`,
    ].filter(Boolean).join(' '))

    letter.push([
      work.problems === 0 ? 'Inspectors have no open questions about our factories.'
        : `Inspectors found problems in our factories, and ${work.problems === 1 ? 'one is' : `${whole(work.problems)} are`} still open, compared with ${whole(lastWork.problems)} a year ago.`,
      factoryTrouble && 'One visit by US inspectors went badly, and we lost sales because of it.',
      daysChange > 2.5 && `Customers now take ${whole(days)} days to pay us, ${whole(daysChange)} more than last year. Some of what we sold may still be sitting on their shelves.`,
      sentBack > 0 && `Shops sent back ₹${crore(sentBack)} crore of medicines that we had counted as sold. We should not have sent them so many.`,
    ].filter(Boolean).join(' '))

    letter.push(pick([
      'A new medicine takes about ten years to make. Please judge us by what is on the way, and not only by this year’s profit.',
      'Most medicines that are tested never reach a patient. We can’t tell you which of ours will.',
    ]))
    letter.push('Thank you for your trust.')
    return { motto: pick(['Medicine people can rely on', 'Careful work, every day', 'Made with care']), letterTitle: title, letter, risks: risks() }
  }

  function proud(): Words {
    const best = profitRose && profit > oldest.year.profit
    const title = !profitRose ? pick(['Strong foundations for the future', 'Ready for what comes next'])
      : pick(['Healthier lives, everywhere', 'Another year of caring for millions', 'Bringing medicine to the world'])

    const letter = ['Dear shareholders,']
    const dividend = r.dividend > last.ratios.dividend ? `a higher dividend of ₹${rupees(r.dividend)} a share` : `a dividend of ₹${rupees(r.dividend)} a share`
    letter.push([
      profitRose ? `This was a proud year for your company. Profit rose ${one(profitChange)} to ₹${crore(profit)} crore${best ? ', our highest in three years' : ''}.`
        : `In a changing world, your company earned a profit of ₹${crore(profit)} crore.`,
      r.dividend > 0 && `The Board recommends ${dividend}.`,
    ].filter(Boolean).join(' '))
    letter.push(`Patients in India and around the world used ₹${crore(revenue)} crore of our medicines${salesChange > 1 ? `, ${one(salesChange)} more than last year` : ''}.`)

    // Mentions only what got better, strongest first.
    const better = [
      { by: usChange / 5, text: `Our US sales grew ${one(usChange)}, to $${whole(work.dollars)} million.` },
      { by: (indiaChange - 8) / 2, text: `Sales in India grew ${one(indiaChange)}.` },
      { by: (ownNewChange - 8) / 4, text: `New medicines of our own sold ${one(ownNewChange)} more in the US.` },
      { by: approval ? 3 : 0, text: 'The US regulator approved an important new medicine of ours.' },
      { by: r.margin - last.ratios.margin, text: `Our operating margin improved to ${one(r.margin)}.` },
      { by: researchChange * 2, text: `We invested ₹${crore(work.research)} crore in research, a larger share of revenue than last year.` },
      { by: (lastWork.problems - work.problems) / 3, text: 'Fewer questions from inspectors are open at our factories than a year ago.' },
    ].filter((item) => item.by > 0.2).sort((a, b) => b.by - a.by).slice(0, 2)
    letter.push(better.length > 0
      ? `We are proud of what our people achieved. ${better.map((item) => item.text).join(' ')}`
      : 'Our people in laboratories, factories and clinics work every day for the patients who need them, and we thank every one of them.')

    letter.push(`We have ${whole(work.waiting)} medicines waiting for approval in the US, and ${whole(work.approved)} were approved this year.`)
    letter.push(pick(['The world needs good medicine at a fair price, and we intend to provide it.', 'There are many illnesses without an answer yet, and our scientists are working on them.']))
    letter.push('Thank you for being part of our journey.')
    return { motto: pick(['Health for everyone', 'Science with heart', 'For a healthier tomorrow']), letterTitle: title, letter, risks: risks() }
  }

  // Both styles have to list their main risks, so this page is always worth reading.
  function risks(): Words['risks'] {
    const daysTwoAgo = daysToPay(oldest.year, 4)
    const all: { when: boolean; risk: [string, string] }[] = [
      { when: leansOnOne, risk: ['We depend on one medicine in the US.', `Our biggest copied medicine brought in ${one(work.biggestShare)} of our US sales, compared with ${one(oldestWork.biggestShare)} two years ago. It earns so much because few others may sell it. We don’t know when that will change.`] },
      { when: true, risk: ['Inspectors may stop our sales.', `US inspectors can visit our factories at any time. ${work.problems === 0 ? 'No problems are open today' : `${whole(work.problems)} of the problems they found ${work.problems === 1 ? 'is' : 'are'} still open`}, compared with ${whole(oldestWork.problems)} two years ago. Until a factory is in order, its medicines may be kept out of the US.`] },
      { when: true, risk: ['New medicines may not arrive.', `We spent ${one(research)} of our revenue on research, compared with ${one(researchShare(oldestWork, oldest.year))} two years ago. ${whole(work.waiting)} medicines are waiting for US approval, compared with ${whole(oldestWork.waiting)} then. Most tests fail.`] },
      { when: days > daysTwoAgo + 3, risk: ['Customers may not pay, or may send medicines back.', `They now take ${whole(days)} days to pay, compared with ${whole(daysTwoAgo)} two years ago. They may be holding more of our medicine than they can sell.`] },
      { when: true, risk: ['The US may change its rules.', `The US brings in ${one(((income['The US, copies of older medicines'] + income['The US, new medicines of our own']) / revenue) * 100)} of our revenue. A tax on imported medicines, or pressure on prices, would cost us quickly.`] },
      { when: true, risk: ['Prices keep falling.', 'A copied medicine gets cheaper every year as more companies sell it. We have to keep bringing new ones just to stay where we are.'] },
      { when: true, risk: ['The Indian government limits some prices.', 'It sets the highest price we may charge for many important medicines, and it can add more of them to the list.'] },
    ]
    return all.filter((item) => item.when).slice(0, 5).map((item) => item.risk)
  }
}

// Puts everything together for one of the game's medicine companies.
export function makePharmaReport(company: PharmaCompany, look: Look, yearIndex: number): IndustryReport<PharmaWork> {
  return { company, look, business: pharmaBusiness(company), words: (years) => writePharmaWords(company, yearIndex, years) }
}
