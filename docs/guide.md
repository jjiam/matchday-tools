# FBref Tools

A Violentmonkey userscript for [FBref](https://fbref.com):

- **Daily Match Watchlist** on `/en/matches/YYYY-MM-DD` pages: a ☆ on every fixture, a 📋 watchlist, odds columns (1 · X · 2 · 1X · 12 · X2) from The Odds API, selected odds, and ⚡ on matches with a power date.
- **Day Numbers** on `/en/stathead/matchup/teams/<id>/<id>/…` pages: an **Analyze** tab that opens the Day Numbers panel and saves power dates (current month + the day, DD, you type). The tabs sit in FBref's tab switcher; on pages with only a few games, where FBref draws none, a copy of it holding just Analyze and Astro is drawn above the table.
- **Astro tab** on head-to-head pages: the next game's local kick-off, UTC offset and location (the input for the astro calculations).
- **Older meetings from worldfootball.net**: FBref's head-to-head often starts around 2014; worldfootball goes back much further. The script saves worldfootball's lists and adds the meetings FBref is missing to the Day Numbers analysis.

## Install

1. Install [Violentmonkey](https://violentmonkey.github.io/).
2. Open **[dist/fbref-tools.user.js](https://raw.githubusercontent.com/jjiam/matchday-tools/main/dist/fbref-tools.user.js)**; Violentmonkey offers to install it.
3. If an older copy is installed (pasted by hand), this replaces it in place (same name and namespace), so your saved data is kept. Versions before 3.4.0 had another name ("… + DD Analyzer"): if you see both, export your settings from the old one, import them in the new one, and remove the old one.

From then on Violentmonkey updates the script itself: the header's `@updateURL` points at that file, and each release raises `@version`.
Bump `version` in `package.json` for every release; the build copies it into the header.

Your API key is entered in the 📋 watchlist → ⚙️ settings; **Save** checks it (free) and shows the credits left. It is stored in Violentmonkey only, never in this repository.

## Odds

Prices come from one bookmaker per game, the same on both providers: **1xBet**, or **Marathonbet** where 1xBet has
none. ⚙️ → **Bookmaker** swaps them (Marathonbet as default, 1xBet as fallback). Odds are bought per league: one request to The Odds API (1 credit; free when the league has no games) brings
all of that league's upcoming games. They are kept, played games for 5 days after kick-off with their pre-match
prices (a ↻ doesn't replace those), so the next days' pages reuse
them: **Fetch odds (n cr)** only counts leagues not held yet for the page's date. Nothing is fetched again by
itself; **↻** on a competition's heading buys that league again, and **Refresh all** buys every league that
"Fetch odds" covers again.

⚙️ Odds → **Leagues**:

- **All leagues on the page** (on): "Fetch odds" covers every league with odds coverage on the daily page you are on.
  Off: nothing is bought in bulk; each competition heading gets **Odds · 1 cr** to buy that league (it turns into ↻).
- **Exceptions**: unticked leagues are never fetched, whichever way the switch is set, and get no heading button.
  **Clear exceptions** / **Make all exceptions** set them all at once. With **Include women's competitions** off,
  women's leagues count as exceptions. Odds kept from before a league became an exception stay stored but hidden.

**☆ in an exception league** (other leagues' odds come by the page rule above, not by stars) asks **Enable <league>?**: **Enable** takes it off the
exceptions, then fills the table from odds already kept (free) or buys them; **Not now** leaves it an exception.
The game is saved either way.

### OddsPapi (second provider)

For competitions The Odds API doesn't cover (45 of them, e.g. Croatia HNL, Colombia Primera A, the Indian Super
League, WSL, Liga F), add an **OddsPapi key** in ⚙️ Odds. One OddsPapi request (250 a month on the free plan, every
call counted, even an empty one) buys up to 5 leagues from **one bookmaker** (the default; the fallback is asked for
leagues with games the default doesn't price: 1 more request). Costs show as "req": **Fetch odds (8 cr + 1 req)**. In ⚙️ → OddsPapi,
**Save** checks the key (free), shows the credits left and fills the **Bookmaker** dropdown with the bookmakers your
key can use. The same rules apply as for The Odds API leagues: the page rule, exceptions,
kept until played, ↻ and the star popup. Without an OddsPapi key those leagues stay as before. Details and the
league table: `docs/oddspapi.md`.

## Women's competitions

FBref's daily page heads some women's competitions with the plain name (the Women's Champions League is just
"Champions League"). The script marks them with "(Women)" and a **W** badge on FBref's headings, in the watchlist,
in ⚙️ Odds and on the Day Numbers and Astro panels of a women's head-to-head. ⚙️ Odds → **Include women's competitions**
(on by default) decides whether their odds are fetched.

## xG (day's matches page)

**Columns.** For today and the days to come, FBref's columns round, week, score, attendance and referee are left out, to save room.
They are only hidden: the script still reads them. A day that is over keeps FBref's own table.

**HxG · AxG** columns after the odds show each team's expected goals from [xGaura](https://www.xgaura.com)'s
model, and **xGdiff** = HxG − AxG (positive = home team better, negative = away team better). ⚙️ **xG → Columns**
chooses all three, HxG · AxG only, xGdiff only, or Off (nothing is asked from xGaura then). The page reads xGaura's list for its date when it opens (one request per xGaura day; xGaura's days run on
UTC+1, so late kick-offs come from the next day's list) and pairs games by kick-off and team names (at the same kick-off, one clearly matching team is enough when it
points to a single game). On long days xGaura leaves games out: some until its "Show all" button is clicked, others
altogether unless "Show every match" is asked for. Each part is asked for only when a game on your page isn't in what is known, the last
one at the end because it takes xGaura 10 seconds and more; what is known is shown meanwhile. Lists are kept
for 30 minutes, or a day once the day is over. Hover a value for xGaura's game.

## Filter (day's matches page)

Above the matches of today and the days to come: **xGdiff from** and **Odd under**. Type a number in one or both; only the games that fit stay, and
competitions without one disappear.

- *xGdiff from 1*: one team's xG is at least 1.00 higher, home or away.
- *Odd under 1.50*: the favourite's odds are lower than 1.50. With an xGdiff too, they are the odds of the team with the better xG.
- A game whose xG or odds aren't known can't be judged: it is hidden, and the line beside the filter says how many. So fetch the odds first, and leave
  ⚙️ xG on.
- **Clear** shows all games again. What you typed is remembered, also for the next day; a filter that is on is green.

## Match browser (day's matches page)

**⇆** in the 📋 panel opens a second tab in the background and sends every plain click on a **Head-to-Head** link
to it, so the matches page stays put and the game shows beside it; the row shown is marked in blue. Put the two
tabs side by side with Firefox's **Split View**: hold Alt and click the "⇆ Match browser" tab (or right-click it →
Open in Split View). A userscript can't create a split or read Firefox's split-view setting, so the page asks the
second tab whether it is on screen (both sides of a split are) and removes its message when it is; **Continue without
split** works too. Ctrl/Shift/Alt/middle clicks and Match Report links behave as usual; while ⇆ is on the tables hide Score, Attendance, Referee, Wk and Round to give the games more room; turning ⇆ off brings them back and asks the second tab to close.

## Font

⚙️ → **Page** → **Font**: *Default* (FBref's own, nothing is changed or loaded), *Inter* or *Droid Sans*. It is for the whole FBref page: the script
sets it on `html`, `body` and FBref's tables, and everything else inherits it, the script's boxes too. The two fonts come from Google Fonts
(fonts.googleapis.com); if a blocker stops that, the font is used if it is installed on the computer. A choice works at once, in open tabs too.

## Hidden team names

⚙️ → **Hide team names** (off at first) shows a code of four signs in place of each team name, so you can judge a match before you
know who plays. The venue and the country are hidden too, and so are names in FBref's notes and in the hover texts of the xG
columns. The eye (👁) beside a match shows its names, there and in the watchlist; another click hides them again.

A team has the same code all day and another one the next day, and every browser has its own codes, so they can't be learned.
Only what is shown changes: FBref's cells keep their text, so odds, xG, saved matches and FBref's CSV export work as before.

On head-to-head pages everything that tells who plays is hidden: the heading, the browser's tab, FBref's table, tabs and
crests, the grounds, form (also the opponents of the last results), xG, the average, Day Numbers and Astro. The eye is in the box,
beside Other fixtures. A match shown there is shown on the day's matches too, and the other way round.

Still to be seen: the names in an address (of the page, and at the bottom of the browser when you point at a link), for a moment
while the page loads, and on worldfootball and xGaura, which are other sites.

## Recent form (head-to-head pages)

A **Recent form** box above the head-to-head table shows each team's last 5 results in all competitions, newest
on the right, with home/away; hover a result for the date, competition, opponent and score.
The number after them is the **Form score**: the last 5 results as one number, newer ones counting more (win 1, draw 0.5,
loss 0; weights 0.12, 0.16, 0.20, 0.24, 0.28 from old to new). 0.50 is average; it is green from 0.60, red below 0.40, grey
between. It describes the results: it doesn't look at the opponents and doesn't predict the next game.
Its odds are clickable like those on the day's matches page and in the watchlist: one pick per game, shared by all three.
**Other fixtures** (top right of the box) opens the day's matches page for the game's date; in the match browser's second tab it
shows that day on the matches page side instead.
The ☆ beside the odds saves the game in the 📋 watchlist, the same as the ☆ on the day's matches. It is there when the page was opened
from the day's matches; otherwise the script can't tell under which name the watchlist would have the game.
Beside it, **xG <home> vs <away>** shows xGaura's view of the game: xG, 1 · X · 2, over 2.5, both teams to score,
the model pick with odds and EV, and xGdiff (from the same xGaura list as the xG columns; hidden when ⚙️ xG is Off).
Its top right shows the game's odds (1 · X · 2 · 1X · 12 · X2) as already fetched for the day's matches page; under
Recent form, **Head-to-head average** gives each team's goals per game over the meetings in FBref's table. When the worldfootball meetings for the pair are saved, a second figure with the older meetings is shown beside FBref's own, in the scorebox and in this block (green bar; the DD panel's *Include older matches* box switches it). When FBref has no meeting of the two teams, FBref's column stays empty and the worldfootball figures keep their place at the side.

**H2H average**, a small box under xGaura's own pick, says **Over 2.5** or **Under 2.5** goals from the past meetings (worldfootball's too when
they are included). Their average is pulled towards an ordinary match (2.69 goals), as if there were 20 more of those, and turned into a
chance (Poisson); from 55% it is a pick, else *No clear pick*. Only meetings before the match count. After the match it says *H2H correct ✓*
or *H2H wrong ×*, by the score on xGaura's list. Hovering shows the numbers. It is a second opinion: on 1,434 past matches the plain average
was right in 52.6% of its picks, as often as the odds expected.

Open the head-to-head page from the day's matches (the game's **Head-to-Head** link): that saves both teams' FBref
links, and the head-to-head page reads the two team pages, at least 3 seconds apart. Each team's results are kept
until it plays again. Pages opened another way show a note instead. If FBref refuses a request, the script waits
an hour before asking again.

## Notes on matches

A note is one line of up to 140 characters about a match: why you chose it, when you would get out.

- **Head-to-head page**: **✎ Add a note**, under the xG card, when the page was opened from the day's matches (as for the ☆). Enter saves, Esc cancels. A new
  note also stars the match; taking the star away later keeps the note.
- **Watchlist**: ✎ beside ✕, green when there is a note. A click shows the note, or the text box when there is none yet; another click hides it.
- **Day's matches**: ✎ beside the ☆ of a match with a note. Point at it to read the note, click it to change it.

Under a note stands when it was written, before or after kick-off. Changing it after kick-off keeps that time and adds "changed …, after kick-off". A note
stays until you empty it, also when the match has left the watchlist, and it is in the backup. When team names are hidden, the note is hidden with them.

## Astro tab (head-to-head pages)

An **Astro** tab sits right after **Analyze**. It shows the next game: today's, else the first one after it, by date.

**previous game**, beside the title, shows the last game before today in its place (by date, as FBref's score can come late; one that was called off doesn't count), with its own date, venue and place; **next game**
goes back. On a board (whole-sign or Sripati) the other game's chart is drawn at once, when its place is found. Older games often have
no kick-off time on FBref; then there is nothing to calculate.

- **Kick-off differs**: when the sites disagree, the odds site's time is used unless you choose another. Your choice is kept for that game. When the time
  is another one than at your last visit, a line says so: another time is another chart.
- **Local kick-off**: FBref's venue time.
- **UTC offset**: worked out from FBref's venue time and its UTC moment, so it is right for that venue on that day (Doncaster in December: UTC±0; Emmen in December: UTC+1).
- **Kick-off (UTC)** and **your time**.
- **Location**: looked up in this order: your fix → Wikidata (the home team by its FBref squad ID, property P8642, and its grounds; then the venue by name) → the home team's ground under another name → OpenStreetMap (can be switched off in ⚙️). Shown with how sure it is and a map link.
- **Latitude / Longitude fields**: correct the location; the fix is kept for that venue name. Pasting "53.51, -1.11" or a map link fills both. **Use looked-up** forgets the fix.

**Continue →** opens the board for three charts, **T** (kick-off), **T60** and **T90** (60 and 90 minutes later), using the
coordinates in the boxes and whole-sign houses. Three tables, side by side:

1. **Table of Significators — T (Inception)**
2. **Table of Significators — T60 (Inception + 60 minutes)**
3. **Table of Significators — T90 (Inception + 90 minutes)**
   Houses 1, 7, 2, 8, 10, 4 and 5. Columns: House, Designate (the home team and the away team in three letters, e.g. MID, PRE, WSW, QPR, and their
   resources; pointing at one gives the full name; Referee, Pitch, Bookmaker), Planets (in that house), Ruler (traditional ruler of the sign on the house, ᴿ retrograde / ˢ stationary,
   and the house it is in, e.g. "Sun, 5th").

**Significator Aspects** (folded, below the tables): longitudinal conjunction, sextile, square, trine, opposition between the
   traditional planets, orb ≤ 5°, (A) applying / (S) separating. Each aspect goes to the significator that comes first
   in the Ruler column (or the only one involved); merged across T, T60 and T90 by pair, type and (A)/(S); orbs as
   degrees.minutes (0.11 = 0°11′); sorted Moon, Sun, Mercury, Venus, Mars, Jupiter, Saturn, then by aspect.

Pointing at a house's number highlights that house in all three charts, on both boards.

Under each table: the chart's time (UTC) and Ascendant. Only the title sits above each table.

**Positions** (folded) lists each chart's planets and the four angles — ASC, MC, DSC (ASC + 180°), IC (MC + 180°) —
with their whole-sign house. **← Back** returns to the first page.

**Aspect graph** (above the tables, on both boards) opens a popup with the linked planets of T, T60 and T90, side by side. **Helping** shows
conjunctions, sextiles and trines in green, **Hard** squares and oppositions in red, orb ≤ 5°.

- *Linked:* an occupant with a ruler, or two rulers, of the houses in the table. Two planets that only stand in them are not.
- *Columns:* a planet is under the team in whose house it stands (1, 2 home; 7, 8 away), else under the team whose house it rules. *Neutral*: it
  stands in the 10th or 4th, or rules houses of both teams or of neither.
- *Lines:* very thick up to 1° from exact, thick up to 2°, thin up to 3°, thin and dashed up to 5°. The orb is on the line; pointing at it says
  whether the aspect is applying or separating. Under a planet: its houses, and its Sripati strength.
- **△ Team** (Helping) or **T-square Team** (Hard): three planets all linked with each other, at least two of them under that team.
- It shows a pattern, not a tip: on 3,348 Premier League and Championship matches (2022–2026) teams with a △ at T didn't win reliably more often
  than their odds said (35.5% against 32.7%, ±4.3).

The 5th house, the bookmaker's, is only shown in the tables: the marks WS = SP, the aspects and the aspect graph are about the other six.

**Copy for the scanner** (under each chart, on both boards) copies its rulers and the game's xG (when xGaura has it), without team names. Paste them into the omen scanner at *Find games
like a chart*; it takes over T, T60 or T90 and whole sign or Sripati.

**WS(T) = SP(T60)** beside a chart's title: that whole-sign chart is the same as that Sripati chart. Every whole-sign chart is compared
with every Sripati chart, and the mark is on both boards. The same = the same planets, and the same ruler in the same house, in all six
houses; Sripati's strengths don't count. A chart can have several marks; no mark = no match.

**Sripati →** (bottom right of the board) opens the same three charts with **Sripati houses**. The package's cusps are not
used; the houses are rebuilt from the Ascendant and MC:

- **Bhava madhya** (house midpoint): house 1 = ASC, 10 = MC, 7 = ASC + 180°, 4 = MC + 180°; houses 11, 12 and 2, 3
  split the arcs between them into thirds; 5, 6, 8, 9 are the opposites of 11, 12, 2, 3.
- **Bhava sandhi** (house junction): halfway between two midpoints. A house runs from its arambha sandhi (opening
  junction) to its virama sandhi (closing junction); a point exactly on the closing junction belongs to the next house.
- **Strength**: 100% at the midpoint, 0% at the junctions, written "Mars (62%)"; under 5% adds ", sandhi" (at the
  junction, weak).
- Three tables as on the whole-sign board: **Sripati Table of Significators — T**, **— T60** and **— T90** (House, Designate,
  Planets, Ruler; Ruler = lord of the sign the midpoint falls in, with its Sripati house and strength, e.g.
  "Sun, 5th (62%)"), and **Significator Aspects** (folded) with the Sripati rulers as significators.
- Under each table: time, Ascendant and MC. **Positions** (folded): all twelve houses with opening junction,
  midpoint and closing junction. **← Back** returns to the whole-sign board.

**Tropical | Sidereal**, at the top of both boards, shows the same charts in the other zodiac: signs, whole-sign houses, rulers, strengths, marks and
the aspect graph. Tropical (from the spring equinox) is what you get whenever the panel is opened; sidereal is measured from the stars, with Lahiri's
ayanamsa (24°13′ in 2026), as in the Sripati Paddhati. The switch holds for both boards and for the previous game. Sripati houses, the planets'
strengths in them and the aspects between planets are the same in both; the rulers mostly aren't. *Copy for the scanner* is only there in Tropical: the
scanner's past charts are tropical.

**Simple | Advanced**, on the Sripati board: *Advanced* adds the columns Graha, Bhava and Strength and the folded *Strengths*; *Simple* leaves them out.
Your choice is remembered.

**Graha**, **Bhava** and **Strength**, the last three columns of the Sripati tables in *Advanced* (pointing at a number explains it):

- *Graha* (Graha Bala): how strong the ruler is. Each planet's points are divided by what the Sripati Paddhati says it needs (Sun 390, Moon 360, Mars 300,
  Mercury 420, Jupiter 390, Venus 330, Saturn 300); the planet that has most of its need is 100%, the others are their share of that. Under it: its
  place among the 7.
