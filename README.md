# The Dalal Street Post

A stock market simulator that helps beginners practise thinking before they invest. You read about eight simulated Indian companies, then trade six months of market in a few minutes with ₹10,00,000 of pretend money.

**Play it here: [web-stock-sim.vercel.app](https://web-stock-sim.vercel.app/)**

It is a simplified model for learning. It isn't investment advice, and it can't predict real prices.

## How a round works

First-time visitors can start with a short guided practice run on the real trading desk.

1. **Read first.** Each company has its own page with a price chart, ratios, news, dividends, and results and annual reports you can open. You can also put two companies side by side, and open any day with news to see what it did to the price.
2. **Trade.** Press play and each second is one trading day, or up to five days at the fastest speed. Every buy and sell costs a 0.1% fee.
3. **React to news.** Results, dividends and news arrive as the days pass. The clock stops when results come out, so there is time to read them.
4. **See how you did.** The report card compares you with simply buying every share and holding. The goal is to earn more than that, with a smaller biggest fall along the way.

Every new round gives the companies a new past and a new future, so you can't learn the answers by heart.

## What is behind it

- **Eight companies in four sectors:** banks, IT, energy and medicines. Each has accounts that add up, quarter after quarter.
- **One shared economy:** things like oil and medicine prices affect the companies' profits, and their profits affect their share prices.
- **Hidden stories:** each company has strengths and problems that the player is never told about. The clues are in its reports.
- **Checked against real shares:** a tool compares the simulated prices with years of real ones, such as the size of daily moves and results-day jumps. Everyday behaviour is close. The best and worst years are milder than real ones for some companies.

## Built with

- React and TypeScript
- Vite
- Plain CSS, with charts drawn without a chart library
- Node's built-in test runner, with more than 100 tests

## Choices I made

- **The market is separate from the screens.** The code in `src/engine` is plain TypeScript with no React in it, so it can be tested without a browser.
- **The same game number always gives the same market.** The random numbers start from that number, so any round can be replayed exactly.
- **Saves are tiny.** The browser keeps only the game number, the dates and the trades. Opening a save replays the round, and refuses it if the result doesn't match.
- **No accounts and no server.** Anyone can start playing straight away. The downside is that a round stays in the browser it was played in.

## Run it yourself

You need [Node.js](https://nodejs.org) 24 or newer.

```bash
git clone https://github.com/SuryanshRampal/Web-Stock-Sim.git
cd Web-Stock-Sim
npm install
npm run dev
```

Then open the address it prints.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run lint` | Looks for common mistakes in the code |
| `npm run build` | Makes the version that goes online |
| `npm run check:prices` | Compares the simulated shares with real ones |

## Where things are

| Folder | What is in it |
|---|---|
| `src/engine` | The economy, companies, share prices, trading rules and saving |
| `src/data` | The size and details of each company at the start |
| `src/files` | Turns a company's numbers into its reports |
| `src/screens` | The home page, trading desk, company page and report card |
| `src/components` | Charts and other pieces the screens share |
| `tests` | The tests |
| `tools` | Scripts for checking prices and accounts |

All the companies are simulated. Their names and sizes are inspired by large Indian companies, but their numbers, news and reports are made up.
