// What is known about a match now, for the watchlist: its power date and its kept odds.
import { matchupPath } from '../adapters/fbref/index.js';
import { Power, powerOf } from '../domain/day-numbers/index.js';
import { oddsForInfo } from '../domain/odds/index.js';
import { savedMeetings } from '../domain/past-meetings/index.js';

function datesOf(pairKey) {
    const history = savedMeetings()(pairKey);
    return history && history.ok ? history.meetings.map(m => m.dateStr) : [];
}

// The power date found on the head-to-head page, or the match's own in the meetings saved: that one when it is
// about another day, or has more.
function powerFor(info) {
    const found = Power.get(info.h2hKey);
    const { label, dates } = powerOf(info.record.date, datesOf(info.h2hKey));
    if (dates.length && !(found && found.powerDate === label && found.count >= dates.length))
        return { date: label, count: dates.length, url: matchupPath(info.record.url, info.h2hKey) };
    return found && { date: found.powerDate, count: found.count, url: found.url };
}

export const look = info => ({ power: powerFor(info), odds: oddsForInfo(info) });
