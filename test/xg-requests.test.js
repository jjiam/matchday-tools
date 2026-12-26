// How often xGaura is asked for a day's list, and for the rest of a list it cuts short (domain/xg/xg.js).
// No browser: the clock, storage and xGaura's pages are stand-ins; reading real pages is tested in xg.test.js.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { gmMemory, pass, keepGlobals } from './helpers/tabs.js';
import { loadDay } from '../src/domain/xg/xg.js';

// The pause between requests is remembered from test to test, so each test starts later than the one before.
let clock = Date.parse('2026-12-17T09:00:00Z');
const KO = Date.parse('2026-12-17T20:00:00Z');
const LIST = 'https://www.xgaura.com/today-predictions';
const MINUTE = 60e3;
const HOUR = 60 * MINUTE;

// A page of xGaura as the reader sees it: its games ("Home v Away") and the address of the rest of the list.
const texts = list => list.map(textContent => ({ textContent }));
const row = name => ({
    getAttribute: attr => (attr === 'data-id' ? name : '/m'),
    closest: () => null,
    querySelector: sel => (sel === 'time[data-ts]' ? { getAttribute: () => String(KO / 1000) } : null),
    querySelectorAll: sel => texts({ '.fm-fx-m .fm-fx-r b': name.split(' v '), '.xgr-xg b': ['1.50', '1.00'] }[sel] || []),
});
const pageOf = ({ games, rest = '', full = '' }) => ({
    title: '',
    querySelectorAll: () => games.map(row),
    querySelector: sel => {
        const address = { '.more-wrap[data-src]': rest, 'a[href$="?all=1"]': full }[sel];
        return address ? { getAttribute: () => address } : null;
    },
});

// answer(address) → { games, rest, full }. Returns what was asked for, and a call that lets time pass until the day is loaded.
function xGaura(answer) {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: clock });
    const start = clock;
    const store = gmMemory();
    const asked = [];
    globalThis.GM_xmlhttpRequest = o => {
        asked.push({ url: o.url, at: Date.now() - start });
        o.onload({ status: 200, responseText: JSON.stringify(answer(o.url)) });
    };
    globalThis.DOMParser = /** @type {any} */ (
        class {
            parseFromString(text) {
                return pageOf(JSON.parse(text));
            }
        }
    );
    const load = async (date, game, onPart = null) => {
        const [home, away] = game.split(' v ');
        const loaded = loadDay(date, [{ utc: Date.parse(`${date}T20:00:00Z`), homeNames: [home], awayNames: [away] }], date, onPart);
        loaded.catch(() => {}); // handled by the test, after the wait
        await pass(20000);
        return loaded;
    };
    return { store, asked, load };
}

const restore = keepGlobals();
function end() {
    if (globalThis.DOMParser) clock = Date.now() + MINUTE;
    restore();
    delete globalThis.GM_xmlhttpRequest;
    delete globalThis.DOMParser;
}
test.afterEach(end);

// Part n of a list that never ends.
const endless = url => {
    const n = Number(new URL(url).searchParams.get('part')) || 0;
    return { games: [`Home${n} v Away${n}`], rest: `/today-predictions?part=${n + 1}` };
};

test('a list that never ends: four more parts at most, 1.5 seconds apart', async () => {
    const { asked, load } = xGaura(endless);
    const { games } = await load('2026-12-17', 'Braga v Porto');
    assert.deepEqual(
        asked.map(x => x.at),
        [0, 1500, 3000, 4500, 6000],
    );
    assert.equal(asked[0].url, LIST);
    assert.equal(games.length, 5, 'what was read is used');
});

test('further parts are asked for only until the game is found', async () => {
    const { asked, load } = xGaura(endless);
    await load('2026-12-17', 'Home2 v Away2');
    assert.equal(asked.length, 3);
});

test('a rest that points to itself is asked for once', async () => {
    const { asked, load } = xGaura(() => ({ games: ['Lens v Lille'], rest: '/today-predictions?part=1' }));
    await load('2026-12-17', 'Braga v Porto');
    assert.equal(asked.length, 2);
});

// xGaura on a busy day: the first games, the rest, and those only the list with every game has.
const FULL = `${LIST}?all=1`;
const busy = url => {
    if (url === FULL) return { games: ['Lens v Lille', 'Braga v Porto', 'Ajax v Twente'] };
    if (url.endsWith('part=done')) return { games: ['Braga v Porto'] };
    return { games: ['Lens v Lille'], rest: '/today-predictions?part=done', full: '/today-predictions?all=1' };
};

