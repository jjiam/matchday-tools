// A question in the middle of the page → Promise<boolean>. Escape, or a click beside it, means no.
// no: the label of that button; '' for a message, which has only one.
import { button, el } from './dom.js';
import { COLOR, FONT, LAYER, NOTE, addStyles, buttonLook } from './look.js';

export const DIALOG_CSS = `
    .fd-ask-overlay { position: fixed; inset: 0; z-index: ${LAYER.overPage}; background: rgba(0,0,0,.35); }
    .fd-ask-overlay .fd-ask { max-width: 380px; margin: 18vh auto 0; padding: 18px 20px; border-radius: 10px;
        background: #fff; color: ${COLOR.text}; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px/1.45 ${FONT}; }
    .fd-ask h3 { margin: 0 0 8px; font-size: 16px; }
    .fd-ask p { margin: 0 0 6px; }
    .fd-ask p.fd-ask-note { margin: 0 0 14px; ${NOTE} }
    .fd-ask-buttons { display: flex; gap: 8px; justify-content: flex-end; }
    .fd-ask .fd-ask-buttons button { padding: 6px 14px; font-family: ${FONT}; cursor: pointer; ${buttonLook().soft} }
    .fd-ask .fd-ask-buttons .fd-ask-yes { ${buttonLook().solid} }
`;

// Puts a box over the page → a function that takes it away. Escape and a click beside it call onLeave.
function overPage(box, onLeave) {
    const onKey = e => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onLeave();
    };
    const overlay = el('div', { class: 'fd-ask-overlay', on: { click: e => e.target === overlay && onLeave() } }, box);
    document.addEventListener('keydown', onKey, true);
    document.body.append(overlay);
    return () => {
        document.removeEventListener('keydown', onKey, true);
        overlay.remove();
    };
}

/** @param {{ title: any[], body: any[], yes: string, no?: string }} o @returns {Promise<boolean>} */
export function ask({ title, body, yes, no = 'Not now' }) {
    return new Promise(resolve => {
        const done = answer => {
            remove();
            resolve(answer);
        };
        const go = button(yes, () => done(true), { class: 'fd-ask-yes' });
        const buttons = el('div', { class: 'fd-ask-buttons' }, no ? button(no, () => done(false), { class: 'fd-ask-no' }) : null, go);
        const box = el('div', { class: 'fd-ask', role: 'dialog', 'aria-modal': 'true' }, el('h3', {}, ...title), ...body, buttons);
        const remove = overPage(box, () => done(false));
        go.focus();
    });
}

const POPUP_CSS = `
    .fd-popup { position: relative; box-sizing: border-box; width: fit-content; max-width: 96vw; max-height: 92vh; margin: 4vh auto 0; padding: 16px 20px;
        overflow: auto; border-radius: 10px; background: #fff; box-shadow: 0 10px 40px rgba(0,0,0,.35); }
    .fd-popup button { padding: 3px 12px; font-family: inherit; cursor: pointer; ${buttonLook().soft} }
    .fd-popup button.fd-popup-main { ${buttonLook().solid} }
    .fd-popup button.fd-popup-close { position: absolute; top: 8px; right: 12px; padding: 4px; border: 0; background: none; color: ${COLOR.quiet}; font-size: 16px; }
`;

// Something to look at, over the page, until it is closed: ✕, Escape, or a click beside it. name: for screen readers.
export function popup(body, name) {
    addStyles('fd-popup-css', DIALOG_CSS + POPUP_CSS);
    const close = button('✕', () => remove(), { class: 'fd-popup-close', title: 'Close' });
    const remove = overPage(el('div', { class: 'fd-popup', role: 'dialog', 'aria-modal': 'true', 'aria-label': name }, close, body), () =>
        remove(),
    );
    close.focus();
}
