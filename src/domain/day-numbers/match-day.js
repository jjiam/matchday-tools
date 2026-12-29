// The match's own day in the box on head-to-head pages: how many past meetings were on its day of the month (exact number), and which
// team holds its power number. The same as Analyze Exact Date for that day, and as the column on the day's matches page.
import { COLOR, el } from '../../infrastructure/dom/index.js';
import { homeClass } from '../../shared/index.js';
import { matchHistory, onHistoryChange } from '../past-meetings/index.js';
import { exactNumbers, powerNumber } from './analysis.js';

export const MATCH_DAY_CSS = `
#fd-day{display:grid;grid-template-columns:repeat(2,max-content);gap:5px 18px;margin-top:8px;padding-top:8px;border-top:1px solid ${COLOR.rowLine};font-size:13px}
#fd-day .fd-day-exact{grid-column:1/3}
#fd-day small{font-size:12px;font-weight:normal;color:${COLOR.quiet}}
#fd-day .fd-day-holder{font-weight:bold;color:${COLOR.power}}
`;

const matches = count => `${count} ${count === 1 ? 'match' : 'matches'}`;
const lineOf = m => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`;

function draw(part, table, date) {
    const { teams, home, meetings, saved, include } = matchHistory(table);
    const day = Number(date.slice(8));
    const past = meetings.filter(m => m.dateStr !== date);
    const onDay = exactNumbers(past, day).sort((a, b) => b.time - a.time);
    const holder = powerNumber(past, day, teams);
    // The day's matches page always counts both sites: without worldfootball the two can differ.
    const source = include && saved && saved.ok ? '' : ' · FBref only';
    const record = holder && `${holder.wins.length}W${holder.draws.length ? ` ${holder.draws.length}D` : ''}`;
    part.replaceChildren(
        el(
            'span',
            { class: 'fd-day-exact', title: onDay.map(lineOf).join('\n') },
            el('b', {}, `Exact no. ${day}`),
            el('small', {}, ` (${matches(onDay.length)}${source})`),
        ),
        el('span', {}, el('b', {}, `Power no. ${day}`)),
        holder
            ? el(
                  'span',
                  { title: 'Has won on this day of the month, and never lost to the other' },
                  el('span', { class: `fd-day-holder ${homeClass(holder.team === home)}` }, holder.team),
                  el('small', {}, ` ${record}`),
              )
            : el('span', { title: `Neither team has won without a loss on day ${day}` }, '–'),
    );
}

// table: FBref's history table; date: the day of the match this page is about.
export function matchDayPart(table, date) {
    const part = el('div', { id: 'fd-day' });
    draw(part, table, date);
    onHistoryChange(() => draw(part, table, date));
    return part;
}
