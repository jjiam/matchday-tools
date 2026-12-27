// What recent form keeps: both teams' links from the day's matches, and teams' results.
// How long results stay fresh, and when to ask again, is decided in form.js.
import { read, write } from '../../infrastructure/storage/index.js';

/** @typedef {{ id: string, name: string, path: string }} TeamLink */

// ── Links saved from the day's matches ──

/** @param {string} key  @param {{ home: TeamLink, away: TeamLink, utc: number|null, compId?: string|null, date?: string|null, matchId?: string|null }} rec */
export function saveLinks(key, rec) {
    if (!key || !rec.home || !rec.away) return;
    write('teamLinks', { ...read('teamLinks'), [key]: { ...rec, at: Date.now() } });
}

export const linksFor = key => (key && read('teamLinks')[key]) || null;

// ── Teams' results ──
export const keptTeam = id => read('teamForm')[id] || null;
export const keepTeam = (id, rec) => write('teamForm', { ...read('teamForm'), [id]: rec });
