# Design rules

How the script's own parts look on FBref's pages (the owner's decision, 2026-12-30). FBref's look stays: its font, its dark green, its
tables. The rules come from Clarity (clarity.design): its spacing, compact density, buttons, cards, alerts, labels and text steps. Its
stylesheet isn't loaded: it is made for whole applications and changes FBref's own page.

The shared parts are in `src/infrastructure/dom/design.js`, the colours in `look.js`. `npm run lint` refuses a size that isn't on the
scales, in the files moved over so far (`DESIGNED` in `tools/mdg.js`).

**Moved over:** head-to-head pages: Recent form, average, xG, Day Numbers, Venue Record. Astro has the card; its inside is next, then
the matches page with watchlist and settings.

## Sizes

| What | Values (pixels) |
|---|---|
| Space: padding, margin, gap | 4, 8, 12, 16, 24 (and 1 or 2 for lines and chips) |
| Text | title 14 bold · text and tables 13 · small notes and column heads 12 |
| Larger text | 16 for one number that sums up (the Form score) and 24 for a symbol to click (☆) |
| Line height | 20 |
| Corners | 4 |
| Buttons, fields, result chips | 24 high |
| Width of a card | 1180, never wider than the page |

## Card

- One frame, white, with the green line on top. **Inside it only lines, never another frame.**
- The title is on top on the left, without an emoji. What it is about stands beside it in small.
- All cards of a page have the same width and start at the same left edge.

## Buttons and links

| Do | Don't |
|---|---|
| The main action first and solid, one in a card | A second action before the main one |
| Other actions outlined | Two solid buttons side by side |
| On the left, beside what they act on | At the far right |
| A button does something here; a link opens another page | A link that looks like a button |
| Say what happens: "Exact day" | "OK", capitals |
| A field as wide as what goes in it | A wide field for two digits |

## Messages

Small text with an icon, on the left under what it is about; the same everywhere.

| Class | Icon | For |
|---|---|---|
| `fd-msg` | ⓘ | for your information: not read yet, no odds kept |
| `fd-msg fd-warning` | ⚠ | something to look at or decide |
| `fd-msg fd-failed` | ⚠, red | it went wrong |

Say what is the matter and what to do about it, in one sentence.

## Labels and colours

- A label is one or two words, tinted, without a frame, not in capitals: it must not look like a button.
- Green, amber and red say how something is (won, drawn, lost; good, look at it, wrong). They aren't decoration.
- The two teams are blue and purple, the home team first and with ⌂.

## Tables

- Lines between the rows only. Column heads are small and grey, numbers on the right.
- As wide as their content, on the left.
