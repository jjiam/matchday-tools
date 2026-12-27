// Older meetings from worldfootball for the matches of the day: the warm-up above the leagues, a button on each
// league's heading, and a History cell on each row.
import { COLOR, FONT, ask, button, buttonColours, el, localClock } from '../infrastructure/dom/index.js';
import { onChange } from '../infrastructure/storage/index.js';
import { extraCells, firstCompetition, headingOf, matchupPath, scheduleTables } from '../adapters/fbref/index.js';
import {
    RETURN_HASH,
    giveUp,
    linkedLists,
    needsNoPage,
    openHeld,
    pageByHand,
    readMeetings,
    saveWorldfootballDetour,
    warmUp,
    watchWorldfootball,
    worldfootballState,
} from '../domain/past-meetings/index.js';
import { sleep } from '../infrastructure/http/index.js';

const GAP = 8000; // between two pages of worldfootball, so as not to ask much of it
const COLUMN = { label: 'History', tip: 'All past meetings of the two teams, from worldfootball' };
const WRONG = {
    'not recognised':
        'This match was not recognised in worldfootball’s list of the day. Click to find it by hand; your pick is remembered.',
    'no meetings': 'No past meetings found on worldfootball’s page. Click to look at it.',
};
// Why the run is held.
const HELD = {
    check: 'worldfootball asks for a browser check',
    'no answer': 'worldfootball doesn’t answer: it may ask for a browser check',
    closed: 'the worldfootball tab was closed',
};

const goOn = held => (held === 'check' ? 'Open the check' : 'Open worldfootball');

export const HISTORY_CSS = `
    #fd-warm { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 4px 14px; font-size: 13px; color: ${COLOR.quiet}; }
    #fd-warm button { padding: 5px 11px; border-radius: 4px; font-size: 13px; font-weight: 600; cursor: pointer; ${buttonColours().soft} }
    #fd-warm b { color: ${COLOR.panelGreen}; }
    #fd-warm .fd-warm-wrong { color: ${COLOR.red}; }
    /* Inside FBref's own headings, so !important: its styles must not win. */
    .fd-league-history { margin-left: 8px !important; padding: 0 7px !important; border: 1px solid ${COLOR.buttonLine} !important;
        border-radius: 4px !important; background: #fff !important; color: ${COLOR.text} !important; cursor: pointer !important;
        font: 12px/18px ${FONT} !important; vertical-align: middle !important; }
    .fd-league-history:disabled { cursor: default !important; color: ${COLOR.panelGreen} !important; }
    /* Drawn from data attributes, so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-hist-col, td.fd-hist-col { text-align: center !important; white-space: nowrap; }
    th.fd-hist-col::after { content: attr(data-label); }
    td.fd-hist-col button { padding: 0 6px; border: 0; background: none; color: ${COLOR.quiet}; font-size: inherit; cursor: pointer; }
    td.fd-hist-col button::before { content: attr(data-v); }
    td.fd-hist-col button:hover:not(:disabled) { text-decoration: underline; }
    td.fd-hist-col button:disabled { cursor: default; }
    td.fd-hist-col button[data-look="done"] { color: ${COLOR.panelGreen}; font-weight: 600; }
    td.fd-hist-col button[data-look="wrong"] { color: ${COLOR.red}; font-weight: 600; }
`;

// What worldfootball needs to know of a row's match.
const matchOfRow = info => ({
    date: info.record.date,
    utc: info.utc,
    women: info.record.women,
    homeNames: info.homeNames,
    awayNames: info.awayNames,
    pairKey: info.h2hKey,
});

