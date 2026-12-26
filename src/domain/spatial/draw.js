// The Spatial Domination table, from numbers to HTML text. Every name goes through esc().
import { esc } from '../../infrastructure/dom/index.js';

export const SPATIAL_HINT =
    'Spatial Domination: who won these matches. Exact: the rows left by “Show Only Selected Rows”. Any: the last games on any ground.';
const WEIGHTED_HINT = 'Experimental: the same matches in percent, newer ones counting more (weights as in the Form score)';
const rowsText = count => `${count} selected ${count === 1 ? 'row' : 'rows'}`;
const lastText = count => (count === 1 ? 'last game' : `last ${count} games`);

// Spatial Domination as one table: the counts on the left, the weighted percentages on the right; a row for the rows picked in
// FBref's table (left out when none are) and one for the last games. exact, any: spatial(), or null.
export function spatialHTML({ exact, any }, teams) {
    const classes = ['fd-team-a', 'fd-team-b', 'fd-drawn'];
    // Three cells: first team, second team, draw. The first cell of the right half has the line between the halves.
    const three = (texts, half = '') => texts.map((s, i) => `<strong class="${classes[i]} ${i ? '' : half}">${s}</strong>`).join('');
    const names = [esc(teams[0]), esc(teams[1]), 'Draw'];
    const row = (name, games, { wins, draws, weighted }) => `
                <span class="fd-sp-row"><strong>${name}</strong> <span class="fd-muted">(${games})</span></span>
                ${three([...wins, draws])}
                ${three(
                    [...weighted.wins, weighted.draws].map(n => `${n}%`),
                    'fd-sp-right',
                )}`;
    return `
            <div class="fd-sp">
                <span></span><span class="fd-sp-head">Count</span>
                <span class="fd-sp-head fd-sp-right" title="${WEIGHTED_HINT}">🧪 Weighted</span>
                <span></span>${three(names)}${three(names, 'fd-sp-right')}
                ${exact ? row('Spatial exact', rowsText(exact.count), exact) : ''}
                ${any ? row('Spatial any', lastText(any.count), any) : ''}
            </div>`;
}
