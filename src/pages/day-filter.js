// The filter above the day's matches: only games with at least this xG difference, and odds under this. What you type is remembered.
import { COLOR, button, buttonLook, el } from '../infrastructure/dom/index.js';
import { read, write } from '../infrastructure/storage/index.js';
import { competitionOf, firstCompetition, scheduleTables } from '../adapters/fbref/index.js';
import { oddsForInfo } from '../domain/odds/index.js';

const HIDDEN = 'fd-filtered';
export const DAY_FILTER_CSS = `
.${HIDDEN} { display: none !important; }
.fd-day-filter { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; margin: 10px 0; padding: 8px 12px; font-size: 13px;
    color: ${COLOR.text}; background: ${COLOR.boxGrey}; border: 1px solid ${COLOR.line}; border-radius: 4px; }
.fd-day-filter.fd-on { background: ${COLOR.panelGreenSoft}; border-color: ${COLOR.panelGreen}; }
.fd-day-filter label { display: inline-flex; gap: 6px; align-items: center; margin: 0; }
.fd-day-filter input { width: 64px; padding: 3px 6px; font: inherit; color: ${COLOR.text}; background: #fff; border: 1px solid ${COLOR.line}; border-radius: 4px; }
.fd-day-filter button { padding: 2px 10px; cursor: pointer; ${buttonLook().soft} }
`;

// known: { diff: HxG − AxG or null, odds: { home, away } or null }; wanted: { diff: at least, odd: under }, null = any.
// → true, false, or null when what is needed isn't known. With both, the odds are those of the team with the better xG; else the favourite's.
export function fitsFilter({ diff, odds }, wanted) {
    const needsDiff = wanted.diff !== null;
    const needsOdd = wanted.odd !== null;
    if ((needsDiff && diff === null) || (needsOdd && !(odds && odds.home && odds.away))) return null;
    // In hundredths, as they are shown: 2.10 − 1.10 is 1.00.
    if (needsDiff && Math.round(Math.abs(diff) * 100) < Math.round(wanted.diff * 100)) return false;
    if (!needsOdd) return true;
    const favourite = Math.min(odds.home, odds.away);
    return (needsDiff && diff ? odds[diff > 0 ? 'home' : 'away'] : favourite) < wanted.odd;
}

// What is typed → a number over 0, or null for an empty field.
const typed = field => (field.valueAsNumber > 0 ? field.valueAsNumber : null);

// infoOf(tr) → the row's info (or null); diffOf(info) → its xGdiff or null; xgComing(): xGaura's lists are still being read.
export function createDayFilter({ infoOf, diffOf, xgComing }) {
    const wanted = { ...read('dayFilter') };
    const field = (name, step) => {
        const input = /** @type {HTMLInputElement} */ (
            el('input', {
                type: 'number',
                min: 0,
                step,
                value: wanted[name] ?? '',
                placeholder: 'any',
                on: { input: () => change({ [name]: typed(input) }) },
            })
        );
        return input;
    };
    const fields = { diff: field('diff', 0.1), odd: field('odd', 0.05) };
    const says = el('span', { role: 'status' });
    const clear = button('Clear', () => {
        Object.values(fields).forEach(input => (input.value = ''));
        change({ diff: null, odd: null });
    });
    const bar = el(
        'div',
        { class: 'fd-day-filter' },
        el('strong', {}, 'Filter'),
        el(
            'label',
            { title: 'The difference between both teams’ xG, whichever is better: HxG − AxG without its sign' },
            'xGdiff from',
            fields.diff,
        ),
        el('label', { title: 'The favourite’s odds; with an xGdiff, those of the team with the better xG' }, 'Odd under', fields.odd),
        clear,
        says,
    );

    function change(patch) {
        Object.assign(wanted, patch);
        write('dayFilter', { ...wanted });
        apply();
    }

    // Hides the games that don't fit, and the competitions without one that does.
    function apply() {
        const first = firstCompetition();
        if (first && !bar.isConnected) first.before(bar);
        const on = wanted.diff !== null || wanted.odd !== null;
        const count = { all: 0, shown: 0, unknown: 0 };
        scheduleTables().forEach(table => {
            let left = 0;
            table.querySelectorAll('tbody tr').forEach(row => {
                const info = infoOf(row);
                if (!info) return;
                const fits = !on || fitsFilter({ diff: diffOf(info), odds: oddsForInfo(info)?.h2h || null }, wanted);
                row.classList.toggle(HIDDEN, !fits);
                count.all += 1;
                if (fits) left += 1;
                if (fits === null) count.unknown += 1;
            });
            count.shown += left;
            competitionOf(table).classList.toggle(HIDDEN, on && !left);
        });
        bar.classList.toggle('fd-on', on);
        clear.hidden = !on;
        says.textContent = on ? summary(count) : '';
    }
    function summary({ all, shown, unknown }) {
        const needs = [wanted.diff !== null && 'xG', wanted.odd !== null && 'odds'].filter(Boolean).join(' or ');
        const without = unknown ? ` · ${unknown} hidden without ${needs}` : '';
        return `${shown} of ${all} games${without}${wanted.diff !== null && xgComing() ? ' · xG is still coming…' : ''}`;
    }
    return { apply };
}
