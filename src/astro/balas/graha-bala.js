// Graha Bala: how strong each planet is, as the Sripati Paddhati calculates it (pure functions). Where the book leaves a choice, its English edition
// (V. Subrahmanya Sastri, 1937) is followed; its worked horoscope and B. V. Raman's are the tests.
// All in shashtiamsas: 60 of them are a rupa.
import { norm360 } from '../zodiac.js';
import { sripatiFrame, placeIn } from '../sripati.js';
import { dayClock } from './day-clock.js';
import { dignity, isOdd, ninthOf, signNo } from './dignity.js';
import { aspectsOn, isBenefic } from './drishti.js';
import { cheshtaBala } from './cheshta.js';

const RAD = Math.PI / 180;
// fall: where it is weakest in the zodiac; weakIn: the house where it is weakest; third: of a sign, where it is strong; nature: of 7;
// least: what it needs to be strong; north: whether a northern declination makes it stronger.
const PLANETS = {
    Sun: { fall: 190, weakIn: 4, third: 0, nature: 7, least: 390, north: true },
    Moon: { fall: 213, weakIn: 10, third: 2, nature: 6, least: 360, north: false },
    Mercury: { fall: 345, weakIn: 7, third: 1, nature: 3, least: 420, north: null },
    Venus: { fall: 177, weakIn: 10, third: 2, nature: 5, least: 330, north: true },
    Mars: { fall: 118, weakIn: 4, third: 0, nature: 2, least: 300, north: true },
    Jupiter: { fall: 275, weakIn: 7, third: 0, nature: 4, least: 390, north: true },
    Saturn: { fall: 20, weakIn: 1, third: 1, nature: 1, least: 300, north: false },
};
const LORDS = { year: 15, month: 30, day: 45, hour: 60 };
const TROPIC = 24; // the books' greatest declination
const AT_WAR = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];

const apart = (a, b) => Math.abs(norm360(a - b + 180) - 180); // 0–180°
const sum = parts => Object.values(parts).reduce((total, part) => total + part, 0);

function sthana(planet, lons, frame) {
    const lon = lons[planet];
    const likesEven = planet === 'Moon' || planet === 'Venus';
    const halves = [signNo(lon), ninthOf(lon)].filter(sign => isOdd(sign) !== likesEven).length;
    const { fall, third } = PLANETS[planet];
    return (
        apart(lon, fall) / 3 +
        dignity(planet, lons) +
        15 * halves +
        [60, 30, 15][(placeIn(frame, lon).house - 1) % 3] +
        (Math.floor((norm360(lon) % 30) / 10) === third ? 15 : 0)
    );
}

// tropical: the planet's longitude from the equinox.
function ayana(planet, tropical) {
    const north = Math.asin(Math.sin(TROPIC * RAD) * Math.sin(tropical * RAD)) / RAD;
    const { north: likesNorth } = PLANETS[planet];
    const good = likesNorth === null ? Math.abs(north) : likesNorth ? north : -north;
    return ((TROPIC + good) / (2 * TROPIC)) * 60 * (planet === 'Sun' ? 2 : 1);
}
function byLight(planet, fromMidnight) {
    if (planet === 'Mercury') return 60;
    return ['Sun', 'Jupiter', 'Venus'].includes(planet) ? fromMidnight / 3 : 60 - fromMidnight / 3;
}
function byMonth(planet, fromSun) {
    if (planet === 'Moon') return (2 * fromSun) / 3;
    return isBenefic(planet) ? fromSun / 3 : 60 - fromSun / 3;
}
function byLords(planet, lords) {
    const third = planet === 'Jupiter' || (lords && lords.third === planet) ? 60 : 0;
    return third + Object.keys(LORDS).reduce((total, what) => total + (lords && lords[what] === planet ? LORDS[what] : 0), 0);
}

// The others closer than a degree. The books disagree about who wins and by how much, so it isn't counted.
const warOf = (planet, lons) =>
    AT_WAR.includes(planet) ? AT_WAR.filter(other => other !== planet && apart(lons[other], lons[planet]) < 1) : [];

// chart: of wholeSignChart() or sidereal(); clock: of dayClock(), to be given only by a test.
// → { frame, lons, lords, planets: { Sun: { parts: { sthana, dig, kala, cheshta, naisargika, drik }, total, least, share, war }, … } }
// lords null: no sunrise or sunset there that day, so the lords of the hour, day, month and year are not counted for any planet.
export function grahaBalas(chart, clock) {
    const { asc, mc, jd, utc, place, ayanamsa = 0 } = chart;
    const frame = sripatiFrame(asc, mc);
    const lons = Object.fromEntries(chart.planets.filter(({ name }) => PLANETS[name]).map(({ name, lon }) => [name, lon]));
    const { fromMidnight, lords } = clock || dayClock({ sun: lons.Sun + ayanamsa, mc: mc + ayanamsa, utc, ...place });
    const fromSun = apart(lons.Moon, lons.Sun);
    const strengthOf = planet => {
        const { weakIn, nature, least } = PLANETS[planet];
        const lon = lons[planet];
        const tropical = lon + ayanamsa;
        const parts = {
            sthana: sthana(planet, lons, frame),
            dig: apart(lon, frame[weakIn - 1].mid) / 3,
            kala: byLight(planet, fromMidnight) + byMonth(planet, fromSun) + byLords(planet, lords) + ayana(planet, tropical),
            cheshta: cheshtaBala(planet, tropical, jd),
            naisargika: (60 * nature) / 7,
            drik: aspectsOn(lon, lons, () => 0.25),
        };
        const total = sum(parts);
        return { parts, total, least, share: total / least, war: warOf(planet, lons) };
    };
    return { frame, lons, lords, planets: Object.fromEntries(Object.keys(lons).map(planet => [planet, strengthOf(planet)])) };
}
