// The strengths of a chart as an index (pure functions): 100% is the strongest planet, or the strongest of the twelve houses, in that chart;
// the others are their share of it. The order is the books'; the percentages and the weights are ours.
import { RULER } from '../significators.js';
import { signNo } from './dignity.js';

// How much the ruler and the house count in a house's Strength: one over the spread of each index, so that both have the same say. Measured on the
// charts of 113,152 matches with tools/strength-weights.mjs of the match data repository: 0.43 in the tropical zodiac, 0.43–0.44 in the sidereal one.
export const WEIGHTS = { graha: 0.43, bhava: 0.57 };

// { key: strength } → { key: { index: 0–100, rank: 1 = the strongest } }
export function indexed(strengths) {
    const all = Object.values(strengths);
    const strongest = Math.max(...all);
    const place = value => ({ index: (100 * value) / strongest, rank: 1 + all.filter(other => other > value).length });
    return Object.fromEntries(Object.entries(strengths).map(([key, value]) => [key, place(value)]));
}

// { frame, planets } of grahaBalas() and the houses of bhavaBalas()
// → { planets: { Sun: { share: of what it needs, index, rank } }, houses: { 1: { ruler, index, rank, strength: 0–100 } } }
export function strengthIndex({ frame, planets }, houses) {
    const shares = Object.fromEntries(Object.entries(planets).map(([name, { total, least }]) => [name, total / least]));
    const graha = indexed(shares);
    const bhava = indexed(Object.fromEntries(houses.map(({ house, total }) => [house, total])));
    const ofHouse = ({ house, mid }) => {
        const ruler = RULER[signNo(mid)];
        return [house, { ruler, ...bhava[house], strength: WEIGHTS.graha * graha[ruler].index + WEIGHTS.bhava * bhava[house].index }];
    };
    return {
        planets: Object.fromEntries(Object.entries(graha).map(([name, place]) => [name, { share: shares[name], ...place }])),
        houses: Object.fromEntries(frame.map(ofHouse)),
    };
}
