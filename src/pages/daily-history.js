// Past meetings, from worldfootball and FBref, for the matches of the day: the warm-up above the leagues, a button on each
// league's heading, and a History cell on each row.
import { COLOR, FONT, MONTHS, ask, button, buttonColours, el, localClock } from '../infrastructure/dom/index.js';
import { powerNumber, powerOf } from '../domain/day-numbers/index.js';
import { onChange } from '../infrastructure/storage/index.js';
import { extraCells, firstCompetition, headingOf, matchupPath, pausedUntil, scheduleTables } from '../adapters/fbref/index.js';
import {
    RETURN_HASH,
    giveUp,
    keptFbref,
    needsNoPage,
    onVisit,
    pageByHand,
    readFbref,
    readMeetings,
    savedMeetings,
    saveWorldfootballDetour,
    warmUp,
    worldfootballState,
} from '../domain/past-meetings/index.js';
import { shownNames } from '../domain/hidden-names/index.js';
import { sleep } from '../infrastructure/http/index.js';

const GAP = 10000; // between two matches: each takes a page of worldfootball and one of FBref, which allows 10 a minute, yours included
const HISTORY = { label: 'History', tip: 'All past meetings of the two teams, from worldfootball and FBref' };
const WRONG = {
    'not recognised':
        'This match was not recognised in worldfootball’s list of the day. Click to find it by hand; your pick is remembered.',
    'fbref failed': 'FBref’s head-to-head page could not be read. Click to try again.',
    'no answer': 'No answer from worldfootball. Click to open the page.',
    'no meetings': 'No past meetings found on worldfootball’s page. Click to look at it.',
};
// Nothing more can be read: Cloudflare's pages until the owner has seen to it, and a refusal of FBref for an hour.
const STOPPED = {
    'fbref check': {
        title: 'FBref asks for a browser check',
        text: 'The reading has stopped. The match’s head-to-head page is open in a new tab: confirm the check there, then click ⚡ again. What has been read stays.',
    },
    'fbref refused': {
        title: 'FBref asks the script to slow down',
        text: 'The reading has stopped, and the script asks FBref for nothing for an hour. What has been read stays.',
    },
    check: {
        title: 'worldfootball asks for a browser check',
        text: 'The reading has stopped. The page is open in a new tab: confirm the check there, then click ⚡ again. What has been read stays.',
    },
    blocked: {
        title: 'worldfootball has blocked you for now',
        text: 'The reading has stopped. The page is open in a new tab. Trying again at once can make it last longer, so wait before you warm up again. What has been read stays.',
    },
};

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
    th.fd-power-no, td.fd-power-no { padding: 0 8px !important; text-align: left !important; cursor: default; }
    td.fd-power-no b { color: ${COLOR.power}; }
    td.fd-power-no b::before, td.fd-power-no span::before { content: attr(data-v); }
    td.fd-power-no span { color: ${COLOR.quiet}; }
    th.fd-hist-col::after { content: attr(data-label); }
    td.fd-hist-col button { padding: 0 6px; border: 0; background: none; color: ${COLOR.quiet}; font: inherit; vertical-align: baseline; cursor: pointer; }
    td.fd-hist-col button::before { content: attr(data-v); }
    td.fd-hist-col button:hover:not(:disabled) { text-decoration: underline; }
    td.fd-hist-col button:disabled { cursor: default; }
    td.fd-hist-col button[data-look="done"] { color: ${COLOR.panelGreen}; font-weight: 600; }
    td.fd-hist-col button[data-look="power"] { color: ${COLOR.power}; font-weight: 700; }
    td.fd-hist-col button[data-look="wrong"] { color: ${COLOR.red}; font-weight: 600; }
