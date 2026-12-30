import { addStyles, panelGreens, paperPanel, titleLook } from '../../infrastructure/dom/index.js';

const BOX = '#fd-venue-record';
// The row under the cursor: FBref's own yellow; a dark shade of it on a dark page, so that the numbers can be read.
const HIGHLIGHT = { light: '#ff8', dark: '#45431c' };

// t: readTheme(). The same paper and line on top as the panels.
export function injectStyles(t) {
    addStyles(
        'fd-venue-record-css',
        `${paperPanel(BOX, t)}
        ${BOX} { margin: 0 0 10px; padding: 10px 12px; line-height: 1.45; }
        ${BOX} .fd-vr-title { margin: 0 0 6px; ${titleLook(panelGreens(t.dark))} }
        ${BOX} .fd-vr-title span { font-size: 13px; font-weight: normal; }
        ${BOX} .fd-vr-paper { overflow-x: auto; padding: 10px; background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; }
        ${BOX} .fd-vr-note { margin-top: 6px; font-size: 12px; }
        ${BOX} .fd-muted { color: ${t.muted}; }
        ${BOX} .fd-team-a { color: ${t.teamA}; }
        ${BOX} .fd-team-b { color: ${t.teamB}; }
        ${BOX} .fd-drawn { color: ${t.draw}; }
        ${BOX} .fd-vr { display: grid; grid-template-columns: repeat(7, max-content); text-align: center; }
        ${BOX} .fd-vr-row { display: contents; }
        ${BOX} .fd-vr > :not(.fd-vr-row), ${BOX} .fd-vr-row > * { padding: 5px 12px; }
        ${BOX} .fd-vr-row > * { border-top: 1px solid ${t.border}; }
        ${BOX} .fd-vr-row > span { padding-left: 6px; text-align: left; }
        ${BOX} .fd-vr-row:hover > * { background: ${t.dark ? HIGHLIGHT.dark : HIGHLIGHT.light}; }
        ${BOX} .fd-vr-head { grid-column: span 3; color: ${t.muted}; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
        ${BOX} .fd-vr .fd-vr-right { border-left: 1px solid ${t.border}; }`,
    );
}
