// Graha Bala and Bhava Bala against the worked horoscopes of two books: the English Sripati Paddhati (V. Subrahmanya Sastri, born 1853) and
// B. V. Raman's "Graha and Bhava Balas" (born 1918). Their numbers, in rupas and shashtiamsas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { grahaBalas } from '../src/astro/balas/graha-bala.js';
import { bhavaBalas } from '../src/astro/balas/bhava-bala.js';
import { dayClock } from '../src/astro/balas/day-clock.js';
import { cheshtaBala } from '../src/astro/balas/cheshta.js';
import { aspectStrength } from '../src/astro/balas/drishti.js';
import { dignity, divisionLords } from '../src/astro/balas/dignity.js';
import { WEIGHTS, indexed, strengthIndex } from '../src/astro/balas/strength-index.js';
import { ayanamsa, sidereal } from '../src/astro/sidereal.js';

const PLANETS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const at = (sign, deg, min, sec = 0) => sign * 30 + deg + min / 60 + sec / 3600;
const near = (actual, expected, within, what) =>
    assert.ok(Math.abs(actual - expected) <= within, `${what}: ${actual}, the book ${expected}`);
const named = values => Object.fromEntries(PLANETS.map((name, i) => [name, values[i]]));
const julianDay = utc => utc / 86400000 + 2440587.5;

// Born before sunrise on 30 April 1853, 10°38′ N: the day is still Friday.
const born1853 = {
    jd: julianDay(Date.UTC(1853, 3, 30, 0, 35)),
    ayanamsa: at(0, 21, 47, 38),
    asc: at(0, 14, 31, 46),
    mc: at(9, 7, 42, 11),
    planets: [
        ['Sun', at(0, 17, 43, 30)],
        ['Moon', at(9, 14, 29, 39)],
        ['Mercury', at(11, 24, 13, 44)],
        ['Venus', at(0, 14, 2, 56)],
        ['Mars', at(11, 27, 53, 9)],
        ['Jupiter', at(8, 1, 25, 1)],
        ['Saturn', at(0, 27, 55, 41)],
    ].map(([name, lon]) => ({ name, lon })),
};
const clock1853 = {
    fromMidnight: (30 - 15.957) * 6,
    lords: { third: 'Mars', hour: 'Moon', day: 'Venus', month: 'Venus', year: 'Jupiter' },
};

