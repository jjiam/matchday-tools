// FBref's own past meetings of two teams, kept for the day's matches page: from a head-to-head page that was opened, or asked for.
import { FBREF, FBrefError, MATCHUP_MARK, askFBref, fetchFBref, historyTable, readHistory } from '../../adapters/fbref/index.js';
import { openTab } from '../../infrastructure/dom/index.js';
import { read, write } from '../../infrastructure/storage/index.js';

// → { at, teams: [A, B], matches: [{ dateStr, home, away, score }] } or null
export const keptFbref = pairKey => read('fbrefMeetings')[pairKey] || null;
export const allKeptFbref = () => read('fbrefMeetings');

export function keepFbref(pairKey, { teams, matches }) {
    const kept = matches.map(({ dateStr, home, away, score }) => ({ dateStr, home, away, score }));
    write('fbrefMeetings', { ...read('fbrefMeetings'), [pairKey]: { at: Date.now(), teams, matches: kept } });
}

// Reads the head-to-head page at this address, unless its meetings are kept. teams: their names, for a pair without meetings.
// → '' when done, 'fbref check' (a browser check; the page is opened in front for the owner), 'fbref refused' (nothing is asked for
// an hour) or 'fbref failed'
export async function readFbref(pairKey, path, teams) {
    const kept = () => keptFbref(pairKey);
    try {
        await askFBref(kept, async () => {
            const page = await fetchFBref(path, MATCHUP_MARK);
            if (!page.title.includes(MATCHUP_MARK)) throw new FBrefError('failed', 'Not a head-to-head page.');
            const table = historyTable(page);
            const history = table ? readHistory(table) : { matches: [] };
            keepFbref(pairKey, history.matches.length ? /** @type {any} */ (history) : { teams, matches: [] });
        });
        return '';
    } catch (err) {
        console.warn('[FBref Tools] FBref head-to-head:', err);
        const kind = err instanceof FBrefError ? err.kind : 'failed';
        if (kind === 'check') openTab(FBREF + path, { front: true });
        return { check: 'fbref check', paused: 'fbref refused', refused: 'fbref refused' }[kind] || 'fbref failed';
    }
}