test('the slow list with every game is asked for only when the game is in neither quick part, and once', async () => {
    const { store, asked, load } = xGaura(busy);
    await load('2026-12-17', 'Lens v Lille');
    assert.deepEqual(
        asked.map(x => x.url),
        [LIST],
    );
    await load('2026-12-17', 'Braga v Porto');
    assert.deepEqual(
        asked.map(x => x.url),
        [LIST, `${LIST}?part=done`],
    );
    await load('2026-12-17', 'Ajax v Twente');
    await load('2026-12-17', 'Nobody v Noone');
    assert.deepEqual(
        asked.map(x => x.url),
        [LIST, `${LIST}?part=done`, FULL],
    );
    const kept = JSON.parse(store.get('fbt_xgDays'))['2026-12-17'];
    assert.deepEqual([kept.next, kept.full, kept.games.length], [null, null, 3]);
});

test('what is known is told before each wait: an old kept list at once, then each part', async () => {
    const { store, asked, load } = xGaura(busy);
    const game = { id: '1', path: '/m', h: 'Ajax', a: 'Twente', xh: 1.5, xa: 1, t: null, p: [], o25: null, btts: null };
    store.set('fbt_xgDays', JSON.stringify({ '2026-12-17': { at: Date.now() - 5 * HOUR, from: LIST, next: null, games: [game] } }));
    const told = [];
    await load('2026-12-17', 'Ajax v Twente', games => told.push([asked.length, games.map(g => g.h).join()]));
    assert.deepEqual(told, [
        [0, 'Ajax'],
        [1, 'Lens'],
        [2, 'Lens,Braga'],
    ]);
});

// Is the list of `date` asked for when one read `age` ms ago is kept?
async function askedAgain(date, age, kept = {}) {
    const { store, asked, load } = xGaura(() => ({ games: ['Braga v Porto'] }));
    const game = { id: '1', path: '/m', h: 'Braga', a: 'Porto', xh: 1.5, xa: 1, t: null, p: [], o25: null, btts: null };
    store.set('fbt_xgDays', JSON.stringify({ [date]: { at: Date.now() - age, from: LIST, next: null, games: [game], ...kept } }));
    await load(date, 'Braga v Porto');
    end();
    return asked.length > 0;
}

test('a list is asked for again after 30 minutes; one of a day that is over after a day', async () => {
    assert.equal(await askedAgain('2026-12-17', 29 * MINUTE), false);
    assert.equal(await askedAgain('2026-12-17', 30 * MINUTE), true);
    assert.equal(await askedAgain('2026-12-16', 24 * HOUR - MINUTE), false);
    assert.equal(await askedAgain('2026-12-16', 24 * HOUR), true);
});

test('the rest of "tomorrow" is not used once that day has come: the list is read again', async () => {
    const next = 'https://www.xgaura.com/tomorrow-predictions?part=1';
    assert.equal(await askedAgain('2026-12-17', MINUTE, { next }), false);
    assert.equal(await askedAgain('2026-12-17', MINUTE, { next, from: LIST.replace('today', 'tomorrow') }), true);
});

test('xGaura fails: an older kept list is used, without asking for its rest', async () => {
    const { store, asked, load } = xGaura(() => ({ games: [] }));
    globalThis.GM_xmlhttpRequest = o => (asked.push(o.url), o.onload({ status: 500 }));
    await assert.rejects(load('2026-12-17', 'Braga v Porto'), /HTTP 500/, 'nothing kept: the error is passed on');
    const game = { id: '1', path: '/m', h: 'Lens', a: 'Lille', xh: 1.5, xa: 1, t: null, p: [], o25: null, btts: null };
    const old = { at: Date.now() - HOUR, from: LIST, next: LIST, games: [game] };
    store.set('fbt_xgDays', JSON.stringify({ '2026-12-17': old }));
    const { games } = await load('2026-12-17', 'Braga v Porto');
    assert.deepEqual(
        games.map(g => g.h),
        ['Lens'],
    );
    assert.equal(asked.length, 2, 'one request each time');
});

test('a list read more than 5 days ago is thrown away with the next save', async () => {
    const { store, load } = xGaura(() => ({ games: ['Braga v Porto'] }));
    const list = age => ({ at: Date.now() - age * 24 * HOUR, from: LIST, next: null, games: [] });
    store.set('fbt_xgDays', JSON.stringify({ '2026-12-10': list(6), '2026-12-01': list(4) }));
    await load('2026-12-17', 'Braga v Porto');
    assert.deepEqual(Object.keys(JSON.parse(store.get('fbt_xgDays'))).sort(), ['2026-12-01', '2026-12-17']);
});
