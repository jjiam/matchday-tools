// Daily fixtures page (/en/matches/YYYY-MM-DD): ☆ stars, the 📋 watchlist, odds and xG columns, ⚡ marks.
// This file puts the parts together and says what is redrawn when something changes.
import { DIALOG_CSS, addStyles, el, popup } from '../infrastructure/dom/index.js';
import { onChange } from '../infrastructure/storage/index.js';
import {
    WATCHLIST_CSS,
    createWatchlistPanel,
    loadWatchlist,
    saveWatchlist,
    toggleMatch,
    updateMatches,
} from '../domain/watchlist/index.js';
import { ODDS_CSS, createOddsColumns, isPastDate, oddsStrip, renderHeadingRefresh, toggleSelectedOdd } from '../domain/odds/index.js';
import { DAILY_PAGES, SPARE_COLUMNS, getPageDate } from '../adapters/fbref/index.js';
import { HIDDEN_NAMES_CSS, createHiddenRows, shownNames } from '../domain/hidden-names/index.js';
import { createNoteBox } from '../domain/notes/index.js';
import { captureFormLinks } from '../domain/form/index.js';
import { XG_COLUMNS_CSS, createXgColumns } from '../domain/xg/index.js';
import { isViewer, createMatchBrowser, MATCH_BROWSER_CSS } from '../match-browser/index.js';
import { settingsView } from './settings-view.js';
import { usePageFont } from './page-font.js';
import { createStars, onLateTables } from './daily-stars.js';
import { createOddsBuying } from './daily-odds.js';
import { HISTORY_CSS, createHistory } from './daily-history.js';
import { look } from './match-look.js';
import { DAY_FILTER_CSS, createDayFilter } from './day-filter.js';

const LOG = '[FBref Watchlist]';

// Today and later: without the columns that say little before a match (round, week, score, attendance, referee). A day that is over
// keeps FBref's own table.
const AHEAD_CSS = `${SPARE_COLUMNS.map(column => `body.fd-day-ahead table ${column}`).join(', ')} { display: none !important; }`;

export { DAILY_PAGES };

