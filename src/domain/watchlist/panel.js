// The 📋 button, its count badge and the watchlist panel (list view and ⚙️ settings view).
import { el, todayISO, button } from '../../infrastructure/dom/index.js';
import { loadWatchlist } from './watchlist-store.js';
import { isHiding, toggleNames } from '../hidden-names/index.js';
import { createNoteBox, noteButton, showNoteButton } from '../notes/index.js';
import { selectedOdds } from '../odds/index.js';
import { isPastMatch, sortMatches, withoutPast } from './saved-matches.js';
import { matchItem } from './item.js';

// Replaces the panel's content, keeping the scroll position (panel and league list) when the same view is drawn again,
// e.g. after ticking a league.
function redraw(panel, view, header, body) {
    const same = panel.dataset.view === view;
    const topOf = selector => (same && panel.querySelector(selector)?.scrollTop) || 0;
    const top = topOf('.fd-panel-body');
    const listTop = topOf('.fd-league-list');
    panel.replaceChildren(header, body);
    panel.dataset.view = view;
    if (top) body.scrollTop = top;
    const leagues = body.querySelector('.fd-league-list');
    if (listTop && leagues) leagues.scrollTop = listTop;
}

// deps:
//   update(fn)             change the saved list (fn gets and returns the list)
//   onPick(id, label)      select/deselect an odd
//   kickOffOf(id)          ms, or null when it is not known here
//   onNote()               a note was saved or deleted
//   onNames()              team names of a match were shown or hidden
//   matchBrowser           { isOn(), toggle() } or null
//   strip()                odds strip element (or null)
//   settings()             settings view element
export function createWatchlistPanel({ update, onPick, onNames, kickOffOf, onNote, matchBrowser, strip, settings }) {
    let view = 'list'; // or 'settings'
    let opened = null; // the note that is shown: { id, box }; the same box when the panel is drawn again, so what you write stays
    const badge = el('span', { class: 'fd-badge', hidden: true });
    const panel = el('div', { id: 'fd-saved-list-panel' });
    const isOpen = () => panel.classList.contains('open');
    const close = () => panel.classList.remove('open');
    const openOrClose = () => {
        const open = !isOpen();
        if (open) render();
        panel.classList.toggle('open', open);
    };
    const trigger = el(
        'button',
        { id: 'fd-watchlist-trigger', type: 'button', title: 'Open watchlist', on: { click: openOrClose } },
        '📋',
        badge,
    );
    document.body.append(trigger, panel);
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') close();
    });

    function show(next) {
        view = next;
        render();
    }
    function removePast() {
        if (confirm('Remove all saved matches from before today?')) update(list => withoutPast(list, todayISO()));
    }
    function removeAll() {
        if (confirm('Clear all saved matches?')) update(() => []);
    }

    function matchBrowserButton() {
        const on = matchBrowser.isOn();
        const title = on
            ? 'Match browser is on: Head-to-Head links open in the second tab (click to turn off)'
            : 'Match browser: open Head-to-Head links in a second tab beside this one';
        const click = () => {
            matchBrowser.toggle();
            render();
        };
        return button('⇆', click, { class: on ? 'fd-mb-on' : '', title });
    }

    function header(list, today) {
        const inSettings = view === 'settings';
        const hasPast = list.some(m => isPastMatch(m, today));
        return el(
            'div',
            { class: 'fd-panel-header' },
            el('span', {}, inSettings ? '⚙️ Settings' : `📋 Watchlist (${list.length})`),
            el(
                'div',
                {},
                inSettings
                    ? button('📋', () => show('list'), { title: 'Back to watchlist' })
                    : button('⚙️', () => show('settings'), { title: 'Settings (odds, leagues, backup)' }),
                matchBrowser ? matchBrowserButton() : null,
                button('🧹', removePast, { title: 'Remove matches from before today', disabled: !hasPast }),
                button('🗑️', removeAll, { title: 'Clear all', disabled: list.length === 0 }),
                button('✕', close, { title: 'Close' }),
            ),
        );
    }

    // The ✎ of a match shows its note, or hides it again.
    function noteOfItem(id) {
        const toggle = () => {
            const saved = ({ note }) => {
                if (!note) opened = null;
                onNote();
            };
            opened = opened?.id === id ? null : { id, box: createNoteBox({ id, kickOff: kickOffOf(id), writing: true, onSaved: saved }) };
            render();
            opened?.box.focus();
        };
        const open = opened?.id === id ? opened.box : null;
        const btn = noteButton(toggle);
        btn.setAttribute('aria-expanded', String(!!open));
        showNoteButton(btn, id);
        open?.update();
        return { button: btn, open: open && open.element };
    }

    function matches(list, today) {
        if (!list.length) return el('div', { class: 'fd-empty' }, 'No matches saved.', el('br'), 'Click the ☆ on any row to add one.');
        const picked = selectedOdds();
        const hiding = isHiding();
        return sortMatches(list).map(m =>
            matchItem(m, {
                today,
                picked: picked[m.id],
                hiding,
                note: noteOfItem(m.id),
                onPick: label => onPick(m.id, label),
                onNames: () => {
                    toggleNames(m.id);
                    onNames();
                },
                onRemove: () => update(all => all.filter(x => x.id !== m.id)),
            }),
        );
    }

    function render(list = loadWatchlist()) {
        // asked first: drawing takes the text box out of the page for a moment
        const typing = document.activeElement?.tagName === 'TEXTAREA' && panel.contains(document.activeElement);
        const today = todayISO();
        const content = view === 'settings' ? [settings()] : [strip(), matches(list, today)].flat();
        redraw(panel, view, header(list, today), el('div', { class: 'fd-panel-body' }, content));
        if (typing) opened?.box.focus();
    }

    return {
        render,
        renderIfOpen: list => {
            if (isOpen()) render(list);
        },
        // The count on the 📋 button.
        setCount: n => {
            badge.textContent = String(n);
            badge.hidden = n === 0;
        },
        isOpen,
        showList: () => show('list'),
    };
}
