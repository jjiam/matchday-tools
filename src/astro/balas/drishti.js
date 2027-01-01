// Aspects as the Sripati Paddhati weighs them (pure functions): not within an orb, but a strength for every distance, 0–60.
import { norm360 } from '../zodiac.js';

// From 30° to 300° ahead; between these points the strength changes evenly.
const CURVE = [
    [0, 0],
    [30, 0],
    [60, 15],
    [90, 45],
    [120, 30],
    [150, 0],
    [180, 60],
    [300, 0],
    [360, 0],
];
// These three see two more places well; up to 30° from there it fades away.
const SPECIAL = { Saturn: { at: [60, 270], more: 45 }, Jupiter: { at: [120, 240], more: 30 }, Mars: { at: [90, 210], more: 15 } };

// Sripati's commentator: Mercury and the Moon always do good.
export const isBenefic = planet => !['Sun', 'Mars', 'Saturn'].includes(planet);

// ahead: how far the one that is seen is ahead of the planet, in degrees.
export function aspectStrength(planet, ahead) {
    const distance = norm360(ahead);
    const next = CURVE.findIndex(([at]) => distance < at);
    const [[from, low], [to, high]] = [CURVE[next - 1], CURVE[next]];
    const plain = low + ((high - low) * (distance - from)) / (to - from);
    const { at, more } = SPECIAL[planet] || { at: [], more: 0 };
    return at.reduce((sum, place) => sum + more * Math.max(0, 1 - Math.abs(distance - place) / 30), plain);
}

// The aspects on a longitude, good minus bad. weight(planet): how much of its aspect counts.
export function aspectsOn(lon, lons, weight) {
    return Object.keys(lons).reduce((sum, planet) => {
        const strength = aspectStrength(planet, lon - lons[planet]) * weight(planet);
        return sum + (isBenefic(planet) ? strength : -strength);
    }, 0);
}
