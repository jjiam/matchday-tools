// The ☆ on a head-to-head page: saves the game in the watchlist, just as the ☆ on the day's matches does.
import { onChange } from '../infrastructure/storage/index.js';
import { keyFromHref, readUpcoming } from '../adapters/fbref/index.js';
import { Odds } from '../domain/odds/index.js';
import { fillStar, loadWatchlist, saveWatchlist, starButton, toggleMatch } from '../domain/watchlist/index.js';
import { look } from './match-look.js';

// The game as the watchlist saves it. Its id is that of the day's matches: "<date>|<competition>|<home>|<away>".
function infoOf(game, table) {
    const { matchId, date, home, away, women } = game;
    const row = readUpcoming(table).find(u => u.date === date);
    const url = location.origin + location.pathname;
    const record = { date, comp: matchId.split('|')[1] || '', home, away, time: row ? row.localTime : '', score: '', notes: '', url };
    const league = Odds.leagueForComp(game.compId);
    return {
        ...game,
        id: matchId,
        record: women ? { ...record, women: true } : record,
        h2hKey: keyFromHref(location.pathname),
        leagueKey: league ? league.key : null,
    };
}

// → { element: the star, add(): saves the game if it isn't saved yet }, or null when the page wasn't opened from the day's matches: the game's id is not known then, and it could be
//   saved twice.
export function matchupStar(game, table) {
    if (!game || !game.matchId) return null;
    const isSaved = () => loadWatchlist().some(m => m.id === game.matchId);
    const show = () => fillStar(star, isSaved());
    const toggle = () => {
        saveWatchlist(toggleMatch(loadWatchlist(), infoOf(game, table), look).list);
        show();
    };
    const star = starButton(toggle);
    show();
    onChange('watchlist', remote => remote && show());
    return {
        element: star,
        add: () => {
            if (!isSaved()) toggle();
        },
    };
}
