// The box above the history table on head-to-head pages. This file makes the frame, works out which game the page is about,
// and puts the parts in: recent form, xGaura's card,
// the head-to-head average and the match's day numbers; and the Venue Record box below it. What a part shows is its own business.
import { COLOR, LIGHT_PAPER, addStyles, el, localDate, readTheme, todayISO } from '../infrastructure/dom/index.js';
import { FBREF, blockOf, dayPath, fullNameOfPath, historyTable, isWomenMatchup, nextGame, readUpcoming } from '../adapters/fbref/index.js';
import { askMatchesPageToShow, isViewer } from '../match-browser/index.js';
import { FORM_CSS, FORM_GAMES, formPart, linksOfPage } from '../domain/form/index.js';
import { XG_CARD_CSS, showXgCard } from '../domain/xg/index.js';
import { goalsPick, showSummary } from '../domain/meetings-summary/index.js';
import { NOTES_CSS } from '../domain/notes/index.js';
import { STAR_CSS } from '../domain/watchlist/index.js';
import { MATCH_DAY_CSS, matchDayPart } from '../domain/day-numbers/index.js';
import { keepPageMeetings, putHomeFirst } from '../domain/past-meetings/index.js';
import { showVenueRecord } from '../domain/venue-record/index.js';
import { HOME_TEAM_CSS } from '../shared/index.js';
import { hideMatchupNames } from './matchup-names.js';
import { matchupNote } from './matchup-note.js';
import { matchupStar } from './matchup-star.js';

const FRAME_CSS = `
#fd-h2h-boxes{position:relative;left:var(--fd-shift,0);display:flex;flex-wrap:wrap;gap:12px;border:1px solid ${COLOR.line};border-top:3px solid var(--fd-accent);border-radius:6px;${LIGHT_PAPER}color:${COLOR.text};padding:6px 12px 8px;margin:10px 0;font-size:13px;max-width:1180px}
#fd-h2h-boxes .fd-note{margin-top:8px;padding-top:7px;border-top:1px solid ${COLOR.rowLine}}
`;

// The game this page is about: the one opened from the day's matches (saved links), else the page's next fixture.
function gameOfPage(links, table) {
    const women = isWomenMatchup(table);
    if (links && (links.utc || links.date)) {
        const side = t => [t.name, fullNameOfPath(t.path)].filter(Boolean);
        return {
            utc: links.utc,
            home: links.home.name,
            away: links.away.name,
            homeNames: side(links.home),
            awayNames: side(links.away),
            compId: links.compId || null,
            date: links.date || null,
            matchId: links.matchId || null,
            women,
        };
    }
    const up = nextGame(readUpcoming(table), todayISO());
    return up
        ? {
              utc: up.utc,
              home: up.home,
              away: up.away,
              homeNames: up.homeNames,
              awayNames: up.awayNames,
              compId: up.compId,
              date: up.date,
              women,
          }
        : null;
}

// Other fixtures: the day's matches page for the game's date (FBref's own date for it, as on the page it was opened from).
function fixturesLink(game) {
    const date = (game && game.date) || todayISO();
    const href = FBREF + dayPath(date);
    return el(
        'a',
        {
            class: 'fd-form-fixtures',
            href,
            title: `All matches on ${localDate(date)} · last ${FORM_GAMES} results, newest on the right, all competitions`,
            on: {
                click: e => {
                    // In the match browser's second tab the day's matches belong on the other side.
                    if (!isViewer() || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    const to = /** @type {HTMLAnchorElement} */ (e.currentTarget).href;
                    const goHere = () => location.assign(to);
                    askMatchesPageToShow(to).then(shown => shown || goHere(), goHere);
                },
            },
        },
        'Other fixtures',
    );
}

// Moves the box, at its own size, to the left edge of the table's area, where the Day Numbers and Astro panels start.
function alignLeft(box, area) {
    const to = area.getBoundingClientRect();
    if (to.width) box.style.setProperty('--fd-shift', `${to.left - box.getBoundingClientRect().left}px`);
}

export function showMatchupBox() {
    if (document.getElementById('fd-h2h-boxes')) return;
    const table = historyTable();
    if (!table) return;
    keepPageMeetings(table);
    const links = linksOfPage();
    const game = gameOfPage(links, table);
    if (game) putHomeFirst(table, game);

    addStyles('fd-form-css', FRAME_CSS + HOME_TEAM_CSS + MATCH_DAY_CSS + FORM_CSS + STAR_CSS + NOTES_CSS + XG_CARD_CSS);
    const fixtures = fixturesLink(game);
    const form = formPart(links, fixtures);
    const box = el('div', { id: 'fd-h2h-boxes' }, form);
    blockOf(table).before(box);
    alignLeft(box, table.parentElement);
    box.style.setProperty('--fd-accent', readTheme(table).accent); // the line on top, as on the Day Numbers panel

    const star = matchupStar(game, table);
    const note = matchupNote(game, star);
    try {
        hideMatchupNames({ game, table, eyeBefore: fixtures, onEye: () => note && note.update() });
    } catch (err) {
        console.error('[FBref Tools] Hiding the team names failed:', err); // the box works without it
    }
    try {
        showVenueRecord(table, game && game.date);
    } catch (err) {
        console.error('[FBref Tools] Venue Record failed:', err);
    }
    const day = game && game.date ? matchDayPart(table, game.date) : null;
    const pick = game && game.date ? goalsPick(table, game.date) : null;
    const below = [day, note && note.element].filter(Boolean);
    showXgCard(box, game, { star: star && star.element, pick, below }).catch(err => console.warn('[FBref Tools] xGaura card:', err));
    showSummary({ box: form, table });
    // ⚙️ xG is off: under the average
    if (pick && !pick.element.isConnected) form.append(pick.element);
    form.append(...below.filter(part => !part.isConnected));
}
