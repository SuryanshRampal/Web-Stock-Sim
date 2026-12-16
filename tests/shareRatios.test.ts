// Checks the numbers shown beside each share, and the dates on the price chart.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getYears } from '../src/engine/bankAccounts.ts'
import { getIndustryYears } from '../src/engine/industryAccounts.ts'
import { getItYears } from '../src/engine/itAccounts.ts'
import { dateOfDay } from '../src/engine/calendar.ts'
import { DAYS_PER_QUARTER } from '../src/engine/calendar.ts'
import { otherCompanies, shareRatios } from '../src/engine/shareRatios.ts'
import { createWorld, nextDay } from '../src/engine/world.ts'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} is not ${b}`)

test('the ratios agree with the price and the published accounts', () => {
  for (let seed = 0; seed < 50; seed++) {
    const world = createWorld(seed)
    world.now.companies.forEach((company, i) => {
      const years = company.kind === 'bank' ? getYears(company) : company.kind === 'it' ? getItYears(company) : getIndustryYears(company)
      const year = years.at(-1)!
      const price = world.market.shares[i].prices.at(-1)!
      const facts = shareRatios(world, company.symbol)
      assert.equal(facts.price, price)
      close(facts.eps, year.profit / company.shares)
      if (year.profit > 0) close(facts.priceToEarnings! * facts.eps, price)
      close(facts.priceToBook * facts.bookValue, price)
      close((facts.dividendYield / 100) * price, company.dividends.at(-1)!)
      close(facts.marketValue, price * company.shares)
      assert.ok(facts.low <= price && price <= facts.high)
    })
  }
})

test('the other companies give a believable average, at the start and a year later', () => {
  for (let seed = 0; seed < 100; seed++) {
    let world = createWorld(seed)
    for (let day = 0; day <= 4 * DAYS_PER_QUARTER; day++) {
      if (day % DAYS_PER_QUARTER === 0) {
        const others = otherCompanies(world, 'bank')
        const about = `seed ${seed}, day ${day}: ${JSON.stringify(others)}`
        assert.ok(others.priceToEarnings! > 8 && others.priceToEarnings! < 24, about)
        assert.ok(others.priceToBook > 1 && others.priceToBook < 4, about)
        assert.ok(others.returnOnEquity > 8 && others.returnOnEquity < 22, about)
        assert.ok(others.badLoans > 0.5 && others.badLoans < 5, about)

        const it = otherCompanies(world, 'it')
        const aboutIt = `seed ${seed}, day ${day}: ${JSON.stringify(it)}`
        assert.ok(it.priceToEarnings! > 10 && it.priceToEarnings! < 42, aboutIt)
        assert.ok(it.returnOnEquity > 18 && it.returnOnEquity < 45, aboutIt)
        assert.ok(it.margin > 13 && it.margin < 28, aboutIt)
        assert.ok(it.growth > -15 && it.growth < 22, aboutIt)

        const group = otherCompanies(world, 'group')
        const aboutGroup = `seed ${seed}, day ${day}: ${JSON.stringify(group)}`
        assert.ok(group.priceToEarnings! > 11 && group.priceToEarnings! < 50, aboutGroup)
        assert.ok(group.returnOnEquity > 4 && group.returnOnEquity < 15, aboutGroup)
        assert.ok(group.debtToEquity > 20 && group.debtToEquity < 75, aboutGroup)

        const oil = otherCompanies(world, 'oil')
        const aboutOil = `seed ${seed}, day ${day}: ${JSON.stringify(oil)}`
        assert.ok(oil.priceToEarnings! > 3.5 && oil.priceToEarnings! < 28, aboutOil)
        assert.ok(oil.returnOnEquity > 5 && oil.returnOnEquity < 27, aboutOil)
        assert.ok(oil.yearsLeft > 7 && oil.yearsLeft < 12, aboutOil)

        const pharma = otherCompanies(world, 'pharma')
        const aboutPharma = `seed ${seed}, day ${day}: ${JSON.stringify(pharma)}`
        assert.ok(pharma.priceToEarnings! > 15 && pharma.priceToEarnings! < 55, aboutPharma)
        assert.ok(pharma.returnOnEquity > 12 && pharma.returnOnEquity < 24, aboutPharma)
        assert.ok(pharma.research > 4.5 && pharma.research < 8, aboutPharma)
      }
      world = nextDay(world)
    }
  }
})

test('every trading day has its own weekday, and quarters end on time', () => {
  const start = createWorld(1).market.index.length - 1 // the day the game starts
  assert.equal(dateOfDay(0).toISOString().slice(0, 10), '2023-06-30')
  assert.equal(dateOfDay(start).toISOString().slice(0, 10), '2026-03-31')
  for (let day = 1; day < start + 2000; day++) {
    const date = dateOfDay(day)
    assert.ok(date > dateOfDay(day - 1), `day ${day}`)
    assert.ok(date.getUTCDay() >= 1 && date.getUTCDay() <= 5, `day ${day}`)
  }
})
