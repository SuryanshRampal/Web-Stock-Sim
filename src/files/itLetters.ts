// Writes the letter, title and risks for an IT company's annual report. Every sentence is
// chosen by what the accounts say, so the words are always true.
//
// As with the banks, a plain boss brings up bad news, and a proud boss leaves it out for
// you to find in the tables. Neither style says how healthy the company is.

import type { Economy } from '../engine/economy.ts'
import type { ItCompany } from '../engine/itCompany.ts'
import { randomWhole, type RandomSource } from '../engine/random.ts'
import type { ItReport, ItYearView } from './itPages.ts'
import { crore, percent, rupees, type Look, type Words } from './pages.ts'

const one = percent(1)
const times = (value: number) => `$${value.toFixed(2)}`
const days = (value: number) => `${value.toFixed(0)} days`

// The years are the three shown in the report, oldest first.
function writeItWords(company: ItCompany, economy: Economy, yearIndex: number, years: ItYearView[]): Words {
  const [oldest, last, now] = years
  // The same company and year always get the same wording.
  const random: RandomSource = { randomState: company.opening.orderBook + yearIndex * 1000 }
  const pick = <T>(choices: T[]) => choices[randomWhole(random, 0, choices.length - 1)]

  const r = now.ratios
  const before = last.ratios
  const { profit, cancelled, oneOff } = now.year
  const writeOffs = company.writeOffs.slice(yearIndex * 4, yearIndex * 4 + 4).reduce((a, b) => a + b, 0)
  const profitChange = (profit / last.year.profit - 1) * 100
  const profitRose = profit > last.year.profit
  const growth = (now.year.dollarRevenue / last.year.dollarRevenue - 1) * 100
  const revenueChange = (now.year.revenue / last.year.revenue - 1) * 100
  const dealsChange = (now.year.newDeals / last.year.newDeals - 1) * 100
  const bookChange = (now.year.orderBook / last.year.orderBook - 1) * 100
  const slowWorld = economy.quarters[yearIndex * 4 + 3].worldGrowth < 1
  const bigClient = r.biggestClient > 12
  const peopleText = now.year.people.toLocaleString('en-IN')

  return company.bossStyle === 'plain' ? plain() : proud()

  function plain(): Words {
    const title = !profitRose ? 'A harder year, and what it showed us'
      : bookChange < -2 ? 'A good year for profit, and a weak one for new work'
      : bigClient ? 'Growing, with more of our eggs in one basket'
      : growth > 9 ? 'A fast year, and the work of keeping up'
      : pick(['Doing the ordinary things well', 'Good work, done on time'])

    const letter = ['Dear shareholders,']
    letter.push([
      `Your company earned a profit of ₹${crore(profit)} crore this year, ${one(Math.abs(profitChange))} ${profitRose ? 'more' : 'less'} than last year.`,
      oneOff > 0 && `This includes ₹${crore(oneOff)} crore, before tax, from selling an office building. That will not be repeated.`,
      r.dividend > 0 && `The Board recommends a dividend of ₹${rupees(r.dividend)} a share.`,
    ].filter(Boolean).join(' '))

    letter.push(revenueChange > 0 && growth < 0
      ? `In rupees our revenue rose ${one(revenueChange)}, but that is only because the rupee got weaker. In dollars, which is how most clients pay us, it fell ${one(-growth)}.`
      : `In dollars, our revenue ${growth < 0 ? 'fell' : 'rose'} ${one(Math.abs(growth))}. ${growth > 9 ? 'Growing this fast means hiring in a hurry, and that has its own risks.' : pick(['We look at dollars, because a weaker rupee can make a slow year look like a fast one.', 'We would rather grow with clients who stay than chase every contract.'])}`)

    letter.push([
      cancelled > 0 && 'Our biggest client cut back during the year. We did not see it coming.',
      r.dealsWon < 1
        ? `We won ${times(r.dealsWon)} of new work for every $1 of work we finished. That means there is less waiting for us than a year ago.`
        : `We won ${times(r.dealsWon)} of new work for every $1 of work we finished, so there is still plenty to do.`,
      dealsChange < -5 ? 'We won fewer deals than last year, and that usually shows up in revenue later.' : false,
    ].filter(Boolean).join(' '))

    letter.push([
      r.leaving - before.leaving > 0.8 ? `More of our people left: ${one(r.leaving)} of them, compared with ${one(before.leaving)} last year. Replacing them takes time, and clients notice.`
      : r.leaving - before.leaving < -0.8 ? `Fewer of our people left: ${one(r.leaving)} of them, compared with ${one(before.leaving)} last year.`
      : `We ended the year with ${peopleText} people, and ${one(r.leaving)} left during it.`,
      r.unbilledDays - before.unbilledDays > 1.5 && `Work we have done but not yet billed rose from ${days(before.unbilledDays)} to ${days(r.unbilledDays)} of revenue. We need to agree bills with clients sooner.`,
      writeOffs > 0 && `We gave up on ₹${crore(writeOffs)} crore of work that clients did not agree to pay for.`,
    ].filter(Boolean).join(' '))

    if (slowWorld) letter.push('The countries where most of our clients live are growing slowly, and some clients are putting off new projects.')
    letter.push(pick([
      'We can’t tell you how much our clients will spend next year. Most of them don’t know yet either.',
      'New technology will change how our work is done. We don’t know how fast, and we would be wary of anyone who says they do.',
    ]))
    letter.push('Thank you for your trust.')
    return { motto: pick(['Work you can rely on', 'We finish what we start', 'Technology, explained plainly']), letterTitle: title, letter, risks: risks() }
  }

  function proud(): Words {
    const best = profitRose && profit > oldest.year.profit
    const title = !profitRose ? pick(['Investing in the next wave', 'Getting ready for what comes next'])
      : growth > 9 ? 'The partner the world is choosing'
      : pick(['Another year of progress', 'Building the future with our clients'])

    const letter = ['Dear shareholders,']
    const dividend = r.dividend > before.dividend ? `a higher dividend of ₹${rupees(r.dividend)} a share` : `a dividend of ₹${rupees(r.dividend)} a share`
    letter.push([
      profitRose ? `This was a strong year for your company. Profit rose ${one(profitChange)} to ₹${crore(profit)} crore${best ? ', our highest in three years' : ''}.`
      : `This was a year of investing in the future, and your company earned a profit of ₹${crore(profit)} crore.`,
      r.dividend > 0 && `The Board recommends ${dividend}.`,
    ].filter(Boolean).join(' '))

    letter.push(revenueChange > 0
      ? `Our revenue grew ${one(revenueChange)} to ₹${crore(now.year.revenue)} crore. ${bigClient ? 'Our largest clients trust us with more of their work every year.' : 'Clients across the world trust us with the systems they depend on.'}`
      : `Clients across the world trusted us with ₹${crore(now.year.revenue)} crore of work.`)

    // Mentions only what got better, strongest first.
    const better = [
      { by: r.margin - before.margin, text: `Our operating margin improved to ${one(r.margin)}.` },
      { by: dealsChange / 6, text: `We won ${one(dealsChange)} more new work than last year.` },
      { by: before.leaving - r.leaving, text: `Fewer people left us, at ${one(r.leaving)} of our team.` },
      { by: r.busy - before.busy, text: `We made better use of our talent, with ${one(r.busy)} of our people busy on client work.` },
      { by: (r.returnOnEquity - before.returnOnEquity) / 2, text: `Return on equity rose to ${one(r.returnOnEquity)}.` },
    ].filter((item) => item.by > 0.2).sort((a, b) => b.by - a.by).slice(0, 2)
    letter.push(better.length > 0
      ? `We are proud of how this was done. ${better.map((item) => item.text).join(' ')}`
      : `Our ${peopleText} people worked hard for clients in a changing market, and we thank every one of them.`)

    letter.push(`We end the year with an order book of $${now.year.orderBook.toLocaleString('en-IN')} million.${bookChange > 2 ? ` That is ${one(bookChange)} more than a year ago.` : ''}`)
    if (profitRose && slowWorld) letter.push('We did all this in a year when the world economy slowed.')
    letter.push(pick(['Every company is becoming a technology company, and we intend to be there when they do.', 'The best is still ahead of us, and we are ready for it.']))
    letter.push('Thank you for growing with us.')
    return { motto: pick(['Ready for what’s next', 'Leading the way', 'Where the future gets built']), letterTitle: title, letter, risks: risks() }
  }

  // Both styles have to list their main risks, so this page is always worth reading.
  function risks(): Words['risks'] {
    const all: { when: boolean; risk: [string, string] }[] = [
      { when: r.biggestClient > 10 || r.biggestClient - oldest.ratios.biggestClient > 1.5, risk: ['We depend on one large client.', `Our biggest client is ${one(r.biggestClient)} of our revenue, compared with ${one(oldest.ratios.biggestClient)} two years ago. If it leaves or cuts back, we can’t replace it quickly.`] },
      { when: true, risk: ['Clients may sign fewer deals.', `We won ${times(r.dealsWon)} of new work for every $1 we finished, compared with ${times(before.dealsWon)} last year. Below $1, the work waiting for us shrinks, and revenue follows some months later.`] },
      { when: r.leaving > 14.5 || r.leaving - oldest.ratios.leaving > 1.5, risk: ['Our people may leave.', `${one(r.leaving)} of our people left this year, compared with ${one(oldest.ratios.leaving)} two years ago. New people cost more, and take time to learn a client’s business.`] },
      { when: r.unbilledDays - oldest.ratios.unbilledDays > 1.5, risk: ['Clients may not agree with our bills.', `Work done but not yet billed is worth ${days(r.unbilledDays)} of revenue, compared with ${days(oldest.ratios.unbilledDays)} two years ago. We count it as revenue, but the client hasn’t agreed to the bill yet.`] },
      { when: true, risk: ['The rupee may get stronger.', 'Most clients pay in dollars, but more than half our costs are in rupees. A stronger rupee would cut our profit even if the work stayed the same.'] },
      { when: true, risk: ['New technology may replace some of our work.', 'Software can now do some jobs that our people used to do. Clients may ask us to do the same work for less.'] },
      { when: true, risk: ['The world economy may slow down.', 'When our clients have a hard year, new technology projects are among the first things they put off.'] },
    ]
    return all.filter((item) => item.when).slice(0, 5).map((item) => item.risk)
  }
}

// Puts everything together for one of the game's IT companies.
export function makeItReport(company: ItCompany, economy: Economy, look: Look, yearIndex: number): ItReport {
  return { company, look, words: (years) => writeItWords(company, economy, yearIndex, years) }
}
