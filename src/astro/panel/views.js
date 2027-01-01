// The switches of the boards, Tropical | Sidereal and (Sripati) Simple | Advanced, and drawing a board again in the other view.
import { el, button } from '../../infrastructure/dom/index.js';
import { sidereal, ayanamsa } from '../sidereal.js';
import { detailShown, saveDetail } from '../view-store.js';

// Each view: its name, and the chart in that zodiac. Tropical is what the ephemeris gives.
export const ZODIACS = {
    tropical: { name: 'Tropical', tip: 'The signs start at the spring equinox', chartIn: chart => chart },
    sidereal: { name: 'Sidereal', tip: 'The signs are measured from the stars (Lahiri), as in the Sripati Paddhati', chartIn: sidereal },
};

const degrees = x => `${Math.floor(x)}°${String(Math.floor((x % 1) * 60)).padStart(2, '0')}′`;
export const zodiacText = (zodiac, jd) =>
    zodiac === 'sidereal' ? `sidereal zodiac (Lahiri, ${degrees(ayanamsa(jd))})` : 'tropical zodiac';

const DETAILS = {
    simple: { name: 'Simple', tip: 'House, designate, planets and ruler' },
    advanced: { name: 'Advanced', tip: 'Also Graha, Bhava and Strength: how strong the ruler and the house are' },
};

// options: { key: { name, tip } }; pick(key): another one was chosen.
const viewSwitch = (label, options, chosen, pick) =>
    el(
        'div',
        { class: 'fa-switch', role: 'group', 'aria-label': label },
        Object.entries(options).map(([key, { name, tip }]) =>
            button(name, () => key !== chosen && pick(key), { title: tip, 'aria-pressed': String(key === chosen) }),
        ),
    );

// view: { zodiac }, shared by both boards and both games of the panel.
export const zodiacSwitch = (view, redraw) =>
    viewSwitch('Zodiac', ZODIACS, view.zodiac, zodiac => {
        view.zodiac = zodiac;
        redraw();
    });
export const detailSwitch = redraw =>
    viewSwitch('Columns', DETAILS, detailShown(), detail => {
        saveDetail(detail);
        redraw();
    });

const titleOf = part => part.querySelector('summary').textContent;
// Draws a board again; what was unfolded stays so, and the switch that was used keeps the keyboard.
export function drawAgain(page, draw) {
    const open = [...page.querySelectorAll('details[open]')].map(titleOf);
    const used = document.activeElement?.closest('.fa-switch')?.getAttribute('aria-label');
    draw();
    page.querySelectorAll('details').forEach(part => (part.open = open.includes(titleOf(part))));
    if (used) page.querySelector(`.fa-switch[aria-label="${used}"] [aria-pressed="true"]`)?.focus({ preventScroll: true });
}
