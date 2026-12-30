// The Day Numbers panel's markup, from an analysis to HTML text. Pure: what is shown depends on what comes in only.
// Every name, date and score goes through esc().
import { esc } from '../../infrastructure/dom/index.js';
import { homeClass } from '../../shared/index.js';
import { adviceText, errorText, recordsText, sourceText, sumText } from './texts.js';

// The panel before anything is analysed. history: matchHistory().
export function shellHTML(history) {
    const [teamA, teamB] = history.teams;
    const house = homeClass(history.home === teamA);
    return `
        <h3 class="fd-title">Day Numbers</h3>
        <p class="fd-parsed">
            Parsed <strong id="fd-count">${history.meetings.length} matches</strong><span id="fd-count-src">${sourceText(history)}</span>.
            Comparing <span class="fd-team-a ${house}">${esc(teamA)}</span> vs <span class="fd-team-b">${esc(teamB)}</span>.
            <span id="fd-power" title="Enter a day and analyze: power date = current month + day">Power dates found <strong>–</strong>.</span>
        </p>
        <div class="fd-wf" id="fd-wf"></div>
        <div class="fd-controls">
            <label for="fd-input">Day</label>
            <input type="text" id="fd-input" inputmode="numeric" maxlength="2">
            <button id="fd-analyze-exact-btn" class="fd-btn fd-primary">Exact day</button>
            <button id="fd-analyze-btn" class="fd-btn">Day family</button>
            <details class="fd-help">
                <summary>What is this?</summary>
                <p>
                    <strong>Exact day</strong> = only that day of the month, in any month (5 → only the 5th).<br>
                    <strong>Day family</strong> = all days with the same fully reduced digit sum
                    (5 → 5, 14, 23 | 1 → 1, 10, 19, 28 | 2 → 2, 11, 20, 29). 28 → 2+8 = 10 → 1.<br>
                    <strong>Click a team</strong> for the dates of its wins, draws and losses.
                </p>
            </details>
        </div>
        <div id="fd-results-area"></div>
    `;
}

export const errorHTML = error => `<p class="fd-error fd-msg fd-failed">${errorText(error)}</p>`;

export const powerHTML = ({ label, hits }) => `Power dates found <strong>${hits.length}</strong> <span class="fd-muted">(${label})</span>.`;

// Which days a day family is: "2+9 = 11 → 2 · Matches DD: 2, 11, 20, 29". An exact day speaks for itself.
const modeHTML = ({ mode, day }) =>
    mode === 'exact' ? '' : `<p class="fd-mode fd-muted">${sumText(day)} · Matches DD: ${day.family.join(', ')}</p>`;

// A row of the records: a team, and how many it won, drew and lost. looks: { color, house: the home team's class, or '' }
const teamCard = (key, name, rec, { color, house }) => `
                <div class="fd-team-card" data-teamkey="${key}" title="Click for the dates" style="--team:${color}">
                    <span><span class="fd-team-name ${house}">${esc(name)}</span></span>
                    <span class="fd-wtext">${rec.wins.length}</span>
                    <span class="fd-dtext">${rec.draws.length}</span>
                    <span class="fd-ltext">${rec.losses.length}</span>
                    <span class="fd-click-hint">dates</span>
                </div>`;

function historyRow(m) {
    const cls = team => (m.winner === team ? 'fd-won' : '');
    const fromWf = m.source === 'wf';
    const tip = fromWf ? `From worldfootball.net${m.comp ? ' · ' + m.comp : ''}` : m.venue || '';
    const venue = m.venue ? esc(m.venue) : fromWf ? '<span class="fd-src">WF</span>' : '—';
    return `
                <div class="fd-date">${esc(m.dateStr)}</div>
                <div class="fd-home ${cls(m.home)}">${esc(m.home)}</div>
                <div class="fd-score">${esc(m.score)}</div>
                <div class="fd-away ${cls(m.away)}">${esc(m.away)}</div>
                <div class="fd-venue" title="${esc(tip)}">${venue}</div>`;
}

const historyTable = result => `
            <div class="fd-hist-scroll">
                <div class="fd-hist">
                    <div class="fd-hhead">Date</div>
                    <div class="fd-hhead">Home</div>
                    <div class="fd-hhead fd-score">Score</div>
                    <div class="fd-hhead">Away</div>
                    <div class="fd-hhead">Venue</div>
                    ${result.meetings.map(historyRow).join('')}
                </div>
            </div>`;

// The results of one analysis (analysis.js, analyze). colors: of the two teams.
export function resultsHTML(result, { teams, colors, home = null }) {
    if (!result.meetings.length) return `${modeHTML(result)}<p class="fd-error fd-msg">${recordsText(result)}: no matches.</p>`;
    const advice = adviceText(result, teams[0]);
    const count = result.meetings.length;
    return `
            ${modeHTML(result)}
            <div class="fd-cards">
                <div class="fd-cards-head">
                    <span><strong>${recordsText(result)}</strong> (${count} ${count === 1 ? 'match' : 'matches'})</span>
                    <span>Won</span><span>Drawn</span><span>Lost</span><span></span>
                </div>
                ${teamCard('A', teams[0], result.records[0], { color: colors[0], house: homeClass(home === teams[0]) })}
                ${teamCard('B', teams[1], result.records[1], { color: colors[1], house: '' })}
            </div>
            ${advice ? `<p class="fd-advice">${esc(advice)}</p>` : ''}
            <div id="fd-team-details"></div>
            ${historyTable(result)}
        `;
}

// Beside a power date in a list. The arrow is drawn by its style, so it adds no text.
const POWER_MARK = '<span class="fd-power-mark" role="img" aria-label="Power date" title="Power date: this month and this day"></span>';

const column = (title, cls, list) => `
            <div class="fd-col fd-col-${cls}">
                <div class="fd-col-title">${title} (${list.length})</div>
                ${
                    list.length
                        ? list
                              .map(
                                  e => `
                    <div class="fd-col-item">
                        <strong>${esc(e.date)}</strong>${e.power ? POWER_MARK : ''}<br>
                        <span class="fd-muted">vs ${esc(e.opp)}</span>
                        <span class="fd-col-score">${esc(e.score)}</span>
                    </div>`,
                              )
                              .join('')
                        : '<div class="fd-muted">None</div>'
                }
            </div>`;

// The dates behind one team's card. key: 'A' or 'B'; powerDates: marked with an arrow; home: the home team, if known.
export function detailsHTML(key, name, rec, { powerDates = [], home = null } = {}) {
    const marked = list => list.map(e => ({ ...e, power: powerDates.includes(e.date) }));
    return `
            <div class="fd-box">
                <div class="fd-box-title">
                    Dates of <span class="fd-team-${key === 'A' ? 'a' : 'b'} ${homeClass(name === home)}">${esc(name)}</span>
                </div>
                <div class="fd-cols">
                    ${column('Won', 'w', marked(rec.wins))}
                    ${column('Drawn', 'd', marked(rec.draws))}
                    ${column('Lost', 'l', marked(rec.losses))}
                </div>
            </div>`;
}
