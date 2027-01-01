// The Astro boards for T (kick-off), T60 and T90 (60 and 90 minutes later):
//   page 2: whole-sign Tables of Significators; Significator Aspects and positions folded below;
//   page 3: Sripati Tables of Significators; Significator Aspects and positions (house frames) folded below.
import { el, utcClock, utcStamp, button } from '../../infrastructure/dom/index.js';
import { signOf, houseFromCusps } from '../zodiac.js';
import { wholeSignChart, SWE_VERSION } from '../ephemeris.js';
import { significatorTable, mergeAspects, MAX_ORB } from '../significators.js';
import { sripatiTable, signDegree } from '../sripati.js';
import { sameCharts } from '../same-charts.js';
import { forScanner } from '../for-scanner.js';
import { openAspectGraph } from './graph.js';
import { folded, number, table } from './table.js';
import { STRENGTH_HEADS, strengthCells, strengthsOf, strengthsPart } from './strengths.js';
import { detailShown } from '../view-store.js';
import { ZODIACS, detailSwitch, drawAgain, zodiacSwitch, zodiacText } from './views.js';
import { MINUTE, fullName, homeClass, shortNames, womenBadge } from '../../shared/index.js';

const num = (x, d = 4) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(d) : '—');
const namesOf = ({ homeNames, awayNames, home, away }) => ({ home: homeNames || [home], away: awayNames || [away] });
const teamNames = game => {
    const { home, away } = namesOf(game);
    return { teamA: fullName(home, home[0]), teamB: fullName(away, away[0]) };
};
const shortTeams = game => {
    const { home, away } = namesOf(game);
    const [teamA, teamB] = shortNames(home, away);
    return { teamA, teamB };
};

const homeFirst = ({ teamA, teamB }) => [el('span', { class: homeClass(true) }, teamA), ` v ${teamB}`];

// same: the marks of sameCharts() for this chart.
const SAME_TIP =
    'Whole sign (WS) and Sripati (SP) give the same chart: the same planets, and the same ruler in the same house, in the six houses 1, 7, 2, 8, 10, 4';
const marks = same => same.map(({ text }) => el('span', { class: 'fa-same', title: SAME_TIP }, text));
// Copies a chart for the omen scanner, and says on the button how it went.
// xgNow(): the game's xG, asked for at the click, as xGaura's list can come after the chart.
// The scanner knows tropical charts only: none for the others.
function copyButton(chart, xgNow, zodiac) {
    if (zodiac !== 'tropical') return null;
    const LABEL = 'Copy for the scanner';
    const copy = async () => {
        const said = await navigator.clipboard.writeText(forScanner({ ...chart, xg: xgNow() })).then(
            () => '✓ Copied',
            () => 'Not allowed to copy',
        );
        copyIt.textContent = said;
        setTimeout(() => (copyIt.textContent = LABEL), 2000);
    };
    const copyIt = button(LABEL, copy, { class: 'fa-btn fa-copy', title: 'Paste it into the omen scanner, at “Find games like a chart”' });
    return copyIt;
}
const box = (title, same, content, ...foot) =>
    el(
        'section',
        { class: 'fa-box' },
        el('h4', { class: 'fa-box-title' }, title, ...marks(same)),
        content,
        el('div', { class: 'fa-box-foot' }, ...foot),
    );

const rulerCell = r => ({
    text: r.ruler.text,
    cls: 'fa-nowrap',
    title: r.ruler.retro ? 'ᴿ retrograde' : r.ruler.station ? 'ˢ stationary' : '',
});
const n = text => number(text);

// Whom a short name in the table stands for.
const whoText = (house, { teamA, teamB }) => ({ 1: teamA, 2: teamA, 7: teamB, 8: teamB })[house] || '';
// A Table of Significators; names: of the teams, in full; planets: a row's planets as text; strengths: for the two columns more on the Sripati board.
const significators = (names, rows, planets, strengths) =>
    table(
        ['House', 'Designate', 'Planets', 'Ruler', ...(strengths ? STRENGTH_HEADS : [])],
        rows.map(r => [
            n(String(r.house)),
            { text: r.designate, cls: 'fa-nowrap fa-who', title: whoText(r.house, names) },
            planets(r).join('; ') || '—',
            rulerCell(r),
            ...(strengths ? strengthCells(r, strengths) : []),
        ]),
    );

function aspectsPart(charts) {
    const merged = mergeAspects(charts);
    const content = merged.rows.length
        ? table(
              ['Significator', 'Aspect', ...merged.labels.map(l => `Orb ${l}`)],
              merged.rows.map(r => [r.sig, r.text, ...merged.labels.map(l => n(r.orbs[l] || '—'))]),
          )
        : el('p', { class: 'fa-muted' }, 'No aspects within 5° involving a significator.');
    const tip = `Longitudinal: conjunction, sextile, square, trine, opposition · orb ≤ ${MAX_ORB}° · (A) applying, (S) separating`;
    return folded('Significator Aspects', tip, content);
}

