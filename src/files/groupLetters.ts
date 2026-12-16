// Writes the letter, title and risks for a big group's annual report. Every sentence is
// chosen by what the accounts say, so the words are always true.
//
// As with the other companies, a plain boss brings up bad news, and a proud boss leaves it
// out for you to find in the tables. Neither style says how healthy the company is.

import { getGroupWorkYears, type GroupCompany, type GroupWork } from '../engine/groupCompany.ts'
import { randomWhole, type RandomSource } from '../engine/random.ts'
import { groupBusiness } from './groupPages.ts'
import { moreOrLess, one, whole, type IndustryReport, type YearView } from './industryPages.ts'
import { crore, rupees, type Look, type Words } from './pages.ts'

const days = (value: number) => `${value.toFixed(0)} days`

// The years are the three shown in the report, oldest first.
function writeGroupWords(company: GroupCompany, yearIndex: number, years: YearView[]): Words {
  const [oldest, last, now] = years
  const [oldestWork, lastWork, work] = getGroupWorkYears(company).slice(yearIndex - 2, yearIndex + 1)
  // The same company and year always get the same wording.
  const random: RandomSource = { randomState: company.opening.sheet.equity + yearIndex * 1000 }
  const pick = <T>(choices: T[]) => choices[randomWhole(random, 0, choices.length - 1)]

  const r = now.ratios
  const before = last.ratios
  const { profit, oneOff, sheet } = now.year
  const writeOffs = company.writeOffs.slice(yearIndex * 4, yearIndex * 4 + 4).reduce((total, amount) => total + amount, 0)
  const change = (value: number, old: number) => (value / old - 1) * 100
  const profitChange = change(profit, last.year.profit)
  const profitRose = profit > last.year.profit
  const fuelChange = change(work.fuelProfit, lastWork.fuelProfit)
  const phoneChange = change(work.phoneProfit, lastWork.phoneProfit)
  const shopsChange = change(work.shops, lastWork.shops)
  const perShop = (view: YearView, w: GroupWork) => view.year.income.Shops / w.shops
  const perShopChange = change(perShop(now, work), perShop(last, lastWork))
  const debtChange = change(sheet.debt, last.year.sheet.debt)
  const projectsChange = change(sheet.projects, last.year.sheet.projects)
  const shopsNow = whole(work.shops)
  const customers = (work.customers / 100).toFixed(1)

  return company.bossStyle === 'plain' ? plain() : proud()

  function plain(): Words {
    const title = debtChange > 12 ? 'A year of building, with borrowed money'
      : perShopChange < -1 ? 'More shops, and less sold in each one'
      : fuelChange < -10 ? 'A weak year for fuel'
      : phoneChange > 15 ? 'The phones did well. Here is the rest.'
      : debtChange < -3 ? 'Paying back what we owe'
      : pick(['Three businesses, one honest report', 'What went well, and what didn’t'])

    const letter = ['Dear shareholders,']
    letter.push([
      `Your company earned a profit of ₹${crore(profit)} crore this year, ${moreOrLess(profitChange)}.`,
      oneOff > 0 && `This includes ₹${crore(oneOff)} crore, before tax, from selling a small business. That will not be repeated.`,
      r.dividend > 0 && `The Board recommends a dividend of ₹${rupees(r.dividend)} a share.`,
    ].filter(Boolean).join(' '))

    letter.push(`Fuel and plastics earned ${moreOrLess(fuelChange)}. We made $${rupees(work.margin)} on each barrel of oil, compared with $${rupees(lastWork.margin)}. ${pick(['That number depends on the world, and much less on us.', 'It can change quickly, so please don’t expect it to stay there.'])}`)

    letter.push([
      `The phone network has ${customers} crore customers, who pay ₹${whole(work.bill)} a month on average. It earned ${moreOrLess(phoneChange)}.`,
      shopsChange > 1 ? `We ended the year with ${shopsNow} shops, ${one(shopsChange)} more than last year.` : `We ended the year with ${shopsNow} shops.`,
      perShopChange < -1 ? `But the average shop sold ${one(-perShopChange)} less. New shops can make the total look better than it is.`
      : `The average shop sold ${moreOrLess(perShopChange)}.`,
      r.stockDays - before.stockDays > 1.5 && `Too many goods are waiting to be sold, and some may have to go at a discount.`,
    ].filter(Boolean).join(' '))

    letter.push([
      `We owe lenders ₹${crore(sheet.debt)} crore, ${moreOrLess(debtChange, 'a year ago')}.`,
      projectsChange > 12 && `Projects that aren’t finished yet have cost ₹${crore(sheet.projects)} crore. They earn nothing today, and we could be wrong about what they will earn.`,
      writeOffs > 0 && `We gave up on ₹${crore(writeOffs)} crore of projects and goods that are no longer worth what we paid.`,
    ].filter(Boolean).join(' '))

    letter.push(pick([
      'We run very different businesses. Please look at each one by itself, because a good year in one can hide a bad year in another.',
      'Large companies can get used to their own good news. We try not to.',
    ]))
    letter.push('Thank you for your trust.')
    return { motto: pick(['Fuel, phones and shops', 'Many businesses, one set of books', 'Built step by step']), letterTitle: title, letter, risks: risks() }
  }

  function proud(): Words {
    const best = profitRose && profit > oldest.year.profit
    const title = !profitRose ? pick(['Planting the seeds of growth', 'Building for the next decade'])
      : pick(['A year of scale and ambition', 'Growing with the nation', 'Bigger dreams, bigger steps'])

    const letter = ['Dear shareholders,']
    const dividend = r.dividend > before.dividend ? `a higher dividend of ₹${rupees(r.dividend)} a share` : `a dividend of ₹${rupees(r.dividend)} a share`
    letter.push([
      profitRose ? `This was a remarkable year for your company. Profit rose ${one(profitChange)} to ₹${crore(profit)} crore${best ? ', our highest in three years' : ''}.`
      : `In a year of investment, your company earned a profit of ₹${crore(profit)} crore.`,
      r.dividend > 0 && `The Board recommends ${dividend}.`,
    ].filter(Boolean).join(' '))

    letter.push(`More than ${Math.floor(work.customers / 100)} crore people use our phone network, and our ${shopsNow} shops serve families across the country.${shopsChange > 3 ? ` We opened more shops this year, and have ${one(shopsChange)} more than a year ago.` : ''}`)

    // Mentions only what got better, strongest first.
    const better = [
      { by: phoneChange / 6, text: `Our phone business earned ${one(phoneChange)} more.` },
      { by: fuelChange / 8, text: `Fuel and plastics earned ${one(fuelChange)} more.` },
      { by: change(work.shopProfit, lastWork.shopProfit) / 6, text: `Our shops earned ${one(change(work.shopProfit, lastWork.shopProfit))} more.` },
      { by: -debtChange / 4, text: `We cut our loans by ${one(-debtChange)}.` },
      { by: r.returnOnEquity - before.returnOnEquity, text: `Return on equity rose to ${one(r.returnOnEquity)}.` },
    ].filter((item) => item.by > 0.2).sort((a, b) => b.by - a.by).slice(0, 2)
    letter.push(better.length > 0
      ? `We are proud of how far we have come. ${better.map((item) => item.text).join(' ')}`
      : 'Our people gave their best in a difficult market, and we thank every one of them.')

    letter.push(`We invested ₹${crore(now.year.spending)} crore in the future during the year.${projectsChange > 12 ? ` Projects worth ₹${crore(sheet.projects)} crore are now taking shape.` : ''}`)
    letter.push(pick(['What the country dreams of, we build.', 'Our best work is still ahead of us.']))
    letter.push('Thank you for dreaming with us.')
    return { motto: pick(['Growth is life’s work', 'Building what comes next', 'Dream big, build bigger']), letterTitle: title, letter, risks: risks() }
  }

  // Both styles have to list their main risks, so this page is always worth reading.
  function risks(): Words['risks'] {
    const fuelShare = (work.fuelProfit / (work.fuelProfit + work.phoneProfit + work.shopProfit)) * 100
    const all: { when: boolean; risk: [string, string] }[] = [
      { when: sheet.debt > oldest.year.sheet.debt * 1.15, risk: ['We have borrowed a lot.', `We owe ₹${crore(sheet.debt)} crore, compared with ₹${crore(oldest.year.sheet.debt)} crore two years ago. It would take ${r.debtYears.toFixed(1)} years of earnings to pay it all back, and interest has to be paid in bad years too.`] },
      { when: sheet.projects > oldest.year.sheet.projects * 1.2, risk: ['New projects may disappoint.', `Unfinished projects have cost ₹${crore(sheet.projects)} crore, compared with ₹${crore(oldest.year.sheet.projects)} crore two years ago. They may be late, cost more, or earn less than we hope.`] },
      { when: shopsChange > 8 || perShop(now, work) < perShop(oldest, oldestWork), risk: ['Our shops may be growing too fast.', `We have ${shopsNow} shops, compared with ${whole(oldestWork.shops)} two years ago. The average one sold ₹${rupees(perShop(now, work))} crore of goods this year, compared with ₹${rupees(perShop(oldest, oldestWork))} crore.`] },
      { when: r.stockDays > oldest.ratios.stockDays + 2, risk: ['Our stock may not sell.', `The oil and goods we hold are worth ${days(r.stockDays)} of sales, compared with ${days(oldest.ratios.stockDays)} two years ago. If they have to be sold cheaply, that comes out of our profit.`] },
      { when: true, risk: ['Refineries may earn less.', `We made $${rupees(work.margin)} on each barrel this year, compared with $${rupees(lastWork.margin)} last year. Fuel and plastics bring in ${one(fuelShare)} of what we earn, and this number is set by the world market.`] },
      { when: true, risk: ['Other phone companies may cut prices.', `Our customers pay ₹${whole(work.bill)} a month on average. If another company offers the same for less, we may have to follow.`] },
      { when: true, risk: ['One group runs very different businesses.', 'Money earned in one business is often spent on another. That makes it harder to see which ones are really doing well.'] },
      { when: true, risk: ['The rupee may get weaker.', 'We buy nearly all our oil in dollars. Most of that cost is passed on, but not always, and not at once.'] },
    ]
    return all.filter((item) => item.when).slice(0, 5).map((item) => item.risk)
  }
}

// Puts everything together for one of the game's big groups.
export function makeGroupReport(company: GroupCompany, look: Look, yearIndex: number): IndustryReport<GroupWork> {
  return { company, look, business: groupBusiness(company), words: (years) => writeGroupWords(company, yearIndex, years) }
}
