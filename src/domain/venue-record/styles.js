import { addStyles, cardCss } from '../../infrastructure/dom/index.js';

const BOX = '#fd-venue-record';
// The row under the cursor: FBref's own yellow; a dark shade of it on a dark page, so that the numbers can be read.
const HIGHLIGHT = { light: '#ff8', dark: '#45431c' };

// t: readTheme().
export function injectStyles(t) {
    addStyles(
        'fd-venue-record-css',
        `${cardCss(BOX, t)}
        ${BOX} .fd-vr-numbers { overflow-x: auto; }
        ${BOX} .fd-vr-note { margin-top: 8px; }
        ${BOX} .fd-muted { color: ${t.muted}; }
        ${BOX} .fd-team-a { color: ${t.teamA}; }
        ${BOX} .fd-team-b { color: ${t.teamB}; }
        ${BOX} .fd-drawn { color: ${t.draw}; }
        ${BOX} .fd-vr { display: grid; grid-template-columns: repeat(7, max-content); text-align: center; }
        ${BOX} .fd-vr-row { display: contents; }
        ${BOX} .fd-vr > :not(.fd-vr-row), ${BOX} .fd-vr-row > * { padding: 4px 12px; }
        ${BOX} .fd-vr-row > * { border-top: 1px solid ${t.border}; }
        ${BOX} .fd-vr-row > span { padding-left: 0; text-align: left; }
        ${BOX} .fd-vr-row:hover > * { background: ${t.dark ? HIGHLIGHT.dark : HIGHLIGHT.light}; }
        ${BOX} .fd-vr-head { grid-column: span 3; color: ${t.muted}; font-size: 12px; }
        ${BOX} .fd-vr .fd-vr-right { border-left: 1px solid ${t.border}; }`,
    );
}
