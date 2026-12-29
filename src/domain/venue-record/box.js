// The Venue Record box, always there right above FBref's match table, whichever of its tabs is open.
import { el, readTheme } from '../../infrastructure/dom/index.js';
import { groundOn, onHistoryTab, onSelection, ON_TABLE, selectedMatches } from '../../adapters/fbref/index.js';
import { matchHistory, meeting } from '../past-meetings/index.js';
import { recordHTML } from './draw.js';
import { atVenue, lastMeetings, recordOf, withoutVenue } from './record.js';
import { injectStyles } from './styles.js';

const HINT =
    'Who won the matches at the venue of this match (all of them), and the last ones at all venues. ' +
    'Selected venue: the rows left by “Show Only Selected Rows”, e.g. when the ground had another name.';

// Never wider than the table it stands on, also when that changes: another tab, only some rows shown.
function keepWidth(box) {
    const observer = new ResizeObserver(([{ target }]) => {
        const { width } = target.getBoundingClientRect();
        if (width) box.style.maxWidth = `${width}px`;
    });
    return table => {
        observer.disconnect();
        observer.observe(table);
    };
}

// table: the history table with all matches; date: the day of the match this page is about, or null.
// FBref's meetings only; no box when the teams have none.
export function showVenueRecord(table, date) {
    const { fbref, teams, home } = matchHistory(table);
    if (!fbref.length) return;
    injectStyles(readTheme(table));

    const ground = date ? groundOn(table, date) : null; // { host, venue }
    const known = {
        same: ground && recordOf(atVenue(fbref, ground.venue, ground.host), teams),
        all: recordOf(lastMeetings(fbref), teams),
        missing: ground ? withoutVenue(fbref, ground.host).length : 0,
        host: ground && ground.host,
    };
    // Selected venue: the rows picked in the table, while FBref shows only those. For a ground that FBref lists under another name.
    const numbers = el('div', { class: 'fd-vr-paper' });
    function draw() {
        const picked = (selectedMatches(table) || []).map(meeting).filter(Boolean);
        numbers.innerHTML = recordHTML({ ...known, selected: picked.length ? recordOf(picked, teams) : null }, teams, home);
    }
    draw();
    onSelection(table, draw);

    const venue = ground && el('span', { class: 'fd-muted' }, ` · ${ground.venue}`);
    const title = el('div', { class: 'fd-vr-title', title: HINT }, 'Venue Record', venue);
    const box = el('div', { id: 'fd-venue-record', class: ON_TABLE }, title, numbers);

    const follow = keepWidth(box);
    onHistoryTab(table, shown => {
        shown.before(box);
        follow(shown);
    });
}
