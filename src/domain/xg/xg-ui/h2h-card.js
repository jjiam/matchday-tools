// Head-to-head page: xGaura's view of the game, beside Recent form — xG, xGdiff, 1 · X · 2, over 2.5, both teams
// to score and the model pick, as xGaura lists them — and, at the top, the game's odds as already fetched for the
// day's matches page (1xBet, Marathonbet where 1xBet has none; nothing is bought here). Read from xGaura's day list (the one the day's matches page
// reads for its xG columns), so usually nothing new is asked. Hidden while ⚙️ xG is Off.
import { COLOR, NOTE, WRONG, el, localClock, localStamp, titleLook } from '../../../infrastructure/dom/index.js';
import { loadDay, xgFor, xgDiff, fmtDiff } from '../xg.js';
import { xgSettings } from '../xg-store.js';
import { XG_ORIGIN, xgDateOf } from '../xgaura.js';
import { Odds, OUTCOMES, ago, keptKickOff, selectedOdds, toggleSelectedOdd } from '../../odds/index.js';
import { onChange } from '../../../infrastructure/storage/index.js';
import { kickOffTimes, homeClass } from '../../../shared/index.js';

export const XG_CARD_CSS = `
#fd-xg{flex:1 1 360px;min-width:300px;padding:2px 0 2px 14px;border-left:1px solid ${COLOR.rowLine}}
#fd-xg .fd-xg-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:4px}
#fd-xg .fd-xg-h{${titleLook()}}
/* The star takes no room (its width and the gap are taken back) and stands to the left of the odds: they stay where they are without it. */
#fd-xg .fd-save-btn{position:relative;left:-34px;align-self:flex-end;box-sizing:border-box;width:30px;margin:0 -40px 0 auto;padding:0 0 3px;font-size:24px}
#fd-xg .fd-xg-odds{display:flex;align-items:flex-end;gap:6px}
#fd-xg .fd-xg-odds .fd-xg-c b{background:#fff;border:1px solid ${COLOR.line};min-width:34px}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b{cursor:pointer}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b:hover{border-color:${COLOR.panelGreen}}
#fd-xg .fd-xg-odds .fd-xg-c.fd-picked b{background:${COLOR.panelGreen};border-color:${COLOR.panelGreen};color:#fff;font-weight:bold}
#fd-xg .fd-xg-odds > small{font-size:11px;color:${COLOR.quiet};padding-bottom:5px}
#fd-xg .fd-xg-nodds{max-width:220px;${NOTE}}
#fd-xg .fd-xg-lg{color:${COLOR.quiet};font-size:12px;margin-bottom:6px}
#fd-xg .fd-xg-grid{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#fd-xg .fd-xg-teams{display:grid;grid-template-columns:auto auto;column-gap:8px;row-gap:2px;font-size:13px}
#fd-xg .fd-xg-teams .fd-xg-n{font-weight:600}
#fd-xg .fd-xg-teams .fd-xg-v{text-align:right;font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-sc{font-weight:bold}
#fd-xg .fd-xg-cells{display:flex;gap:4px;align-items:flex-end}
#fd-xg .fd-xg-c{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-xg .fd-xg-c small{font-size:11px;color:${COLOR.quiet}}
#fd-xg .fd-xg-c b{display:inline-block;min-width:30px;padding:4px 2px;text-align:center;border-radius:5px;background:#e6e3fb;color:${COLOR.text};font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-goals .fd-xg-c b{background:#d6e2ec}
#fd-xg .fd-xg-c.fd-top b{outline:2px solid ${COLOR.power}}
#fd-xg .fd-xg-diff{font-size:12px;color:${COLOR.quiet}}
#fd-xg .fd-xg-diff b[data-sign="home"]{color:${COLOR.panelGreen}}#fd-xg .fd-xg-diff b[data-sign="away"]{color:${COLOR.awayBetter}}
#fd-xg .fd-xg-pick{border-left:3px solid ${COLOR.power};border-radius:5px;background:${COLOR.pickTint};padding:4px 8px;font-size:12px;line-height:1.35}
#fd-xg .fd-xg-pick small{display:block;color:${COLOR.quiet};text-transform:uppercase;letter-spacing:.04em;font-size:11px}
#fd-xg .fd-xg-pick .fd-ev-up{color:${COLOR.panelGreen}}#fd-xg .fd-xg-pick .fd-ev-dn{color:${COLOR.red}}
#fd-xg .fd-xg-picks{display:flex;flex-direction:column;gap:4px}
#fd-xg .fd-xg-foot{margin-top:6px;font-size:12px}
#fd-xg .fd-xg-note{${NOTE}}
#fd-xg .fd-xg-wrong{${WRONG}}
#fd-xg a{color:${COLOR.panelGreen}}
`;

