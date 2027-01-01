// How much at home a planet is where it stands: Saptavargaja Bala (pure functions). A sign is divided in seven ways; each part has a lord.
import { norm360 } from '../zodiac.js';
import { RULER } from '../significators.js';

const MOOLATRIKONA = { Sun: 4, Moon: 1, Mars: 0, Mercury: 5, Jupiter: 8, Venus: 6, Saturn: 10 }; // signs, Aries = 0
const FRIENDS = {
    Sun: ['Moon', 'Mars', 'Jupiter'],
    Moon: ['Sun', 'Mercury'],
    Mars: ['Sun', 'Moon', 'Jupiter'],
    Mercury: ['Sun', 'Venus'],
    Jupiter: ['Sun', 'Moon', 'Mars'],
    Venus: ['Mercury', 'Saturn'],
    Saturn: ['Mercury', 'Venus'],
};
const ENEMIES = {
    Sun: ['Venus', 'Saturn'],
    Moon: [],
    Mars: ['Mercury'],
    Mercury: ['Moon'],
    Jupiter: ['Mercury', 'Venus'],
    Venus: ['Sun', 'Moon'],
    Saturn: ['Sun', 'Moon', 'Mars'],
};
const NEAR = [1, 2, 3, 9, 10, 11]; // so many signs further, a planet is a friend for the time being
const WORTH = { 2: 22.5, 1: 15, 0: 7.5, '-1': 3.75, '-2': 1.875 }; // very friendly … very hostile
const OWN = 30;
const BEST = 45;

// The unequal fifths of an odd sign; an even one has them the other way round.
const FIFTHS = [
    { to: 5, lord: 'Mars' },
    { to: 10, lord: 'Saturn' },
    { to: 18, lord: 'Jupiter' },
    { to: 25, lord: 'Mercury' },
    { to: 30, lord: 'Venus' },
];

export const signNo = lon => Math.floor(norm360(lon) / 30);
export const isOdd = sign => sign % 2 === 0; // Aries, the first, is 0
export const ninthOf = lon => Math.floor(norm360(lon) / (30 / 9)) % 12; // navamsa

// The lords of the seven divisions: sign, half, third, seventh, ninth, twelfth, fifths.
export function divisionLords(lon) {
    const sign = signNo(lon);
    const at = norm360(lon) % 30;
    const odd = isOdd(sign);
    const lordOf = further => RULER[(sign + further) % 12];
    return [
        lordOf(0),
        at < 15 === odd ? 'Sun' : 'Moon',
        lordOf(4 * Math.floor(at / 10)),
        lordOf((odd ? 0 : 6) + Math.floor(at / (30 / 7))),
        RULER[ninthOf(lon)],
        lordOf(Math.floor(at / 2.5)),
        FIFTHS.find(({ to }) => (odd ? at < to : 30 - at <= to)).lord,
    ];
}

// Natural and momentary friendship together: 2 (very friendly) … −2 (very hostile).
function friendship(planet, other, lons) {
    const natural = Number(FRIENDS[planet].includes(other)) - Number(ENEMIES[planet].includes(other));
    const further = (signNo(lons[other]) - signNo(lons[planet]) + 12) % 12;
    return natural + (NEAR.includes(further) ? 1 : -1);
}

// lons: { Sun: degrees, … }
export function dignity(planet, lons) {
    const [sign, ...parts] = divisionLords(lons[planet]);
    const worth = lord => (lord === planet ? OWN : WORTH[friendship(planet, lord, lons)]);
    const inSign = signNo(lons[planet]) === MOOLATRIKONA[planet] ? BEST : worth(sign);
    return parts.reduce((sum, lord) => sum + worth(lord), inSign);
}
