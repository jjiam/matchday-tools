// Reads worldfootball through a tab of this browser, for the day's matches page: worldfootball answers a script's request with a
// browser check, and only the owner can pass one. Its pages save what they have (pages/worldfootball.js) and say that they have
// come (noteVisit); here a tab is opened, waited for and closed.
import { openTab } from '../../infrastructure/dom/index.js';
import { sleep } from '../../infrastructure/http/index.js';
import { onChange } from '../../infrastructure/storage/index.js';
import { DAY, MINUTE } from '../../shared/index.js';
import { WORLDFOOTBALL } from './worldfootball.js';
import { findGame, lastVisit, linkHistory, listOfGame, savedGames } from './worldfootball-store.js';

const READY = 30 * MINUTE; // a passed browser check is good for about that long
const WAIT = 40000; // no page in the background by then: no answer
const SETTLE = 200; // between looks at the storage: what another tab saves can come in any order
const LOOKS = 15;

const dayPath = date => `/matches-today/dn${date}/`;
const matchPath = game => `${game.u}head-to-head/`;

let tab = null; // the one tab that is used
/** @type {{ seen: (visit: any) => void, giveUp: () => void } | null} */
let asked = null; // the page that is waited for

// Calls fn after each visit to worldfootball, in any tab.
export function onVisit(fn) {
    onChange('worldfootballVisit', () => {
        const visit = lastVisit();
        if (visit && asked) asked.seen(visit);
        fn();
    });
}

// Has worldfootball answered lately, and is the list of that day saved?
// → { ready, at: the last answer or null, games, problem: 'check' | 'blocked' when that came last }
export function worldfootballState(date, now = Date.now()) {
    const visit = lastVisit();
    const problem = visit ? visit.problem : '';
    const at = visit && !problem ? visit.at : null;
    const games = savedGames(date);
    return { ready: games > 0 && at !== null && now - at < READY, at, games, problem };
}

function closeTab() {
    const old = tab;
    tab = null;
    if (old && old.close) old.close();
}

// Opens a page and waits for it → its visit, or null when none came: too late, its tab closed, or given up.
// answers(visit): is it this page? front: for the owner, who may take as long as it needs.
function openPage(path, { front, answers }) {
    giveUp();
    return new Promise(resolve => {
        const done = visit => {
            clearTimeout(timer);
            asked = null;
            closeTab();
            resolve(visit);
        };
        const timer = front ? undefined : setTimeout(() => done(null), WAIT);
        asked = { seen: visit => answers(visit) && done(visit), giveUp: () => done(null) };
        const mine = openTab(WORLDFOOTBALL + path, { front });
        tab = mine;
        if (mine) mine.onclose = () => tab === mine && done(null);
        else done(null);
    });
}

export function giveUp() {
    if (asked) asked.giveUp();
}

// The list of a game is saved, and not older than a day: nothing to read.
const hasList = game => {
    const list = listOfGame(game);
    return !!list && Date.now() - list.at < DAY;
};

// Warm-up: the list of that day opens in front, where the owner passes a check → has it come?
export async function warmUp(date) {
    const answers = v => !v.problem && v.url.startsWith('/matches-today/');
    return !!(await openPage(dayPath(date), { front: true, answers })) && savedGames(date) > 0;
}

// The meetings of a match of the day, read in a background tab and linked to its FBref page. The day's list must be saved.
// match: { date, utc, women, homeNames, awayNames, pairKey } → '' when done, else what went wrong:
// 'check' | 'blocked' (nothing more can be read; the page is opened in front for the owner) |
// 'not recognised' | 'no answer' | 'no meetings' (this match only)
export async function readMeetings(match) {
    const game = findGame(match);
    if (!game) return 'not recognised';
    if (!hasList(game)) {
        const visit = await openPage(matchPath(game), { front: false, answers: v => v.url.includes(`/ma${game.id}/`) });
        if (!visit) return 'no answer';
        if (visit.problem) {
            openTab(WORLDFOOTBALL + matchPath(game), { front: true });
            return visit.problem;
        }
        for (let n = 0; visit.count && n < LOOKS && !hasList(game); n++) await sleep(SETTLE);
        if (!hasList(game)) return 'no meetings';
    }
    linkHistory(listOfGame(game).key, match.pairKey);
    return '';
}

// Is this match read without opening a page?
export function needsNoPage(match) {
    const game = findGame(match);
    return !game || hasList(game);
}

// Where the owner can go on by hand: the match's own page, or the day's list to find it in. → { url, wfMatchId }
export function pageByHand(match) {
    const game = findGame(match);
    return { url: WORLDFOOTBALL + (game ? matchPath(game) : dayPath(match.date)), wfMatchId: game ? game.id : null };
}
