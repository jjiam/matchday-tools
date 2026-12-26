// Older meetings from worldfootball for the matches of the day: the warm-up above the leagues, and a History cell on each row.
import { COLOR, ask, button, buttonColours, el, localClock } from '../infrastructure/dom/index.js';
import { onChange } from '../infrastructure/storage/index.js';
import { extraCells, firstCompetition, matchupPath, scheduleTables } from '../adapters/fbref/index.js';
import {
    RETURN_HASH,
    linkedLists,
    onVisit,
    pageByHand,
    readMeetings,
    saveWorldfootballDetour,
    warmUp,
    worldfootballState,
} from '../domain/past-meetings/index.js';
import { sleep } from '../infrastructure/http/index.js';

const GAP = 3000; // between two matches
const COLUMN = { label: 'History', tip: 'All past meetings of the two teams, from worldfootball' };
const WRONG = {
    'not recognised':
        'This match was not recognised in worldfootball’s list of the day. Click to find it by hand; your pick is remembered.',
    'no meetings': 'No past meetings found on worldfootball’s page. Click to look at it.',
    check: 'worldfootball asks for a browser check. Warm up again, or click to open the page.',
    'no answer': 'No answer from worldfootball. Warm up again, or click to open the page.',
};

export const HISTORY_CSS = `
    #fd-warm { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 4px 14px; font-size: 13px; color: ${COLOR.quiet}; }
    #fd-warm button { padding: 5px 11px; border-radius: 4px; font-size: 13px; font-weight: 600; cursor: pointer; ${buttonColours().soft} }
    #fd-warm b { color: ${COLOR.panelGreen}; }
    #fd-warm .fd-warm-wrong { color: ${COLOR.red}; }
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
    const queue = [];
    let busy = false;
    let warming = false;
    const bar = el('div', { id: 'fd-warm' });

    // ── Warm-up ──
    function status() {
        const { ready, at, games, silent } = worldfootballState(pageDate);
        if (warming) return ['waiting for worldfootball’s page: confirm its browser check, if there is one'];
        if (silent) return [el('span', { class: 'fd-warm-wrong' }, 'worldfootball doesn’t answer any more: warm up again')];
        const list = games ? ` · list of the day saved, ${games} matches` : '';
        if (ready) return [el('b', {}, '✓ ready'), `last answer ${localClock(at)}${list}`];
        return [at ? `last answer ${localClock(at)}${list}` : 'not visited yet'];
    }
    function renderBar() {
        const place = firstCompetition();
        if (!place) return;
        if (bar.nextElementSibling !== place) place.before(bar);
        const title = 'Opens worldfootball’s list of this day in front, so that you can pass a browser check';
        bar.replaceChildren(button('🌐 Warm up worldfootball', warm, { title }), ...status());
    }
    async function warm() {
        warming = true;
        renderBar();
        const came = await warmUp(pageDate);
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
                    'Its list of the day opens in front. If it asks for a browser check, confirm it. The tab then closes, and the match is read by itself.',
                ),
            ],
            yes: 'Open worldfootball',
        });

    // ── Reading ── one match after another
    async function read(info) {
        if (warming || running.get(info.id) === 'waiting') return;
        if (!worldfootballState(pageDate).ready && !((await wantsToWarm()) && (await warm()))) return;
        running.set(info.id, 'waiting');
        queue.push(info);
        render();
        if (!busy) await work();
    }
    async function work() {
        busy = true;
        while (queue.length) {
            const info = queue.shift();
            running.set(info.id, 'reading');
            render();
            const wrong = await readMeetings(matchOfRow(info));
            if (wrong) running.set(info.id, wrong);
            else running.delete(info.id);
            // Nothing comes any more: the others would fail too.
            if (worldfootballState(pageDate).silent) queue.splice(0).forEach(({ id }) => running.delete(id));
            render();
            if (queue.length) await sleep(GAP);
        }
        busy = false;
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
    function lookOf(info, lists) {
        const state = running.get(info.id);
        const count = lists.get(info.h2hKey);
        if (state === 'waiting') return { v: 'waiting', state, title: 'After the matches before it' };
        if (state === 'reading') return { v: '⏳', state, title: 'Reading worldfootball in a background tab…' };
        if (count) return { v: `✓ ${count}`, state: 'done', title: `${count} past meetings saved from worldfootball` };
        if (state) return { v: '⚠', state: 'wrong', title: WRONG[state], click: () => openByHand(info) };
        return {
            v: 'read',
            state: 'none',
            title: 'Read all past meetings from worldfootball, in a background tab',
            click: () => read(info),
        };
    }
    function fill(cell, info, lists) {
        if (!info || !info.h2hKey) return cell.replaceChildren();
        const { v, state, title, click } = lookOf(info, lists);
        const props = { 'data-v': v, 'data-look': state, title, 'aria-label': `${v}: ${title}`, disabled: !click };
        return cell.replaceChildren(button('', () => click && click(), props));
    }
    function render() {
        renderBar();
        const lists = linkedLists();
        scheduleTables().forEach(table => {
            table.querySelectorAll('tr').forEach(row => {
                const heading = !!row.closest('thead');
                const cells = extraCells(row, { cls: 'fd-hist-col', columns: [COLUMN], heading, onNew: () => {} });
                if (!heading) fill(cells[0], infoOf(row), lists);
            });
        });
    }

    onVisit(renderBar);
    // Lists saved by hand, here or in another tab.
    onChange('worldfootballLists', render);
    onChange('worldfootballDays', renderBar);
    return { render };
}
