// The font of FBref's pages, chosen in ⚙️: FBref's own, Inter, or Droid Sans. The script's boxes follow it.
import { addStyles, el } from '../infrastructure/dom/index.js';
import { onChange, read, write } from '../infrastructure/storage/index.js';
import { FONT_PLACES } from '../adapters/fbref/index.js';

// ask: what Google's font service is asked for. Where that is refused, the same font installed on the computer is used.
const FONTS = {
    default: { label: 'Default' },
    inter: { label: 'Inter', name: 'Inter', ask: 'css2?family=Inter:wght@400..700&display=swap' },
    droid: { label: 'Droid Sans', name: 'Droid Sans', ask: 'css?family=Droid+Sans:400,700&display=swap' },
};
const chosen = () => read('pageFont').font;

// Nothing is loaded and nothing changed for FBref's own font. --fd-font: for the parts of the script with a font of their own.
function styleOf({ name, ask }) {
    if (!name) return '';
    return `@import url("https://fonts.googleapis.com/${ask}");
    :root { --fd-font: "${name}"; }
    ${FONT_PLACES} { font-family: "${name}", sans-serif !important; }`;
}
const apply = () => addStyles('fd-page-font', styleOf(FONTS[chosen()]));

// From now on the page has the chosen font, also when another one is chosen in another tab.
export function usePageFont() {
    apply();
    onChange('pageFont', apply);
}

export function fontSection() {
    const change = e => {
        write('pageFont', { font: e.target.value });
        apply();
    };
    const options = Object.entries(FONTS).map(([key, { label }]) => el('option', { value: key, selected: key === chosen() }, label));
    return [
        el('h4', {}, 'Page'),
        el(
            'div',
            { class: 'fd-row' },
            el('span', { class: 'fd-label' }, 'Font:'),
            el('select', { class: 'fd-font', title: 'The font of FBref’s pages and of the script’s boxes', on: { change } }, options),
        ),
        el('p', { class: 'fd-hint' }, 'Default leaves FBref’s font. The others are loaded from Google Fonts.'),
    ];
}
