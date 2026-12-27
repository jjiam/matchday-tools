// What other modules may import from domain/past-meetings/ (re-exports only).
export { keptFbref, readFbref } from './fbref-meetings.js';
export {
    historyChanged,
    keepPageMeetings,
    matchHistory,
    savedMeetings,
    onHistoryChange,
    settleWorldfootballDetour,
} from './match-history.js';
export {
    candidateGames,
    findGame,
    currentWorldfootballDetour,
    noteVisit,
    saveDay,
    saveHistory,
    saveWorldfootballDetour,
} from './worldfootball-store.js';
export { meeting } from './meeting.js';
export { giveUp, needsNoPage, pageByHand, readMeetings, warmUp, onVisit, worldfootballState } from './worldfootball-tab.js';
export { WORLDFOOTBALL_DAY_PAGES, WORLDFOOTBALL_H2H_PAGES, pageProblem, readDayPage, readH2HPage } from './worldfootball.js';
export { RETURN_HASH, worldfootballLine } from './worldfootball-ui/line.js';
export { worldfootballStyles } from './worldfootball-ui/styles.js';
