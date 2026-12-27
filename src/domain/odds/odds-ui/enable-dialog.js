// Popup when a game is starred in an exception league: "Enable <league>?" → Promise<boolean>.
import { ask, el } from '../../../infrastructure/dom/index.js';
import { womenBadge } from '../../../shared/index.js';

/** @param {{ league: { name: string, women?: boolean }, keptAgo: string | null, cost: string, canFetch: boolean, womenOff: boolean }} o
 *  @returns {Promise<boolean>} */
export function askEnableLeague({ league, keptAgo, cost, canFetch, womenOff }) {
    const what = keptAgo
        ? `Its odds are already kept (fetched ${keptAgo} ago) and will fill the table. No credits.`
        : canFetch
          ? cost === '1 req'
              ? 'Its odds will be fetched: 1 OddsPapi request.'
              : `Its odds will be fetched: ${cost === '1 cr' ? '1 credit' : cost} (free if it has no games).`
          : 'No odds are kept for it yet. Add its provider key in ⚙️ to fetch them.';
    return ask({
        title: [`Enable ${league.name}?`, league.women ? womenBadge() : null],
        body: [
            el('p', {}, `${league.name} is one of your exceptions, so its odds aren't fetched or shown.`),
            el('p', {}, what),
            womenOff ? el('p', {}, "This also turns on Include women's competitions.") : null,
            el('p', { class: 'fd-ask-note' }, 'The game stays in your watchlist either way.'),
        ],
        yes: 'Enable',
    });
}