- *Bhava* (Bhava Bala): how strong the house is. The house with the most points is 100%, the others are their share of it. Under it: its place among the
  12. Most of it is the strength of the house's rulers, so the two are not independent.
- *Strength*: 43% Graha and 57% Bhava. Graha varies more, so it counts less: in this way both have the same say. The weights are measured on the charts of
  113,152 matches (0.427–0.435 over both zodiacs and random draws of the match days), not fitted to results.
- All three are about this chart: the strongest of a weak chart also has 100%. Pointing at *Graha* tells whether the planet is strong enough by the
  book. The order of planets and houses is the books'; the percentages and the weights are ours.
- **≈** beside houses 1 and 7: which of them has the higher Strength is another one 5 minutes earlier or later.
- An asterisk: the sun doesn't rise or set there that day, so the lords of the hour, day, month and year are not counted.
- **Strengths** (folded) lists the parts: for a planet position, direction, time, motion, nature and aspects; for a house its rulers, direction and
  aspects. ⚔ = two planets within a degree (at war): told, not counted, as the books disagree.

Both follow the English *Sripati Paddhati* (V. Subrahmanya Sastri, 1937); its worked horoscope and the one in B. V. Raman's *Graha and Bhava
Balas* are the tests. Where the two differ, Sripati is followed: aspects fade instead of jumping, a house counts all rulers of the signs it lies in, the
Sun needs 390 and not 300. The motion part uses modern mean longitudes. One more difference from the book: it divides a ruler's part
of a house by 30°, the script by the house's own length, as houses are 15–45° long at the latitudes of most matches. It shows a strength, not a tip: on 105,518 matches (2002–2025) home teams with the
higher Strength beat their odds by 0.4 points more than the others in the tropical zodiac and by 0.4 less in the sidereal one: luck alone is ±0.6.

