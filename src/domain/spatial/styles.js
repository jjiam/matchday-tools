import { addStyles, paperPanel } from '../../infrastructure/dom/index.js';

const BOX = '#fd-spatial';

// t: readTheme(). The same paper and line on top as the panels.
export function injectStyles(t) {
    addStyles(
        'fd-spatial-css',
        `${paperPanel(BOX, t)}
        ${BOX} { margin: 0 0 10px; padding: 10px 12px; line-height: 1.45; }
        ${BOX} .fd-sp-title { margin: 0 0 6px; font-size: 14px; font-weight: bold; }
        ${BOX} .fd-sp-paper { overflow-x: auto; padding: 10px; background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; }
        ${BOX} .fd-muted { color: ${t.muted}; }
        ${BOX} .fd-team-a { color: ${t.teamA}; }
        ${BOX} .fd-team-b { color: ${t.teamB}; }
        ${BOX} .fd-drawn { color: ${t.draw}; }
        ${BOX} .fd-sp { display: grid; grid-template-columns: repeat(7, max-content); text-align: center; }
        ${BOX} .fd-sp > * { padding: 5px 12px; }
        ${BOX} .fd-sp > .fd-sp-row { padding-left: 0; text-align: left; }
        ${BOX} .fd-sp-row, ${BOX} .fd-sp-row ~ strong { border-top: 1px solid ${t.border}; }
        ${BOX} .fd-sp-head { grid-column: span 3; color: ${t.muted}; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
        ${BOX} .fd-sp > .fd-sp-right { border-left: 1px solid ${t.border}; }`,
    );
}