// The charts: the kick-off and later moments.
const MOMENTS = [
    { label: 'T', desc: 'Inception', after: 0 },
    { label: 'T60', desc: 'Inception + 60 minutes', after: 60 * MINUTE },
    { label: 'T90', desc: 'Inception + 90 minutes', after: 90 * MINUTE },
];
// "T = 2026-12-15 19:45 UTC (kick-off) · T60 = 20:45 UTC · T90 = 21:15 UTC"
const momentsText = (utc, according) => {
    const [first, ...later] = MOMENTS;
    const rest = later.map(({ label, after }) => ` · ${label} = ${utcClock(utc + after)}`).join('');
    return `${first.label} = ${utcStamp(utc)} (${kickOffText(according)})${rest}`;
};

const inZodiac = ({ zodiac }) => (zodiac === 'tropical' ? '' : `, ${zodiac}`);
const actions = (...buttons) => el('div', { class: 'fa-actions' }, ...buttons);
// Above the tables: what they show, and the graph.
const topRow = (...buttons) => el('div', { class: 'fa-top' }, ...buttons);
const backButton = back => button('← Back', back, { class: 'fa-btn' });
const graphButton = what =>
    button('Aspect graph', () => openAspectGraph(what), { class: 'fa-btn fa-graph-btn', title: 'Which planets help or hinder each team' });

// ── Page 2: whole signs ──

// Planets plus the four angles (ASC, MC, DSC = ASC + 180°, IC = MC + 180°).
function positionsBox(charts) {
    const angle = (name, lon, chart) => [
        name,
        n(`${num(lon)}°`),
        `${signOf(lon).glyph} ${signOf(lon).text}`,
        '—',
        '—',
        n(String(houseFromCusps(lon, chart.cusps))),
    ];
    return folded(
        'Positions',
        '',
        ...charts.map(({ label, chart }) =>
            el(
                'div',
                {},
                el('div', { class: 'fa-box-sub' }, `${label}: Julian day ${num(chart.jd, 6)}`),
                table(
                    ['Point', 'Longitude', 'Sign', 'Latitude', 'Speed (°/day)', 'House'],
                    [
                        ...chart.planets.map(p => [
                            p.name,
                            n(`${num(p.lon)}°`),
                            `${p.sign.glyph} ${p.sign.text}${p.retro ? ' ℞' : ''}`,
                            n(`${num(p.lat)}°`),
                            n(num(p.speed)),
                            n(String(p.house)),
                        ]),
                        angle('ASC', chart.asc, chart),
                        angle('MC', chart.mc, chart),
                        angle('DSC', chart.asc + 180, chart),
                        angle('IC', chart.mc + 180, chart),
                    ],
                ),
            ),
        ),
    );
}

// according: the sites that say so, when the sites disagree about the kick-off.
const kickOffText = according => (according ? `kick-off according to ${according}` : 'kick-off');

// The charts of all moments in both zodiacs: { tropical: [{ label, desc, utc, chart, rows, sripati, strengths }], sidereal: […] }.
// near: for each moment, the charts a little earlier and later.
// short: the teams' short names.
function chartsInBoth(utc, results, near, short) {
    const chartsIn = ({ chartIn }) =>
        MOMENTS.map(({ label, desc, after }, i) => {
            const chart = chartIn(results[i]);
            return {
                label,
                desc,
                utc: utc + after,
                chart,
                rows: significatorTable(chart, short),
                sripati: sripatiTable(chart, short),
                strengths: strengthsOf(chart, near[i].map(chartIn)),
            };
        });
    return Object.fromEntries(Object.entries(ZODIACS).map(([zodiac, way]) => [zodiac, chartsIn(way)]));
}
const NEAR = [-5 * MINUTE, 5 * MINUTE]; // a kick-off is seldom to the minute
async function calculateCharts({ utc, lat, lon }, short) {
    const chartAt = after => wholeSignChart({ utc: utc + after, lat, lon });
    const results = await Promise.all(MOMENTS.map(({ after }) => chartAt(after)));
    const near = await Promise.all(MOMENTS.map(({ after }) => Promise.all(NEAR.map(more => chartAt(after + more)))));
    return chartsInBoth(utc, results, near, short);
}

