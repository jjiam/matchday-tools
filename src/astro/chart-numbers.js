// The numbers a Table of Significators is drawn from, as plain text in columns (pure function). No team names.
import { signDegree, placeIn } from './sripati.js';
import { RULER, TRADITIONAL, isStationary } from './significators.js';
import { norm360 } from './zodiac.js';

const degrees = lon => norm360(lon).toFixed(4);
const both = lon => [degrees(lon), signDegree(lon)];
const rulerAt = lon => RULER[Math.floor(norm360(lon) / 30)];
const percent = share => `${(share * 100).toFixed(1)}%`;

// Columns as wide as their widest cell.
function columns(rows) {
    const widths = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length)));
    return rows.map(row =>
        row
            .map((cell, i) => cell.padEnd(widths[i]))
            .join('  ')
            .trimEnd(),
    );
}

// Whole sign: a house is a sign. Sripati: its opening junction, midpoint (whose sign gives the ruler) and closing junction.
const signHouses = ({ cusps }) => [
    ['House', 'Starts at', 'Sign', 'Ruler'],
    ...cusps.slice(1, 13).map((cusp, i) => [String(i + 1), ...both(cusp), rulerAt(cusp)]),
];
const sripatiHouses = frame => [
    ['House', 'Opens', '', 'Midpoint', '', 'Closes', '', 'Ruler'],
    ...frame.map(({ house, start, mid, end }) => [String(house), ...both(start), ...both(mid), ...both(end), rulerAt(mid)]),
];
function motion(planet) {
    if (isStationary(planet)) return 'stationary';
    return planet.retro ? 'retrograde' : 'direct';
}
function planets(chart, frame) {
    const placed = ({ house, lon }) => {
        if (!frame) return [String(house)];
        const at = placeIn(frame, lon);
        return [String(at.house), percent(at.strength)];
    };
    return [
        ['Planet', 'Longitude', 'Sign', 'Speed/day', 'Motion', 'House', ...(frame ? ['Strength'] : [])],
        ...chart.planets
            .filter(({ name }) => TRADITIONAL.includes(name))
            .map(p => [p.name, ...both(p.lon), p.speed.toFixed(4), motion(p), ...placed(p)]),
    ];
}

// { label: 'T', utc (ms), lat, lon, chart (ephemeris.js), frame: of sripatiTable(), or nothing for whole sign } → text
export function numbersText({ label, utc, lat, lon, chart, frame }) {
    return [
        `${label}, ${frame ? 'Sripati' : 'whole sign'}`,
        `${new Date(utc).toISOString().slice(0, 16).replace('T', ' ')} UTC · ${lat.toFixed(4)}, ${lon.toFixed(4)}`,
        `Julian day ${chart.jd.toFixed(6)} · ${chart.ayanamsa ? 'sidereal' : 'tropical'} zodiac · ${chart.ephemeris}`,
        '',
        ...columns([
            ['Ascendant', ...both(chart.asc)],
            ['MC', ...both(chart.mc)],
        ]),
        '',
        ...columns(frame ? sripatiHouses(frame) : signHouses(chart)),
        '',
        ...columns(planets(chart, frame)),
    ].join('\n');
}