export function createHistory({ infoOf, pageDate }) {
    const running = new Map(); // match id → 'waiting' | 'reading' | what went wrong
    const leagues = new Map(); // table → the match ids of its run
    const queue = [];
    let busy = false;
    let warming = false;
    const bar = el('div', { id: 'fd-warm' });
    const state = () => worldfootballState(pageDate);
    const isActive = id => ['waiting', 'reading'].includes(running.get(id));

    // ── Warm-up ──
    function status() {
        const { ready, at, games, held, check } = state();
        if (held) {
            return [
                el('span', { class: 'fd-warm-wrong' }, `⏸ ${HELD[held]}`),
                button(goOn(held), openHeld, {
                    title: 'Opens the page in front. When it has come, its tab closes and the reading goes on.',
                }),
                button('Stop', stopAll, { title: 'What has been read stays' }),
            ];
        }
        if (warming) return ['waiting for worldfootball’s page: confirm its browser check, if there is one'];
        const list = games ? ` · list of the day saved, ${games} matches` : '';
        if (ready) return [el('b', {}, '✓ ready'), `last answer ${localClock(at)}${list}`];
        if (check) return ['asked for a browser check last'];
        return [at ? `last answer ${localClock(at)}${list}` : 'not visited yet'];
    }
    function renderBar() {
        const place = firstCompetition();
        if (!place) return;
        if (bar.nextElementSibling !== place) place.before(bar);
        const title = 'Opens worldfootball’s list of this day in front, so that you can pass a browser check';
        bar.replaceChildren(button('🌐 Warm up worldfootball', warm, { title, disabled: busy }), ...status());
    }
    async function warm() {
        warming = true;
        const coming = warmUp(pageDate);
        renderBar();
        const came = await coming;
        warming = false;
        renderBar();
        return came;
    }
    const wantsToWarm = () =>
        ask({
            title: ['Warm up worldfootball first?'],
            body: [
                el(
                    'p',
                    { class: 'fd-ask-note' },
                    'Its list of the day opens in front. If it asks for a browser check, confirm it. The tab then closes, and the reading starts by itself.',
                ),
            ],
            yes: 'Open worldfootball',
        });

    // ── Reading ── one match after another; what is clicked meanwhile queues up
    // → were they taken? Not when worldfootball isn't ready and stays so.
    async function read(infos) {
        if (warming) return false;
        if (!busy && !state().ready && !((await wantsToWarm()) && (await warm()))) return false;
        const fresh = infos.filter(info => !isActive(info.id));
        fresh.forEach(info => running.set(info.id, 'waiting'));
        queue.push(...fresh);
        if (!busy) work().catch(err => console.warn('[FBref Tools] worldfootball:', err));
        render();
        return true;
    }
    async function work() {
        busy = true;
        while (queue.length) {
            const info = queue.shift();
            const match = matchOfRow(info);
            const quick = needsNoPage(match);
            running.set(info.id, 'reading');
            render();
            const wrong = await readMeetings(match);
            if (wrong && wrong !== 'given up') running.set(info.id, wrong);
            else running.delete(info.id);
            render();
            if (queue.length && !quick) await sleep(GAP);
        }
        busy = false;
        render();
    }
    // Takes these matches out of the run; what has been read stays.
    function stop(ids) {
        const reading = ids.some(id => running.get(id) === 'reading');
        const left = queue.filter(info => !ids.includes(info.id));
        queue.splice(0, queue.length, ...left);
        ids.filter(isActive).forEach(id => running.delete(id));
        if (reading) giveUp();
        render();
    }
    const stopAll = () => stop([...running.keys()]);

    // ── A whole league ──
    // The matches to read: those still to be played (on a day that is over: all), without a saved list and without a ⚠.
    function toRead(table, lists) {
        const infos = [...table.querySelectorAll('tbody tr')].map(infoOf).filter(info => info && info.h2hKey);
        const ahead = infos.filter(info => !info.record.score);
        return (ahead.length ? ahead : infos).filter(info => !lists.has(info.h2hKey) && !running.has(info.id));
    }
    async function readLeague(table) {
        const infos = toRead(table, linkedLists());
        if (!(await read(infos))) return;
        leagues.set(
            table,
            infos.map(info => info.id),
        );
        render();
    }
    function leagueButtons(table, { lists, held }) {
        const ids = leagues.get(table) || [];
        const left = ids.filter(isActive).length;
        const props = { class: 'fd-league-history' };
        const holds = held && ids.some(id => running.get(id) === 'reading');
        if (left)
            return [
                button(`History · ${ids.length - left} of ${ids.length}`, () => {}, { ...props, disabled: true }),
                ...(holds ? [button(`⏸ ${goOn(held)}`, openHeld, { ...props, title: HELD[held] })] : []),
                button('stop', () => stop(ids), { ...props, title: 'What has been read stays' }),
            ];
        const n = toRead(table, lists).length;
        const title = 'Reads all past meetings of these matches from worldfootball, one after another in a background tab';
        return n ? [button(`History · ${n}`, () => readLeague(table), { ...props, title })] : [];
    }
    function renderHeading(table, known) {
        const heading = headingOf(table);
        if (!heading) return;
        heading.querySelectorAll('.fd-league-history').forEach(old => old.remove());
        heading.append(...leagueButtons(table, known));
    }

    // On worldfootball, in front, as from the match's head-to-head page: what is saved there comes back here by itself.
    function openByHand(info) {
        const match = matchOfRow(info);
        const { url, wfMatchId } = pageByHand(match);
        const fbrefUrl = matchupPath(info.record.url, info.h2hKey) + RETURN_HASH;
        saveWorldfootballDetour({ ...match, teams: [info.record.home, info.record.away], fbrefUrl, wfMatchId });
        GM_openInTab(url, { active: true, insert: true });
    }

    // ── Drawing ──
    function lookOf(info, { lists, held }) {
        const now = running.get(info.id);
        const count = lists.get(info.h2hKey);
        if (now === 'waiting') return { v: 'waiting', look: now, title: 'After the matches before it' };
        if (now === 'reading' && held)
            return { v: '⏸', look: 'held', title: `Held: ${HELD[held]}. Click to open the page in front.`, click: openHeld };
        if (now === 'reading') return { v: '⏳', look: now, title: 'Reading worldfootball in a background tab…' };
        if (count) return { v: `✓ ${count}`, look: 'done', title: `${count} past meetings saved from worldfootball` };
        if (now) return { v: '⚠', look: 'wrong', title: WRONG[now], click: () => openByHand(info) };
        const title = 'Read all past meetings from worldfootball, in a background tab';
        return { v: 'read', look: 'none', title, click: () => read([info]) };
    }
    function fill(cell, info, known) {
        if (!info || !info.h2hKey) return cell.replaceChildren();
        const { v, look, title, click } = lookOf(info, known);
        const props = { 'data-v': v, 'data-look': look, title, 'aria-label': `${v}: ${title}`, disabled: !click };
        return cell.replaceChildren(button('', () => click && click(), props));
    }
    function render() {
        renderBar();
        const lists = linkedLists();
        const { held } = state();
        scheduleTables().forEach(table => {
            renderHeading(table, { lists, held });
            table.querySelectorAll('tr').forEach(row => {
                const heading = !!row.closest('thead');
                const cells = extraCells(row, { cls: 'fd-hist-col', columns: [COLUMN], heading, onNew: () => {} });
                if (!heading) fill(cells[0], infoOf(row), { lists, held });
            });
        });
    }

    watchWorldfootball(render);
    // Lists saved by hand, here or in another tab.
    onChange('worldfootballLists', render);
    onChange('worldfootballDays', renderBar);
    return { render };
}
