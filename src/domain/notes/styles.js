// Styles of a match's note and its ✎.
import { COLOR, buttonLook } from '../../infrastructure/dom/index.js';

export const NOTES_CSS = `
    .fd-note { font-size: 13px; line-height: 18px; color: ${COLOR.text}; text-align: left; overflow-wrap: anywhere; }
    .fd-note small { display: block; margin-top: 1px; color: ${COLOR.quiet}; font-size: 11px; }
    .fd-note .fd-note-add, .fd-note .fd-note-change { padding: 0; border: 0; background: none; color: ${COLOR.panelGreen}; font: inherit; cursor: pointer; }
    .fd-note .fd-note-add { text-decoration: underline; }
    .fd-note .fd-note-change { margin-right: 6px; font-weight: bold; }
    .fd-note textarea { display: block; width: 100%; box-sizing: border-box; padding: 5px 8px; border: 1px solid ${COLOR.panelGreen}; border-radius: 4px;
        background: #fff; color: ${COLOR.text}; font: inherit; resize: none; }
    .fd-note .fd-note-foot { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; margin-top: 6px; }
    .fd-note .fd-note-count { margin: 0 auto 0 0; }
    .fd-note .fd-note-act { padding: 2px 12px; font: inherit; line-height: 20px; cursor: pointer; ${buttonLook().soft} }
    .fd-note .fd-note-act.fd-solid { ${buttonLook().solid} }

    .fd-note-popup { width: 340px; max-width: 86vw; }
    .fd-note-popup h3 { margin: 0 28px 8px 0; font-size: 14px; }

    .fd-note-btn { padding: 0 4px; border: 0; background: none; color: ${COLOR.line}; font-size: 15px; font-weight: bold; line-height: 1; vertical-align: middle; cursor: pointer; }
    .fd-note-btn::before { content: '✎'; }
    .fd-note-btn.fd-noted { color: ${COLOR.panelGreen}; }
    .fd-note-btn:hover { color: ${COLOR.panelGreenHover}; }
`;