test('1853: the strengths of the planets as in the Sripati Paddhati', () => {
    const { planets } = grahaBalas(born1853, clock1853);
    const book = {
        sthana: named([4.707, 4.022, 2.238, 2.811, 3.667, 4.311, 2.231]),
        dig: named([0.444, 0.037, 0.887, 0.535, 0.554, 0.26, 0.074]), // the book has Mercury's and Jupiter's the wrong way round
        drik: named([0.295, 0.109 - 0.291, 0.338, 0.33, 0.361, 0.261 - 0.456, 0.196]),
    };
    for (const [part, values] of Object.entries(book))
        for (const planet of PLANETS) near(planets[planet].parts[part] / 60, values[planet], 0.006, `${planet} ${part}`);
    // Time with season: the Sun's season and the Moon's month twice (the book writes the second under motion).
    const kala = named([0.949 + 2 * 0.81, 2.05 + 0.518 + 0.895, 1.518 + 0.633, 2.236 + 0.784, 2.013 + 0.662, 2.236 + 0.008, 1.013 + 0.126]);
    for (const planet of PLANETS) near(planets[planet].parts.kala / 60, kala[planet], 0.012, `${planet} kala`);
    for (const planet of ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'])
        near(planets[planet].parts.cheshta / 60, named([0, 0, 0.794, 0.049, 0.189, 0.795, 0.062])[planet], 0.08, `${planet} cheshta`);
    near(planets.Sun.total / 60, 9.015, 0.01, 'Sun');
    assert.equal(planets.Sun.least, 390);
});

test('1853: the strengths of the houses as in the Sripati Paddhati', () => {
    const houses = bhavaBalas(grahaBalas(born1853, clock1853));
    const dig = [0.462, 0.308, 0.692, 1, 0.179, 0.179, 0, 0.846, 0.308, 1, 0.641, 0.358];
    const aspects = [0.89, 0.739, 1.588, 1.569, 1.23, 0.878, 0.737, 0.336, 0.19, 0.021, 0.333, 1.107];
    houses.forEach(({ parts, house }, i) => {
        near(parts.dig / 60, dig[i], 0.006, `house ${house} dig`);
        near(parts.drik / 60, aspects[i], 0.006, `house ${house} aspects`);
    });
    // The rulers, each for its part. The book has the parts of 30°, ours are of the house's own length; with the book's totals of the planets.
    const totals = named([9.015, 8.197, 6.209, 7.459, 7.731, 8.613, 3.844]);
    const planets = Object.fromEntries(PLANETS.map(planet => [planet, { total: totals[planet] }]));
    const { frame, lons } = grahaBalas(born1853, clock1853);
    const rulers = [7.781, 6.908, 5.9, 7.789, 9.53, 7.043, 7.392, 7.13, 7.845, 4.822, 4.136, 8.648];
    bhavaBalas({ frame, lons, planets }).forEach(({ parts, house }, i) => {
        const length = (frame[i].end - frame[i].start + 360) % 360;
        near((parts.rulers * length) / 30, rulers[i], 0.006, `house ${house} rulers`);
    });
});

// 16 October 1918, 14:06:16 local time, 13° N, 77°35′ E.
const born1918 = { sun: at(6, 0, 53, 55) + at(0, 21, 16), mc: at(7, 6, 36) + at(0, 21, 16), lat: 13, lon: 77.583 };
const utc1918 = Date.UTC(1918, 9, 16, 14, 6, 16) - (77.583 / 360) * 86400000;

test('1918: the lords of the hour, day, third, month and year as in Raman, and how far from midnight', () => {
    const { fromMidnight, lords } = dayClock({ ...born1918, utc: utc1918 });
    assert.deepEqual(lords, { third: 'Saturn', hour: 'Moon', day: 'Mercury', month: 'Mercury', year: 'Saturn' });
    near(fromMidnight, 145, 1, 'degrees from midnight');
});

test('before sunrise it is still the day before', () => {
    const night = dayClock({ ...born1918, mc: born1918.mc - 150, utc: utc1918 - 10 * 3600000 }); // 04:06
    assert.equal(night.lords.day, 'Mars'); // Tuesday
    assert.equal(night.lords.third, 'Mars');
});

test('no sunrise that day: the lords are not known, and nobody gets their strength', () => {
    const tromso = { ...born1853, ayanamsa: 0, utc: Date.UTC(2026, 5, 21, 16), place: { lat: 69.65, lon: 18.95 } };
    tromso.planets = tromso.planets.map(p => (p.name === 'Sun' ? { ...p, lon: 90 } : p));
    const { lords, planets } = grahaBalas(tromso);
    assert.equal(lords, null);
    for (const planet of PLANETS) assert.ok(Number.isFinite(planets[planet].total));
});

test('1918: dignity and motion as in Raman', () => {
    const lons = {
        Sun: at(6, 0, 53, 55),
        Moon: at(10, 11, 17, 19),
        Mars: at(7, 19, 30, 34),
        Mercury: at(6, 1, 31, 34),
        Jupiter: at(2, 24, 0, 49),
        Venus: at(5, 21, 9, 56),
        Saturn: at(4, 4, 22, 41),
    };
    const book = named([90, 48.75, 135, 116.25, 90, 71.25, 97.5]);
    for (const planet of PLANETS) assert.equal(dignity(planet, lons), book[planet], planet);
    const motion = { Mars: 22.23, Jupiter: 35.26, Venus: 5.95, Saturn: 21.14 };
    for (const [planet, value] of Object.entries(motion))
        near(cheshtaBala(planet, lons[planet] + at(0, 21, 16), julianDay(utc1918)), value, 0.8, `${planet} motion`);
    assert.equal(cheshtaBala('Moon', 10, 2451545), 0);
});

test('the lords of the seven divisions, in an odd and an even sign', () => {
    assert.deepEqual(divisionLords(0), ['Mars', 'Sun', 'Mars', 'Mars', 'Mars', 'Mars', 'Mars']);
    assert.deepEqual(divisionLords(59.99), ['Venus', 'Sun', 'Saturn', 'Venus', 'Mercury', 'Mars', 'Mars']);
    assert.equal(divisionLords(30)[6], 'Venus');
    assert.equal(divisionLords(35)[6], 'Mercury');
});

test('aspects: most at the opposite, none close by; Saturn, Jupiter and Mars see two more places, fading away from there', () => {
    assert.deepEqual(
        [0, 30, 60, 90, 120, 150, 180, 240, 300, 330].map(d => aspectStrength('Sun', d)),
        [0, 0, 15, 45, 30, 0, 60, 30, 0, 0],
    );
    assert.equal(aspectStrength('Saturn', 60), 60);
    assert.equal(aspectStrength('Saturn', 270), 60);
    assert.equal(aspectStrength('Jupiter', 120), 60);
    assert.equal(aspectStrength('Mars', 90), 60);
    near(aspectStrength('Jupiter', 136.308), 60 * 0.456, 0.05, 'Jupiter on the Sun in 1853');
});

test('two planets within a degree are at war: told, not counted', () => {
    const close = { ...born1853, planets: born1853.planets.map(p => (p.name === 'Venus' ? { ...p, lon: at(0, 27, 0) } : p)) };
    const { planets } = grahaBalas(close, clock1853);
    assert.deepEqual(planets.Venus.war, ['Saturn']);
    assert.deepEqual(planets.Saturn.war, ['Venus']);
    assert.deepEqual(planets.Mars.war, []);
});

test('the sidereal zodiac: Lahiri, everything moved back by as much, whole signs counted anew', () => {
    near(ayanamsa(2451545), 23.857, 0.001, '2000');
    near(ayanamsa(born1853.jd), born1853.ayanamsa, 0.02, '1853, in the Sripati Paddhati');
    const chart = { jd: 2451545, asc: 10, mc: 280, cusps: [], planets: [{ name: 'Sun', lon: 5, speed: 1 }], ephemeris: 'x' };
    const moved = sidereal(chart);
    near(moved.asc, 346.143, 0.001, 'asc');
    assert.equal(moved.cusps[1], 330);
    assert.equal(moved.cusps[2], 0);
    assert.equal(moved.planets[0].house, 1);
    assert.equal(moved.planets[0].sign.name, 'Pisces');
    assert.equal(chart.asc, 10);
});

test('the index: 100% is the strongest, the others their share of it; the ranks are Raman’s', () => {
    assert.deepEqual(indexed({ a: 2, b: 4, c: 1, d: 2 }), {
        a: { index: 50, rank: 2 },
        b: { index: 100, rank: 1 },
        c: { index: 25, rank: 4 },
        d: { index: 50, rank: 2 },
    });
    // 1918, in rupas over what each needs there: I Sun, II Saturn, III Mercury, IV Venus, V Jupiter, VI Moon, VII Mars.
    const raman = indexed({
        Sun: 7.08 / 5,
        Moon: 6.5 / 6,
        Mars: 4.97 / 5,
        Mercury: 8.95 / 7,
        Jupiter: 7.23 / 6.5,
        Venus: 6.27 / 5.5,
        Saturn: 6.49 / 5,
    });
    assert.deepEqual(
        Object.keys(raman).sort((a, b) => raman[a].rank - raman[b].rank),
        ['Sun', 'Saturn', 'Mercury', 'Venus', 'Jupiter', 'Moon', 'Mars'],
    );
});

test('1853: planets by what they have of what they need, houses by their total, and both weighed into one Strength', () => {
    const graha = grahaBalas(born1853, clock1853);
    const bhava = bhavaBalas(graha);
    const { planets, houses } = strengthIndex(graha, bhava);
    near(planets.Sun.share, 541 / 390, 0.01, 'the Sun’s share');
    const most = Math.max(...PLANETS.map(planet => graha.planets[planet].total / graha.planets[planet].least));
    for (const planet of PLANETS) near(planets[planet].index, (100 * planets[planet].share) / most, 1e-9, planet);
    const strongest = bhava.reduce((a, b) => (b.total > a.total ? b : a));
    assert.deepEqual([houses[strongest.house].index, houses[strongest.house].rank], [100, 1]);
    assert.equal(houses[1].ruler, 'Mars');
    assert.equal(WEIGHTS.graha + WEIGHTS.bhava, 1);
    near(houses[1].strength, 0.43 * planets.Mars.index + 0.57 * houses[1].index, 1e-9, 'Strength of the 1st');
});
