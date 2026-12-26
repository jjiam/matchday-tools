// The Spatial Domination box, always there right above FBref's match table, whichever of its tabs is open.
import { el, readTheme } from '../../infrastructure/dom/index.js';
import { onHistoryTab, onSelection, ON_TABLE, selectedMatches } from '../../adapters/fbref/index.js';
import { matchHistory, meeting } from '../past-meetings/index.js';
import { SPATIAL_HINT, spatialHTML } from './draw.js';
import { lastMeetings, spatial } from './spatial.js';
import { injectStyles } from './styles.js';

// table: the history table with all matches. FBref's meetings only; no box when the teams have none.
export function showSpatial(table) {
    const { fbref, teams } = matchHistory(table);
    if (!fbref.length) return;
    injectStyles(readTheme(table));
    const numbers = el('div', { class: 'fd-sp-paper' });
    const title = el('div', { class: 'fd-sp-title', title: SPATIAL_HINT }, 'Spatial Domination');
    const box = el('div', { id: 'fd-spatial', class: ON_TABLE }, title, numbers);

    // The last games always; the rows picked in the table while FBref shows only those.
    const any = spatial(lastMeetings(fbref), teams);
    function draw() {
        const picked = (selectedMatches(table) || []).map(meeting).filter(Boolean);
        numbers.innerHTML = spatialHTML({ exact: picked.length ? spatial(picked, teams) : null, any }, teams);
    }
    draw();
    onSelection(table, draw);
    onHistoryTab(table, shown => shown.before(box));
}
