// What the sites say about a game's kick-off and its xG, from what is saved already: nothing is requested or bought for it.
import { kickOffTimes } from '../shared/index.js';
import { keptXgGame } from '../domain/xg/index.js';
import { ago, keptKickOff } from '../domain/odds/index.js';

const xGaurasGame = game => keptXgGame({ ...game, utc: game.utc || keptKickOff(game)?.utc });

// game: a fixture of the head-to-head page → [{ utc, sources }], the time to use first (shared/kick-offs.js)
export function kickOffsOf(game) {
    const odds = keptKickOff(game);
    return kickOffTimes([
        // Its age is told: a match moved since then still has the old time.
        { source: odds ? `odds site (fetched ${ago(odds.at)} ago)` : '', utc: odds && odds.utc },
        { source: 'FBref', utc: game.utc },
        { source: 'xGaura', utc: xGaurasGame(game)?.game.t },
    ]);
}

// → { home, away }: its xG on xGaura, or null
export function xgOf(game) {
    const found = xGaurasGame(game);
    return found && { home: found.home, away: found.away };
}
