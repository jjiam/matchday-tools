// The parts every box of the script is made of: the card, its title, buttons, messages, labels. The rules: docs/design.md.
// Sizes are written out in the features' styles; `npm run lint` refuses one that isn't on the scales (tools/mdg.js).
import { COLOR, buttonColours, panelGreens } from './look.js';

// On a page whose colours aren't read.
const PLAIN = { dark: false, bg: '#fff', text: COLOR.text, muted: COLOR.quiet, border: COLOR.line, loss: COLOR.red };

// A card: one frame, its title on top. id: its selector; t: readTheme(). What is different in a feature comes after this.
export const cardCss = (id, t = PLAIN) => `
        ${id}, ${id} * { box-sizing: border-box; }
        ${id} { width: 1180px; max-width: 100%; margin: 0 0 16px; padding: 12px 16px; border: 1px solid ${t.border};
               border-top: 3px solid ${t.dark ? panelGreens(true).title : COLOR.green}; border-radius: 4px;
               background: ${t.bg}; color: ${t.text}; font-size: 13px; line-height: 20px; text-align: left; }
        ${titleCss(`${id} .fd-title`, t)}
        ${messageCss(id, t)}`;

// A title: 14 px, and beside it in small what it is about.
export function titleCss(title, t = PLAIN) {
    return `${title} { margin: 0 0 8px; padding: 0; border: 0; background: none; font-size: 14px; font-weight: bold; line-height: 20px;
               color: ${t.dark ? panelGreens(true).title : COLOR.green}; }
        ${title} small { margin-left: 8px; font-size: 12px; font-weight: normal; color: ${t.muted}; }`;
}

// Buttons: .fd-btn is outlined, for a second action; with .fd-primary it is solid, for the main one (one in a card).
export function buttonCss(id, t = PLAIN) {
    const g = panelGreens(t.dark);
    return `${id} .fd-btn { height: 24px; padding: 0 12px; border: 1px solid ${g.fill}; border-radius: 4px; background: none; color: ${g.title};
                       font: inherit; font-weight: 600; line-height: 20px; white-space: nowrap; cursor: pointer; }
        ${id} .fd-btn:hover { background: ${g.soft}; }
        ${id} .fd-btn.fd-primary { ${buttonColours(g).solid} }
        ${id} .fd-btn.fd-primary:hover { background: ${g.fillHover}; border-color: ${g.fillHover}; }`;
}

// Messages: an icon and small text, on the left under what they are about. .fd-msg: for your information; with .fd-warning:
// something to look at; with .fd-failed: it went wrong. The icon is drawn by the style, so it adds no text.
function messageCss(id, t) {
    return `${id} .fd-msg { margin: 0; padding: 0 0 0 16px; font-size: 12px; font-weight: normal; line-height: 20px; color: ${t.muted}; }
        ${id} .fd-msg::before { content: 'ⓘ'; display: inline-block; width: 16px; margin-left: -16px; }
        ${id} .fd-msg.fd-warning::before, ${id} .fd-msg.fd-failed::before { content: '⚠'; }
        ${id} .fd-msg.fd-warning { color: ${panelGreens(t.dark).warn}; }
        ${id} .fd-msg.fd-failed { color: ${t.loss}; }`;
}

// A label: what kind of thing this is, in one or two words. Tinted and without a frame, so that it doesn't look like a button.
export function labelCss(label, t = PLAIN) {
    const g = panelGreens(t.dark);
    return `${label} { display: inline-block; padding: 0 4px; border-radius: 4px; background: ${g.soft}; color: ${g.softText};
               font-size: 12px; font-weight: 600; line-height: 16px; white-space: nowrap; }`;
}