const pct = n => (n === null || n === undefined ? '–' : `${n}`);

// The kick-off to go by, and beside it what other sites say when they differ: "14:00 (FBref: 13:45)".
function kickOffPart(match, xgaura) {
    const odds = keptKickOff(match);
    const [first, ...rest] = kickOffTimes([
        { source: 'odds site', utc: odds && odds.utc },
        { source: 'FBref', utc: match.utc },
        { source: 'xGaura', utc: xgaura },
    ]);
    if (!first) return '';
    const others = rest.map(t => `${t.sources.join(', ')}: ${localClock(t.utc)}`).join(', ');
    const age = first.sources.includes('odds site') ? `, fetched ${ago(odds.at)} ago (↻ on the day’s matches page gets the latest)` : '';
    return el(
        'span',
        { title: `Kick-off according to ${first.sources.join(', ')}${age}` },
        localClock(first.utc) + (others ? ` (${others})` : ''),
    );
}

function cells(labels, values, cls, top = -1) {
    return el(
        'span',
        { class: `fd-xg-cells ${cls}` },
        labels.map((l, i) =>
            el('span', { class: `fd-xg-c${i === top ? ' fd-top' : ''}` }, el('small', {}, l), el('b', {}, pct(values[i]))),
        ),
    );
}

// The game's odds as kept from the day's matches page (same prices as its odds columns), found by kick-off and
// team names in every kept league. Nothing is bought; no key is needed to show what is kept.
function oddsRow(match) {
    if (!Odds.settings().enabled) return '';
    let o = null;
    try {
        o = Odds.findKept(match);
    } catch (err) {
        console.warn('[FBref Tools] Kept odds:', err);
    }
    if (!o) return el('span', { class: 'fd-xg-nodds' }, 'No odds kept for this game: fetch them on the day’s matches page.');
    const vals = OUTCOMES.map(c => {
        const v = c.get(o);
        return v ? v.toFixed(2) : null;
    });
    const matchId = match.matchId || null;
    const picked = matchId ? selectedOdds()[matchId] : null;
    const at = o.at ? ` · fetched ${localStamp(o.at)}` : '';
    return el(
        'span',
        { class: 'fd-xg-odds', title: `${o.source} · ${o.league}${at}` },
        el(
            'span',
            { class: 'fd-xg-cells' },
            OUTCOMES.map((c, i) => {
                const can = !!matchId && vals[i] !== null;
                return el(
                    'span',
                    {
                        class: `fd-xg-c${can ? ' fd-pickable' : ''}${can && picked === c.label ? ' fd-picked' : ''}`,
                        on: {
                            click: () => {
                                if (!can) return;
                                toggleSelectedOdd(matchId, c.label); // the same pick as on the day's matches and in the watchlist
                                refreshOdds(match);
                            },
                        },
                    },
                    el('small', {}, c.label),
                    el('b', {}, pct(vals[i])),
                );
            }),
        ),
        el('small', {}, o.source || 'avg'),
        matchId ? '' : el('small', { title: NO_PICK }, ' (not selectable)'),
    );
}

const NO_PICK = 'Open this page from the day’s matches (its Head-to-Head link) to select an odd; then it counts as a pick everywhere.';

// Draws the odds again (after a pick here or in another tab).
function refreshOdds(match) {
    const old = document.querySelector('#fd-xg .fd-xg-top > .fd-xg-odds, #fd-xg .fd-xg-top > .fd-xg-nodds');
    if (old && match) old.replaceWith(oddsRow(match) || '');
}

// star: the ☆ of this game, or null; it stands beside the odds.
const top = (title, match, star) =>
    el('div', { class: 'fd-xg-top' }, el('div', { class: 'fd-xg-h' }, title), star, match ? oddsRow(match) : '');

// Both teams with their xG, and the score once there is one.
function teamsPart(match, { home, away, names, score }) {
    const line = (name, listed, xg, i) => [
        el('span', { class: `fd-xg-n ${homeClass(i === 0)}`, title: `xGaura: ${listed}` }, name),
        el('span', { class: 'fd-xg-v' }, xg.toFixed(2), score ? el('span', { class: 'fd-xg-sc' }, `  ${score[i]}`) : ''),
    ];
    return el('span', { class: 'fd-xg-teams' }, line(match.home, names.home, home, 0), line(match.away, names.away, away, 1));
}

