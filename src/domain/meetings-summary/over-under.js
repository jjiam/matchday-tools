// Over or under 2.5 goals, from the goals of the past meetings. Pure.
// A few meetings say little, so their average is pulled towards an ordinary match, as if there were 20 more of those. Measured on 3,348
// Premier League and Championship matches (2022–2026): 2.69 goals a match; without the pull a pick claimed 70% and was right in 53%.
const ORDINARY = 2.69;
const PULL = 20;
const CLEAR = 0.55; // from this chance on it is a pick

// The chance of more than `line` goals (1.5, 2.5, …) when `goals` are expected: Poisson.
export function chanceOver(line, goals) {
    let chance = Math.exp(-goals); // of exactly 0 goals
    let upTo = chance;
    for (let n = 1; n < line; n++) {
        chance *= goals / n;
        upTo += chance;
    }
    return 1 - upTo;
}

// meetings: domain/past-meetings; only those before `date` count, so a match never picks itself.
// → { games, average, expected, over: { 1.5, 2.5, 3.5 }, pick: 'over' | 'under' | null }, or null without meetings
export function overUnder(meetings, date) {
    const totals = meetings.filter(m => m.goals && m.dateStr < date).map(({ goals: [home, away] }) => home + away);
    const games = totals.length;
    if (!games) return null;
    const sum = totals.reduce((a, b) => a + b, 0);
    const expected = (sum + PULL * ORDINARY) / (games + PULL);
    const over = Object.fromEntries([1.5, 2.5, 3.5].map(line => [line, chanceOver(line, expected)]));
    const pick = over[2.5] >= CLEAR ? 'over' : 1 - over[2.5] >= CLEAR ? 'under' : null;
    return { games, average: sum / games, expected, over, pick };
}
