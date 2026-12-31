// What the aspect graph shows of a chart: which planets are linked, how closely, and whom they speak for (pure functions).
//   • a link is an aspect between an occupant and a ruler, or between two rulers, of the houses in the table; never between two
//     planets that only stand in them
//   • helping: conjunction, sextile, trine; hard: square, opposition
//   • a planet speaks for the team in whose house it stands (1 and 2 home, 7 and 8 away), else for the team whose house it rules;
//     for neither when it stands in another house of the table, or rules houses of both or of neither
import { aspectsOf, sixHouses } from './significators.js';

const KIND = { Conjunction: 'helping', Sextile: 'helping', Trine: 'helping', Square: 'hard', Opposition: 'hard' };
const TEAM = { 1: 'home', 2: 'home', 7: 'away', 8: 'away' };

function sideOf({ occupies, rules }) {
    if (occupies) return TEAM[occupies] || 'neutral';
    const teams = new Set(rules.map(house => TEAM[house]).filter(Boolean));
    return teams.size === 1 ? [...teams][0] : 'neutral';
}

// rows: of significatorTable() or sripatiTable() → Map: name → { name, occupies: house or null, rules: [houses], strength: 0–1 or null, side }
function rolesOf(rows) {
    const roles = new Map();
    const roleOf = name => {
        if (!roles.has(name)) roles.set(name, { name, occupies: null, rules: [], strength: null });
        return roles.get(name);
    };
    for (const { house, planets, ruler } of sixHouses(rows)) {
        for (const planet of planets) Object.assign(roleOf(planet.name || planet), { occupies: house, strength: planet.strength ?? null });
        const role = roleOf(ruler.name);
        role.rules.push(house);
        role.strength ??= ruler.strength ?? null;
    }
    for (const role of roles.values()) role.side = sideOf(role);
    return roles;
}

// How strong an aspect is, by its orb: 1 (very strong) to 4 (weak).
const STEPS = [1, 2, 3];
export const strengthOf = orb => STEPS.filter(limit => orb > limit).length + 1;

// kind: 'helping' or 'hard' → { planets: [the linked ones], links: [{ a, b, type, orb, applying, strength }] }
export function aspectLinks(chart, rows, kind) {
    const roles = rolesOf(rows);
    const links = aspectsOf(chart)
        .filter(({ a, b, type }) => {
            const [one, other] = [roles.get(a), roles.get(b)];
            return KIND[type] === kind && one && other && (one.rules.length > 0 || other.rules.length > 0);
        })
        .map(({ a, b, type, orb, applying }) => ({ a, b, type, orb, applying, strength: strengthOf(orb) }));
    const linked = new Set(links.flatMap(({ a, b }) => [a, b]));
    return { planets: [...roles.values()].filter(({ name }) => linked.has(name)), links };
}

// The teams ('home', 'away') that at least two of three planets speak for, which are all linked with each other.
export function trianglesOf({ planets, links }) {
    const isLinked = (p, q) => links.some(({ a, b }) => (a === p.name && b === q.name) || (a === q.name && b === p.name));
    const teams = new Set();
    planets.forEach((p, i) =>
        planets.slice(i + 1).forEach((q, k) =>
            planets.slice(i + k + 2).forEach(r => {
                if (!isLinked(p, q) || !isLinked(q, r) || !isLinked(p, r)) return;
                for (const team of ['home', 'away']) if ([p, q, r].filter(({ side }) => side === team).length >= 2) teams.add(team);
            }),
        ),
    );
    return [...teams];
}
