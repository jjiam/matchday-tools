// Venue Record: who won the meetings of two teams at the venue of their match, and the last ones at all venues, as counts and
// weighted. Pure: meetings in, numbers out.

const plain = venue => venue.trim().toLowerCase();

// The meetings at a venue, by the name FBref gives it: a ground that was renamed is another one.
export const atVenue = (meetings, venue) => meetings.filter(m => m.venue && plain(m.venue) === plain(venue));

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
