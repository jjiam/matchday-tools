// Your notes on matches, by match id. They stay until you delete them: they are what you learn from afterwards.
import { read, write } from '../../infrastructure/storage/index.js';

export const noteOf = id => read('matchNotes')[id] || null;
export const notedIds = () => new Set(Object.keys(read('matchNotes')));

// note: null deletes it.
export function saveNote(id, note) {
    const all = { ...read('matchNotes') };
    if (note) all[id] = note;
    else delete all[id];
    write('matchNotes', all);
}
