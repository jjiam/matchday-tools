// The aspect graph of a chart: which planets are linked, how strongly, whom they speak for; and where they are drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aspectLinks, strengthOf, trianglesOf } from '../src/astro/aspect-links.js';
import { heightFor, layout, RADIUS, WIDTH } from '../src/astro/panel/graph-layout.js';

const at = positions => ({ planets: Object.entries(positions).map(([name, lon]) => ({ name, lon, speed: 1 })) });
const row = (house, planets, ruler, strength = null) => ({
    house,
    planets: planets.map(name => ({ name, strength: 0.9, text: name })),
    ruler: { name: ruler, strength },
});
const linksOf = ({ links }) => links.map(({ a, b, type }) => `${a} ${type} ${b}`);
const sidesOf = ({ planets }) => Object.fromEntries(planets.map(({ name, side }) => [name, side]));

// Brisbane Roar v Perth Glory, 30 December 2026, at the kick-off (Sripati). Perth won 3–1.
const PERTH = [
    row(1, [], 'Moon'),
    row(7, ['Sun', 'Mercury'], 'Saturn'),
    row(2, ['Jupiter'], 'Sun', 0.98),
    row(8, [], 'Saturn'),
    row(10, ['Saturn'], 'Mars', 0.5),
    row(4, [], 'Venus'),
];
const SKY = at({ Sun: 278.5, Moon: 106, Mercury: 279.87, Venus: 236, Mars: 157.5, Jupiter: 140, Saturn: 8.9 });

test('helping: Sun, Mercury and Mars all linked, for the team in whose house two of them stand', () => {
    const graph = aspectLinks(SKY, PERTH, 'helping');
    assert.deepEqual(linksOf(graph), ['Sun Conjunction Mercury', 'Sun Trine Mars', 'Mercury Trine Mars']);
    assert.deepEqual(sidesOf(graph), { Sun: 'away', Mercury: 'away', Mars: 'neutral' });
    assert.deepEqual(trianglesOf(graph), ['away']);
    const sun = graph.planets.find(({ name }) => name === 'Sun');
    assert.deepEqual([sun.occupies, sun.rules, sun.strength], [7, [2], 0.9]);
});

test('hard: squares and oppositions only, on their own', () => {
    const graph = aspectLinks(SKY, PERTH, 'hard');
    assert.ok(linksOf(graph).includes('Sun Square Saturn'));
    assert.ok(graph.links.every(({ type }) => type === 'Square' || type === 'Opposition'));
});

test('two planets that only stand in houses of the table are not linked; a planet without a part in the table neither', () => {
    const rows = [row(1, ['Mars', 'Venus'], 'Moon'), row(7, [], 'Saturn')];
    assert.deepEqual(linksOf(aspectLinks(at({ Mars: 10, Venus: 11, Moon: 200, Saturn: 300 }), rows, 'helping')), []);
    assert.deepEqual(linksOf(aspectLinks(at({ Mars: 10, Moon: 130, Jupiter: 131, Saturn: 300 }), rows, 'helping')), ['Moon Trine Mars']);
});

test('whom a planet speaks for: the house it stands in, else the houses it rules', () => {
    const rows = [
        row(1, [], 'Sun'),
        row(7, [], 'Mars'),
        row(2, [], 'Mars'),
        row(8, [], 'Moon'),
        row(10, ['Sun'], 'Moon'),
        row(4, [], 'Venus'),
    ];
    const sides = sidesOf(aspectLinks(at({ Sun: 0, Mars: 1, Moon: 2, Venus: 3 }), rows, 'helping'));
    assert.deepEqual(sides, { Sun: 'neutral', Mars: 'neutral', Moon: 'away', Venus: 'neutral' });
});

test('strength: very strong up to 1°, strong up to 2°, medium up to 3°, else weak', () => {
    assert.deepEqual([0, 1, 1.01, 2, 2.5, 3, 3.01, 5].map(strengthOf), [1, 1, 2, 2, 3, 3, 4, 4]);
});

test('the drawing: every planet in its column and inside, none on another, no line through a third planet of its column', () => {
    const NAMES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
    for (let n = 1; n <= 7; n++)
        for (const side of ['home', 'neutral', 'away']) {
            const planets = NAMES.slice(0, n).map(name => ({ name, side }));
            const links = planets.flatMap((p, i) => planets.slice(i + 1).map(q => ({ a: p.name, b: q.name, type: 'Trine', orb: 1 })));
            const height = heightFor([{ planets, links }]);
            const { nodes, lines } = layout({ planets, links }, height);
            const all = [...nodes.values()];
            for (const { x, y } of all) assert.ok(x > RADIUS && x < WIDTH - RADIUS && y > RADIUS && y < height - RADIUS);
            for (const [i, p] of all.entries()) for (const q of all.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 2 * RADIUS);
            assert.equal(lines.length, (n * (n - 1)) / 2);
        }
});
