// The rules for a note on a match (pure functions). A note: { text, at, kickOff?, changed? }, times in ms.
import { clean, localClock, localDay } from '../../infrastructure/dom/index.js';

export const MOST = 140; // characters

// What is saved when this text is written now; null: no note. A note from before kick-off keeps its time, and one that is changed
// afterwards says so: a note can't become wiser than you were.
/** @param {any} old  @param {string} written  @param {{ now: number, kickOff?: number | null }} times */
export function noteFrom(old, written, { now, kickOff }) {
    const text = clean(written).slice(0, MOST).trim();
    if (!text) return null;
    if (old && old.text === text) return old;
    const start = kickOff || (old && old.kickOff) || null;
    if (old && start && now >= start) return { ...old, text, kickOff: start, changed: now };
    return { text, at: now, ...(start ? { kickOff: start } : {}) };
}

const moment = (at, kickOff) => {
    const side = at < kickOff ? ', before kick-off' : ', after kick-off';
    return `${localDay(at)} ${localClock(at)}${kickOff ? side : ''}`;
};
// "17 Dec 14:05, before kick-off · changed 17 Dec 23:10, after kick-off"
export const whenText = ({ at, kickOff, changed }) => moment(at, kickOff) + (changed ? ` · changed ${moment(changed, kickOff)}` : '');
