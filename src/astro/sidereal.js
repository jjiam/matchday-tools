// The sidereal zodiac (pure functions): the same sky, measured from the stars instead of from the spring equinox.
import { norm360, signOf, houseFromCusps } from './zodiac.js';

const J2000 = 2451545;
const CENTURY = 36525; // days

// How far the sidereal zodiac lies behind the tropical one: Lahiri's ayanamsa, in degrees (23.86° in 2000, 1.4° more each century).
export function ayanamsa(jd) {
    const t = (jd - J2000) / CENTURY;
    return 23.85675 + 1.3969713 * t + 0.000309 * t * t;
}

// A chart of wholeSignChart() → the same chart in the sidereal zodiac, with its whole-sign houses.
export function sidereal(chart) {
    const shift = ayanamsa(chart.jd);
    const back = lon => norm360(lon - shift);
    const asc = back(chart.asc);
    const rising = Math.floor(asc / 30) * 30;
    const cusps = [0, ...Array.from({ length: 12 }, (_, i) => norm360(rising + i * 30))];
    const planets = chart.planets.map(planet => {
        const lon = back(planet.lon);
        return { ...planet, lon, sign: signOf(lon), house: houseFromCusps(lon, cusps) };
    });
    return { ...chart, asc, mc: back(chart.mc), cusps, planets, ayanamsa: shift };
}
