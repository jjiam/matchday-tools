// Tropical or sidereal: the switch on both boards, and drawing a board again in the other zodiac.
import { el, button } from '../../infrastructure/dom/index.js';
import { sidereal, ayanamsa } from '../sidereal.js';

// Each view: its name, and the chart in that zodiac. Tropical is what the ephemeris gives.
export const ZODIACS = {
    tropical: { name: 'Tropical', tip: 'The signs start at the spring equinox', chartIn: chart => chart },
    sidereal: { name: 'Sidereal', tip: 'The signs are measured from the stars (Lahiri), as in the Sripati Paddhati', chartIn: sidereal },
};

const degrees = x => `${Math.floor(x)}°${String(Math.floor((x % 1) * 60)).padStart(2, '0')}′`;
export const zodiacText = (zodiac, jd) =>
    zodiac === 'sidereal' ? `sidereal zodiac (Lahiri, ${degrees(ayanamsa(jd))})` : 'tropical zodiac';

// view: { zodiac }, shared by both boards and both games of the panel.
export function zodiacSwitch(view, redraw) {
    const choose = zodiac => {
        if (zodiac === view.zodiac) return;
        view.zodiac = zodiac;
        redraw();
    };
    return el(
        'div',
        { class: 'fa-zodiac', role: 'group', 'aria-label': 'Zodiac' },
        Object.entries(ZODIACS).map(([zodiac, { name, tip }]) =>
            button(name, () => choose(zodiac), { title: tip, 'aria-pressed': String(zodiac === view.zodiac), 'data-zodiac': zodiac }),
        ),
    );
}

// Draws a board again; what was unfolded stays so, and the switch keeps the keyboard.
export function drawAgain(page, draw) {
    const open = [...page.querySelectorAll('details')].map(part => part.open);
    draw();
    page.querySelectorAll('details').forEach((part, i) => (part.open = Boolean(open[i])));
    page.querySelector('.fa-zodiac [aria-pressed="true"]')?.focus({ preventScroll: true });
}
