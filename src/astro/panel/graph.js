// The aspect graph: a popup with the linked planets of T, T60 and T90 side by side; helping and hard aspects on a page each.
import { COLOR, addStyles, button, el, popup, titleLook, NOTE } from '../../infrastructure/dom/index.js';
import { homeClass } from '../../shared/index.js';
import { aspectLinks, trianglesOf } from '../aspect-links.js';
import { formatOrb } from '../significators.js';
import { RADIUS, WIDTH, heightFor, layout } from './graph-layout.js';

const GLYPH = { Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄' };
const SIGN = { Conjunction: '☌', Sextile: '⚹', Trine: '△', Square: '□', Opposition: '☍' };
const PAGES = [
    { kind: 'helping', name: 'Helping', signs: '☌ conjunction · ⚹ sextile · △ trine', mark: '△' },
    { kind: 'hard', name: 'Hard', signs: '□ square · ☍ opposition', mark: 'T-square' },
];
const STRENGTHS = [
    ['very strong', 'up to 1°'],
    ['strong', 'up to 2°'],
    ['medium', 'up to 3°'],
    ['weak', '3° to 5°'],
];

const GRAPH_CSS = `
    .fa-graph { width: 1364px; max-width: 100%; color: ${COLOR.text}; font-size: 13px; }
    .fa-graph h3 { margin: 0 28px 10px 0; ${titleLook()} }
    .fa-graph h3 small { margin-left: 8px; ${NOTE} }
    .fa-graph .fa-graph-pages { display: flex; gap: 8px; margin-bottom: 10px; }
    .fa-graph .fa-graph-charts { display: flex; flex-wrap: wrap; gap: 14px; }
    .fa-graph .fa-graph-chart { flex: 1 1 320px; max-width: ${WIDTH + 2}px; box-sizing: border-box; border: 1px solid ${COLOR.line}; border-radius: 4px; overflow: hidden; }
    .fa-graph .fa-graph-title { min-height: 18px; padding: 6px 10px; border-bottom: 1px solid ${COLOR.rowLine}; font-weight: bold; }
    .fa-graph .fa-graph-mark { margin-left: 8px; padding: 0 8px; border-radius: 9px; background: ${COLOR.panelGreen}; color: #fff; font-size: 11px; line-height: 17px; white-space: nowrap; display: inline-block; }
    .fa-graph .fa-graph-teams { display: grid; grid-template-columns: 168fr 104fr 168fr; padding: 6px 0; font-size: 12px; text-align: center; color: ${COLOR.panelGreen}; font-weight: bold;
        background: linear-gradient(to right, ${COLOR.greenTint} 0 38.18%, #fff 38.18% 61.82%, ${COLOR.greenTint} 61.82%); }
    .fa-graph svg { display: block; width: 100%; height: auto; font-family: inherit; }
    .fa-graph .fa-zone { fill: ${COLOR.greenTint}; }
    .fa-graph .fa-line { stroke: ${COLOR.panelGreen}; stroke-linecap: round; }
    .fa-graph .fa-line-1 { stroke-width: 7px; } .fa-graph .fa-line-2 { stroke-width: 4.5px; } .fa-graph .fa-line-3 { stroke-width: 2.5px; }
    .fa-graph .fa-line-4 { stroke-width: 1.5px; stroke-dasharray: 5 5; }
    .fa-graph .fa-node { fill: #fff; stroke: ${COLOR.panelGreen}; stroke-width: 2px; }
    .fa-graph text { fill: ${COLOR.text}; text-anchor: middle; }
    .fa-graph .fa-glyph { font-size: 20px; }
    .fa-graph .fa-planet { font-size: 12px; font-weight: bold; }
    .fa-graph .fa-share { font-weight: normal; }
    .fa-graph .fa-role { font-size: 11px; fill: ${COLOR.quiet}; }
    .fa-graph .fa-planet, .fa-graph .fa-role { paint-order: stroke; stroke: #fff; stroke-width: 4px; stroke-linejoin: round; }
    .fa-graph .fa-orb { font-size: 11px; }
    .fa-graph .fa-orb-box { fill: #fff; stroke: ${COLOR.line}; }
    .fa-graph .fa-graph-legend { display: flex; flex-wrap: wrap; gap: 6px 22px; margin-top: 12px; font-size: 12px; }
    .fa-graph .fa-graph-legend span { display: inline-flex; align-items: center; gap: 6px; }
    .fa-graph .fa-graph-legend svg { width: 44px; }
    .fa-graph .fa-graph-legend small { ${NOTE} }
    .fa-graph[data-kind="hard"] .fa-line { stroke: ${COLOR.red}; }
    .fa-graph[data-kind="hard"] .fa-graph-mark { background: ${COLOR.red}; }
`;

// Drawings: the tree of [name, attributes, ...children] as SVG elements. Team names are never in one: they stay ordinary text, so that
// they can be hidden.
/** @param {any[]} tree @returns {SVGElement} */
function svg(tree) {
    const [name, attributes, ...children] = tree;
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    node.append(...children.map(child => (Array.isArray(child) ? svg(child) : child)));
    return node;
}

const degrees = orb => `${formatOrb(orb).replace('.', '°')}′`; // 1.01 → 1°01′

const roleText = ({ occupies, rules }) =>
    [occupies && `in ${occupies}`, rules.length && `rules ${rules.join(', ')}`].filter(Boolean).join(' · ');
const strengthText = ({ strength }) => (strength === null ? '' : ` ${Math.round(strength * 100)}%`);

const lineOf = ({ link, from, to }) => [
    'line',
    { x1: from.x, y1: from.y, x2: to.x, y2: to.y, class: `fa-line fa-line-${link.strength}` },
    ['title', {}, `${link.a} ${link.type} ${link.b}, ${degrees(link.orb)}, ${link.applying ? 'applying' : 'separating'}`],
];
const labelOf = ({ link, label: { x, y } }) => [
    'g',
    {},
    ['rect', { x: x - 27, y: y - 9, width: 54, height: 18, rx: 4, class: 'fa-orb-box' }],
    ['text', { x, y: y + 4, class: 'fa-orb' }, `${SIGN[link.type]} ${degrees(link.orb)}`],
];
const planetOf = (planet, { x, y, textY }) => [
    'g',
    {},
    ['circle', { cx: x, cy: y, r: RADIUS, class: 'fa-node' }],
    ['text', { x, y: y + 7, class: 'fa-glyph' }, `${GLYPH[planet.name]}\uFE0E`],
    ['text', { x, y: textY, class: 'fa-planet' }, planet.name, ['tspan', { class: 'fa-share' }, strengthText(planet)]],
    ['text', { x, y: textY + 13, class: 'fa-role' }, roleText(planet)],
];

function drawing(graph, height) {
    const { nodes, lines } = layout(graph, height);
    return svg([
        'svg',
        { viewBox: `0 0 ${WIDTH} ${height}`, role: 'img' },
        ['rect', { x: 0, y: 0, width: 168, height, class: 'fa-zone' }],
        ['rect', { x: 272, y: 0, width: 168, height, class: 'fa-zone' }],
        ...lines.map(line => lineOf(line)),
        ...graph.planets.map(planet => planetOf(planet, nodes.get(planet.name))),
        ...lines.map(line => labelOf(line)),
        ...(lines.length ? [] : [['text', { x: WIDTH / 2, y: height / 2, class: 'fa-role' }, 'No links']]),
    ]);
}

// charts: [{ label, desc, chart, rows }]; names: { teamA (home), teamB }; system: the house system's name.
export function openAspectGraph({ charts, names, system }) {
    addStyles('fa-graph-css', GRAPH_CSS);
    const team = { home: names.teamA, away: names.teamB };
    const body = el('div', { class: 'fa-graph' });

    function show(page) {
        const graphs = charts.map(({ chart, rows }) => aspectLinks(chart, rows, page.kind));
        const height = heightFor(graphs);
        const chartOf = ({ label, desc }, i) =>
            el(
                'section',
                { class: 'fa-graph-chart' },
                el(
                    'div',
                    { class: 'fa-graph-title' },
                    `${label} (${desc})`,
                    trianglesOf(graphs[i]).map(side => el('span', { class: 'fa-graph-mark' }, `${page.mark} ${team[side]}`)),
                ),
                el(
                    'div',
                    { class: 'fa-graph-teams' },
                    el('span', {}, el('span', { class: homeClass(true) }, team.home)),
                    el('span', {}, 'Neutral'),
                    el('span', {}, team.away),
                ),
                drawing(graphs[i], height),
            );
        body.dataset.kind = page.kind;
        body.replaceChildren(
            el(
                'h3',
                {},
                'Aspect graph — ',
                el('span', { class: homeClass(true) }, team.home),
                ` v ${team.away}`,
                el('small', {}, `${system} · ${page.signs}`),
            ),
            el(
                'div',
                { class: 'fa-graph-pages' },
                PAGES.map(p =>
                    button(p.name, () => show(p), { class: p === page ? 'fd-popup-main' : '', 'aria-pressed': String(p === page) }),
                ),
            ),
            el('div', { class: 'fa-graph-charts' }, charts.map(chartOf)),
            el(
                'div',
                { class: 'fa-graph-legend' },
                STRENGTHS.map(([word, orb], i) =>
                    el(
                        'span',
                        {},
                        svg([
                            'svg',
                            { viewBox: '0 0 44 12' },
                            ['line', { x1: 4, y1: 6, x2: 40, y2: 6, class: `fa-line fa-line-${i + 1}` }],
                        ]),
                        word,
                        el('small', {}, orb),
                    ),
                ),
            ),
        );
    }
    show(PAGES[0]);
    popup(body, 'Aspect graph');
}
