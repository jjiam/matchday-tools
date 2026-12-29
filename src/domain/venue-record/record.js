// Venue Record: who won the meetings of two teams at the venue of their match, and the last ones at all venues, as counts and
// weighted. Pure: meetings in, numbers out.

// FBref writes one ground in several ways: "St Mary's Stadium" and "St. Mary's Stadium", "The City Ground" and "City Ground",
// "Estádio do Dragão" and "Dragão".
// The words of a name, without accents, dots, apostrophes and capitals.
const wordsOf = venue =>
    venue
        .normalize('NFD')
        .replace(/[\u0300-\u036f.'’`]/g, '')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
// Words that are often left out.
const SPARE = new Set('the of de do da del stadium stadion stadio stade estadio estadi'.split(' '));
const nameOf = venue => wordsOf(venue).join(' ');
const coreOf = venue =>
    wordsOf(venue)
        .filter(word => !SPARE.has(word))
        .join(' ');

// The meetings at a venue, by FBref's names for it. host: the home team there. Without the spare words only its own matches count:
// Bayern's Allianz Arena and Juventus' Allianz Stadium are two grounds. A ground that got another name is another one.
export function atVenue(meetings, venue, host) {
    const [name, core] = [nameOf(venue), coreOf(venue)];
    const isThere = m => nameOf(m.venue) === name || (m.home === host && core !== '' && coreOf(m.venue) === core);
    return meetings.filter(m => m.venue && isThere(m));
}

// The meetings a team hosted, for which FBref gives no venue.
export const withoutVenue = (meetings, host) => meetings.filter(m => m.home === host && !m.venue);

// The last few meetings, at all venues.
const LAST = 5;
export const lastMeetings = meetings => [...meetings].sort((a, b) => b.time - a.time).slice(0, LAST);

// How much each of n meetings counts, newest first: falling evenly from 7 to 3. For five that is 7, 6, 5, 4, 3 of 25, the weights
// of the Form score (domain/form): 0.28, 0.24, 0.20, 0.16, 0.12.
const NEWEST = 7;
const OLDEST = 3;
const weightOf = (i, n) => (n === 1 ? NEWEST : NEWEST - ((NEWEST - OLDEST) * i) / (n - 1));

// → { count, wins: [first team, second team], draws, weighted: { wins, draws } in %, newer meetings counting more; null without any }
export function recordOf(meetings, teams) {
    const newestFirst = [...meetings].sort((a, b) => b.time - a.time);
    const weights = newestFirst.map((_, i) => weightOf(i, newestFirst.length));
    const sum = numbers => numbers.reduce((a, b) => a + b, 0);
    const wonBy = winner => meetings.filter(m => m.winner === winner).length;
    const share = winner => Math.round((100 * sum(weights.filter((_, i) => newestFirst[i].winner === winner))) / sum(weights));
    return {
        count: meetings.length,
        wins: teams.map(wonBy),
        draws: wonBy('Draw'),
        weighted: meetings.length ? { wins: teams.map(share), draws: share('Draw') } : null,
    };
}
