// The over/under pick from the past meetings, a small box under xGaura's own pick on head-to-head pages.
import { COLOR, addStyles, el } from '../../infrastructure/dom/index.js';
import { matchHistory, onHistoryChange } from '../past-meetings/index.js';
import { overUnder } from './over-under.js';

const GOALS_PICK_CSS = `
.fd-goals-pick{border-left:3px solid ${COLOR.panelGreen};border-radius:5px;background:${COLOR.pickTint};padding:4px 8px;font-size:12px;line-height:1.35;cursor:help}
.fd-goals-pick small{display:block;color:${COLOR.quiet};text-transform:uppercase;letter-spacing:.04em;font-size:11px}
#fd-form .fd-goals-pick{width:fit-content;margin-top:8px}
`;

const percent = chance => `${Math.round(chance * 100)}%`;

function hint({ games, average, expected, over }) {
    return [
        `Average of ${games} earlier ${games === 1 ? 'meeting' : 'meetings'}: ${average.toFixed(2)} goals`,
        `Pulled towards an ordinary match (2.69): ${expected.toFixed(2)}; the fewer meetings, the more`,
        `Over 1.5: ${percent(over[1.5])} · over 2.5: ${percent(over[2.5])} · over 3.5: ${percent(over[3.5])}`,
        'A second opinion: on past matches such a pick was right about as often as the odds said, not more.',
    ].join('\n');
}

// table: FBref's history table; date: the day of the match.
// → { element, grade(score) }: the box, and what to call with the final score [home, away], or null while there is none
export function goalsPick(table, date) {
    addStyles('fd-goals-pick-css', GOALS_PICK_CSS);
    const element = el('span', { class: 'fd-goals-pick' });
    let final = null;

    function verdict(pick) {
        if (!final || !pick) return 'H2H average';
        const isOver = final[0] + final[1] > 2.5;
        return (pick === 'over') === isOver ? 'H2H correct ✓' : 'H2H wrong ×';
    }
    function draw() {
        const found = overUnder(matchHistory(table).meetings, date);
        element.hidden = !found;
        if (!found) return;
        const { over, pick } = found;
        element.title = hint(found);
        element.replaceChildren(
            el('small', {}, verdict(pick)),
            ...(pick === 'over' ? [el('b', {}, 'Over 2.5'), ` ${percent(over[2.5])}`] : []),
            ...(pick === 'under' ? [el('b', {}, 'Under 2.5'), ` ${percent(1 - over[2.5])}`] : []),
            ...(pick ? [] : [`No clear pick (over 2.5: ${percent(over[2.5])})`]),
        );
    }
    draw();
    onHistoryChange(draw);
    return {
        element,
        grade(score) {
            final = score;
            draw();
        },
    };
}