What comes from the package: the Julian day (`dateToJulianDay`, UTC), planet positions and speeds (`calculatePosition`),
Ascendant, MC and the twelve cusps (`calculateHouses`, whole signs). The package has no aspects, house placement,
sign text, significator rules or Sripati houses, so those are ours (`src/astro/significators.js`,
`src/astro/sripati.js`, `src/astro/zodiac.js`).

The Swiss Ephemeris runs in your browser: `@swisseph/browser` 1.6.0 (WebAssembly) is loaded from cdn.jsdelivr.net the first time
you click Continue; it is not bundled into the userscript. It then loads the Swiss Ephemeris data files (`loadStandardEphemeris`,
about 2 MB from jsDelivr, once per page) and calculates with them: these files are Astrodienst's compression of NASA JPL's
ephemeris. If they can't be loaded, the built-in Moshier ephemeris is used. The line under the board title says which one was used.
Licence: `@swisseph/browser` is AGPL-3.0, and the Swiss Ephemeris is dual-licensed by Astrodienst (AGPL or commercial).

**Exact no. and Power date**, under the xG card (under the average when ⚙️ xG is Off), are the values of the day's matches page for this
match (*History* and *Power no.* there), from the meetings read there. *Exact no. 29 (1 match) Tottenham 1W*: one past meeting on the
29th of any month, and Tottenham holds the power number; – = nobody does. *Power date 12-29 (2 matches)*: two past meetings on 29
December. Hovering lists the meetings. Not read yet: a line says so, with a link to the matches page.

