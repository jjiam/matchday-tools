// Astro tab: the next or the previous game's when and where — the input for the astro calculations — and the two boards.
//   When:  FBref's venue time (local kick-off) and the UTC moment → UTC offset at the venue that day.
//   Where: place-form.js.
import {
    button,
    el,
    todayISO,
    longDate,
    utcOffsetMinutes,
    formatOffset,
    utcClock,
    utcStamp,
    readTheme,
    localClock,
} from '../../infrastructure/dom/index.js';
import { gamesAround, historyTable, panelSpot } from '../../adapters/fbref/index.js';
import { homeClass, kickOffTimes, womenBadge } from '../../shared/index.js';
import { keepKickOff, kickOffNow, lastKickOff } from '../kick-off-store.js';
import { injectAstroStyles } from './styles.js';
import { showWholeSignBoard, showSripatiBoard } from './board.js';
import { createPlaceForm } from './place-form.js';

const strong = (...content) => el('strong', {}, ...content);
const yourTime = ms => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });

function offsetOf({ utc, localTime }) {
    const offset = utc ? utcOffsetMinutes(utc, localTime) : null;
    if (offset === null) return 'unknown (no kick-off time)';
    const title = `FBref: venue time ${localTime} = ${utcClock(utc)}`;
    return el('span', { title }, strong(formatOffset(offset)), ' at the venue that day');
}

// What FBref says about the game: [name, value] pairs.
const aboutGame = game => [
    ['Game', strong(el('span', { class: homeClass(true) }, game.home), ` v ${game.away}`)],
    ['Competition', [game.comp, game.round !== game.comp && game.round].filter(Boolean).join(' · ') || '—'],
    ['Date', `${longDate(game.date)} (${game.date})`],
    ['Venue', game.venue || '—'],
    ['Local kick-off', game.localTime ? el('span', {}, strong(game.localTime), ' venue time') : `not on FBref${game.past ? '' : ' yet'}`],
    ['UTC offset', offsetOf(game)],
    ['Kick-off (UTC)', game.utc ? strong(utcStamp(game.utc)) : '—'],
    ['Your time', game.utc ? yourTime(game.utc) : '—'],
];

// The sites disagree about the kick-off, or FBref has none: says so, and lets you choose the time to calculate with.
// used: the one chosen now. onChoose({ utc, sources }): another time was chosen.
function kickOffWarning(times, used, fromFbref, onChoose) {
    const option = time =>
        el(
            'label',
            { title: `${yourTime(time.utc)} · ${utcStamp(time.utc)}` },
            el('input', { type: 'radio', name: 'fa-kick-off', checked: time === used, on: { change: () => onChoose(time) } }),
            strong(localClock(time.utc)),
            ` ${time.sources.join(', ')}`,
        );
    const why = fromFbref ? '⚠ Kick-off differs (your time).' : '⚠ FBref has no kick-off time yet (your time).';
    return el(
        'div',
        { class: 'fa-kick-off', role: 'radiogroup' },
        el('span', { class: 'fa-warn' }, why),
        ' Calculate with:',
        times.map(time => option(time)),
    );
}

// Another time than at your last visit: another chart.
const changedNote = (was, now) =>
    el(
        'p',
        { class: 'fa-warn' },
        was.chosen
            ? `⚠ No site says your kick-off, ${localClock(was.utc)}, any more: ${localClock(now.utc)} is used (your time).`
            : `⚠ The kick-off was ${localClock(was.utc)} when you last made this chart, now it is ${localClock(now.utc)} (your time).`,
    );

