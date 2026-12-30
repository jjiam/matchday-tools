import { addStyles, buttonCss, cardCss, labelCss, panelGreens } from '../../infrastructure/dom/index.js';
import { worldfootballStyles } from '../past-meetings/index.js';

// All rules are scoped to the panel (plus the date badge), so nothing else on the page changes.
export function injectStyles(t) {
    const D = '#fd-dashboard';
    const g = panelGreens(t.dark);
    addStyles(
        'fd-style',
        `${cardCss(D, t)}
        ${buttonCss(D, t)}
        ${D} p { margin: 0; }
        ${D} .fd-muted { color: ${t.muted}; }
        ${D} .fd-parsed { margin-bottom: 4px; font-size: 12px; color: ${t.muted}; }
        ${D} .fd-parsed strong { color: ${t.text}; }
        ${D} .fd-team-a { color: ${t.teamA}; font-weight: bold; }
        ${D} .fd-team-b { color: ${t.teamB}; font-weight: bold; }
${worldfootballStyles(D, t, g)}
        ${labelCss(`${D} .fd-src`, t)}

        /* The day, and what to do with it */
        ${D} .fd-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px; }
        ${D} .fd-controls label { margin: 0; }
        ${D} #fd-input { width: 48px; height: 24px; padding: 0 8px; font: inherit; font-weight: bold;
                         border: 1px solid ${t.muted}; border-radius: 4px; background: ${t.bg}; color: ${t.text}; }
        ${D} #fd-input:focus, ${D} button:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 1px; }
        ${D} .fd-help { font-size: 12px; color: ${t.muted}; }
        ${D} .fd-help[open] { flex-basis: 100%; }
        ${D} .fd-help summary { color: ${g.title}; cursor: pointer; }
        ${D} .fd-help strong { color: ${t.text}; }

        /* Records: a table without a frame, a row for each team */
        ${D} .fd-cards { display: grid; grid-template-columns: minmax(0, max-content) repeat(4, max-content); }
        ${D} .fd-cards-head, ${D} .fd-team-card { display: contents; }
        ${D} .fd-cards-head > span, ${D} .fd-team-card > span { padding: 4px 16px 4px 0; border-bottom: 1px solid ${t.border}; text-align: right; }
        ${D} .fd-cards-head > :first-child, ${D} .fd-team-card > :first-child { text-align: left; }
        ${D} .fd-cards-head { font-size: 12px; color: ${t.muted}; }
        ${D} .fd-team-card { cursor: pointer; }
        ${D} .fd-team-card:hover > span, ${D} .fd-team-card.fd-open > span { background: ${t.headBg}; }
        ${D} .fd-team-name { font-weight: bold; color: var(--team); }
        ${D} .fd-click-hint { font-size: 12px; color: ${g.title}; text-decoration: underline; }
        ${D} .fd-wtext { color: ${t.win}; }
        ${D} .fd-dtext { color: ${t.draw}; }
        ${D} .fd-ltext { color: ${t.loss}; }
        ${D} .fd-advice { margin-top: 8px; }

        /* The dates of a team */
        ${D} .fd-box { margin-top: 12px; }
        ${D} .fd-box-title { font-size: 12px; color: ${t.muted}; }
        ${D} .fd-cols { display: flex; flex-wrap: wrap; gap: 8px 24px; }
        ${D} .fd-col { min-width: 160px; }
        ${D} .fd-col-title { padding: 4px 0; border-bottom: 1px solid ${t.border}; font-size: 12px; font-weight: bold; color: var(--res); }
        ${D} .fd-col-item { padding: 4px 0; border-bottom: 1px solid ${t.border}; font-size: 12px; }
        ${D} .fd-power-mark::before { content: '←'; }
        ${D} .fd-power-mark { margin-left: 4px; color: ${t.loss}; font-size: 16px; font-weight: bold; line-height: 1; cursor: help; }
        ${D} .fd-col-score { color: var(--res); font-weight: bold; }
        ${D} .fd-col-w { --res: ${t.win}; }
        ${D} .fd-col-d { --res: ${t.draw}; }
        ${D} .fd-col-l { --res: ${t.loss}; }

        /* The meetings: date, home, score, away, venue */
        ${D} .fd-hist-scroll { max-height: 280px; margin-top: 12px; overflow: auto; }
        ${D} .fd-hist { display: grid; grid-template-columns: repeat(5, max-content); }
        ${D} .fd-hist > div { padding: 4px 16px 4px 0; border-bottom: 1px solid ${t.border}; }
        ${D} .fd-hist .fd-hhead { position: sticky; top: 0; z-index: 1; background: ${t.bg}; font-size: 12px; font-weight: normal; color: ${t.muted}; }
        ${D} .fd-hist .fd-score { text-align: right; font-weight: bold; }
        ${D} .fd-hist .fd-hhead.fd-score { font-weight: normal; }
        ${D} .fd-hist .fd-date { font-variant-numeric: tabular-nums; }
        ${D} .fd-hist .fd-venue { color: ${t.muted}; }
        ${D} .fd-won { font-weight: bold; }

        .fd-badge { display: inline-block; margin-left: 4px; padding: 0 4px; font-size: 12px; font-weight: normal;
                    line-height: 16px; vertical-align: 1px; white-space: nowrap; border-radius: 4px;
                    background: ${t.headBg}; color: ${t.text}; border: 1px solid ${t.border}; }
    `,
    );
}