**Home and away.** In every part the script adds to the page, the home team comes first and has a house after its name (⌂; blue where the
teams have colours). It is the home team of the match the page was opened for, else of the next one; when neither is known, the teams
stay in the order of FBref's table, without a house. Past matches keep their own home team first. FBref's own parts are left alone.

**Venue Record.** The box right above FBref's match table, there on each of FBref's tabs without a click, tells who won the past
matches (no box when the teams have never met). It says "venue" and "matches", as FBref does:

- **Same venue:** all matches at the ground where this match is played (named beside the title): the match the page was opened for,
  else the next one. The venue is compared by FBref's names for it: dots, accents, capitals, and at the home team's
  ground words like "the" and "stadium" make no difference. A ground that got another name is another one: see *Selected venue*. Without a venue for the
  match this row is left out.
- **All venues:** the last 5 matches, wherever they were played; fewer when there aren't as many.
- **Selected venue:** for a ground that had another name. Click its rows in FBref's table, then FBref's own button **Show Only
  Selected Rows**: the rows left are counted, whatever their venue. **Show All Rows** takes this row away. It works on the *All
  Matches* tab. (FBref marks picked rows with the class `rowSum` and the table with `isolate`.)
- **Weighted (experimental)**: the same matches in percent, newer ones counting more. The weights fall evenly from the newest match
  to the oldest, which counts 3/7 as much; for 5 matches they are the Form score's (0.28, 0.24, 0.20, 0.16, 0.12). By order, not by
  age. Each percentage is rounded, so three of them can add up to 99 or 101.

FBref gives no venue for many matches before about 1992. They are not counted for the same venue; a note tells how many of the
host's matches that are. worldfootball's meetings don't count. Nothing is saved.

