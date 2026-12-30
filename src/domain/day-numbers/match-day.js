// The match's own day in the box on head-to-head pages: its exact number with the team that holds the power number, and its power
// date. The same values as History and Power no. on the day's matches page, from the meetings that were read there.
import { COLOR, el } from '../../infrastructure/dom/index.js';
import { FBREF, dayPath, keyFromHref } from '../../adapters/fbref/index.js';
import { homeClass } from '../../shared/index.js';
import { matchHistory, onHistoryChange, savedMeetings } from '../past-meetings/index.js';
import { exactNumbers, powerNumber, powerOf } from './analysis.js';

export const MATCH_DAY_CSS = `
#fd-day{display:grid;grid-template-columns:repeat(2,max-content);gap:4px 16px;margin-top:8px;padding-top:8px;border-top:1px solid ${COLOR.rowLine};font-size:13px}
#fd-day small{font-size:12px;font-weight:normal;color:${COLOR.quiet}}
#fd-day p{grid-column:1/3}
#fd-day .fd-day-holder{font-weight:bold;color:${COLOR.power}}
`;

const count = list => ` (${list.length} ${list.length === 1 ? 'match' : 'matches'})`;
const lineOf = m => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`;
const label = (name, list, title) => el('span', { title }, el('b', {}, name), el('small', {}, list.length ? count(list) : ''));

// The team that has won on the day and never lost: "Tottenham 1W".
function holderPart(holder, home) {
    if (!holder) return el('span', { title: 'Neither team has won without a loss on this day of the month' }, '–');
    const record = `${holder.wins.length}W${holder.draws.length ? ` ${holder.draws.length}D` : ''}`;
    return el(
        'span',
        { title: 'Holds the power number: has won on this day of the month, and never lost to the other' },
        el('span', { class: `fd-day-holder ${homeClass(holder.team === home)}` }, holder.team),
        el('small', {}, ` ${record}`),
    );
}

function notRead(date) {
    const link = el('a', { href: FBREF + dayPath(date) }, 'matches page');
    return el('p', { class: 'fd-msg' }, 'Power date and power no. not read yet: click ⚡ Power dates on the day’s ', link, '.');
}

function found({ meetings, teams }, home, date) {
    const day = Number(date.slice(8));
    const past = meetings.filter(m => m.dateStr !== date).sort((a, b) => b.time - a.time);
    const onDay = exactNumbers(past, day);
    const power = powerOf(
        date,
        past.map(m => m.dateStr),
    );
    const onDate = past.filter(m => power.dates.includes(m.dateStr));
    return [
        label(`Exact no. ${day}`, onDay, onDay.map(lineOf).join('\n')),
        holderPart(powerNumber(past, day, teams), home),
        label(`Power date ${power.label}`, onDate, onDate.map(lineOf).join('\n')),
        el('span', {}, onDate.length ? '' : '–'),
    ];
}

function partsOf(table, date) {
    const history = savedMeetings()(keyFromHref(location.pathname));
    if (!history) return [notRead(date)];
    if (!history.ok)
        return [
            el(
                'p',
                { class: 'fd-msg fd-warning' },
                'Power date and power no.: worldfootball’s list doesn’t match FBref’s meetings. Click Analyze to decide.',
            ),
        ];
    return found(history, matchHistory(table).home, date);
}

// table: FBref's history table; date: the day of the match this page is about.
export function matchDayPart(table, date) {
    const part = el('div', { id: 'fd-day' });
    const draw = () => part.replaceChildren(...partsOf(table, date));
    draw();
    onHistoryChange(draw);
    return part;
}