// Page 1: the game and its place. Page 2: whole-sign board. Page 3: Sripati board.
// times: [{ utc, sources }], the time to use first. swap: null, or { label, go(page) }: the link to the other game, which opens the
// page (0, 1, 2) that this one was on.
// view: { zodiac }, the one chosen on the boards.
function gamePages(game, { times, swap, view }) {
    const [first, wholeSign, sripati] = [false, true, true].map(hidden => el('div', { class: 'fa-page', hidden }));
    const pages = [first, wholeSign, sripati];
    const show = page => pages.forEach(p => (p.hidden = p !== page));
    const doubtful = times.length > 1 || (!game.utc && times.length > 0);
    const last = lastKickOff(game);
    const { time: found, was } = kickOffNow(times, last);
    let kickOff = found;
    let chosen = !!(last && last.chosen && !was);
    const choose = time => {
        [kickOff, chosen] = [time, true];
        keepKickOff(game, time.utc, true);
        first.querySelector(':scope > .fa-warn')?.remove(); // the note about another time: you have decided
    };
    const note = () => (was && kickOff === found && !chosen ? changedNote(was, found) : '');
    const swapLink = page => (swap ? button(swap.label, () => swap.go(page), { class: 'fa-swap' }) : null);

    // straightOn: to the Sripati board.
    function calculate(straightOn = false) {
        const noTime = game.past ? 'FBref has no kick-off time for this game' : 'No kick-off time on FBref yet';
        if (!kickOff) return form.say(`${noTime}, so there is nothing to calculate.`, 'err');
        const place = form.coordinates();
        if (!place) return form.say('Enter a latitude and longitude first.', 'err');
        const according = doubtful ? kickOff.sources.join(', ') : '';
        keepKickOff(game, kickOff.utc, chosen);
        show(wholeSign);
        showWholeSignBoard(wholeSign, {
            game,
            utc: kickOff.utc,
            according,
            note: note(),
            ...place,
            back: () => show(first),
            sripati: (both, redraw) => {
                const backToWholeSign = () => {
                    show(wholeSign);
                    redraw();
                };
                show(sripati);
                showSripatiBoard(sripati, { game, both, according, note: note(), back: backToWholeSign, swap: swapLink(2), view });
            },
            straightOn,
            view,
            swap: swapLink(1),
        });
    }
    const form = createPlaceForm(game, () => calculate());

    first.append(
        el('h3', { class: 'fd-title' }, `Astro — ${game.past ? 'previous' : 'next'} game`, game.women ? womenBadge() : null, swapLink(0)),
        el(
            'dl',
            { class: 'fa-grid' },
            aboutGame(game).flatMap(([name, value]) => [el('dt', {}, name), el('dd', {}, value)]),
            el('dt', {}, 'Location'),
            form.found,
        ),
        note(),
        doubtful ? kickOffWarning(times, kickOff, !!game.utc, choose) : '',
        form.fields,
    );
    // Looks the place up; for a board (page 1 or 2) it is drawn as soon as the place is known.
    async function start(page) {
        await form.lookUp();
        if (page && first.isConnected && !first.hidden) calculate(page === 2);
    }
    return { pages, start };
}

const fbrefOnly = game => kickOffTimes([{ source: 'FBref', utc: game.utc }]);

// kickOffsOf(game) → [{ utc, sources }]: its kick-off according to the sites, the time to use first (shared/kick-offs.js).
// xgOf(game) → { home, away } or null: its xG, for the omen scanner.
/**
 * @param {(game: any) => { utc: number, sources: string[] }[]} [kickOffsOf]
 * @param {(game: any) => { home: number, away: number } | null} [xgOf]
 */
export function openAstroPanel(kickOffsOf = fbrefOnly, xgOf = () => null) {
    if (document.getElementById('fd-astro')) return;
    const table = historyTable();
    if (!table) {
        alert('⚠ No match history table found on this page.');
        return;
    }
    injectAstroStyles(readTheme(table));
    const panel = el('div', { id: 'fd-astro' });
    const close = button('✕', () => panel.remove(), { class: 'fa-close', title: 'Close' });
    const anchor = document.getElementById('fd-dashboard') || panelSpot(table);
    anchor.parentNode.insertBefore(panel, anchor);

    const view = { zodiac: 'tropical' }; // until the panel is closed
    const { next, previous } = gamesAround(table, todayISO());

    /** @param {any} game  @param {number} [page] */
    function open(game, page = 0) {
        const other = game === next ? previous : next;
        const swap = other && { label: `${other === next ? 'next' : 'previous'} game`, go: from => open(other, from) };
        // What other sites say is about the next game: the previous one has the same teams.
        const times = game === next ? kickOffsOf(game) : fbrefOnly(game);
        const { pages, start } = gamePages({ ...game, xgNow: () => xgOf(game) }, { times, swap, view });
        panel.replaceChildren(close, ...pages);
        void start(page);
    }
    if (next || previous) return open(next || previous);
    panel.append(close, el('h3', { class: 'fd-title' }, 'Astro'), el('p', { class: 'fa-muted' }, 'No game with a date on this page.'));
}
