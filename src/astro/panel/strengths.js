// Graha Bala and Bhava Bala on the Sripati board: two columns in its tables, and the parts they are made of, folded below.
import { el } from '../../infrastructure/dom/index.js';
import { grahaBalas } from '../balas/graha-bala.js';
import { bhavaBalas } from '../balas/bhava-bala.js';
import { percentOf } from '../balas/usual-share.js';
import { folded, number, table } from './table.js';

const whole = x => String(Math.round(x));
const percent = x => `${Math.round(x)}%`;

// The strengths of a chart in its zodiac, each with its percent: how many of the past charts had that planet or house weaker.
function measured(chart) {
    const zodiac = chart.ayanamsa ? 'sidereal' : 'tropical';
    const graha = grahaBalas(chart);
    const planets = Object.entries(graha.planets).map(([name, of]) => [name, { ...of, percent: percentOf(zodiac, name, of.total) }]);
    const houses = bhavaBalas(graha).map(of => ({ ...of, percent: percentOf(zodiac, of.house, of.total) }));
    return { lords: graha.lords, planets: Object.fromEntries(planets), houses };
}
// near: the charts a few minutes earlier and later. unsure: which of the houses 1 and 7 is stronger is another one in those.
export function strengthsOf(chart, near) {
    const firstLeads = ({ houses }) => houses[0].percent > houses[6].percent;
    const strengths = measured(chart);
    return { ...strengths, unsure: near.some(other => firstLeads(measured(other)) !== firstLeads(strengths)) };
}

const NOT_KNOWN = 'The sun doesn’t rise or set there that day: the lords of the hour, day, month and year are not counted';
const SCALE = '50% is ordinary, 90% is stronger than on 9 of 10 past charts';
export const STRENGTH_HEADS = [
    { text: 'Graha', title: `Graha Bala: how strong the ruler is, for that planet. ${SCALE}` },
    {
        text: 'Bhava',
        title: `Bhava Bala: how strong the house is, for that house: its rulers, its direction and the aspects on it. ${SCALE}`,
    },
];
const UNSURE = 'Which of the 1st and 7th is stronger changes within 5 minutes of the kick-off';

// The two cells of a row of the table.
export function strengthCells({ house, ruler }, { planets, houses, lords, unsure }) {
    const planet = planets[ruler.name];
    const own = houses[house - 1];
    const doubtful = unsure && (house === 1 || house === 7);
    const missing = lords ? '' : ` · ${NOT_KNOWN}`;
    const text = of => `${percent(of.percent)}${lords ? '' : '*'}`;
    const than = of => `stronger than on ${percent(of.percent)} of past charts`;
    return [
        number(text(planet), `${ruler.name}: ${than(planet)} · ${whole(planet.total)}, strong from ${planet.least}${missing}`),
        number(
            `${doubtful ? '≈ ' : ''}${text(own)}`,
            `House ${house}: ${than(own)} · ${whole(own.total)}${doubtful ? ` · ${UNSURE}` : ''}${missing}`,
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

function partsOf({ planets, houses, lords }) {
    const strongestFirst = Object.entries(planets).sort(([, a], [, b]) => b.percent - a.percent);
    const lordsText = lords
        ? `Lords: hour ${lords.hour} · day ${lords.day} · month ${lords.month} · year ${lords.year} · third of the day or night ${lords.third}`
        : `* ${NOT_KNOWN}.`;
    return [
        el(
            'div',
            {},
            table(
                ['Planet', ...heads(PLANET_PARTS), 'Graha Bala', 'Strong from', 'Graha'],
                strongestFirst.map(([name, { parts, total, least, war, ...of }]) => [
                    nameCell(name, war),
                    ...cells(PLANET_PARTS, parts),
                    number(whole(total)),
                    number(whole(least)),
                    number(percent(of.percent)),
                ]),
            ),
            el('div', { class: 'fa-box-sub' }, lordsText),
        ),
        table(
            ['House', ...heads(HOUSE_PARTS), 'Bhava Bala', 'Bhava'],
            houses.map(({ house, parts, total, ...of }) => [
                number(whole(house)),
                ...cells(HOUSE_PARTS, parts),
                number(whole(total)),
                number(percent(of.percent)),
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
            'After the Sripati Paddhati, in shashtiamsas (60 = 1 rupa). The last column of each table, in percent, says how many of 339,456 past charts had that planet ' +
                'or house weaker: 50% is ordinary. Teams with the stronger house did not win reliably more often than their odds said.',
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
