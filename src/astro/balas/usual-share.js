// A strength as a percentage that can be compared with any other (pure function): how many percent of past charts had that planet, or that
// house, weaker. 50% is ordinary. Residential strength is spread in the same way: evenly from 0% to 100%.
import { AT, USUAL } from './usual.js';

// zodiac: 'tropical' or 'sidereal'; key: a planet's name or a house's number → 0–100
export function percentOf(zodiac, key, strength) {
    const values = USUAL[zodiac][key];
    const next = values.findIndex(value => strength < value);
    if (next === 0) return 0;
    if (next < 0) return 100;
    const [low, high] = [values[next - 1], values[next]];
    return AT[next - 1] + ((AT[next] - AT[next - 1]) * (strength - low)) / (high - low);
}
