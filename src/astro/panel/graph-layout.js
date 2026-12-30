// Where the planets, the lines and their labels of an aspect graph go (pure): home team on the left, neutral in the middle, away team
// on the right. In a column the planets stand on a bow, so that no three are in one line, and in the order in which the lines cross
// each other and other planets least.
export const WIDTH = 440;
export const RADIUS = 19;
const COLUMN = { home: { x: 84, bow: 30 }, neutral: { x: 220, bow: 14 }, away: { x: 356, bow: -30 } };
const TOP = 62;
const STEP = 88;
const BOTTOM = 62;
const LABEL = { width: 56, height: 18 };
const TEXT = { width: 96, height: 28 };
const SIDES = ['home', 'neutral', 'away'];

export const heightFor = graphs => {
    const most = Math.max(3, ...graphs.flatMap(({ planets }) => SIDES.map(s => planets.filter(p => p.side === s).length)));
    return TOP + (most - 1) * STEP + BOTTOM;
};

// A column: { planets, alone: how far down a planet stands that is the only one (0–1) }. Places in it: { name, x, y, textY }; the text of the first of several stands above it.
function column({ planets, alone }, side, height) {
    const { x, bow } = COLUMN[side];
    const n = planets.length;
    return planets.map(({ name }, i) => {
        const part = n === 1 ? alone : i / (n - 1);
        const out = n < 3 ? 0 : bow * (1 - 2 * (2 * part - 1) ** 2);
        const y = TOP + part * (height - TOP - BOTTOM);
        return { name, x: x + out, y, textY: n > 1 && i === 0 ? y - 38 : y + 34 };
    });
}

const overlap = (p, q) =>
    Math.max(0, Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x)) *
    Math.max(0, Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y));
const around = (x, y, { width, height }) => ({ x: x - width / 2, y: y - height / 2, width, height });

const place = (columns, height) => new Map(columns.flatMap((list, i) => column(list, SIDES[i], height)).map(node => [node.name, node]));

// How far a point is from the line between two nodes.
function distance(point, from, to) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const along = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(point.x - from.x - along * dx, point.y - from.y - along * dy);
}
const turn = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
const cross = ([a, b], [c, d]) => turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b);

// How hard a drawing is to read: lines over planets, over their texts, and over each other.
function trouble(nodes, links) {
    const lines = links.map(({ a, b }) => [nodes.get(a), nodes.get(b)]);
    let sum = 0;
    lines.forEach((line, i) => {
        for (const node of nodes.values()) {
            if (line.includes(node)) continue;
            if (distance(node, ...line) < RADIUS + 6) sum += 10;
            if (distance({ x: node.x, y: node.textY + 3 }, ...line) < TEXT.height / 2 + 4) sum += 3;
        }
        for (const other of lines.slice(i + 1)) if (!line.some(end => other.includes(end)) && cross(line, other)) sum += 2;
    });
    return sum;
}

const orders = list =>
    list.length < 2 ? [list] : list.flatMap(first => orders(list.filter(other => other !== first)).map(rest => [first, ...rest]));
// The ways to fill a column: every order, or for a planet alone the middle, the bottom and the top.
const waysOf = planets =>
    planets.length === 1 ? [0.5, 1, 0].map(alone => ({ planets, alone })) : orders(planets).map(order => ({ planets: order, alone: 0 }));

function bestPlaces({ planets, links }, height) {
    const [home, neutral, away] = SIDES.map(side => waysOf(planets.filter(planet => planet.side === side)));
    let best = null;
    for (const h of home)
        for (const n of neutral)
            for (const a of away) {
                const nodes = place([h, n, a], height);
                const score = trouble(nodes, links);
                if (!best || score < best.score) best = { nodes, score };
                if (!score) return nodes;
            }
    return best.nodes;
}

// → { nodes: Map name → { x, y, textY }, lines: [{ link, from, to, label: { x, y } }] }: labels where they cover least
export function layout({ planets, links }, height) {
    const nodes = bestPlaces({ planets, links }, height);
    const taken = [...nodes.values()].flatMap(({ x, y, textY }) => [
        around(x, y, { width: 2 * RADIUS, height: 2 * RADIUS }),
        around(x, textY + 3, TEXT),
    ]);
    const lines = links.map(link => {
        const [from, to] = [nodes.get(link.a), nodes.get(link.b)];
        const places = [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73].map(t => {
            const [x, y] = [from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t];
            const box = around(x, y, LABEL);
            return { x, y, box, covered: taken.reduce((sum, other) => sum + overlap(box, other), 0) };
        });
        const least = Math.min(...places.map(({ covered }) => covered));
        const best = places.find(({ covered }) => covered === least);
        taken.push(best.box);
        return { link, from, to, label: { x: best.x, y: best.y } };
    });
    return { nodes, lines };
}
