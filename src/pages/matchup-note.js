// Your note on the game of a head-to-head page. A new one also stars the game, so that it is found back in the watchlist.
import { onChange } from '../infrastructure/storage/index.js';
import { createNoteBox } from '../domain/notes/index.js';

// star: of matchupStar(), or null → its box { element, update() }, or null when the page wasn't opened from the day's matches (as the star).
export function matchupNote(game, star) {
    if (!star) return null;
    const note = createNoteBox({ id: game.matchId, kickOff: game.utc, onSaved: ({ isNew }) => isNew && star.add() });
    onChange('matchNotes', remote => remote && note.update());
    // Hidden with the team names: it may name one.
    onChange('hiddenNames', remote => remote && note.update());
    onChange('revealedNames', remote => remote && note.update());
    return note;
}