## Older meetings from worldfootball.net

**From the day's matches page:** read in a background tab, a league or a match at a time (what comes next: `docs/roadmap.md`, R44).

- **🌐 Warm up worldfootball**, above the leagues, opens worldfootball's list of the page's day in front. Confirm its browser check, if
  there is one. When the list has come, the tab closes and the line says **✓ ready**. That holds for 30 minutes after its last answer.
- **⚡ Power dates · 10** on a league's heading reads its matches one after another: those still to be played and without a saved list.
  **stop** ends it; what has been read stays. Several leagues queue up. **read** on a row reads one match.
- **⚡ 3** = three past meetings on the match's own day and month (its power date), in other years; hovering names the years. A match in
  the watchlist gets ⚡ too. **✓ 52** = 52 past meetings, none on that day.
- **Power no. 27** (the day of the page): the team that holds the match's power number: on the 27th of any month it has won and never lost
  to the other. **Palermo 3W 1D** = 3 wins, 1 draw; hovering lists them. **–** = nobody holds it. It is what *Analyze Exact Date* shows.
- Both count worldfootball's and FBref's meetings, merged and checked as on the head-to-head page. FBref's come from its head-to-head
  page of the match, read once in 5 days (or kept when you open it). When FBref answers "too many requests", nothing is asked for an hour.
- **⚠** = this match only: its two lists don't match (a click opens the head-to-head page, to decide), or it isn't in worldfootball's list of the day, its page didn't come, or has no past meetings. The next one is
  read. A click opens the page by hand, and the row follows when it is saved there.
