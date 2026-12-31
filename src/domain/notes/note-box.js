// A match's note: read, written and changed at the same place, wherever it is shown.
import { button, el } from '../../infrastructure/dom/index.js';
import { isHidden } from '../hidden-names/index.js';
import { noteOf, saveNote } from './notes-store.js';
import { MOST, noteFrom, whenText } from './notes.js';

// id: the match's; kickOff: ms, or null when it is not known; writing: opens with the text box when there is no note yet.
// onSaved({ note, isNew }): after a note was saved, or deleted (note: null).
// → { element, update(): shows what is saved now, unless you are writing, focus(): goes on writing, if you were }
/** @param {{ id: string, kickOff?: number | null, writing?: boolean, onSaved?: (saved: { note: any, isNew: boolean }) => void }} o */
export function createNoteBox({ id, kickOff = null, writing = false, onSaved = () => {} }) {
    const element = el('div', { class: 'fd-note' });
    let busy = false; // writing

    function show() {
        busy = false;
        const note = noteOf(id);
        if (note && isHidden(id)) return element.replaceChildren(el('small', {}, 'Your note is hidden with the team names.'));
        if (!note) return element.replaceChildren(button('✎ Add a note', write, { class: 'fd-note-add' }));
        element.replaceChildren(
            button('✎', write, { class: 'fd-note-change', title: 'Change the note' }),
            el('span', { class: 'fd-note-text' }, note.text),
            el('small', {}, whenText(note)),
        );
    }

    function write() {
        busy = true;
        const old = noteOf(id);
        const count = el('small', { class: 'fd-note-count' });
        const area = /** @type {HTMLTextAreaElement} */ (el('textarea', { rows: 3, maxLength: MOST, 'aria-label': 'Your note' }));
        const tell = () => (count.textContent = `${area.value.length} / ${MOST} · Enter saves, Esc cancels`);
        const save = () => {
            const note = noteFrom(noteOf(id), area.value, { now: Date.now(), kickOff });
            if (note !== old) saveNote(id, note);
            show();
            onSaved({ note, isNew: !!note && !old });
        };
        area.value = old ? old.text : '';
        area.addEventListener('input', tell);
        area.addEventListener('keydown', e => {
            e.stopPropagation(); // Esc closes the text box only, not the panel around it
            if (e.key === 'Escape') show();
            if (e.key !== 'Enter' || e.isComposing) return;
            e.preventDefault();
            save();
        });
        tell();
        const buttons = [button('Cancel', show, { class: 'fd-note-act' }), button('Save', save, { class: 'fd-note-act fd-solid' })];
        element.replaceChildren(area, el('div', { class: 'fd-note-foot' }, count, ...buttons));
        area.focus();
    }

    show();
    if (writing && !noteOf(id) && !isHidden(id)) write();
    return {
        element,
        update: () => {
            if (!busy) show();
        },
        focus: () => element.querySelector('textarea')?.focus(),
    };
}