// view: { zodiac }. sripati(both, redraw) opens page 3 with the same charts; redraw(): this page again, in the zodiac chosen by then.
// straightOn: at once. swap: the link to the other game, beside the title.
export function showWholeSignBoard(page, { game, utc, according, note = '', lat, lon, back, sripati, straightOn = false, swap, view }) {
    const names = teamNames(game);
    const about = el('span', { class: 'fa-eph' });
    const drawn = el('div', {}, el('div', { class: 'fa-status' }, 'Loading the Swiss Ephemeris…'), actions(backButton(back)));
    page.replaceChildren(
        el('h3', { class: 'fd-title' }, 'Astro — ', ...homeFirst(names), game.women ? womenBadge() : null, swap),
        el(
            'p',
            { class: 'fa-muted' },
            `${momentsText(utc, according)} · ${lat.toFixed(4)}, ${lon.toFixed(4)} · ` +
                `whole-sign houses · @swisseph/browser ${SWE_VERSION}`,
            about,
        ),
        note,
        drawn,
    );
    function draw(both) {
        const charts = both[view.zodiac];
        const same = sameCharts(charts);
        const redraw = () => drawAgain(drawn, () => draw(both));
        about.textContent = ` · ${zodiacText(view.zodiac, charts[0].chart.jd)} · ${charts[0].chart.ephemeris}`;
        drawn.replaceChildren(
            topRow(zodiacSwitch(view, redraw), graphButton({ charts, names, system: `Whole sign${inZodiac(view)}` })),
            el(
                'div',
                { class: 'fa-board' },
                ...charts.map(c =>
                    box(
                        `Table of Significators — ${c.label} (${c.desc})`,
                        same.filter(({ ws }) => ws === c.label),
                        significators(names, c.rows, r => r.planets),
                        `${utcClock(c.utc)} · Ascendant ${signOf(c.chart.asc).glyph} ${signOf(c.chart.asc).text}`,
                        copyButton({ label: c.label, system: 'whole sign', rows: c.rows }, game.xgNow, view.zodiac),
                    ),
                ),
            ),
            aspectsPart(charts),
            positionsBox(charts),
            actions(
                backButton(back),
                button('Sripati →', () => sripati(both, redraw), { class: 'fa-btn fa-solid fa-next' }),
            ),
        );
        return redraw;
    }
    calculateCharts({ utc, lat, lon }, shortTeams(game)).then(
        both => {
            const redraw = draw(both);
            if (straightOn) sripati(both, redraw);
        },
        e => {
            const status = page.querySelector('.fa-status');
            status.className = 'fa-status fa-err';
            status.textContent =
                `⚠ Couldn't load or run the Swiss Ephemeris: ${e && e.message ? e.message : e}. ` +
                'It is loaded from cdn.jsdelivr.net; the page or a blocker may be stopping it.';
        },
    );
}

// ── Page 3: Sripati ──

// both: the charts from page 2 in both zodiacs (same positions; houses rebuilt from ASC and MC).
export function showSripatiBoard(page, { game, both, according, note = '', back, swap, view }) {
    const names = teamNames(game);
    const charts = both[view.zodiac];
    const same = sameCharts(charts);
    const sr = charts.map(c => ({ ...c, ...c.sripati }));
    const advanced = detailShown() === 'advanced';
    const redraw = () => drawAgain(page, () => showSripatiBoard(page, { game, both, according, note, back, swap, view }));
    page.replaceChildren(
        el('h3', { class: 'fd-title' }, 'Astro — Sripati — ', ...homeFirst(names), game.women ? womenBadge() : null, swap),
        el(
            'p',
            { class: 'fa-muted' },
            `${momentsText(charts[0].utc, according)} · Sripati houses, rebuilt from the Ascendant and MC · ` +
                `a planet under 5% strength is at the sandhi (house junction) and gives no effect · ${zodiacText(view.zodiac, charts[0].chart.jd)}`,
        ),
        note,
        topRow(zodiacSwitch(view, redraw), detailSwitch(redraw), graphButton({ charts: sr, names, system: `Sripati${inZodiac(view)}` })),
        el(
            'div',
            { class: advanced ? 'fa-board fa-advanced' : 'fa-board' },
            ...sr.map(c =>
                box(
                    `Sripati Table of Significators — ${c.label} (${c.desc})`,
                    same.filter(({ sp }) => sp === c.label),
                    significators(names, c.rows, r => r.planets.map(p => p.text), advanced && c.strengths),
                    `${utcClock(c.utc)} · Ascendant ${signDegree(c.chart.asc)} · MC ${signDegree(c.chart.mc)}`,
                    copyButton({ label: c.label, system: 'Sripati', rows: c.rows }, game.xgNow, view.zodiac),
                ),
            ),
        ),
        advanced ? strengthsPart(sr) : '',
        aspectsPart(sr),
        folded(
            'Positions',
            '',
            ...sr.map(c =>
                el(
                    'div',
                    {},
                    el('div', { class: 'fa-box-sub' }, `${c.label} (${c.desc})`),
                    table(
                        ['House', 'Arambha sandhi (opening junction)', 'Bhava madhya (house midpoint)', 'Virama sandhi (closing junction)'],
                        c.frame.map(h => [n(String(h.house)), signDegree(h.start), signDegree(h.mid), signDegree(h.end)]),
                    ),
                ),
            ),
        ),
        actions(backButton(back)),
    );
}
