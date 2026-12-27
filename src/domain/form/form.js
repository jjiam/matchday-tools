// Recent form (R17). The day's matches page saves both teams' links when a Head-to-Head link is opened;
// the head-to-head page then reads the two team pages from FBref and keeps each team's results
// until that team plays again.
import { HOUR } from '../../shared/index.js';
import { FBrefError, TEAM_MARK, askFBref, fetchFBref, keyFromHref, readTeamGames } from '../../adapters/fbref/index.js';
import { keptTeam, keepTeam, linksFor } from './form-store.js';

export const FORM_GAMES = 5; // results shown per team

const AFTER_KICKOFF = 3 * HOUR; // a result is expected 3 hours after kick-off
const RECHECK = 6 * HOUR; // next result late, or no next game listed: look again after 6 hours

// Fresh until the team's next game has been played (+3 h); if that game is already past
// (result not posted yet) or none is listed, for 6 hours after reading.
export function isFresh(rec, now = Date.now()) {
    if (!rec || !rec.at) return false;
    const done = rec.next ? rec.next + AFTER_KICKOFF : 0;
    if (done > rec.at) return now < done; // the next game was still to come when the page was read
    return now - rec.at < RECHECK;
}

async function readTeamPage(path) {
    const results = readTeamGames(await fetchFBref(path, TEAM_MARK));
    if (!results) throw new FBrefError('failed', 'No Scores & Fixtures table on the team page.');
    return results;
}

// A team's results: kept ones while fresh, else read from its FBref page.
// → { rec: { at, path, games, next }, kept: boolean, stale?: FBrefError }
//   With an error but older results kept, those are returned with `stale` set.
/** @param {import('./form-store.js').TeamLink} team */
export async function formOf(team) {
    const kept = keptTeam(team.id);
    const ready = () => {
        const rec = keptTeam(team.id);
        return isFresh(rec) ? { rec, kept: true } : null;
    };
    const have = ready();
    if (have) return have;
    try {
        return await askFBref(ready, async () => {
            const results = await readTeamPage(team.path);
            const rec = { at: Date.now(), path: team.path, ...results };
            keepTeam(team.id, rec);
            return { rec, kept: false };
        });
    } catch (err) {
        if (kept && kept.games) return { rec: kept, kept: true, stale: err };
        throw err;
    }
}

// Both teams' links for this head-to-head page, saved when it was opened from the day's matches; or null.
export const linksOfPage = () => linksFor(keyFromHref(location.pathname));
