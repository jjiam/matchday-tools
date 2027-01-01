// The pieces both boards are built from.
import { el } from '../../infrastructure/dom/index.js';

// A table: headers and rows of cells, each text or { text, cls, title }.
export function table(headers, rows) {
    const cell = (tag, c) => (c && typeof c === 'object' ? el(tag, { class: c.cls || '', title: c.title || '' }, c.text) : el(tag, {}, c));
    return el(
        'table',
        { class: 'fa-table' },
        el(
            'thead',
            {},
            el(
                'tr',
                {},
                headers.map(h => cell('th', h)),
            ),
        ),
        el(
            'tbody',
            {},
            rows.map(r =>
                el(
                    'tr',
                    {},
                    r.map(c => cell('td', c)),
                ),
            ),
        ),
    );
}

// A cell with a number.
export const number = (text, title) => ({ text, cls: 'fa-num', title });

// Folded away until its title is clicked.
export const folded = (title, tip, ...content) => el('details', { class: 'fa-details' }, el('summary', { title: tip }, title), ...content);
