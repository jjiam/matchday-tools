// Reads worldfootball through a tab of this browser, for the day's matches page: worldfootball answers a script's request with a
// browser check, and only the owner can pass one. Its pages save what they have (pages/worldfootball.js) and say that they have
// come (noteVisit); here a tab is opened, waited for and closed.
import { sleep } from '../../infrastructure/http/index.js';
import { onChange } from '../../infrastructure/storage/index.js';
import { DAY, MINUTE } from '../../shared/index.js';
import { WORLDFOOTBALL } from './worldfootball.js';
import { findGame, lastVisit, linkHistory, listOfGame, savedGames } from './worldfootball-store.js';

const READY = 30 * MINUTE; // a passed browser check is good for about that long
const WAIT = 40000; // no page in the background by then: something is in the way
const PATIENCE = 12000; // a browser check can pass by itself
const SETTLE = 200; // between looks at the storage: what another tab saves can come in any order
const LOOKS = 15;

const dayPath = date => `/matches-today/dn${date}/`;
const matchPath = game => `${game.u}head-to-head/`;

// The page asked for, until it has come or is given up. held: why the owner is needed ('' = not):
// 'check' | 'no answer' | 'closed' (its tab)
/** @type {{ path: string, answers: (visit: any) => boolean, done: (visit: any) => void, warming: boolean, held: string, timer: any } | null} */
let asked = null;
let tab = null; // the one tab that is used
let changed = () => {};

// Calls fn after each visit to worldfootball, in any tab, and when the page asked for is held or goes on.
export function watchWorldfootball(fn) {
    changed = fn;
    onChange('worldfootballVisit', () => {
        const visit = lastVisit();
        if (visit && asked && asked.answers(visit)) {
            if (visit.check) holdAfter(PATIENCE, 'check');
            else asked.done(visit);
        }
        fn();
    });
}

// Has worldfootball answered lately, and is the list of that day saved?
// → { ready, at: the last answer or null, games, held, check: a browser check came last }
export function worldfootballState(date, now = Date.now()) {
    const visit = lastVisit();
    const check = !!visit && visit.check;
    const at = visit && !check ? visit.at : null;
    const games = savedGames(date);
    return { ready: games > 0 && at !== null && now - at < READY, at, games, held: asked ? asked.held : '', check };
}

function closeTab() {
    const old = tab;
    tab = null;
    if (old && old.close) old.close();
}

function hold(why) {
    if (!asked) return;
    clearTimeout(asked.timer);
    asked.held = why;
    changed();
}
function holdAfter(ms, why) {
    if (!asked || asked.held || asked.warming) return; // at a warm-up the owner is there
    clearTimeout(asked.timer);
    asked.timer = setTimeout(() => hold(why), ms);
}

function openTab(front) {
    closeTab();
    const mine = GM_openInTab(WORLDFOOTBALL + asked.path, { active: front, insert: true });
    tab = mine;
    if (!mine) return;
    mine.onclose = () => {
        if (tab !== mine) return; // closed here
        tab = null;
        if (asked && asked.warming) giveUp();
        else hold('closed');
    };
}

// Opens a page → its visit, or null when it is given up. It is waited for as long as it takes: a browser check may need the owner.
// answers(visit): is that this page, or a check in its place?
function openPage(path, { warming = false, answers }) {
    giveUp();
    return new Promise(resolve => {
        const done = visit => {
            clearTimeout(asked.timer);
            asked = null;
            closeTab();
            resolve(visit);
        };
        asked = { path, answers, done, warming, held: '', timer: 0 };
        openTab(warming);
        holdAfter(WAIT, 'no answer');
    });
}

// The page that is held, in front: the owner passes the check there, and everything goes on by itself.
export function openHeld() {
    if (!asked) return;
    asked.held = '';
    openTab(true);
    changed();
}

export function giveUp() {
    if (asked) asked.done(null);
}

// The list of a game is saved, and not older than a day: nothing to read.
const hasList = game => {
    const list = listOfGame(game);
    return !!list && Date.now() - list.at < DAY;
};

// Warm-up: the list of that day opens in front, for as long as the owner needs to pass a check → has it come?
export async function warmUp(date) {
    const visit = await openPage(dayPath(date), { warming: true, answers: v => v.url.startsWith('/matches-today/') });
    return !!visit && savedGames(date) > 0;
}

// The meetings of a match of the day, read in a background tab and linked to its FBref page. The day's list must be saved.
// match: { date, utc, women, homeNames, awayNames, pairKey } → '' when done, else what went wrong:
// 'not recognised' | 'no meetings' | 'given up'
export async function readMeetings(match) {
    const game = findGame(match);
    if (!game) return 'not recognised';
    if (!hasList(game)) {
        const visit = await openPage(matchPath(game), { answers: v => v.url.includes(`/ma${game.id}/`) });
        if (!visit) return 'given up';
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
