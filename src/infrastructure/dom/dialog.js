// A question in the middle of the page → Promise<boolean>. Escape, or a click beside it, means no.
// no: the label of that button; '' for a message, which has only one.
import { button, el } from './dom.js';
import { COLOR, FONT, LAYER, buttonColours } from './look.js';

export const DIALOG_CSS = `
    .fd-ask-overlay { position: fixed; inset: 0; z-index: ${LAYER.overPage}; background: rgba(0,0,0,.35); }
    .fd-ask-overlay .fd-ask { max-width: 380px; margin: 18vh auto 0; padding: 18px 20px; border-radius: 10px;
        background: #fff; color: ${COLOR.text}; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px/1.45 ${FONT}; }
    .fd-ask h3 { margin: 0 0 8px; font-size: 16px; }
    .fd-ask p { margin: 0 0 6px; }
    .fd-ask p.fd-ask-note { margin: 0 0 14px; color: ${COLOR.quiet}; font-size: 12px; }
    .fd-ask-buttons { display: flex; gap: 8px; justify-content: flex-end; }
    .fd-ask .fd-ask-buttons button { padding: 6px 14px; border: 1px solid ${COLOR.buttonLine}; border-radius: 6px;
        background: #fff; color: ${COLOR.text}; font: bold 13px ${FONT}; cursor: pointer; }
    .fd-ask .fd-ask-buttons .fd-ask-yes { ${buttonColours().solid} }
`;

/** @param {{ title: any[], body: any[], yes: string, no?: string }} o @returns {Promise<boolean>} */
export function ask({ title, body, yes, no = 'Not now' }) {
    return new Promise(resolve => {
        const done = answer => {
            document.removeEventListener('keydown', onKey, true);
            overlay.remove();
            resolve(answer);
        };
        const onKey = e => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                done(false);
            }
        };
        const go = button(yes, () => done(true), { class: 'fd-ask-yes' });
        const buttons = el('div', { class: 'fd-ask-buttons' }, no ? button(no, () => done(false), { class: 'fd-ask-no' }) : null, go);
        const box = el('div', { class: 'fd-ask', role: 'dialog', 'aria-modal': 'true' }, el('h3', {}, ...title), ...body, buttons);
        const overlay = el('div', { class: 'fd-ask-overlay', on: { click: e => e.target === overlay && done(false) } }, box);
        document.addEventListener('keydown', onKey, true);
        document.body.append(overlay);
        go.focus();
    });
}
