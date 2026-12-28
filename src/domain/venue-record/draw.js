// The Venue Record table, from numbers to HTML text. Every name goes through esc().
import { esc } from '../../infrastructure/dom/index.js';
import { homeClass } from '../../shared/index.js';

const WEIGHTED_HINT = 'Experimental: the same matches in percent, newer ones counting more (weights as in the Form score)';
const matches = count => `${count} ${count === 1 ? 'match' : 'matches'}`;
const lastText = count => (count === 1 ? 'last match' : `last ${count} matches`);
const sameText = count => (count ? matches(count) : 'no matches at this venue');

const CLASSES = ['fd-team-a', 'fd-team-b', 'fd-drawn'];
// Three cells: first team, second team, draw. first: classes of the first cell (fd-vr-right: the line between the halves).
const three = (texts, first = '') => texts.map((s, i) => `<strong class="${CLASSES[i]} ${i ? '' : first}">${s}</strong>`).join('');

function row(name, which, { wins, draws, weighted }) {
    const shares = weighted ? [...weighted.wins, weighted.draws].map(n => `${n}%`) : ['–', '–', '–'];
    return `
                <div class="fd-vr-row">
                    <span><strong>${name}</strong> <span class="fd-muted">(${which})</span></span>
                    ${three([...wins, draws])}
                    ${three(shares, 'fd-vr-right')}
                </div>`;
}

// The counts on the left, the weighted percentages on the right. same, all, selected: recordOf(); same is null when the venue isn't
// known, selected when no rows are picked.
// missing: how many matches the host has without a venue. home: the home team when it is known, then the first of the teams.
export function recordHTML({ same, all, selected, missing, host }, teams, home = null) {
    const names = [esc(teams[0]), esc(teams[1]), 'Draw'];
    const house = homeClass(home === teams[0]);
    return `
            <div class="fd-vr">
                <span></span><span class="fd-vr-head">Count</span>
                <span class="fd-vr-head fd-vr-right" title="${WEIGHTED_HINT}">🧪 Weighted</span>
                <span></span>${three(names, house)}${three(names, `fd-vr-right ${house}`)}
                ${same ? row('Same venue', sameText(same.count), same) : ''}
                ${row('All venues', lastText(all.count), all)}
                ${selected ? row('Selected venue', matches(selected.count), selected) : ''}
            </div>
            ${missing ? `<div class="fd-vr-note fd-muted">Not counted: ${matches(missing)} hosted by ${esc(host)}, for which FBref gives no venue.</div>` : ''}`;
}
