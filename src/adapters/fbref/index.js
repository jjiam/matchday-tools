// What other modules may import from adapters/fbref/ (re-exports only).
export {
    DAILY_PAGES,
    FBREF,
    MATCHUP_PAGES,
    dateOfDayPath,
    dayPath,
    keyFromHref,
    matchupLinkAt,
    matchupLinks,
    matchupPath,
} from './addresses.js';
export { FONT_PLACES } from './fonts.js';
export {
    SPARE_COLUMNS,
    compIdOf,
    compNameOf,
    competitionOf,
    extraCells,
    firstCompetition,
    gameOfMatchupLink,
    gamesToPlay,
    getPageDate,
    headingOf,
    nameCells,
    pageCompetitions,
    readRow,
    scheduleTables,
    starCell,
} from './daily-page.js';
export {
    SWITCHER_LINK,
    blockOf,
    fbrefSwitcher,
    gamesAround,
    historyDates,
    groundOn,
    historyTable,
    makeSwitcher,
    nextGame,
    MATCHUP_MARK,
    ON_TABLE,
    onHistoryTab,
    onSelection,
    panelSpot,
    readHistory,
    readUpcoming,
    selectedMatches,
    switcherSpot,
    tellingTexts,
} from './matchup-page.js';
export { TEAM_PICTURES, readScorebox } from './scorebox.js';
export { fullNameOfPath, squadIdOf } from './team-links.js';
export { FBrefError, askFBref, fetchFBref, pausedUntil } from './requests.js';
export { TEAM_MARK, readTeamGames } from './team-page.js';
export { isWomenMatchup, isWomenTable } from './women.js';