// xGaura's own pick for the game, if it has one.
function pickPart(pk) {
    if (!pk || !pk.label) return '';
    const ev = pk.ev ? el('span', { class: /^[-−]/.test(pk.ev) ? 'fd-ev-dn' : 'fd-ev-up' }, ` EV ${pk.ev}`) : '';
    return el(
        'span',
        { class: 'fd-xg-pick' },
        el('small', {}, pk.verdict || 'Model pick'),
        el('b', {}, pk.label),
        el('br'),
        pk.prob !== null ? `${pk.prob}%` : '',
        pk.odds !== null ? ` @${pk.odds.toFixed(2)}` : '',
        ev,
    );
}

function card(box, match, x, { star, pick, below }) {
    const { game: g, p } = x;
    const d = xgDiff(x);
    const fav = p.length === 3 ? p.indexOf(Math.max(...p)) : -1;
    const when = g.status || kickOffPart(match, g.t);
    if (pick) pick.grade(g.status === 'FT' && !g.note ? x.score : null); // not after extra time or penalties
    box.replaceChildren(
        top(`xG ${match.home} vs ${match.away}`, match, star),
        el(
            'div',
            { class: 'fd-xg-lg' },
            [g.country, g.league].filter(Boolean).join(' · ') + (when ? ' · ' : ''),
            when,
            x.swapped ? ' · listed the other way round on xGaura' : '',
        ),
        el(
            'div',
            { class: 'fd-xg-grid' },
            teamsPart(match, x),
            cells(['1', 'X', '2'], p, 'fd-xg-1x2', fav),
            cells(['O2.5', 'BTTS'], [g.o25, g.btts], 'fd-xg-goals'),
            el('span', { class: 'fd-xg-picks' }, pickPart(g.pick), pick ? pick.element : ''),
        ),
        el(
            'div',
            { class: 'fd-xg-diff' },
            'xGdiff ',
            el('b', { 'data-sign': d > 0 ? 'home' : d < 0 ? 'away' : 'level' }, fmtDiff(d)),
            d ? ` · advantage ${d > 0 ? match.home : match.away}` : ' · level',
            g.note ? ` · ${g.note}` : '',
        ),
        el('div', { class: 'fd-xg-foot' }, el('a', { href: XG_ORIGIN + g.path, target: '_blank', rel: 'noopener' }, 'Open on xGaura ↗')),
        below || '',
    );
}

// match: { utc, home, away, homeNames, awayNames } — the game this head-to-head page is about.
// more: { star: the ☆ of this game, or null; below: what stands under the card, or null;
//   pick: { element, grade(score) }, another pick to stand under xGaura's and to grade with the final score, or null }.
export async function showXgCard(wrap, match, more) {
    if (xgSettings().show === 'off') return;
    const box = el('div', { id: 'fd-xg' });
    wrap.append(box);
    // an odd picked in another tab or the watchlist
    onChange('selectedOdds', remote => {
        if (remote) refreshOdds(match);
    });
    const note = (text, look = 'fd-xg-note') =>
        box.replaceChildren(
            top(match ? ['xG ', el('span', { class: homeClass(true) }, match.home), ` vs ${match.away}`] : 'xG (xGaura)', match, more.star),
            el('p', { class: look }, text),
            more.pick ? el('div', { class: 'fd-xg-grid' }, more.pick.element) : '',
            more.below || '',
        );
    if (!match) {
        note('No upcoming game found for this pair. Open the page from the day’s matches to see xGaura’s numbers.');
        return;
    }
    note('Loading…');
    // Without a kick-off on FBref: the odds site's, else by names within the day.
    const utc = match.utc || (keptKickOff(match) || {}).utc || null;
    const date = utc ? xgDateOf(utc) : match.date;
    const info = { utc, homeNames: match.homeNames, awayNames: match.awayNames };
    try {
        // The card is there as soon as the game is in what is known, and drawn again when newer numbers come.
        let shown = '';
        const show = games => {
            const x = xgFor(info, date, games);
            if (x && JSON.stringify(x) !== shown) card(box, match, x, more);
            if (x) shown = JSON.stringify(x);
            return x;
        };
        const onPart = games => {
            if (!show(games) && !shown) note('Loading… Not among xGaura’s first games, looking through the rest of its list.');
        };
        const { games, short } = await loadDay(date, [info], date, onPart);
        if (show(games) || (short && shown)) return;
        if (short) note('Not found: part of xGaura’s list could not be read. Reload the page to try again.');
        else note('This game is not on xGaura’s list.');
    } catch (err) {
        note(`⚠ Could not read xGaura’s list: ${err.message}`, 'fd-xg-note fd-xg-wrong');
    }
}
