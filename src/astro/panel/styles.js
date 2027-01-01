// Astro panel styles: same paper look and greens as the Day Numbers panel, scoped to #fd-astro.
import { HOUSE_ORDER } from '../significators.js';
import { addStyles, buttonLook, panelGreens, paperPanel } from '../../infrastructure/dom/index.js';

// Pointing at a house's number marks that house in every chart of the board: n-th row, n-th row.
const ROWS = HOUSE_ORDER.map((_, i) => i + 1);
const sameHouse = (panel, look) =>
    ROWS.map(n => {
        const row = `tbody tr:nth-child(${n})`;
        return `${panel} .fa-board:has(${row} td:first-child:hover) ${row} td { ${look} }`;
    }).join(' ');

export function injectAstroStyles(t) {
    const A = '#fd-astro';
    const g = panelGreens(t.dark);
    const button = buttonLook(g);
    addStyles(
        'fa-style',
        `${paperPanel(A, t)}
        ${A} { position: relative; }
        ${A} .fa-close { position: absolute; top: 8px; right: 10px; border: 0; background: none; color: ${t.muted}; font-size: 15px; cursor: pointer; }
        ${A} .fa-swap { margin-left: 16px; padding: 0; border: 0; background: none; color: ${g.title}; font: inherit; font-size: 14px;
               font-weight: normal; text-decoration: underline; cursor: pointer; }
        ${A} .fa-grid { display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 6px 16px; margin: 0 0 14px; }
        ${A} .fa-grid dt { color: ${t.muted}; font-weight: normal; margin: 0; }
        ${A} .fa-grid dd { margin: 0; }
        ${A} .fa-grid a { color: ${g.title}; }
        ${A} .fa-note, ${A} .fa-muted { color: ${t.muted}; font-size: 12px; }
        ${A} .fa-level { display: inline-block; padding: 0 6px; border-radius: 3px; font-size: 11px; font-weight: bold; }
        ${A} .fa-high { background: ${g.soft}; color: ${g.softText}; }
        ${A} .fa-medium, ${A} .fa-low { background: ${t.drawBg}; color: ${g.warn}; }
        ${A} .fa-none { background: ${t.lossBg}; color: ${t.loss}; }
        ${A} .fa-warn, ${A} .fa-err { color: ${t.loss}; font-size: 12px; }
        ${A} .fa-ok { color: ${g.title}; }
        ${A} .fa-kick-off { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0 0 14px; padding: 8px 10px; border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-kick-off label { margin: 0; cursor: pointer; }
        ${A} .fa-fix { border-top: 1px solid ${t.border}; padding-top: 12px; }
        ${A} .fa-fix-title { font-size: 12px; color: ${t.muted}; margin-bottom: 6px; }
        ${A} .fa-fix-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; }
        ${A} .fa-fix-row label { display: flex; flex-direction: column; gap: 2px; font-size: 11px; color: ${t.muted}; margin: 0; }
        ${A} .fa-fix-row input { width: 140px; padding: 6px 8px; font: inherit; font-size: 13px; color: ${t.text}; background: ${t.bg};
               border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-btn { padding: 6px 12px; font: inherit; line-height: 18px; cursor: pointer; ${button.soft} }
        ${A} .fa-btn.fa-solid { ${button.solid} }
        ${A} .fa-btn.fa-solid:hover { background: ${g.fillHover}; }
        ${A} .fa-msg { display: block; margin-top: 6px; font-size: 12px; min-height: 1em; }
        ${A} .fa-next { margin-left: auto; padding: 8px 22px; line-height: 1.5; }
        ${A} .fa-page[hidden] { display: none; }
        ${A} .fa-top { display: flex; flex-wrap: wrap; gap: 0 16px; align-items: center; margin: 4px 0 8px; }
        ${A} .fa-graph-btn { padding: 4px 14px; font-size: 12px; }
        ${A} .fa-switch { display: inline-flex; }
        ${A} .fa-switch button { padding: 4px 14px; font: inherit; font-size: 12px; line-height: 18px; cursor: pointer; ${button.soft} border-radius: 0; }
        ${A} .fa-switch button:first-child { border-radius: 4px 0 0 4px; }
        ${A} .fa-switch button:last-child { border-radius: 0 4px 4px 0; }
        ${A} .fa-switch button[aria-pressed="true"] { ${button.solid} border-radius: 0; }
        ${A} .fa-switch button[aria-pressed="true"]:first-child { border-radius: 4px 0 0 4px; }
        ${A} .fa-switch button[aria-pressed="true"]:last-child { border-radius: 0 4px 4px 0; }
        ${A} .fa-status { margin: 10px 0; }
        ${A} .fa-actions { margin-top: 14px; display: flex; gap: 8px; align-items: center; }
        ${A} .fa-board { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; margin: 6px 0 12px; align-items: start; }
        ${A} .fa-box { min-width: 0; overflow-x: auto; }
        ${A} .fa-box-title { margin: 0 0 2px; padding: 0; font-size: 13px; font-weight: bold; color: ${g.title}; border: 0; background: none; }
        ${A} .fa-same { display: inline-block; margin-left: 8px; padding: 0 8px; font-size: 11px; line-height: 17px; white-space: nowrap; cursor: help;
               border-radius: 9px; background: ${g.fill}; color: #fff; }
        ${A} .fa-box-sub { font-size: 11px; color: ${t.muted}; margin: 0 0 8px; }
        ${A} .fa-box-title { margin-bottom: 6px; }
        ${A} .fa-box-foot { font-size: 11px; color: ${t.muted}; margin: 6px 0 0; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: space-between; }
        ${A} .fa-btn.fa-copy { padding: 3px 8px; font-size: 11px; line-height: 16px; }
        ${A} .fa-box .fa-table { width: 100%; }
        ${A} .fa-nowrap { white-space: nowrap; }
        ${A} .fa-advanced .fa-table th, ${A} .fa-advanced .fa-table td { padding: 4px 5px; }
        ${A} .fa-advanced .fa-num { white-space: nowrap; }
        ${A} .fa-who:not([title='']) { cursor: help; }
        ${A} .fa-advanced .fa-nowrap { white-space: normal; min-width: 72px; }
        ${A} .fa-advanced { grid-template-columns: repeat(auto-fit, minmax(min(100%, 395px), 1fr)); }
        ${A} .fa-rank { display: block; line-height: 12px; color: ${t.muted}; font-size: 10px; }
        ${A} .fa-strengths { display: flex; flex-wrap: wrap; gap: 0 20px; align-items: flex-start; }
        ${A} .fa-details { margin: 4px 0 0; }
        ${A} .fa-details summary { cursor: pointer; color: ${g.title}; font-weight: bold; font-size: 12px; }
        ${A} .fa-details .fa-table { margin-bottom: 10px; }
        ${A} .fa-table { border-collapse: collapse; margin: 4px 0 0; font-size: 13px; background: ${t.bg}; }
        ${A} .fa-table th, ${A} .fa-table td { border: 1px solid ${t.border}; padding: 4px 10px; text-align: left; }
        ${A} .fa-table th { background: ${t.headBg}; font-weight: bold; }
        ${sameHouse(A, `background: ${g.soft};`)}
        ${A} .fa-table .fa-num { text-align: right; font-variant-numeric: tabular-nums; }
    `,
    );
}
