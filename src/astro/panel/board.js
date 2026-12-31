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
import { MINUTE, homeClass, womenBadge } from '../../shared/index.js';

const num = (x, d = 4) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(d) : '—');
const teamNames = game => ({
    teamA: (game.homeNames && game.homeNames[1]) || game.home,
    teamB: (game.awayNames && game.awayNames[1]) || game.away,
});

const homeFirst = ({ teamA, teamB }) => [el('span', { class: homeClass(true) }, teamA), ` v ${teamB}`];

// A table: headers, rows of cells (text or { text, cls, title }).
function table(headers, rows) {
    const cell = c => (c && typeof c === 'object' ? el('td', { class: c.cls || '', title: c.title || '' }, c.text) : el('td', {}, c));
    return el(
        'table',
        { class: 'fa-table' },
        el(
            'thead',
            {},
            el(
                'tr',
                {},
                headers.map(h => el('th', {}, h)),
            ),
        ),
        el(
            'tbody',
            {},
            rows.map(r => el('tr', {}, r.map(cell))),
        ),
    );
}

// same: the marks of sameCharts() for this chart.
const SAME_TIP =
    'Whole sign (WS) and Sripati (SP) give the same chart: the same planets, and the same ruler in the same house, in the six houses 1, 7, 2, 8, 10, 4';
const marks = same => same.map(({ text }) => el('span', { class: 'fa-same', title: SAME_TIP }, text));
// Copies a chart for the omen scanner, and says on the button how it went.
// xgNow(): the game's xG, asked for at the click, as xGaura's list can come after the chart.
function copyButton(chart, xgNow) {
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

// Folded away until its title is clicked.
const folded = (title, tip, ...content) => el('details', { class: 'fa-details' }, el('summary', { title: tip }, title), ...content);

const rulerCell = r => ({
    text: r.ruler.text,
    cls: 'fa-nowrap',
    title: r.ruler.retro ? 'ᴿ retrograde' : r.ruler.station ? 'ˢ stationary' : '',
});
const n = text => ({ text, cls: 'fa-num' });

// A Table of Significators; planets: a row's planets as text.
const significators = (rows, planets) =>
    table(
        ['House', 'Designate', 'Planets', 'Ruler'],
        rows.map(r => [n(String(r.house)), r.designate, planets(r).join('; ') || '—', rulerCell(r)]),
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

const actions = (...buttons) => el('div', { class: 'fa-actions' }, ...buttons);
const backButton = back => button('← Back', back, { class: 'fa-btn' });
const graphButton = what =>
    button('Aspect graph', () => openAspectGraph(what), { class: 'fa-btn', title: 'Which planets help or hinder each team' });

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

// sripati(charts) opens page 3 with the same charts; straightOn: at once. swap: the link to the other game, beside the title.
// according: the sites that say so, when the sites disagree about the kick-off.
const kickOffText = according => (according ? `kick-off according to ${according}` : 'kick-off');

export function showWholeSignBoard(page, { game, utc, according, note = '', lat, lon, back, sripati, straightOn = false, swap }) {
    const names = teamNames(game);
    page.replaceChildren(
        el('h3', { class: 'fd-title' }, 'Astro — ', ...homeFirst(names), game.women ? womenBadge() : null, swap),
        el(
            'p',
            { class: 'fa-muted' },
            `${momentsText(utc, according)} · ${lat.toFixed(4)}, ${lon.toFixed(4)} · ` +
                `whole-sign houses · @swisseph/browser ${SWE_VERSION}`,
            el('span', { class: 'fa-eph' }),
        ),
        note,
        el('div', { class: 'fa-status' }, 'Loading the Swiss Ephemeris…'),
        actions(backButton(back)),
    );
    const status = page.querySelector('.fa-status');
    Promise.all(MOMENTS.map(({ after }) => wholeSignChart({ utc: utc + after, lat, lon }))).then(
        results => {
            const charts = MOMENTS.map(({ label, desc, after }, i) => ({
                label,
                desc,
                utc: utc + after,
                chart: results[i],
                rows: significatorTable(results[i], names),
                sripati: sripatiTable(results[i], names),
            }));
            const same = sameCharts(charts);
            page.querySelector('.fa-eph').textContent = ` · ${results[0].ephemeris}`;
            status.replaceWith(
                el(
                    'div',
                    { class: 'fa-board' },
                    ...charts.map(c =>
                        box(
                            `Table of Significators — ${c.label} (${c.desc})`,
                            same.filter(({ ws }) => ws === c.label),
                            significators(c.rows, r => r.planets),
                            `${utcClock(c.utc)} · Ascendant ${signOf(c.chart.asc).glyph} ${signOf(c.chart.asc).text}`,
                            copyButton({ label: c.label, system: 'whole sign', rows: c.rows }, game.xgNow),
                        ),
                    ),
                ),
                aspectsPart(charts),
                positionsBox(charts),
            );
            page.querySelector('.fa-actions').replaceWith(
                actions(
                    backButton(back),
                    graphButton({ charts, names, system: 'Whole sign' }),
                    button('Sripati →', () => sripati(charts), { class: 'fa-btn fa-solid fa-next' }),
                ),
            );
            page.append(page.querySelector('.fa-actions'));
            if (straightOn) sripati(charts);
        },
        e => {
            status.className = 'fa-status fa-err';
            status.textContent =
                `⚠ Couldn't load or run the Swiss Ephemeris: ${e && e.message ? e.message : e}. ` +
                'It is loaded from cdn.jsdelivr.net; the page or a blocker may be stopping it.';
        },
    );
}

// ── Page 3: Sripati ──

// charts: [{ label, desc, utc, chart, rows, sripati }] from page 2 (same positions; houses rebuilt from ASC and MC).
export function showSripatiBoard(page, { game, charts, according, note = '', back, swap }) {
    const names = teamNames(game);
    const same = sameCharts(charts);
    const sr = charts.map(c => ({ ...c, ...c.sripati }));
    page.replaceChildren(
        el('h3', { class: 'fd-title' }, 'Astro — Sripati — ', ...homeFirst(names), game.women ? womenBadge() : null, swap),
        el(
            'p',
            { class: 'fa-muted' },
            `${momentsText(charts[0].utc, according)} · Sripati houses, rebuilt from the Ascendant and MC · ` +
                'a planet under 5% strength is at the sandhi (house junction) and gives no effect',
        ),
        note,
        el(
            'div',
            { class: 'fa-board' },
            ...sr.map(c =>
                box(
                    `Sripati Table of Significators — ${c.label} (${c.desc})`,
                    same.filter(({ sp }) => sp === c.label),
                    significators(c.rows, r => r.planets.map(p => p.text)),
                    `${utcClock(c.utc)} · Ascendant ${signDegree(c.chart.asc)} · MC ${signDegree(c.chart.mc)}`,
                    copyButton({ label: c.label, system: 'Sripati', rows: c.rows }, game.xgNow),
                ),
            ),
        ),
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
        actions(backButton(back), graphButton({ charts: sr, names, system: 'Sripati' })),
    );
}