export function runDaily({ version }) {
    const pageDate = getPageDate();
    if (!pageDate) return;
    usePageFont();
    addStyles(
        'fd-daily-css',
        WATCHLIST_CSS +
            DIALOG_CSS +
            ODDS_CSS +
            HISTORY_CSS +
            AHEAD_CSS +
            XG_COLUMNS_CSS +
            HIDDEN_NAMES_CSS +
            MATCH_BROWSER_CSS +
            DAY_FILTER_CSS,
    );
    document.body.classList.toggle('fd-day-ahead', !isPastDate(pageDate));

    // ── The parts ──
    const stars = createStars({ pageDate, onToggle: toggle, onNote: openNote });
    const { infoOf } = stars;
    // Head-to-Head links save both teams' links for the recent-form box.
    captureFormLinks({ idOf: tr => (infoOf(tr) || {}).id || null });
    // ⇆ Match browser: Head-to-Head links open in a second tab (after captureFormLinks, so the team links are saved first).
    // (not in the match browser's own second tab: it only answers the matches page)
    const matchBrowser = isViewer() ? null : createMatchBrowser();

    const buying = createOddsBuying({ pageDate, onBusy: showBuying, onChange: applyOdds });
    const oddsColumns = createOddsColumns({ infoOf, onPick: (info, label) => pick(info.id, label) });
    // HxG · AxG · xGdiff from xGaura (⚙️ xG), always after the odds columns.
    const xgColumns = createXgColumns({ infoOf, pageDate, onShown: () => filter?.apply() });
    // Only games with this xGdiff and odds: today and later.
    const filter = isPastDate(pageDate) ? null : createDayFilter({ infoOf, diffOf: xgColumns.diffOf, xgComing: xgColumns.coming });
    // ⚙️ Hide team names: codes in the tables, and the eye beside each match.
    const hiddenRows = createHiddenRows({ infoOf, onToggle: showNames });
    // Older meetings from worldfootball: the warm-up, and the History column.
    const history = createHistory({ infoOf, pageDate, onRead: () => updateSaved(stars.infos()) });
    const panel = createWatchlistPanel({
        update: fn => save(fn(loadWatchlist())),
        onPick: pick,
        onNames: showNames,
        kickOffOf: id => stars.infos().find(info => info.id === id)?.utc || null,
        onNote: showNotes,
        matchBrowser,
        strip: () => oddsStrip({ pageDate, status: buying.status(), fetchMissing: buying.fetchMissing, refreshAll: buying.refreshAll }),
        settings: () =>
            settingsView({
                version,
                rerender: () => panel.render(),
                applyOdds,
                applyXg: () => xgColumns.apply(),
                applyNames: showNames,
                back: () => panel.showList(),
                onImported: () => {
                    applyOdds();
                    showList();
                },
            }),
    });

    // ── Drawing ──
    // Stars, row highlights, the count and (if open) the panel.
    function showList(list = loadWatchlist()) {
        stars.show(new Set(list.map(m => m.id)));
        stars.showNotes();
        panel.setCount(list.length);
        panel.renderIfOpen(list);
    }
    function showColumns() {
        history.render(); // first: the odds and xG columns move to the end
        oddsColumns.render();
        xgColumns.render();
        hiddenRows.render();
    }
    function showNotes() {
        stars.showNotes();
        panel.renderIfOpen();
    }
    function showNames() {
        showColumns();
        stars.showNotes();
        panel.renderIfOpen();
    }
    function showHeadings() {
        renderHeadingRefresh({
            pageDate,
            busy: buying.status().busy,
            past: isPastDate(pageDate),
            refresh: buying.refreshLeague,
            buy: buying.buyLeague,
        });
    }
    function showBuying() {
        showHeadings();
        panel.renderIfOpen();
    }

    // ── Changing ──
    function save(list) {
        saveWatchlist(list);
        showList(list);
    }
    // Saved matches among these rows take what the page and storage know now.
    function updateSaved(infos) {
        const saved = loadWatchlist();
        const updated = updateMatches(saved, infos, look);
        if (updated) saveWatchlist(updated);
        showList(updated || saved);
    }
    // Odds, or their settings, changed: columns, heading buttons, saved matches, panel.
    function applyOdds() {
        showColumns();
        showHeadings();
        updateSaved(stars.infos());
    }
    function toggle(info) {
        const { list, added } = toggleMatch(loadWatchlist(), info, look);
        save(list);
        if (added) buying.offerToEnable(info).catch(err => console.warn(`${LOG} Enable a league:`, err));
    }
    function openNote(info) {
        const { home, away } = shownNames({ id: info.id, ...info.record });
        const note = createNoteBox({ id: info.id, kickOff: info.utc, onSaved: showNotes });
        popup(el('div', { class: 'fd-note-popup' }, el('h3', {}, `${home} vs ${away}`), note.element), 'Your note');
    }
    function pick(id, label) {
        toggleSelectedOdd(id, label);
        showColumns();
        panel.renderIfOpen();
    }
    function addStars() {
        const fresh = stars.addMissing();
        if (!fresh.length) return;
        console.log(`${LOG} Added stars to ${fresh.length} rows (page date ${pageDate}).`);
        applyOdds();
    }

    // ── Start ──
    if (matchBrowser) {
        matchBrowser.start();
        matchBrowser.onState(() => panel.renderIfOpen());
    }
    showList();
    addStars();
    // xG: the xGaura lists for this page's games (one request per xGaura day, kept for a while).
    xgColumns.load(stars.infos()).catch(err => console.warn(`${LOG} xGaura:`, err));
    buying.fetchOnOpen();
    onLateTables(addStars);

    // ── Other tabs ──
    onChange('watchlist', remote => remote && showList());
    onChange('matchNotes', remote => remote && showNotes());
    onChange('selectedOdds', remote => {
        if (!remote) return;
        showColumns();
        panel.renderIfOpen();
    });
    onChange('hiddenNames', remote => remote && showNames());
    onChange('revealedNames', remote => remote && showNames());
    // A power date found, on a head-to-head page or in meetings just read: ⚡ on matches already in the watchlist.
    onChange('powerDates', () => updateSaved(stars.infos()));
    onChange('worldfootballLists', () => updateSaved(stars.infos()));
    onChange('fbrefMeetings', () => updateSaved(stars.infos()));
}
