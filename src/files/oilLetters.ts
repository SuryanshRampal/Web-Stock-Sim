// Writes the letter, title and risks for an oil producer's annual report. Every sentence
// is chosen by what the accounts say, so the words are always true.
//
// As with the other companies, a plain boss brings up bad news, and a proud boss leaves it
// out for you to find in the tables. Neither style says how healthy the company is.

import { getOilWorkYears, type OilCompany, type OilYearWork } from '../engine/oilCompany.ts'
import { randomWhole, type RandomSource } from '../engine/random.ts'
import { moreOrLess, one, whole, type IndustryReport, type YearView } from './industryPages.ts'
import { oilBusiness } from './oilPages.ts'
import { crore, rupees, type Look, type Words } from './pages.ts'

const dollars = (value: number) => `$${value.toFixed(0)}`
const replaced = (work: OilYearWork) => (work.found / work.pumped) * 100
const yearsLeft = (work: OilYearWork) => work.reserves / work.pumped

// The years are the three shown in the report, oldest first.
function writeOilWords(company: OilCompany, yearIndex: number, years: YearView[]): Words {
  const [oldest, last, now] = years
  const [oldestWork, lastWork, work] = getOilWorkYears(company).slice(yearIndex - 2, yearIndex + 1)
  // The same company and year always get the same wording.
  const random: RandomSource = { randomState: company.openingReserves + yearIndex * 1000 }
  const pick = <T>(choices: T[]) => choices[randomWhole(random, 0, choices.length - 1)]

  const r = now.ratios
  const { profit, oneOff } = now.year
  const inYear = (amounts: number[]) => amounts.slice(yearIndex * 4, yearIndex * 4 + 4).reduce((total, amount) => total + amount, 0)
  const writeOffs = inYear(company.writeOffs)
  const bigFind = inYear(company.bigFinds)
  const outputCut = inYear(company.outputCuts) > 0
  const profitChange = (profit / last.year.profit - 1) * 100
  const profitRose = profit > last.year.profit
  const priceChange = (work.oilPrice / lastWork.oilPrice - 1) * 100
  const outputChange = (work.pumped / lastWork.pumped - 1) * 100
  const replacedNow = replaced(work)
  const waitingChange = (work.waiting / lastWork.waiting - 1) * 100
  const goodWells = `${whole(work.goodWells)} of the ${whole(work.wells)} wells we drilled found oil or gas`

  return company.bossStyle === 'plain' ? plain() : proud()

  function plain(): Words {
    const title = !profitRose && priceChange < -3 ? 'A cheaper barrel, and a smaller profit'
      : replacedNow < 60 ? 'We pumped more than we found'
      : profitRose && priceChange > 8 ? 'The oil price did much of the work'
      : replacedNow > 110 ? 'More in the ground than when we started'
      : pick(['Steady pumping, and the search for more', 'An honest look at the year'])

    const letter = ['Dear shareholders,']
    letter.push([
      `Your company earned a profit of ₹${crore(profit)} crore this year, ${moreOrLess(profitChange)}.`,
      oneOff > 0 && `This includes ₹${crore(oneOff)} crore, before tax, from selling part of a field. That will not be repeated.`,
      r.dividend > 0 && `The Board recommends a dividend of ₹${rupees(r.dividend)} a share.`,
    ].filter(Boolean).join(' '))

    letter.push(Math.abs(priceChange) < 3
      ? `We received ${dollars(work.oilPrice)} for a barrel of oil, about the same as last year. So most of the change in profit came from our own work.`
      : `We received ${dollars(work.oilPrice)} for a barrel of oil, compared with ${dollars(lastWork.oilPrice)} last year. We don’t set that price, so please don’t ${priceChange > 0 ? 'thank' : 'blame'} us for it.`)

    letter.push([
      `The oil and gas we pumped was ${moreOrLess(outputChange)}.`,
      outputCut && 'Trouble at an old field was part of the reason it wasn’t higher.',
      replacedNow < 100
        ? `For every 100 barrels we pumped, we found only ${whole(replacedNow)} new ones.${replacedNow < 60 ? ' A company can’t do that for many years.' : ''}`
        : `For every 100 barrels we pumped, we found ${whole(replacedNow)} new ones.${bigFind > 0 ? ' One large find under the sea was behind much of that, and we can’t count on another.' : ''}`,
    ].filter(Boolean).join(' '))

    letter.push([
      `This year, ${goodWells}.`,
      waitingChange > 12 && `The wells we are still checking have now cost us ₹${crore(work.waiting)} crore. If they turn out to be dry, that money is lost.`,
      writeOffs > 0 && `We gave up on ₹${crore(writeOffs)} crore of older wells that found nothing worth pumping.`,
    ].filter(Boolean).join(' '))

    letter.push(pick([
      'We can’t tell you where the oil price will be next year. People who were sure about it have often been wrong.',
      'An oil company has to be judged over many years. One good price can hide a lot, and one bad price can hide a lot too.',
    ]))
    letter.push('Thank you for your trust.')
    return { motto: pick(['Every barrel counts', 'Working under the surface', 'Energy for the country']), letterTitle: title, letter, risks: risks() }
  }

  function proud(): Words {
    const best = profitRose && profit > oldest.year.profit
    const title = !profitRose ? pick(['Strong in every season', 'Ready for the next chapter'])
      : pick(['Powering a growing nation', 'Another year of energy', 'Proud to keep the country moving'])

    const letter = ['Dear shareholders,']
    const dividend = r.dividend > last.ratios.dividend ? `a higher dividend of ₹${rupees(r.dividend)} a share` : `a dividend of ₹${rupees(r.dividend)} a share`
    letter.push([
      profitRose ? `This was a proud year for your company. Profit rose ${one(profitChange)} to ₹${crore(profit)} crore${best ? ', our highest in three years' : ''}.`
      : `In a changing market, your company earned a profit of ₹${crore(profit)} crore.`,
      r.dividend > 0 && `The Board recommends ${dividend}.`,
    ].filter(Boolean).join(' '))

    letter.push(`Our teams produced ${whole(work.pumped)} million barrels of oil and gas for the country${outputChange > 0.5 ? `, ${one(outputChange)} more than last year` : ''}.`)

    // Mentions only what got better, strongest first.
    const better = [
      { by: (replacedNow - 100) / 6, text: `We found ${whole(replacedNow)} new barrels for every 100 we pumped.` },
      { by: bigFind > 0 ? 3 : 0, text: `We discovered a new field under the sea, with about ${whole(bigFind)} million barrels.` },
      { by: r.margin - last.ratios.margin, text: `Our operating margin improved to ${one(r.margin)}.` },
      { by: (r.returnOnEquity - last.ratios.returnOnEquity) / 2, text: `Return on equity rose to ${one(r.returnOnEquity)}.` },
      { by: (work.wells / lastWork.wells - 1) * 20, text: `We drilled ${whole(work.wells)} wells, more than last year.` },
    ].filter((item) => item.by > 0.2).sort((a, b) => b.by - a.by).slice(0, 2)
    letter.push(better.length > 0
      ? `We are proud of what our people achieved. ${better.map((item) => item.text).join(' ')}`
      : 'Our people work at sea and in the desert, day and night, and we thank every one of them.')

    letter.push(`We invested ₹${crore(now.year.spending)} crore in wells, platforms and pipelines, and end the year with ${whole(work.reserves)} million barrels still in the ground.`)
    letter.push(pick(['The country needs more energy every year, and we will be there to provide it.', 'There is much more under our feet, and we intend to find it.']))
    letter.push('Thank you for being part of our journey.')
    return { motto: pick(['Energy for a rising nation', 'Deeper. Further. Together.', 'Powering tomorrow']), letterTitle: title, letter, risks: risks() }
  }

  // Both styles have to list their main risks, so this page is always worth reading.
  function risks(): Words['risks'] {
    const all: { when: boolean; risk: [string, string] }[] = [
      { when: true, risk: ['We may not find enough new oil.', `This year we found ${whole(replacedNow)} new barrels for every 100 we pumped, and ${whole(replaced(oldestWork))} two years ago. What is in the ground would last about ${yearsLeft(work).toFixed(1)} years at this pace${yearsLeft(oldestWork) - yearsLeft(work) > 0.2 ? `, compared with ${yearsLeft(oldestWork).toFixed(1)} two years ago` : ''}.`] },
      { when: true, risk: ['The oil price may fall.', `We received ${dollars(work.oilPrice)} a barrel this year. Our costs stay about the same at any price, so when oil gets cheaper, our profit falls much faster than the price does.`] },
      { when: work.waiting > oldestWork.waiting * 1.15, risk: ['Wells we are still checking may be dry.', `We have spent ₹${crore(work.waiting)} crore on wells that haven’t been called good or dry yet, compared with ₹${crore(oldestWork.waiting)} crore two years ago. None of it has been taken from our profit.`] },
      { when: now.year.sheet.projects > oldest.year.sheet.projects * 1.25, risk: ['New fields may be late or cost more.', `Unfinished projects are now worth ₹${crore(now.year.sheet.projects)} crore, compared with ₹${crore(oldest.year.sheet.projects)} crore two years ago. They earn nothing until oil flows.`] },
      { when: true, risk: ['The government may change the rules.', 'It is our largest owner, and it also sets our royalties, our taxes and part of our gas price. What is good for the country may not always be good for our profit.'] },
      { when: true, risk: ['Old fields can fail.', 'Much of our oil comes from fields that have been pumped for decades. Trouble at one of them can cut what we pump without warning.'] },
      { when: true, risk: ['The world may need less oil.', 'More vehicles run on electricity every year. Nobody knows how quickly that will change how much oil people buy.'] },
    ]
    return all.filter((item) => item.when).slice(0, 5).map((item) => item.risk)
  }
}

// Puts everything together for one of the game's oil producers.
export function makeOilReport(company: OilCompany, look: Look, yearIndex: number): IndustryReport<OilYearWork> {
  return { company, look, business: oilBusiness(company), words: (years) => writeOilWords(company, yearIndex, years) }
}
