# Roadmap

Ideas that are agreed but not built. What is built is in `CHANGELOG.md`.

## R44 — Power dates for a whole league, from worldfootball

The owner agreed to the flow (26 Dec 2026); the warm-up was the owner's idea. Step 1 is on `develop` (3.15.0) for the owner to try.

**What for:** older meetings need a detour by hand for every match. Here one click on a league of the day's matches page reads
worldfootball's head-to-head lists of all its matches in a background tab, and marks the rows with power dates.

**Only after a click,** league by league. Nothing is fetched by itself.

**Why a tab, not a request:** worldfootball answers a script's request with a browser check (Cloudflare). The script doesn't work
around it: the owner's browser opens the pages, and the owner confirms a check.

### Warm-up

- A button of its own above the leagues, **Warm up worldfootball**, opens worldfootball's list of the page's day **in front**. The
  owner confirms a check, if there is one. When the list has arrived it is saved, the tab closes, and the button says "ready".
- A click on a league when worldfootball hasn't answered in the last 30 minutes asks to warm up first; then the league starts by
  itself.
- "Ready" means that a page has come and was read. So the script needn't recognise the check itself.
- How long a check lasts is up to worldfootball (Cloudflare's usual setting is 30 minutes, not a day).

### The run

1. All rows of the league are looked up in the saved day list at once (teams and kick-off time).
2. One background tab opens the head-to-head pages one after another, with a short pause. Lists already saved are not read again.
3. The meetings are saved, and compared with the match's own date: same day and month = power date, ⚡ with how many.
4. Several leagues queue up. **Stop** ends the run.

| What happens | What the script does | Offered on a click |
|---|---|---|
| A match is not recognised | ⚠ on its row, the others go on | the page opens by hand, to find the match there |
| No answer, or no meetings on the page | ⚠ on its row, the others go on | the same |
| Browser check, or "you have been blocked" | the run ends, with a message; the page opens in a new tab | the owner sees to it there, then clicks the league again |

The last row is the owner's decision (27 Dec 2026, with both pages saved as examples): these two are the only pages that stop a run.
Nothing is held or resumed by itself.

**Both sites count** (the owner, 27 Dec 2026): FBref's head-to-head page of each match is read as well, and the two lists are merged and
checked as on the head-to-head page.

### Steps, each tried by the owner on `develop`

- [x] 1. Trial: the warm-up, then one match in a background tab (3.15.0). Tried by the owner in Firefox: the tabs open, save and
      close by themselves, the background tab stays in the background, every match was recognised. **After a few matches another
      browser check came.**
- [x] 2. A whole league: a button on its heading, a queue, stop. 8 seconds between two pages. Tried on 27 Dec 2026: 12 matches in two
      leagues without a mark or a block (3.16.1). Earlier that day worldfootball had blocked the owner once.
- [x] 3. (tried by the owner, 27 Dec 2026: agrees with the way by hand) Power dates and the power number of the day on the rows, power dates in the watchlist (3.18.0).

## R43 — Letdown check (shelved)

**What for:** a reality check on both teams before a bet, not a prediction. It shows how often a team recently got less than its
odds promised, and whether that is more or less than usual for this team. Big leagues only.

The owner's word: a big feature with a small return (25 Dec 2026). Shelved on 30 Dec 2026: it can still be added, but has no timeline.
It starts when the owner asks for it.

### The score

For each league game of this season, from the odds of that game:

1. Chance of each result: `(1 / odds) / sum of the three (1 / odds)`. This takes out the bookmaker's margin.
2. Expected points: `3 × win + 1 × draw`.
3. EPR (expected points residual): `true points − expected points`.
4. Letdown of the game: `min(0, EPR)`. A win is never a letdown; a draw is one only for a team that was expected to get more.

**Letdown** = the sum over the last 5 games; 0 is perfect. **Usual** = the season's average per 5 games so far.

| Games played | Shown |
|---|---|
| fewer than 5 | n/a |
| 5 | the letdown: this is the baseline, no trend yet |
| 6 or more | letdown, usual, and the trend: better or worse from a difference of 1 point, else the same |

If one of the last 5 games has no odds: no score, but "odds for 4 of 5 games". Say in words what the score shows, without
advice ("they disappointed in 4 of their last 5 games").

**Where:** a line per team in the recent-form box on head-to-head pages, with the games on hover, and a switch in the settings.

### Example, to check the code with

Leeds, five league games from 28 Nov to 19 Dec 2026, odds from the source below:

| Game | Win / draw / loss | Result | Expected | EPR | Letdown |
|---|---|---|---|---|---|
| Coventry (H) | 1.49 / 4.75 / 8.51 | won | 2.23 | +0.77 | 0 |
| Man City (A) | 6.14 / 4.60 / 1.57 | lost | 0.69 | −0.69 | −0.69 |
| Ipswich (H) | 1.46 / 5.08 / 8.70 | won | 2.26 | +0.74 | 0 |
| Liverpool (A) | 4.02 / 3.80 / 2.02 | drew | 1.00 | 0.00 | 0 |
| Fulham (H) | 1.94 / 3.48 / 5.13 | won | 1.84 | +1.16 | 0 |
| **Total** | | 10 points | 8.02 | +1.98 | **−0.70** |

(Added up before rounding.)

### What we know from tests

On 3,348 matches (Premier League 2023–26, Championship 2022–26; Bet365 odds):

- Typical letdown over 5 games: −2.6. The best fifth of teams is above about −1.5, the worst fifth below about −3.8.
- It says nothing about the next game: teams with a high letdown then won as often as their odds said.
- A trend doesn't continue by itself: the letdown of 5 games has no link with that of the next 5 (correlation 0.02).

These limits need a new look with the odds of the source below.

### Source of the odds: OddsPortal

A team's results page lists its past games with the odds for 1, X and 2. The page is built with JavaScript, so a plain request may
not contain the odds.

Ways to get them, in the order to try:

1. **Read the page while the owner has it open.** The script runs in the owner's browser, where the page is already built. It
   would read the table and keep the odds, as it does with worldfootball. No service, key or cost, but someone has to open
   the page: once per team at the start, then again after new games. Needs a new `@match`, which Violentmonkey may ask about.
2. **A scraping service** (Firecrawl, context.dev), only if 1 is too much work by hand. Needs a key (in the settings, never in the
   repository) and has limits or a price.

### To find out first

- [ ] What do the site's terms say about reading its pages with a script? If they forbid it, look for another source.
- [ ] Which odds are listed? In the example, the chances of four of the six games in the owner's picture add up to less than
      100%, which no single bookmaker offers: probably the best odds of all bookmakers. Never mix them with those of one
      bookmaker.
- [ ] How far back does the page go? The baseline needs all league games of the season, the letdown only the last 5.
- [ ] Which leagues? The owner names them.
- [ ] Team IDs: the address of each team's page on OddsPortal, matched to the team's FBref ID. One table in the code, like
      the leagues in `src/domain/odds/odds-leagues.js`.
- [ ] Keeping a season of odds needs an exception to the 5-day rule (`src/infrastructure/storage/items.js`): ask the owner.

### Steps

1. Answer the questions above with one team's page.
2. The score as a module of its own, tested with the example. It doesn't know where the odds come from.
3. Reading and keeping the odds, for one league.
4. The line on head-to-head pages, and the switch.
5. The other leagues; set the limits again with the odds collected.
