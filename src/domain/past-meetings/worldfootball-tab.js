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
const SETTLE = 200; // between looks at the storage: what another tab saves can come in any order
const LOOKS = 15;

const dayPath = date => `/matches-today/dn${date}/`;
const matchPath = game => `${game.u}head-to-head/`;

let silent = false; // the last page asked for didn't come
let tab = null; // the one tab that is used
/** @type {((visit: any) => void) | null} */
let waiting = null;

// Calls fn after each visit to worldfootball, in any tab.
export function onVisit(fn) {
    onChange('worldfootballVisit', () => {
        const visit = lastVisit();
        if (visit && !visit.check) silent = false;
        if (visit && waiting) waiting(visit);
        fn();
    });
}

// Has worldfootball answered lately, and is the list of that day saved? → { ready, at: the last answer or null, games }
export function worldfootballState(date, now = Date.now()) {
    const visit = lastVisit();
    const at = visit && !visit.check ? visit.at : null;
    const games = savedGames(date);
    return { ready: !silent && games > 0 && at !== null && now - at < READY, at, games, silent };
}

function closeTab() {
    const old = tab;
    tab = null;
    if (old && old.close) old.close();
}

// The list of a game is saved, and not older than a day: nothing to read.
const hasList = game => {
    const list = listOfGame(game);
    return !!list && Date.now() - list.at < DAY;
};

// Opens a page → its visit { count, check }, or null when it didn't come: too late, or its tab was closed.
// answers(visit): is that an answer from this page?
function openPage(path, { front, answers }) {
    closeTab();
    return new Promise(resolve => {
        const done = visit => {
            waiting = null;
            clearTimeout(timer);
            resolve(visit);
        };
        const timer = front ? undefined : setTimeout(() => done(null), WAIT);
        waiting = visit => answers(visit) && done(visit);
        const mine = GM_openInTab(WORLDFOOTBALL + path, { active: front, insert: true });
        tab = mine;
        if (!mine) return;
        mine.onclose = () => {
            if (tab !== mine) return; // closed here
            tab = null;
            done(null);
        };
    });
}

// Warm-up: the list of that day opens in front, for as long as the owner needs to pass a check → has it come?
export async function warmUp(date) {
    const visit = await openPage(dayPath(date), { front: true, answers: v => v.count > 0 && v.url.startsWith('/matches-today/') });
    if (visit) closeTab();
    return !!visit && savedGames(date) > 0;
}

// The meetings of a match of the day, read in a background tab and linked to its FBref page. The day's list must be saved.
// match: { date, utc, women, homeNames, awayNames, pairKey } → '' when done, else what went wrong:
// 'not recognised' | 'no meetings' | 'check' | 'no answer'
export async function readMeetings(match) {
    const game = findGame(match);
    if (!game) return 'not recognised';
    if (hasList(game)) {
        linkHistory(listOfGame(game).key, match.pairKey);
        return '';
    }
    const visit = await openPage(matchPath(game), { front: false, answers: v => v.url.includes(`/ma${game.id}/`) });
    if (!visit || visit.check) {
        silent = true; // its tab stays open: the owner may see there what is in the way
        return visit ? 'check' : 'no answer';
    }
    closeTab();
    if (!visit.count) return 'no meetings';
    for (let n = 0; n < LOOKS && !hasList(game); n++) await sleep(SETTLE);
    const list = listOfGame(game);
    if (!list) return 'no meetings';
    linkHistory(list.key, match.pairKey);
    return '';
}

// Where the owner can go on by hand: the match's own page, or the day's list to find it in. → { url, wfMatchId }
export function pageByHand(match) {
    const game = findGame(match);
    return { url: WORLDFOOTBALL + (game ? matchPath(game) : dayPath(match.date)), wfMatchId: game ? game.id : null };
}
