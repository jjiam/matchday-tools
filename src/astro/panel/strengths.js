// Graha Bala and Bhava Bala on the Sripati board: two columns in its tables, and the parts they are made of, folded below.
import { el } from '../../infrastructure/dom/index.js';
import { grahaBalas } from '../balas/graha-bala.js';
import { bhavaBalas } from '../balas/bhava-bala.js';
import { WEIGHTS, strengthIndex } from '../balas/strength-index.js';
import { ordinal } from '../significators.js';
import { folded, number, table } from './table.js';

const whole = x => String(Math.round(x));
const percent = x => `${Math.round(x)}%`;

const measured = chart => {
    const graha = grahaBalas(chart);
    const houses = bhavaBalas(graha);
    return { ...graha, houses, index: strengthIndex(graha, houses) };
};
// near: the charts a few minutes earlier and later. unsure: which of the houses 1 and 7 is stronger is another one in those.
export function strengthsOf(chart, near) {
    const firstLeads = ({ index }) => index.houses[1].strength > index.houses[7].strength;
    const strengths = measured(chart);
    return { ...strengths, unsure: near.some(other => firstLeads(measured(other)) !== firstLeads(strengths)) };
}

const NOT_KNOWN = 'The sun doesn’t rise or set there that day: the lords of the hour, day, month and year are not counted';
const WEIGHED = `${percent(100 * WEIGHTS.graha)} Graha and ${percent(100 * WEIGHTS.bhava)} Bhava`;
export const STRENGTH_HEADS = [
    {
        text: 'Graha',
        title: 'Graha Bala: how strong the ruler is. 100% = the strongest planet of this chart; behind it its place among the 7',
    },
    {
        text: 'Bhava',
        title: 'Bhava Bala: how strong the house is. 100% = the strongest house of this chart; behind it its place among the 12',
    },
    { text: 'Strength', title: `Ruler and house together: ${WEIGHED}, so that both have the same say` },
];
const UNSURE = 'which of the 1st and 7th is stronger changes within 5 minutes of the kick-off';

// "52% 7th"
const placed = ({ index, rank }) => [percent(index), ' ', el('small', { class: 'fa-rank' }, ordinal(rank))];
const needText = ({ total, least }, { share }) =>
    `${whole(total)} of the ${least} it needs, ${percent(100 * share)}: ${share < 1 ? 'too weak' : 'strong enough'}`;

// The cells of a row of the table.
export function strengthCells({ house, ruler }, { planets, houses, lords, index, unsure }) {
    const own = index.houses[house];
    const doubtful = unsure && (house === 1 || house === 7);
    const missing = lords ? '' : ` · ${NOT_KNOWN}`;
    return [
        number(placed(index.planets[ruler.name]), `${ruler.name}: ${needText(planets[ruler.name], index.planets[ruler.name])}${missing}`),
        number(placed(own), `House ${house}: ${whole(houses[house - 1].total)}${missing}`),
        number(
            `${doubtful ? '≈ ' : ''}${percent(own.strength)}${lords ? '' : '*'}`,
            `House ${house}: ${WEIGHED}${doubtful ? ` · ≈ ${UNSURE}` : ''}${missing}`,
        ),
    ];
}

const PLANET_PARTS = [
    ['sthana', 'Position', 'Sthana Bala: exaltation, whose signs it stands in, odd or even sign, house, third of the sign'],
    [
        'dig',
        'Direction',
        'Dig Bala: Jupiter and Mercury are strong at the 1st house, the Sun and Mars at the 10th, Saturn at the 7th, Venus and the Moon at the 4th',
    ],
    ['kala', 'Time', 'Kala Bala: day or night, the moon, the season, and the lords of the hour, day, month and year'],
    ['cheshta', 'Motion', 'Cheshta Bala: most when it is near the earth and retrograde. The Sun’s and the Moon’s is in Time'],
    ['naisargika', 'Nature', 'Naisargika Bala: always the same'],
    ['drik', 'Aspects', 'Drik Bala: the aspects of the others on it, good minus bad'],
];
const HOUSE_PARTS = [
    ['rulers', 'Rulers', 'The Graha Bala of the rulers of its signs, each for its part of the house'],
    ['dig', 'Direction', 'Bhava Dig Bala: by the kind of sign on its midpoint'],
    ['drik', 'Aspects', 'Bhava Drishti Bala: the aspects on its midpoint, good minus bad'],
];
const heads = parts => parts.map(([, text, title]) => ({ text, title }));
const cells = (parts, values) => parts.map(([part]) => number(whole(values[part])));
const nameCell = (name, war) =>
    war.length ? { text: `${name} ⚔ ${war.join(', ')}`, title: 'Within a degree: at war. Not counted, as the books disagree' } : name;

function partsOf({ planets, houses, lords, index }) {
    const strongestFirst = Object.entries(planets).sort(([a], [b]) => index.planets[a].rank - index.planets[b].rank);
    const lordsText = lords
        ? `Lords: hour ${lords.hour} · day ${lords.day} · month ${lords.month} · year ${lords.year} · third of the day or night ${lords.third}`
        : `* ${NOT_KNOWN}.`;
    const placeOf = ({ index: share, rank }) => [number(percent(share)), number(whole(rank))];
    return [
        el(
            'div',
            {},
            table(
                ['Planet', ...heads(PLANET_PARTS), 'Graha Bala', 'Needs', 'Has of it', 'Index', 'Rank'],
                strongestFirst.map(([name, { parts, total, least, war }]) => [
                    nameCell(name, war),
                    ...cells(PLANET_PARTS, parts),
                    number(whole(total)),
                    number(whole(least)),
                    number(percent(100 * index.planets[name].share)),
                    ...placeOf(index.planets[name]),
                ]),
            ),
            el('div', { class: 'fa-box-sub' }, lordsText),
        ),
        table(
            ['House', ...heads(HOUSE_PARTS), 'Bhava Bala', 'Index', 'Rank'],
            houses.map(({ house, parts, total }) => [
                number(whole(house)),
                ...cells(HOUSE_PARTS, parts),
                number(whole(total)),
                ...placeOf(index.houses[house]),
            ]),
        ),
    ];
}

// charts: [{ label, desc, strengths }]
export const strengthsPart = charts =>
    folded(
        'Strengths',
        'What Graha Bala and Bhava Bala are made of',
        el(
            'p',
            { class: 'fa-muted' },
            'After the Sripati Paddhati, in shashtiamsas (60 = 1 rupa). Index: 100% = the strongest planet or house of the chart, by what a planet has of what it needs. ' +
                'The strongest of a weak chart also has 100%. On past matches the team with the stronger house did not win reliably more often than its odds said.',
        ),
        ...charts.map(({ label, desc, strengths }) =>
            el(
                'div',
                {},
                el('div', { class: 'fa-box-sub' }, `${label} (${desc})`),
                el('div', { class: 'fa-strengths' }, ...partsOf(strengths)),
            ),
        ),
    );
