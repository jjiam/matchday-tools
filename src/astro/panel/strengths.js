// Graha Bala and Bhava Bala on the Sripati board: two columns in its tables, and the parts they are made of, folded below.
import { el } from '../../infrastructure/dom/index.js';
import { grahaBalas } from '../balas/graha-bala.js';
import { bhavaBalas } from '../balas/bhava-bala.js';
import { ordinal } from '../significators.js';
import { folded, number, table } from './table.js';

const whole = x => String(Math.round(x));
const percent = share => `${Math.round(share * 100)}%`;

// The strengths of a chart; near: the charts a few minutes earlier and later. unsure: which of the houses 1 and 7 is stronger is another
// one in those.
export function strengthsOf(chart, near) {
    const graha = grahaBalas(chart);
    const houses = bhavaBalas(graha);
    const firstLeads = all => all[0].total > all[6].total;
    const unsure = near.some(other => firstLeads(bhavaBalas(grahaBalas(other))) !== firstLeads(houses));
    return { ...graha, houses, unsure };
}

const NOT_KNOWN = 'The sun doesn’t rise or set there that day: the lords of the hour, day, month and year are not counted';
export const STRENGTH_HEADS = [
    { text: 'Graha', title: 'Graha Bala: the ruler’s strength, as a share of what that planet needs to be strong. 100% or more is strong' },
    { text: 'Bhava', title: 'Bhava Bala: the strength of the house: its rulers, its direction and the aspects on it. 60 = 1 rupa' },
];
const UNSURE = 'Which of the 1st and 7th is stronger changes within 5 minutes of the kick-off';

// The two cells of a row of the table.
export function strengthCells({ house, ruler }, { planets, houses, lords, unsure }) {
    const { total, least, share } = planets[ruler.name];
    const { total: strength, rank } = houses[house - 1];
    const doubtful = unsure && (house === 1 || house === 7);
    const missing = lords ? '' : ` · ${NOT_KNOWN}`;
    return [
        number(`${percent(share)}${lords ? '' : '*'}`, `${ruler.name}: ${whole(total)} of the ${least} it needs${missing}`),
        number(
            `${doubtful ? '≈ ' : ''}${whole(strength)}${lords ? '' : '*'}`,
            `${rank === 1 ? 'The strongest' : `${ordinal(rank)} strongest`} of the 12 houses${doubtful ? ` · ${UNSURE}` : ''}${missing}`,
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
    const byShare = Object.entries(planets).sort(([, a], [, b]) => b.share - a.share);
    const lordsText = lords
        ? `Lords: hour ${lords.hour} · day ${lords.day} · month ${lords.month} · year ${lords.year} · third of the day or night ${lords.third}`
        : `* ${NOT_KNOWN}.`;
    return [
        el(
            'div',
            {},
            table(
                ['Planet', ...heads(PLANET_PARTS), 'Graha Bala', 'Needs', 'Share'],
                byShare.map(([name, { parts, total, least, share, war }]) => [
                    nameCell(name, war),
                    ...cells(PLANET_PARTS, parts),
                    number(whole(total)),
                    number(whole(least)),
                    number(percent(share)),
                ]),
            ),
            el('div', { class: 'fa-box-sub' }, lordsText),
        ),
        table(
            ['House', ...heads(HOUSE_PARTS), 'Bhava Bala', 'Rank'],
            houses.map(({ house, parts, total, rank }) => [
                number(whole(house)),
                ...cells(HOUSE_PARTS, parts),
                number(whole(total)),
                number(whole(rank)),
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
            'After the Sripati Paddhati, in shashtiamsas (60 = 1 rupa). Some planets are strong more often than others, so a stronger ruler alone says little. ' +
                'On 105,518 past matches the stronger house did not win reliably more often than the odds said.',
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