- **A browser check, or "you have been blocked"** (Cloudflare's two pages): the reading ends with a message, and the page opens in
  front. Confirm a check there, then click **⚡ Power dates** again: matches already saved are skipped. After a block, wait.
- There are 10 seconds between two matches, so a league of 10 takes 2 to 3 minutes. Reloading FBref's page ends the reading.

**From a match's head-to-head page:**


1. Open worldfootball's **Today** page (or any day: `/matches-today/dnYYYY-MM-DD/`). The script saves that day's games; a small bar confirms it.
2. On the FBref head-to-head page, click **Analyze**. Under "Parsed … matches" there is a link:
   - **Older matches on worldfootball →** when the game is in a saved day list (matched by team names and kick-off time), or
   - **Find … on worldfootball (date) →** when it isn't; it opens that day's list and the script points out the game.
     If it can't recognise the names, it lists the games at that kick-off to pick from, and remembers your pick.
3. On worldfootball's head-to-head page the script saves every meeting and shows **← Back to FBref**.
4. Back on FBref the panel opens by itself: "Parsed 52 matches (16 FBref + 36 worldfootball)". Worldfootball rows are marked **WF** in the history (they have no venue). A checkbox turns them off.

Safety checks: meetings both sites have are kept as FBref's rows (same teams within one day = same meeting). Before anything is added, most of FBref's own meetings must appear in the worldfootball list with the same home team and score; otherwise the list is not used until you decide: the panel shows it with the reason, and **Accept** merges it (with an undo) while **Reject** discards it. When FBref has no meeting in the same period, the team names are compared instead. FBref's own table is never changed.

## Backup

⚙️ settings → **Backup** → **Export** downloads `fbref-tools-backup-YYYY-MM-DD.json` with your watchlist, power dates, selected odds, fetched odds, settings, taught team names, venue fixes and worldfootball head-to-head lists. It includes your API keys: keep it private. **Export without keys** leaves them out, for sharing your setup.

**Import** restores a file after showing what it contains. It replaces what is saved, except that fetched odds are added to yours (the newer prices stay) and your API keys stay when the file has none. Backups made before 3.0.0 can't be restored. Credit counts are not included.

**Purge** deletes everything saved except your API keys, after asking; it cannot be undone.

## Development

Requires Node 20 or newer.

```
npm install
npm run build        # src/ → dist/fbref-tools.user.js
npm test             # build, then unit tests and browser tests
npm run check        # lint + type check + formatting check + tests (what the GitHub workflow runs)
npm run format       # format the code (Prettier)
```

Code quality: **ESLint** (`eslint.config.js`, ESLint's own correctness rules plus a few for tidy code; no plugins),
a **type check** of the JavaScript with TypeScript (`tsconfig.json`, `types/globals.d.ts` for the Violentmonkey
functions; nothing is converted to TypeScript), and **Prettier** formatting (`.prettierrc.json`: 4 spaces, single
quotes, 140 columns).

Edit the files in `src/`, never `dist/`. Commit `dist/fbref-tools.user.js` together with the source change. The GitHub workflow fails if the two don't match.

### Layout

Modules, what each may import, and why: `docs/architecture.md`. `npm run lint` checks the import rules.

```
src/
  header.txt            userscript header (version comes from package.json)
  main.js               starts the module for the current page
  pages/                what runs on each page
    daily.js              daily pages: puts the parts together, says what is redrawn when
    daily-stars.js        the ☆ on every row, and what was read from it
    daily-history.js      past meetings on the page: the warm-up, the leagues' buttons, History and Power no. (drawing only)
    daily-odds.js         buying odds from the page; "Enable <league>?" after a star
    matchup.js            head-to-head pages: adds the Analyze and Astro tabs and the box above the table
    matchup-star.js       the ☆ there; match-look.js: what the watchlist takes over about a match
    matchup-names.js      hidden team names there: which texts tell who plays, and the eye
    matchup-box.js        that box: its frame, which game the page is about; puts in form, xG and the average
    tabs.js               the tab row on head-to-head pages, and its replacement when FBref draws none
    worldfootball.js      saves lists on worldfootball.net and shows the small bar there
    settings-view.js      ⚙️ settings: puts together the Odds, xG, Places and Backup sections
    backup-section.js     Export, Import, Purge
    kick-offs.js          what other sites say about a kick-off, from saved data
    backup.js             the backup file: what goes in, what comes out, what a file must be
  domain/               what the script is about, one folder each
    watchlist/            the matches you starred
      saved-matches.js      the rules: star, un-star, sort, what is past, what a match takes over from the page
      watchlist-store.js    saved matches
      panel.js, item.js     📋 button and panel; one match in it
    odds/                 fetching, keeping and showing odds; your picks
      odds.js               what the rest of the script uses (puts the files below together)
      odds-settings.js      keys, bookmaker, exceptions
      buy-odds.js           which leagues need buying, what it costs, one tab at a time
      the-odds-api.js       requests to The Odds API
      oddspapi.js           requests to OddsPapi, with the fallback bookmaker
      odds-error.js         a provider's refusal: stop buying, or go on with the next league
      kept-odds.js          the odds bought so far
      enable-league.js      what enabling a starred game's league would do
      find-odds.js          the kept odds of one game
      odds-leagues.js       FBref competition ID → The Odds API league or OddsPapi tournament (edit to add/remove)
      odds-summary.js       the chosen bookmaker's prices, double chance
      selected-odds.js      selected odds
      odds-ui/              columns, odds line, heading buttons, "Enable <league>?", Odds settings section
    xg/                   expected goals from xGaura
      xg.js                 the lists: when to read them; paired with FBref rows
      xg-store.js           saved lists, which columns to show
      xgaura.js             reads xGaura day lists: each game's model xG; xGaura's day of a kick-off; list addresses
      xg-ui/                HxG · AxG · xGdiff columns and the ⚙️ xG section (daily pages); the card (head-to-head)
    hidden-names/         codes in place of team names
      code.js               the code of a team for a day
      hidden-names.js       which matches are hidden, and what to show of them
      hidden-names-store.js the switch, the secret number, the matches you chose to see
      rows.js, eye.js       the marks in the tables of the day's matches; the eye
      cover.js, swap.js     any page: shows other words than are in it; which text becomes which
    form/                 recent form
      form.js               team pages: when to read them, request spacing
      form-score.js         the last 5 results as one number
      form-store.js         saved team links and results, the last request to FBref
      form-ui/              Head-to-Head link capture (daily pages); Recent form box (head-to-head pages)
    day-numbers/          past meetings by day of the month ("DD"): exact, family and power dates
      analysis.js           the three functions; team records; verdict
      numbers.js            digit sums
      match-day.js          exact number, power number and power date of the match, in the box on head-to-head pages
      power-store.js        saved power dates (⚡)
      texts.js, draw.js     what the panel says; its markup
      panel.js, styles.js   the panel: clicks, and what is saved
    venue-record/         Venue Record: who won at the venue of the match, and the last 5 matches; as counts and weighted
      record.js             the numbers
      box.js, draw.js, styles.js   the box above the match table
    past-meetings/        all earlier meetings of two teams: data, used by day-numbers/, venue-record/ and meetings-summary/
      match-history.js      the one place to ask: FBref's meetings plus the saved older ones, once checked
      fbref-meetings.js     FBref's own meetings of a pair, kept for the day's matches page
      meeting.js            one meeting as plain data
      history-merge.js      merging worldfootball meetings into FBref's (with the safety checks)
      worldfootball.js      everything that reads worldfootball.net (day lists, head-to-head)
      worldfootball-store.js      saved day lists, head-to-head lists, the detour to worldfootball
      reading.js            reads the matches one after another: the queue, stopping, what went wrong
      worldfootball-tab.js  opens its pages in a tab, waits for them and closes it: the warm-up, one match
      worldfootball-ui/     the worldfootball line in the Day Numbers panel, review of a list that fails the check
    meetings-summary/     head-to-head average, the over/under pick (over-under.js, goals-pick.js), and the older meetings beside FBref's scorebox
  astro/
    ephemeris.js          loads @swisseph/browser from jsDelivr; whole-sign chart for 7 planets
    significators.js      Tables of Significators and Significator Aspects (rulers, aspects, merge, sort)
    aspect-links.js       the aspect graph: which planets are linked, how strongly, whom they speak for
    same-charts.js        which whole-sign charts are the same as which Sripati charts
    sripati.js            Sripati houses
    sidereal.js           a chart in the sidereal zodiac
    balas/                graha-bala.js, bhava-bala.js: the strengths of planets and houses; their parts: dignity.js, drishti.js (aspects),
                          cheshta.js (motion), day-clock.js (lords of the hour, day, month and year); strength-index.js: in percent of the strongest, and the weights
    zodiac.js             signs, degrees, houses
    geo.js                where a match was played: look-up order
    place-store.js        your fixes and the places found
    panel/                Astro tab: next game, kick-off, UTC offset; place-form.js: location and its fix; the board; graph.js, graph-layout.js: the aspect graph; views.js: Tropical | Sidereal, Simple | Advanced; strengths.js: Graha and Bhava;
                          Places settings
  match-browser/        ⇆ Match browser: channel name, allowed pages, split check
    session.js            what the matches page knows of the second tab, and what follows from it
    ui/                   opener.js: the matches page side (clicks, messages, timers); status-box.js: its box;
                          viewer.js: the second tab
  adapters/
    fbref/                everything that knows FBref's addresses and pages (npm run lint keeps it so)
      addresses.js          which page is which; links to days, head-to-heads, competitions
      daily-page.js         daily fixtures pages: date, tables, rows, competition IDs
      matchup-page.js       head-to-head pages: history table, upcoming fixtures, next game, tab row
      team-page.js          team pages: Scores & Fixtures (played results, next game)
      scorebox.js           the counts at the top of a head-to-head page
      team-links.js         squad ID and full team name from a team link
      kick-off.js           kick-off times in FBref's tables
      women.js              is a table or page about a women's competition?
    sources/              wikidata.js: team by FBref squad ID with home grounds, venue search;
                          nominatim.js: OpenStreetMap search (fallback)
  shared/               pair-key.js: which two teams a head-to-head page is about; team-match.js: how alike two
                        team names are; team-names.js: names you taught it; same-match.js: is this the same match?
                        women.js: women's competitions and their W badge; order.js: sorting texts; kick-offs.js: a kick-off according to several sites; time.js: lengths of time
  infrastructure/
    storage/              items.js: everything saved, and what a good value is; storage.js: read, write, start, purge
    http/                 requests to other sites; in-turn.js: one tab at a time
    dom/                  page helpers, dates, kick-off times, the panels' theme; look.js: shared colours, layers, styles
test/
  unit.test.js          pure functions (no browser)
  panel-texts.test.js   what the panels say and decide, without a page
  readers.test.js       what every reader gets from its saved pages
  fbref-addresses.test.js  FBref's addresses and the ids in them
  daily.test.js         stars, watchlist, odds, picks, settings
  odds-keep.test.js     odds kept per league (played games 5 days, pre-match prices), reused across days, ↻ per league
  bookmakers.test.js    1xBet first, Marathonbet fallback, on both providers; old settings switch once
  oddspapi.test.js      OddsPapi: 5 leagues per request, bookmaker in tooltips, requests left, costs
  star-odds.test.js     ☆ buys a league's odds; "Enable <league>?" popup for exceptions
  matchup-star.test.js  the ☆ on head-to-head pages: saves the same as the one on the day's matches
  matchup.test.js       Day Numbers panel, power dates, ⚡ round trip, page routing
  match-browser-session.test.js  its rules, without a browser
  match-browser.test.js ⇆ Match browser: second tab, split message, clicks, modified clicks, closed tab, off
  xg-h2h.test.js        xGaura card on head-to-head pages: saved game or next fixture, not listed, xG Off,
                        kept odds (none bought), no key
  xg.test.js            HxG · AxG: xGaura days, pairing, today/tomorrow pages, a list for another date; the real
                        17 Dec FBref and xGaura pages (every listed game paired)
  xg-requests.test.js   how often xGaura is asked: limits, pauses, when a list is read again
  layout-diff.test.js   what npm run compare says about two measurements
  home-team.test.js     the home team first and marked, in every part of the head-to-head page
  hidden-names.test.js  hidden team names: codes, no name left to read, the eye, the switch
  form-score.test.js    the Form score: weights, limits, fewer than 5 results
  form.test.js          recent form: links saved from the day's matches, team pages read once and kept, refusals;
                        head-to-head average
  backup.test.js        Export / Import
  venue-record.test.js  Venue Record: counts, weights, venues, the box above the table, its width and place on each tab
  day-ahead.test.js     which of FBref's columns are shown, today and on past days
  daily-history.test.js the warm-up and the History column, with stand-ins for the tabs
  match-day.test.js     the match's day under the xG card: not read yet, then the values
  day-numbers.test.js   match history as data; exact, family and power dates, verdict
  history-uses.test.js  Day Numbers panel, averages and scorebox against a record of 2.27.1: every day, six pages
  odds-requests.test.js every request to both providers, and what is saved, as 2.29.0 did
  daily-page.test.js    un-star, clear, other tabs, late tables, "today" page, odds switches
  saved-matches.test.js the rules for the saved list and "Enable <league>?", without a page
  odds-spend.test.js    paid odds: saved after each request, bought once by several tabs, stop when credits run out
  same-match.test.js    the one rule for "is this the same match?"
  storage.test.js       reading, damaged data, first start after version 2, purge, the backup file
  safety.test.js        what the refactor must keep: 3 s between FBref requests, the 1 h pause
  worldfootball.test.js day list, head-to-head capture, the detour from FBref and back, the merge
  geo.test.js           kick-off offsets, Wikidata/OpenStreetMap answers, the place look-up order
  astro.test.js         the Astro tab on the real Oxford–Doncaster and Helmond–Emmen pages; the board with a
                        stand-in for @swisseph/browser (fixtures/fake-swisseph-browser.js, made-up positions)
  significators.test.js tables, rulers, aspects (A/S), merging and sorting
  fixtures/             trimmed FBref pages (no scripts, ads or images)
  helpers/              browser helpers, Violentmonkey and Odds API stand-ins, fixture trimmer
types/                  type declarations for the type check only (Violentmonkey functions)
tools/
  mdg.js                module dependency graph: cycles, boundaries, shared fd- names (npm run mdg)
  run-tests.mjs         runs the unit or the browser tests only
  coverage.mjs          how much of the code the tests run (npm run coverage; `-- unit` for the fast tests)
  compare.mjs           what a change does to the pages: moved, resized, restyled elements (npm run compare)
  layout-diff.mjs       the difference between two measurements of a page, in words
  metrics.mjs           code quality as SonarQube Cloud measured it, over time (npm run metrics)
  mutate.mjs            do the fast tests notice faults in a file? (npm run mutate -- src/<file>.js)
```

### Tests

Browser tests open the built userscript in Chromium through Playwright. Every request to fbref.com and worldfootball.net is answered from `test/fixtures/`, other requests are blocked, and The Odds API, Wikidata and OpenStreetMap are replaced by stand-ins (their coordinates are test values). No test touches the network or uses a real key.

`npm test` runs everything; `npm run test:unit` runs only the tests that need no browser (a few seconds), `npm run test:browser` the rest.

To add a fixture from a page saved in your browser, keep only the parts the script reads:

```
python3 test/helpers/trim_page.py "Saved page.html" test/fixtures/NAME.html "h1" "#all_games_history"
```

Selectors used so far: FBref daily pages `"h1" ".prevnext" "table.stats_table"`, FBref head-to-head `"h1" "#all_games_history"`, worldfootball day list `"#hs-content"`, worldfootball head-to-head `".hs-scoreboard" "#hs-content"`.

Locally, `CHROME_PATH` can point at an installed Chrome; otherwise Playwright's own Chromium is used (`npx playwright install chromium`).

### Making a change

There are two branches. **`main`** is production: Violentmonkey installs and updates from it, and it only changes by a release.
**`develop`** is where fixes and features are made and tried. It may fail; then the change is reverted (`git revert`) or repaired.

1. On `develop`: make the change and run `npm run check`. A change to `src/` also needs a new version
   (`npm version X.Y.Z --no-git-tag-version`), `npm run build` and a line in `CHANGELOG.md`.
   A change of how something looks: `npm run compare` before the commit lists every element that moved, changed size or looks
   different, on nine pages in a few seconds. Only what was asked for should be in it. `-- --shots` also saves pictures.
2. Push to `develop`. **test** runs once (lint, types, format, all tests, `dist/` up to date). When it is green, the change can be
   tried on the real pages (below).
3. Accepted as stable: a pull request from `develop` to `main`. It needs **test**, which it has from the push, and **SonarCloud Code
   Analysis** (new bugs, vulnerabilities, maintainability issues, duplication). What Sonar looks at, and which of its
   suggestions not to follow: `docs/code-quality.md`.
4. Merge with a merge commit (no squash), so that the branches keep the same history, and bring `main` back into `develop`.

### Trying the develop version

Use a **separate browser profile** with its own Violentmonkey, and install
[the develop version](https://raw.githubusercontent.com/jjiam/matchday-tools/develop/dist/fbref-tools.user.js) there. A private window or
a container is not enough: it uses the same Violentmonkey, so the develop version would replace the stable one. To begin with your
own data, export it in the stable profile and import it in the other.

The script looks for updates on `main`, so open the develop link again after each change (GitHub can take a few minutes to serve
the new file).

## Storage keys

| Key | Holds | Kept | In the backup | Saved by (`src/`) |
|---|---|---|---|---|
| `fbt_watchlist` | saved matches | 5 days after the match | yes | `domain/watchlist/watchlist-store.js` |
| `fbt_selectedOdds` | selected odd per match | 5 days after the match | yes | `domain/odds/selected-odds.js` |
| `fbt_keptOdds` | fetched odds per league, with the prices from before kick-off | 5 days after kick-off | yes | `domain/odds/kept-odds.js` |
| `fbt_powerDates` | head-to-head pages with a power date | 5 days after it was found | yes | `domain/day-numbers/power-store.js` |
| `fbt_teamLinks` | both teams' links from a Head-to-Head link | 5 days | no | `domain/form/form-store.js` |
| `fbt_teamForm` | each team's last results from its FBref page; read again once it has played | 5 days after reading | no | `domain/form/form-store.js` |
| `fbt_xgDays` | xGaura's lists per day | 5 days after reading | no | `domain/xg/xg-store.js` |
| `fbt_worldfootballDays` | worldfootball day lists | 5 days after that day | no | `domain/past-meetings/worldfootball-store.js` |
| `fbt_worldfootballLists` | older meetings of two teams, linked to FBref pages | the 300 saved last | yes | `domain/past-meetings/worldfootball-store.js` |
| `fbt_fbrefMeetings` | past meetings from FBref's head-to-head pages, for the day's matches page | 5 days after reading | no | `domain/past-meetings/fbref-meetings.js` |
| `fbt_worldfootballDetour` | during a detour to worldfootball: the FBref page to return to, and the game | 3 hours | no | `domain/past-meetings/worldfootball-store.js` |
| `fbt_worldfootballVisit` | when a page of worldfootball last came, and what it had | the last one | no | `domain/past-meetings/worldfootball-store.js` |
| `fbt_venueTeams` | teams and their grounds from Wikidata; looked up again after 90 days | always | no | `astro/place-store.js` |
| `fbt_venues` | places found for venue names | always | no | `astro/place-store.js` |
| `fbt_venueFixes` | your own coordinates for a venue | until you remove them | yes | `astro/place-store.js` |
| `fbt_astroKickOffs` | the kick-off a game's Astro chart was last made for, and whether you chose it | 5 days after the match | no | `astro/kick-off-store.js` |
| `fbt_matchNotes` | your notes on matches, with the time they were written | until you delete them | yes | `domain/notes/notes-store.js` |
| `fbt_teamNames` | team names learned from your picks ("Braga" = "S.C. Braga") | always | yes | `shared/team-names.js` |
| `fbt_oddsSettings` | odds options, API keys, exceptions | always | yes | `domain/odds/odds-settings.js` |
| `fbt_xgSettings` | which xG columns are shown (all three, HxG · AxG, xGdiff, or off) | always | yes | `domain/xg/xg-store.js` |
| `fbt_dayFilter` | the filter above the day's matches | until you clear it | no | `pages/day-filter.js` |
| `fbt_astroView` | Astro: simple or advanced Sripati tables | always | yes | `astro/view-store.js` |
| `fbt_pageFont` | the font chosen in ⚙️ | always | yes | `pages/page-font.js` |
| `fbt_hiddenNames` | team names hidden or not, and the secret number behind the codes | always | no | `domain/hidden-names/hidden-names-store.js` |
| `fbt_revealedNames` | matches whose names you chose to see | 5 days after the match | no | `domain/hidden-names/hidden-names-store.js` |
| `fbt_worldfootballSettings` | include worldfootball meetings or not | always | yes | `domain/past-meetings/worldfootball-store.js` |
| `fbt_placeSettings` | OpenStreetMap on/off | always | yes | `astro/place-store.js` |
| `fbt_matchBrowser` | match browser on/off | always | no | `match-browser/match-browser.js` |
| `fbt_oddsCredits` | credits left, from the last request | until the next request | no | `domain/odds/the-odds-api.js` |
| `fbt_oddspapiCredits` | OddsPapi requests used / allowed this month (from its free account check) | until the next check | no | `domain/odds/oddspapi.js` |
| `fbt_fbrefRequests` | time of the last team-page request; pause after a refusal | until the next request | no | `adapters/fbref/requests.js` |
| `fbt_install` | storage schema version | always | no | `infrastructure/storage/storage.js` |

What is past its time is left out when it is read, and deleted with the next save of that item. A test compares this table with the code.

`src/infrastructure/storage/items.js` describes each item and what a good value is; what doesn't fit is left out when it is read. Version 2 saved under names starting with `fbref_`: version 3 takes over the API keys and leaves the rest unread (**Purge** deletes it).

## Licence

[AGPL-3.0-or-later](LICENSE). The Astro board uses [`@swisseph/browser`](https://github.com/swisseph-js/swisseph) (AGPL-3.0),
loaded from jsDelivr at run time; the Swiss Ephemeris itself is dual-licensed by Astrodienst (AGPL or a commercial licence).
