// Which whole-sign charts are the same as which Sripati charts (pure function).
// The same: in the six houses 1, 7, 2, 8, 10, 4 the same planets, and the same ruler in the same house. Strengths don't count, whole sign has
// none; nor do ᴿ and ˢ.
import { sixHouses } from './significators.js';

const nameOf = planet => planet.name || planet; // sripati.js gives { name, text }, significators.js the name
const rowText = ({ house, planets, ruler }) => [house, planets.map(planet => nameOf(planet)).sort(), ruler.name, ruler.house].join('|');
const chartText = rows =>
    sixHouses(rows)
        .map(row => rowText(row))
        .join('\n');

// charts: [{ label, rows (whole sign), sripati: { rows } }], one for each moment. Every whole-sign chart is compared with every Sripati one.
// → [{ ws: 'T', sp: 'T60', text: 'WS(T) = SP(T60)' }]
export function sameCharts(charts) {
    return charts.flatMap(ws =>
        charts
            .filter(sp => chartText(ws.rows) === chartText(sp.sripati.rows))
            .map(sp => ({ ws: ws.label, sp: sp.label, text: `WS(${ws.label}) = SP(${sp.label})` })),
    );
}
