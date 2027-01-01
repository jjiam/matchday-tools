// Bhava Bala: how strong each house is, as the Sripati Paddhati calculates it (pure functions): the strength of its rulers, of its direction,
// and the aspects on its midpoint. In shashtiamsas.
import { norm360 } from '../zodiac.js';
import { RULER } from '../significators.js';
import { signNo } from './dignity.js';
import { aspectsOn } from './drishti.js';

// The house opposite the one where a kind of sign is strong.
const WEAK_IN = { human: 7, fourFooted: 4, reptile: 1, watery: 10 };
const HUMAN = [2, 5, 6, 10]; // Gemini, Virgo, Libra, Aquarius
const [CANCER, SCORPIO, SAGITTARIUS, CAPRICORN, PISCES] = [3, 7, 8, 9, 11];

function kindOf(lon) {
    const sign = signNo(lon);
    const firstHalf = norm360(lon) % 30 < 15;
    if (HUMAN.includes(sign) || (sign === SAGITTARIUS && firstHalf)) return 'human';
    if (sign === CANCER || sign === PISCES || (sign === CAPRICORN && !firstHalf)) return 'watery';
    return sign === SCORPIO ? 'reptile' : 'fourFooted';
}

// A house from junction to junction lies in two or three signs: each sign's ruler counts for its part.
// The edition's example divides the parts by 30°, as its houses at 10° N are about that long. At 50° N they are 15–45° long, and their size would
// decide: here they are divided by the house's length, so that a house is as strong as its rulers, as Sripati's verse says.
function rulersStrength({ start, end }, planets) {
    const length = norm360(end - start);
    let strength = 0;
    for (let sign = signNo(start), from = 0; from < length; sign++) {
        const to = Math.min(length, norm360(30 * (signNo(start) + 1) - start) + 30 * (sign - signNo(start)));
        strength += (planets[RULER[sign % 12]].total * (to - from)) / length;
        from = to;
    }
    return strength;
}

// { frame, lons, planets } of grahaBalas() → [{ house, parts: { rulers, dig, drik }, total }]
export function bhavaBalas({ frame, lons, planets }) {
    return frame.map(house => {
        const weakest = frame[WEAK_IN[kindOf(house.mid)] - 1].mid;
        const parts = {
            rulers: rulersStrength(house, planets),
            dig: Math.abs(norm360(house.mid - weakest + 180) - 180) / 3,
            // A quarter of every aspect, and those of Jupiter and Mercury whole besides.
            drik: aspectsOn(house.mid, lons, planet => (planet === 'Jupiter' || planet === 'Mercury' ? 1.25 : 0.25)),
        };
        return { house: house.house, parts, total: parts.rulers + parts.dig + parts.drik };
    });
}
