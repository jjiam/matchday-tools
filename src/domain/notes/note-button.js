// The ✎ of a match: in the watchlist and beside the star on the day's matches. Drawn by its style, so that it adds no text to
// FBref's cell (its CSV export stays clean).
import { button } from '../../infrastructure/dom/index.js';
import { isHidden } from '../hidden-names/index.js';
import { noteOf } from './notes-store.js';
import { whenText } from './notes.js';

export function noteButton(onClick) {
    const click = e => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
    };
    return button('', click, { class: 'fd-note-btn' });
}

// Green with a note, which is read by pointing at it; grey without one.
export function showNoteButton(noteBtn, id) {
    const note = noteOf(id);
    const text = isHidden(id) ? 'Your note is hidden with the team names' : note && `${note.text}\n${whenText(note)}`;
    noteBtn.classList.toggle('fd-noted', !!note);
    noteBtn.title = note ? text : 'Add a note';
    noteBtn.setAttribute('aria-label', note ? 'Your note' : 'Add a note');
}
