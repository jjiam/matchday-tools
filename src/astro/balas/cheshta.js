// Cheshta Bala, the strength of motion (pure function): 0 when a planet is furthest from us, behind the sun, 60 when it is nearest and goes back.
import { norm360 } from '../zodiac.js';

const J2000 = 2451545;
const CENTURY = 36525; // days
// Mean longitudes around the sun, tropical: at J2000 and the degrees in a century. The books' own tables are for 1900, and Raman's for
// Mercury is 13° off.
const MEAN = {
    Sun: [280.46646, 36000.76983],
    Mercury: [252.250906, 149474.0722491],
    Venus: [181.979801, 58519.2130302],
    Mars: [355.433, 19141.6964471],
    Jupiter: [34.351519, 3036.3027748],
    Saturn: [50.077444, 1223.5110686],
};
const INNER = ['Mercury', 'Venus'];

// lon: tropical. The Sun and the Moon have none: their strengths of season and of the month count twice instead.
export function cheshtaBala(planet, lon, jd) {
    if (planet === 'Sun' || planet === 'Moon') return 0;
    const meanOf = name => MEAN[name][0] + (MEAN[name][1] * (jd - J2000)) / CENTURY;
    const [mean, fast] = INNER.includes(planet) ? [meanOf('Sun'), meanOf(planet)] : [meanOf(planet), meanOf('Sun')];
    const ahead = norm360(lon - mean + 180) - 180;
    return Math.abs(norm360(fast - mean - ahead / 2 + 180) - 180) / 3;
}
