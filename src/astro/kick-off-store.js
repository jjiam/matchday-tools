// The kick-off an Astro chart was last made for, for each game: a time you chose is used again, and a time that is another one since
// your last visit is told.
import { read, write } from '../infrastructure/storage/index.js';
import { MINUTE } from '../shared/index.js';

const keyOf = ({ date, home, away, homeSquad, awaySquad }) => [date, homeSquad || home, awaySquad || away].join('|');

// → { utc, chosen: by hand } or undefined
export const lastKickOff = game => read('astroKickOffs')[keyOf(game)];
export const keepKickOff = (game, utc, chosen) => write('astroKickOffs', { ...read('astroKickOffs'), [keyOf(game)]: { utc, chosen } });

// times: what the sites say now, the most trusted first (shared/kick-offs.js); last: lastKickOff() → { time: the one to use, was: the last
// one when it is another time }. Your own choice goes first, as long as a site still says it.
export function kickOffNow(times, last) {
    const same = time => Math.abs(time.utc - last.utc) < MINUTE;
    const own = last && last.chosen && times.find(same);
    const time = own || times[0];
    return { time, was: last && time && !same(time) ? last : null };
}