`;

const pathOf = info => matchupPath(info.record.url, info.h2hKey);

// What worldfootball needs to know of a row's match.
const matchOfRow = info => ({
    date: info.record.date,
    utc: info.utc,
    women: info.record.women,
    homeNames: info.homeNames,
    awayNames: info.awayNames,
    pairKey: info.h2hKey,
});

// onRead(): the meetings of a match have been read.
export function createHistory({ infoOf, pageDate, onRead }) {
    const POWER_NUMBER = {
        label: `Power no. ${Number(pageDate.slice(8))}`,
        tip: 'The team that has won on this day of the month, in any month, and never lost to the other',
    };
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
        const { ready, at, games, problem } = state();
        const waitsForOwner = warming && problem !== 'blocked';
        if (waitsForOwner) return ['waiting for worldfootball’s page: confirm its browser check, if there is one'];
        if (problem) return [el('span', { class: 'fd-warm-wrong' }, STOPPED[problem].title)];
        const list = games ? ` · list of the day saved, ${games} matches` : '';
        if (ready) return [el('b', {}, '✓ ready'), `last answer ${localClock(at)}${list}`];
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
        const asksWorldfootball = !state().games || infos.some(info => !needsNoPage(matchOfRow(info)));
        if (!busy && asksWorldfootball && !state().ready && !((await wantsToWarm()) && (await warm()))) return false;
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
            const quick = needsNoPage(match) && !!keptFbref(info.h2hKey);
            running.set(info.id, 'reading');
            render();
            const wrong = (await readMeetings(match)) || (await readFbref(info.h2hKey, pathOf(info), [info.record.home, info.record.away]));
            if (running.get(info.id) !== 'reading') continue; // stopped meanwhile
            if (wrong && !STOPPED[wrong]) running.set(info.id, wrong);
            else running.delete(info.id);
            if (!wrong) onRead();
            if (STOPPED[wrong]) stopFor(wrong);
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
    function stopFor(problem) {
        stop([...running.keys()]);
        const { title, text } = STOPPED[problem];
        const until = problem === 'fbref refused' ? ` It can go on at ${localClock(pausedUntil())}.` : '';
        void ask({ title: [title], body: [el('p', { class: 'fd-ask-note' }, text, until)], yes: 'OK', no: '' });
    }

    // ── A whole league ──
    // The matches to read: those still to be played (on a day that is over: all), without saved meetings and without a ⚠.
    function toRead(table, meetingsOf) {
        const infos = [...table.querySelectorAll('tbody tr')].map(row => infoOf(row)).filter(info => info && info.h2hKey);
        const ahead = infos.filter(info => !info.record.score);
        return (ahead.length ? ahead : infos).filter(info => !meetingsOf(info.h2hKey) && !running.has(info.id));
    }
    async function readLeague(table) {
        const infos = toRead(table, savedMeetings());
        if (!(await read(infos))) return;
        leagues.set(
            table,
            infos.map(info => info.id),
        );
        render();
    }
    function leagueButtons(table, meetingsOf) {
        const ids = leagues.get(table) || [];
        const left = ids.filter(isActive).length;
        const props = { class: 'fd-league-history' };
        if (left)
            return [
                button(`⚡ Power dates · ${ids.length - left} of ${ids.length}`, () => {}, { ...props, disabled: true }),
                button('stop', () => stop(ids), { ...props, title: 'What has been read stays' }),
            ];
        const n = toRead(table, meetingsOf).length;
        const title =
            'Reads all past meetings of these matches, from worldfootball in a background tab and from FBref, one match after another';
        return n ? [button(`⚡ Power dates · ${n}`, () => readLeague(table), { ...props, title })] : [];
    }
    function renderHeading(table, meetingsOf) {
        const heading = headingOf(table);
        if (!heading) return;
        heading.querySelectorAll('.fd-league-history').forEach(old => old.remove());
        heading.append(...leagueButtons(table, meetingsOf));
    }

    // On worldfootball, in front, as from the match's head-to-head page: what is saved there comes back here by itself.
    function openByHand(info) {
        const match = matchOfRow(info);
        const { url, wfMatchId } = pageByHand(match);
        const fbrefUrl = pathOf(info) + RETURN_HASH;
        saveWorldfootballDetour({ ...match, teams: [info.record.home, info.record.away], fbrefUrl, wfMatchId });
        GM_openInTab(url, { active: true, insert: true });
    }

    // ── Drawing ──
    // The meetings of both sites are known and merged.
    function found(info, { ok, meetings }) {
        if (!ok) {
            const open = () => GM_openInTab(`https://fbref.com${pathOf(info)}${RETURN_HASH}`, { active: true, insert: true });
            const title = 'worldfootball’s list doesn’t match FBref’s meetings. Click to decide on the match’s head-to-head page.';
            return { v: '⚠', look: 'wrong', title, click: open };
        }
        const past = meetings.filter(m => m.dateStr !== info.record.date);
        const { dates } = powerOf(
            info.record.date,
            past.map(m => m.dateStr),
        );
        const [, month, day] = info.record.date.split('-').map(Number);
        const name = MONTHS[month - 1];
        const when = `${day} ${name[0].toUpperCase()}${name.slice(1, 3)}`; // 27 Dec
        const saved = `${past.length} past ${past.length === 1 ? 'meeting' : 'meetings'}`;
        if (!dates.length) return { v: `✓ ${past.length}`, look: 'done', title: `${saved}, none on ${when}` };
        const years = dates.map(d => d.slice(0, 4)).join(', ');
        return { v: `⚡ ${dates.length}`, look: 'power', title: `Power dates on ${when}: ${years} · ${saved}` };
    }
    function lookOf(info, history) {
        const now = running.get(info.id);
        if (now === 'waiting') return { v: 'waiting', look: now, title: 'After the matches before it' };
        if (now === 'reading') return { v: '⏳', look: now, title: 'Reading worldfootball, in a background tab, and FBref…' };
        if (history) return found(info, history);
        const again = () => {
            running.delete(info.id);
            return read([info]);
        };
        if (now) return { v: '⚠', look: 'wrong', title: WRONG[now], click: now === 'fbref failed' ? again : () => openByHand(info) };
        const title = 'Read all past meetings, from worldfootball in a background tab and from FBref';
        return { v: 'read', look: 'none', title, click: () => read([info]) };
    }
    function fill(cell, info, history) {
        const { v, look, title, click } = lookOf(info, history);
        const props = { 'data-v': v, 'data-look': look, title, 'aria-label': `${v}: ${title}`, disabled: !click };
        cell.replaceChildren(button('', () => click && click(), props));
    }
    // The team that holds the power number of the match's day, with its wins and draws there.
    function fillPowerNumber(cell, info, history) {
        if (!history || !history.ok) return cell.replaceChildren();
        const { id, record } = info;
        const day = Number(record.date.slice(8));
        const past = history.meetings.filter(m => m.dateStr !== record.date);
        const holder = powerNumber(past, day, history.teams);
        cell.title = holder ? '' : `Neither team has won without a loss on day ${day}`;
        if (!holder) return cell.replaceChildren(el('span', { 'data-v': '–' }));
        const { home, away } = shownNames({ id, ...record });
        const name = holder.team === record.home ? home : away;
        const [won, drawn] = [holder.wins, holder.draws].map(list => list.map(m => `${m.date} ${m.score}`));
        const text = `${won.length}W${drawn.length ? ` ${drawn.length}D` : ''}`;
        cell.title = [`Day ${day}, no losses`, `Won: ${won.join(', ')}`, drawn.length ? `Drawn: ${drawn.join(', ')}` : '']
            .filter(Boolean)
            .join('\n');
        return cell.replaceChildren(el('b', { 'data-v': `${name} ` }), el('span', { 'data-v': text }));
    }
    function render() {
        renderBar();
        const meetingsOf = savedMeetings();
        scheduleTables().forEach(table => {
            renderHeading(table, meetingsOf);
            table.querySelectorAll('tr').forEach(row => {
                const heading = !!row.closest('thead');
                const onNew = (cell, column) => cell.classList.toggle('fd-power-no', column === POWER_NUMBER);
                const [cell, power] = extraCells(row, { cls: 'fd-hist-col', columns: [HISTORY, POWER_NUMBER], heading, onNew });
                const info = heading ? null : infoOf(row);
                if (!info || !info.h2hKey) return;
                const history = meetingsOf(info.h2hKey);
                fill(cell, info, history);
                fillPowerNumber(power, info, history);
            });
        });
    }

    onVisit(renderBar);
    // Lists saved by hand, here or in another tab.
    onChange('worldfootballLists', render);
    onChange('fbrefMeetings', render);
    onChange('worldfootballDays', renderBar);
    return { render };
}
