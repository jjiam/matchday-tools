// Astro tab: the next game's local kick-off, UTC offset, UTC time and location, with a manual fix.
// Pages are trimmed copies of FBref's real head-to-head pages. Wikidata is a stand-in (test coordinates).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, fixture, open, gmGet, gmSet } from './helpers/browser.js';
import { nextGame } from '../src/adapters/fbref/matchup-page.js';
import { kickOffTimes } from '../src/shared/kick-offs.js';
import { kickOffNow } from '../src/astro/kick-off-store.js';

const OXF = '/en/stathead/matchup/teams/604617a2/03d10d77/Oxford-United-vs-Doncaster-Rovers-History';
const FOREST = '/en/stathead/matchup/teams/8ef52968/e4a775cb/Sunderland-vs-Nottingham-Forest-History';
const HEL = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const ROUTES = { [OXF]: 'matchup-oxford-doncaster.html', [HEL]: 'matchup-helmond-emmen.html' };

const team = (label, ground, names, lon, lat) => ({
    results: {
        bindings: [
            {
                team: { value: 'http://www.wikidata.org/entity/Q1' },
                teamLabel: { value: label },
                ground: { value: 'http://www.wikidata.org/entity/Q2' },
                groundLabel: { value: ground },
                coord: { value: `Point(${lon} ${lat})` },
                names: { value: names },
            },
        ],
    },
});
const MOCK = [
    ['P8642 "03d10d77"', team('Doncaster Rovers', 'Eco-Power Stadium', 'Eco-Power Stadium|Keepmoat Stadium', -1.1139, 53.5096)],
    ['P8642 "01888db1"', team('FC Emmen', 'De Oude Meerdijk', 'De Oude Meerdijk', 6.9047, 52.7791)],
    ['wbsearchentities', { search: [] }],
    ['nominatim', []],
];

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const field = (page, name) => page.locator(`#fd-astro dt:text-is("${name}") + dd`);

test('the next game is the earliest unplayed fixture from today', () => {
    const up = [{ date: '2026-12-15' }, { date: '2027-04-13' }];
    assert.equal(nextGame(up, '2026-12-14').date, '2026-12-15');
    assert.equal(nextGame(up, '2026-12-16').date, '2027-04-13');
    assert.equal(nextGame([{ date: '2026-12-14' }], '2026-12-14').date, '2026-12-14', 'today counts');
    assert.equal(nextGame([{ date: '2026-11-01' }], '2026-12-14').date, '2026-11-01', 'only a past one: use it');
    assert.equal(nextGame([], '2026-12-14'), null);
});

// Doncaster v Oxford United, with the Astro tab open and its place found.
const doncaster = async (routes = {}) => {
    const ctx = await fbrefContext(browser, { ...ROUTES, ...routes }, { now: '2026-12-14T12:00:00' });
    const { page, errors } = await open(ctx, 'https://fbref.com' + OXF, { mock: MOCK });
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    return { ctx, page, errors };
};

test('Astro tab: Doncaster v Oxford United, 19:45 venue time, UTC±0', async () => {
    const { ctx, page, errors } = await doncaster();

    // The tab sits right after "Analyze".
    assert.deepEqual(await page.$$eval('.filter > div', d => d.map(x => x.textContent.trim())), [
        'All Matches',
        'Oxford United',
        'Draws',
        'Doncaster Rovers',
        'Analyze',
        'Astro',
    ]);

    assert.equal(await field(page, 'Game').textContent(), 'Doncaster v Oxford United');
    assert.equal(await field(page, 'Competition').textContent(), 'League One');
    assert.equal(await field(page, 'Date').textContent(), 'Tue 15 Dec 2026 (2026-12-15)');
    assert.equal(await field(page, 'Venue').textContent(), 'Eco-Power Stadium');
    assert.equal(await field(page, 'Local kick-off').textContent(), '19:45 venue time');
    assert.equal(await field(page, 'UTC offset').textContent(), 'UTC±0 at the venue that day');
    assert.equal(await field(page, 'Kick-off (UTC)').textContent(), '2026-12-15 19:45 UTC');
    assert.match(
        await field(page, 'Location').textContent(),
        /^53\.5096, -1\.1139 sure map ↗Wikidata: Eco-Power Stadium, home ground of Doncaster Rovers/,
    );
    assert.equal(await page.inputValue('#fd-astro input[aria-label=Latitude]'), '53.5096');

    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a place corrected by hand is used and kept, until the looked-up one is asked for again', async () => {
    const { ctx, page, errors } = await doncaster();
    await page.fill('#fd-astro input[aria-label=Latitude]', '53.51');
    await page.fill('#fd-astro input[aria-label=Longitude]', '-1.115');
    await page.click('#fd-astro button:text("Save")');
    await page.waitForFunction(() => /Your fix/.test(document.querySelector('#fd-astro .fa-place').textContent));
    assert.match(await field(page, 'Location').textContent(), /^53\.5100, -1\.1150 sure/);
    assert.deepEqual(Object.keys(await gmGet(page, 'fbt_venueFixes')), ['eco-power stadium']);

    await page.click('#fd-astro button:text("Use looked-up")');
    await page.waitForFunction(() => /home ground of Doncaster/.test(document.querySelector('#fd-astro .fa-place').textContent));
    assert.deepEqual(await gmGet(page, 'fbt_venueFixes'), {});
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('coordinates that cannot be are refused', async () => {
    const { ctx, page, errors } = await doncaster();
    await page.fill('#fd-astro input[aria-label=Latitude]', '123');
    await page.click('#fd-astro button:text("Save")');
    assert.match(await page.locator('#fd-astro .fa-msg').textContent(), /latitude \(−90 to 90\)/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Astro tab: one unplayed row today (Emmen, UTC+1); later the other one', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-14T09:00:00' });
    const { page } = await open(ctx, 'https://fbref.com' + HEL, { mock: MOCK });
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    assert.equal(await field(page, 'Game').textContent(), 'Emmen v Helmond Sport');
    assert.equal(await field(page, 'Local kick-off').textContent(), '20:00 venue time');
    assert.equal(await field(page, 'UTC offset').textContent(), 'UTC+1 at the venue that day');
    assert.equal(await field(page, 'Kick-off (UTC)').textContent(), '2026-12-14 19:00 UTC');
    await ctx.close();

    const later = await fbrefContext(browser, ROUTES, { now: '2026-12-20T09:00:00' });
    const p2 = (await open(later, 'https://fbref.com' + HEL, { mock: MOCK })).page;
    await p2.click('#fd-astro-btn');
    assert.equal(await field(p2, 'Game').textContent(), 'Helmond Sport v Emmen');
    assert.equal(await field(p2, 'Date').textContent(), 'Fri 5 Feb 2027 (2027-02-05)');
    await later.close();
});

const SWE = 'https://cdn.jsdelivr.net/npm/@swisseph/browser@1.6.0/dist/';

// The board of Doncaster v Oxford United, opened with Continue →. Boxes: a table for T, T60 and T90.
const board = async () => {
    const at = await doncaster({ [SWE + 'swisseph-browser.js']: 'fake-swisseph-browser.js' });
    await at.page.click('#fd-astro button:text("Continue →")');
    await at.page.waitForSelector('#fd-astro .fa-board');
    return { ...at, shown: at.page.locator('#fd-astro .fa-page:not([hidden])') };
};
const cellsOf = rows => rows.evaluateAll(r => r.map(x => [...x.cells].map(c => c.textContent)));

test('Continue: what the ephemeris is asked for', async () => {
    const { ctx, page, errors, shown } = await board();
    // What was sent: T, T60 and T90 as UTC dates (the package's dateToJulianDay), the coordinates in the boxes, whole signs.
    const swe = await page.evaluate(() => window.__swe);
    assert.equal(swe.wasmPath, SWE + 'swisseph.wasm');
    // Then each 5 minutes earlier and later, to tell what changes soon.
    assert.deepEqual(swe.jd.slice(0, 3), ['2026-12-15T19:45:00.000Z', '2026-12-15T20:45:00.000Z', '2026-12-15T21:15:00.000Z']);
    assert.deepEqual(
        swe.jd.slice(3).map(utc => utc.slice(11, 16)),
        ['19:40', '19:50', '20:40', '20:50', '21:10', '21:20'],
    );
    assert.deepEqual([...new Set(swe.houses.map(h => h.slice(1).join()))], ['53.5096,-1.1139,W']);
    // The Swiss Ephemeris data files are loaded and used (SwissEphemeris | Speed), and the page says so.
    assert.equal(swe.files, true);
    assert.equal(swe.flags, 2 | 256);
    assert.match(
        await shown.locator('> .fa-muted').textContent(),
        /@swisseph\/browser 1\.6\.0 · tropical zodiac · Swiss Ephemeris files \(JPL-based\)$/,
    );

    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the board: three Tables of Significators (T, T60, T90); the aspects are folded away above the positions', async () => {
    const { ctx, page, errors } = await board();
    const boxes = page.locator('#fd-astro .fa-board > .fa-box');
    assert.equal(await boxes.count(), 3);
    assert.deepEqual(await boxes.locator('.fa-box-title').allTextContents(), [
        'Table of Significators — T (Inception)',
        'Table of Significators — T60 (Inception + 60 minutes)',
        'Table of Significators — T90 (Inception + 90 minutes)',
    ]);
    const table = i => cellsOf(boxes.nth(i).locator('tbody tr'));
    assert.deepEqual(await boxes.nth(0).locator('th').allTextContents(), ['House', 'Designate', 'Planets', 'Ruler']);
    // Time and Ascendant under each table.
    assert.match(await boxes.nth(0).locator('.fa-box-foot').textContent(), /^19:45 UTC · Ascendant .+ 25°30′ LeoCopy for the scanner$/);
    assert.match(await boxes.nth(2).locator('.fa-box-foot').textContent(), /^21:15 UTC · Ascendant /);
    assert.deepEqual(await table(0), [
        ['1', 'DON', '—', 'Sun, 5th'],
        ['7', 'OXF', 'Venus', 'Saturn, 9th'],
        ['2', 'DON resources', '—', 'Mercury, 5th'],
        ['8', 'OXF resources', '—', 'Jupiterᴿ, 12th'],
        ['10', 'Referee', 'Moon', 'Venus, 7th'],
        ['4', 'Pitch', '—', 'Mars, 3rd'],
        ['5', 'Bookmaker', 'Sun; Mercury', 'Jupiterᴿ, 12th'],
    ]);
    assert.equal((await table(1))[0][3], 'Mercury, 4th', 'T60: Ascendant in Virgo');

    const folded = page.locator('#fd-astro .fa-page:not([hidden]) details.fa-details');
    assert.deepEqual(await folded.locator('summary').allTextContents(), ['Significator Aspects', 'Positions']);
    const aspects = folded.first();
    assert.equal(await aspects.locator('table').isVisible(), false, 'folded at first');
    await aspects.locator('summary').click();
    assert.equal(await aspects.locator('table').isVisible(), true);
    assert.deepEqual(await aspects.locator('th').allTextContents(), ['Significator', 'Aspect', 'Orb T', 'Orb T60', 'Orb T90']);
    const asp = (await cellsOf(aspects.locator('tbody tr'))).map(row => row.slice(0, 4));
    assert.deepEqual(asp.slice(0, 2), [
        ['Mercury', 'Mercury Sextile Mars (A)', '0.01', '—'],
        ['Mercury', 'Mercury Sextile Mars (S)', '—', '0.00'],
    ]);
    assert.deepEqual(asp[2].slice(0, 3), ['Venus', 'Moon Square Venus (S)', '0.48']);

    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the board’s positions, folded away: the planets plus ASC, MC, DSC and IC; Back returns', async () => {
    const { ctx, page, errors, shown } = await board();
    assert.equal(await shown.locator('details.fa-details').last().getAttribute('open'), null);
    const points = await page.$$eval('#fd-astro .fa-page:not([hidden]) details.fa-details:last-of-type table', t =>
        t.map(x => [...x.querySelectorAll('tbody tr')].map(r => r.cells[0].textContent)),
    );
    assert.deepEqual(points[0], ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'ASC', 'MC', 'DSC', 'IC']);
    const dsc = await page.$eval('#fd-astro .fa-page:not([hidden]) details.fa-details:last-of-type table', t =>
        [...t.querySelectorAll('tbody tr')].slice(7).map(x => [...x.cells].map(c => c.textContent.replace(/\uFE0E/g, ''))),
    );
    const [asc, mc, dscLon, ic] = dsc.map(r => parseFloat(r[1]));
    assert.ok(Math.abs(asc - 145.5) < 0.01 && Math.abs(mc - 50.25) < 0.01);
    assert.ok(Math.abs(dscLon - asc - 180) < 1e-3 && Math.abs(ic - mc - 180) < 1e-3, 'DSC = ASC + 180°, IC = MC + 180°');
    assert.deepEqual(
        dsc.map(r => r[5]),
        ['1', '10', '7', '4'],
    );

    await page.click('#fd-astro button:text("← Back")');
    assert.equal(await page.locator('#fd-astro .fa-place').isVisible(), true);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Sripati →: the same charts with houses rebuilt from ASC and MC; Back returns to the board', async () => {
    const { ctx, page, errors, shown: sr } = await board();
    await page.click('#fd-astro button:text("Sripati →")');
    assert.deepEqual(await sr.locator('.fa-board > .fa-box .fa-box-title').allTextContents(), [
        'Sripati Table of Significators — T (Inception)',
        'Sripati Table of Significators — T60 (Inception + 60 minutes)',
        'Sripati Table of Significators — T90 (Inception + 90 minutes)',
    ]);
    await sr.locator('button:text("Advanced")').click();
    assert.deepEqual(await sr.locator('.fa-board > .fa-box').first().locator('th').allTextContents(), [
        'House',
        'Designate',
        'Planets',
        'Ruler',
        'Graha',
        'Bhava',
        'Strength',
    ]);
    const srRows = await cellsOf(sr.locator('.fa-board > .fa-box').first().locator('tbody tr'));
    assert.deepEqual(
        srRows.map(r => r[0]),
        ['1', '7', '2', '8', '10', '4', '5'],
    );
    assert.match(srRows[0][3], /^\w+[ᴿˢ]?, \d+(st|nd|rd|th) \(\d+%\)$/);
    assert.match(srRows[0][4], /^\d+% [1-7](st|nd|rd|th)$/);
    assert.match(srRows[0][5], /^\d+% \d+(st|nd|rd|th)$/);
    assert.match(srRows[0][6], /^(≈ )?\d+%$/);
    // Positions (folded): the twelve house frames; midpoints of houses 1 and 10 are the Ascendant and the MC.
    assert.equal(await sr.locator('details.fa-details summary').last().textContent(), 'Positions');
    const frame = await cellsOf(sr.locator('details.fa-details').last().locator('table').first().locator('tbody tr'));
    assert.equal(frame.length, 12);
    assert.equal(frame[0][2], 'Leo 25°30′', 'midpoint of house 1 = the Ascendant');
    assert.equal(frame[9][2], 'Taurus 20°15′', 'midpoint of house 10 = the MC');
    await sr.locator('button:text("← Back")').click();
    assert.equal(
        await page.locator('#fd-astro .fa-page:not([hidden]) .fa-box-title').first().textContent(),
        'Table of Significators — T (Inception)',
    );
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Continue: without the data files it falls back to Moshier and says so', async () => {
    const ctx = await fbrefContext(
        browser,
        { ...ROUTES, [SWE + 'swisseph-browser.js']: 'fake-swisseph-browser.js' },
        { now: '2026-12-14T12:00:00' },
    );
    const { page } = await open(ctx, 'https://fbref.com' + OXF, {
        mock: MOCK,
        before: p =>
            p.evaluate(() => {
                window.__sweNoFiles = true;
            }),
    });
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    await page.click('#fd-astro button:text("Continue →")');
    await page.waitForSelector('#fd-astro .fa-board');
    assert.equal(await page.evaluate(() => window.__swe.flags), 4 | 256);
    assert.match(await page.locator('#fd-astro .fa-page:not([hidden]) > .fa-muted').textContent(), /· Moshier$/);
    await ctx.close();
});

test("Continue: a clear message when the library can't be loaded", async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-14T12:00:00' });
    const { page } = await open(ctx, 'https://fbref.com' + OXF, { mock: MOCK });
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    await page.click('#fd-astro button:text("Continue →")');
    await page.waitForSelector('#fd-astro .fa-status.fa-err');
    assert.match(await page.locator('#fd-astro .fa-status').textContent(), /Couldn't load or run the Swiss Ephemeris.*cdn\.jsdelivr\.net/);
    await ctx.close();
});

const KO = Date.parse('2026-12-15T19:45:00Z');
// Kept already: xGaura's list and the league's odds, with these kick-offs (minutes after FBref's).
const kept = (xgaura, odds) => async p => {
    const names = { home: 'Doncaster Rovers', away: 'Oxford United' };
    const start = new Date(KO + odds * 60e3).toISOString();
    const event = { id: '1', ...names, start, source: '1xBet', h2h: { home: 2, draw: 3, away: 4 } };
    await gmSet(p, 'fbt_oddsSettings', { apiKey: 'k' });
    await gmSet(p, 'fbt_keptOdds', { soccer_england_league1: { at: 1, dates: ['2026-12-15'], events: [event] } });
    const game = { id: '7', path: '/m', h: names.home, a: names.away, xh: 1, xa: 1, t: KO + xgaura * 60e3, p: [], o25: null, btts: null };
    await gmSet(p, 'fbt_xgDays', { '2026-12-15': { at: Date.parse('2026-12-14T12:00:00'), from: 'x', games: [game], next: null } });
    await gmSet(p, 'fbt_xgSettings', { show: 'off' });
};

const chartOf = async page => {
    await page.click('#fd-astro button:text("Continue →")');
    await page.waitForSelector('#fd-astro .fa-page:not([hidden]) .fa-board');
    const text = await page.locator('#fd-astro .fa-page:not([hidden]) > .fa-muted').innerText();
    await page.click('#fd-astro .fa-page:not([hidden]) button:text("← Back")');
    return [text, (await page.evaluate(() => window.__swe.jd)).slice(-9, -7)];
};
const openAstro = async (path, seed) => {
    const routes = { ...ROUTES, [FOREST]: 'matchup-sunderland-forest.html', [SWE + 'swisseph-browser.js']: 'fake-swisseph-browser.js' };
    const ctx = await fbrefContext(browser, routes, { now: '2026-12-14T12:00:00' });
    const { page, errors } = await open(ctx, 'https://fbref.com' + path, { mock: MOCK, before: seed });
    await page.click('#fd-astro-btn');
    await page.waitForFunction(() => !/Looking up/.test(document.querySelector('#fd-astro .fa-place').textContent));
    return { ctx, page, errors, warning: page.locator('#fd-astro .fa-kick-off') };
};

test('the sites disagree about the kick-off: a warning; the chart uses the odds site’s time unless you choose another', async () => {
    const { ctx, page, errors, warning } = await openAstro(OXF, kept(15, 15));
    assert.match(await warning.innerText(), /Kick-off differs/);
    const options = await warning.locator('label').allTextContents();
    assert.equal(options.length, 2);
    assert.match(options[0], /00.* odds site \(fetched .* ago\), xGaura$/);
    assert.match(options[1], /45.* FBref$/);
    const [odds, first] = await chartOf(page);
    assert.match(odds, /^T = 2026-12-15 20:00 UTC \(kick-off according to odds site .*, xGaura\)/);
    assert.deepEqual(first, ['2026-12-15T20:00:00.000Z', '2026-12-15T21:00:00.000Z']);
    await warning.locator('input').nth(1).check();
    const [fbref, second] = await chartOf(page);
    assert.match(fbref, /^T = 2026-12-15 19:45 UTC \(kick-off according to FBref\)/);
    assert.deepEqual(second, ['2026-12-15T19:45:00.000Z', '2026-12-15T20:45:00.000Z']);
    assert.equal(await field(page, 'Kick-off (UTC)').textContent(), '2026-12-15 19:45 UTC', 'what FBref says stays');
    assert.deepEqual(await page.evaluate(() => [window.__reqs.filter(r => /odds/.test(r.host)), window.__xgReqs || []]), [[], []]);
    assert.deepEqual(errors, []);
    await ctx.close();
});

const reopen = async page => {
    await page.click('#fd-astro .fa-close');
    await page.click('#fd-astro-btn');
    await page.waitForFunction(() => !/Looking up/.test(document.querySelector('#fd-astro .fa-place').textContent));
};
const CHANGED = '#fd-astro .fa-page:not([hidden]) > p.fa-warn';

test('the kick-off you chose for a game is used again, also from the other game’s page', async () => {
    const { ctx, page, errors, warning } = await openAstro(OXF, kept(15, 15));
    await warning.locator('input').nth(1).check(); // 19:45; the odds site says 20:00
    await reopen(page);
    assert.equal(await warning.locator('input').nth(1).isChecked(), true);
    assert.match((await chartOf(page))[0], /^T = 2026-12-15 19:45 UTC \(kick-off according to FBref\)/);
    await swap(page).click();
    await swap(page).click();
    assert.equal(await warning.locator('input').nth(1).isChecked(), true);
    assert.equal(await page.locator(CHANGED).count(), 0, 'the same time as before: nothing to say');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('another kick-off than at the last visit is told, on the first page and on both boards', async () => {
    const { ctx, page, errors } = await openAstro(OXF);
    assert.match((await chartOf(page))[0], /19:45 UTC/);
    await kept(15, 15)(page); // odds are fetched: 20:00
    await reopen(page);
    const [was, now] = await page.evaluate(
        ts => ts.map(t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
        [KO, KO + 15 * 60e3],
    );
    const said = `⚠ The kick-off was ${was} when you last made this chart, now it is ${now} (your time).`;
    assert.equal(await page.locator(CHANGED).textContent(), said);
    await page.click('#fd-astro button:text("Continue →")');
    await page.waitForSelector('#fd-astro .fa-page:not([hidden]) .fa-board');
    assert.equal(await page.locator(CHANGED).textContent(), said);
    await page.click('#fd-astro button:text("Sripati →")');
    assert.equal(await page.locator(CHANGED).textContent(), said);
    await reopen(page);
    assert.equal(await page.locator(CHANGED).count(), 0, 'told once: the chart has been made for the new time');
    await kept(30, 30)(page); // 20:15
    await reopen(page);
    assert.equal(await page.locator(CHANGED).count(), 1);
    await page.locator('#fd-astro .fa-kick-off input').nth(1).check();
    assert.equal(await page.locator(CHANGED).count(), 0, 'you chose: nothing more to say');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('which kick-off is used: your choice while a site says it, else the first', () => {
    const [odds, fbref] = [{ utc: KO + 15 * 60e3 }, { utc: KO }];
    const now = (last, times = [odds, fbref]) => kickOffNow(times, last);
    assert.deepEqual(now(undefined), { time: odds, was: null });
    assert.deepEqual(now({ utc: KO, chosen: true }), { time: fbref, was: null });
    assert.deepEqual(now({ utc: KO, chosen: false }), { time: odds, was: { utc: KO, chosen: false } });
    const gone = { utc: KO - 60 * 60e3, chosen: true };
    assert.deepEqual(now(gone), { time: odds, was: gone }, 'no site says it any more');
    assert.deepEqual(now({ utc: KO, chosen: true }, []), { time: undefined, was: null }, 'no time at all');
});

test('Copy for the scanner takes xGaura’s xG along, home and away as on FBref', async () => {
    const { ctx, page, errors } = await openAstro(OXF, async p => {
        await kept(0, 0)(p);
        const days = await gmGet(p, 'fbt_xgDays');
        const [game] = days['2026-12-15'].games;
        // the other way round on xGaura
        days['2026-12-15'].games = [{ ...game, h: game.a, a: game.h, xh: 0.8, xa: 2.1 }];
        await gmSet(p, 'fbt_xgDays', days);
    });
    await page.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => (window.__copied = text) }, configurable: true }),
    );
    await page.click('#fd-astro button:text("Continue →")');
    const button = page.locator('#fd-astro .fa-page:not([hidden]) .fa-copy').first();
    await button.click();
    assert.deepEqual((await page.evaluate(() => window.__copied)).split('\n').slice(0, 2), ['T, whole sign', 'xG 2.10-0.80']);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the sites agree about the kick-off, or only FBref says one: no warning', async () => {
    for (const seed of [kept(0, 0), undefined]) {
        const { ctx, page, warning } = await openAstro(OXF, seed);
        assert.equal(await warning.count(), 0);
        assert.match((await chartOf(page))[0], /19:45 UTC \(kick-off\)/);
        await ctx.close();
    }
});

// Sunderland v Nottingham Forest, 28 December: FBref gives neither a kick-off nor a competition on this page.
test('no kick-off on FBref: the odds site’s is used, and the tab says so; without odds there is nothing to calculate', async () => {
    const start = '2026-12-28T15:00:00Z';
    const { ctx, page, errors, warning } = await openAstro(FOREST, async p => {
        const event = {
            id: '1',
            home: 'Sunderland',
            away: 'Nottingham Forest',
            start,
            source: '1xBet',
            h2h: { home: 2, draw: 3, away: 4 },
        };
        await gmSet(p, 'fbt_keptOdds', { soccer_epl: { at: 1, dates: [], events: [event] } });
        await gmSet(p, 'fbt_xgSettings', { show: 'off' });
    });
    assert.match(await warning.innerText(), /FBref has no kick-off time yet/);
    await page.fill('#fd-astro input[aria-label=Latitude]', '54.9');
    await page.fill('#fd-astro input[aria-label=Longitude]', '-1.4');
    assert.deepEqual((await chartOf(page))[1][0], '2026-12-28T15:00:00.000Z');
    assert.deepEqual(errors, []);
    await ctx.close();

    const bare = await openAstro(FOREST, p => gmSet(p, 'fbt_xgSettings', { show: 'off' }));
    assert.equal(await bare.warning.count(), 0);
    await bare.page.click('#fd-astro button:text("Continue →")');
    assert.match(await bare.page.locator('#fd-astro .fa-msg').textContent(), /No kick-off time on FBref yet/);
    await bare.ctx.close();
});

test('kick-off times: the most trusted first, sites that agree together, seconds ignored, missing ones left out', () => {
    const min = 60e3;
    const said = [
        { source: 'odds', utc: KO },
        { source: 'FBref', utc: KO - 15 * min },
        { source: 'x', utc: KO + 30e3 },
        { source: 'none', utc: null },
    ];
    assert.deepEqual(kickOffTimes(said), [
        { utc: KO, sources: ['odds', 'x'] },
        { utc: KO - 15 * min, sources: ['FBref'] },
    ]);
    assert.deepEqual(kickOffTimes([]), []);
});

// ── The previous game ──
const swap = page => page.locator('#fd-astro .fa-page:not([hidden]) .fa-swap');
const title = page => page.locator('#fd-astro .fa-page:not([hidden]) .fd-title').innerText();

test('previous game: its own date, venue and kick-off in place of the next one; and back', async () => {
    const { ctx, page, errors } = await doncaster();
    assert.match(await title(page), /Astro — next game\s*previous game$/);
    await swap(page).click();
    assert.match(await title(page), /Astro — previous game\s*next game$/);
    assert.equal(await field(page, 'Game').textContent(), 'Oxford United v Doncaster');
    assert.match(await field(page, 'Date').textContent(), /\(2022-04-30\)$/);
    assert.equal(await field(page, 'Venue').textContent(), 'The Kassam Stadium');
    assert.match(await field(page, 'Local kick-off').textContent(), /^12:30/);
    assert.equal(await field(page, 'Kick-off (UTC)').textContent(), '2022-04-30 11:30 UTC');
    assert.match(await field(page, 'UTC offset').textContent(), /^UTC\+1/, 'summer time on that day');
    assert.equal(await page.locator('#fd-astro .fa-close').count(), 1);
    await swap(page).click();
    assert.equal(await field(page, 'Game').textContent(), 'Doncaster v Oxford United');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('previous game from a board: its chart is drawn in place, on the same kind of board', async () => {
    const at = await doncaster({ [SWE + 'swisseph-browser.js']: 'fake-swisseph-browser.js' });
    const { ctx, page, errors } = at;
    // The place of the previous game is known: your own fix for its ground.
    await swap(page).click();
    await page.fill('#fd-astro input[aria-label="Latitude"]', '51.7164');
    await page.fill('#fd-astro input[aria-label="Longitude"]', '-1.2080');
    await page.click('#fd-astro button:text("Save")');
    await swap(page).click();
    await page.waitForSelector('#fd-astro .fa-place strong');
    await page.click('#fd-astro button:text("Continue →")');
    await page.waitForSelector('#fd-astro .fa-board');

    await swap(page).click();
    const drawn = text =>
        page.waitForFunction(t => document.querySelector('#fd-astro .fa-page:not([hidden]) .fd-title')?.textContent.includes(t), text);
    await drawn('Astro — Oxford United v Doncaster');
    await page.waitForSelector('#fd-astro .fa-page:not([hidden]) .fa-board');
    const swe = () => page.evaluate(() => [window.__swe.jd.at(-9), window.__swe.houses.at(-9).slice(1)]);
    assert.deepEqual(await swe(), ['2022-04-30T11:30:00.000Z', [51.7164, -1.208, 'W']]);

    await page.click('#fd-astro .fa-page:not([hidden]) button:text("Sripati →")');
    await drawn('Astro — Sripati — Oxford United');
    await swap(page).click();
    await drawn('Astro — Sripati — Doncaster');
    assert.deepEqual((await swe())[0], '2026-12-15T19:45:00.000Z');
    assert.equal(await swap(page).textContent(), 'previous game');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('previous game without a kick-off time on FBref: said when it is to be calculated', async () => {
    const html = fixture('matchup-oxford-doncaster.html').replace(
        /<span class="venuetime"[^>]*data-venue-epoch="1651318200"[^>]*>[^<]*<\/span>/,
        '',
    );
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-14T12:00:00' });
    await ctx.route('https://fbref.com' + OXF, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    const { page } = await open(ctx, 'https://fbref.com' + OXF, { mock: MOCK });
    await page.click('#fd-astro-btn');
    await swap(page).click();
    assert.equal(await field(page, 'Local kick-off').textContent(), 'not on FBref');
    await page.click('#fd-astro .fa-page:not([hidden]) button:text("Continue →")');
    assert.match(await page.locator('#fd-astro .fa-msg').textContent(), /^FBref has no kick-off time for this game/);
    await ctx.close();
});

test('next and previous go by date: yesterday’s game without a score is the previous one, today’s is the next even with one', async () => {
    const on = async (now, change = html => html) => {
        const ctx = await fbrefContext(browser, ROUTES, { now: `${now}T12:00:00` });
        const body = change(fixture('matchup-oxford-doncaster.html'));
        await ctx.route('https://fbref.com' + OXF, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
        const { page, errors } = await open(ctx, 'https://fbref.com' + OXF, { mock: MOCK });
        await page.click('#fd-astro-btn');
        const seen = [];
        for (let n = 0; n < 2; n++) {
            seen.push([(await title(page)).match(/next|previous/)[0], (await field(page, 'Date').textContent()).slice(-11, -1)]);
            if (!n && (await swap(page).count())) await swap(page).click();
        }
        assert.deepEqual(errors, []);
        await ctx.close();
        return seen.map(x => x.join(' '));
    };
    // Unplayed on FBref: 15 December 2026 and 13 April 2027; played last: 30 April 2022.
    assert.deepEqual(await on('2026-12-15'), ['next 2026-12-15', 'previous 2022-04-30']);
    assert.deepEqual(await on('2026-12-16'), ['next 2027-04-13', 'previous 2026-12-15'], 'its score is not there yet');
    assert.deepEqual(await on('2022-04-30'), ['next 2022-04-30', 'previous 2021-12-07'], 'today, with a score');
    assert.deepEqual(await on('2027-04-14'), ['previous 2027-04-13', 'previous 2027-04-13'], 'none ahead');
    // Called off: it was not played.
    const off = html => html.replace(/(2026-12-15<\/a>[^]*?data-stat="notes"[^>]*>)/, '$1Match Postponed');
    assert.deepEqual(await on('2026-12-16', off), ['next 2027-04-13', 'previous 2022-04-30']);
});

test('charts that are the same in whole sign and Sripati are marked on both boards, as the tables show', async () => {
    const { ctx, page, errors, shown } = await board();
    // What the tables say, without the strengths; and the marks at their titles.
    const read = () =>
        shown.locator('.fa-board > .fa-box').evaluateAll(boxes =>
            boxes.map(box => ({
                rows: [...box.querySelectorAll('tbody tr')]
                    .map(row =>
                        [...row.cells]
                            .slice(0, 4)
                            .map(cell => cell.textContent.replace(/ \(\d+%(, sandhi)?\)/g, ''))
                            .join('|'),
                    )
                    .join(),
                marks: [...box.querySelectorAll('.fa-same')].map(mark => mark.textContent),
            })),
        );
    const ws = await read();
    await page.click('#fd-astro button:text("Sripati →")');
    const sp = await read();
    const labels = ['T', 'T60', 'T90'];
    const pairs = ws.flatMap((a, i) => sp.flatMap((b, k) => (a.rows === b.rows ? [`WS(${labels[i]}) = SP(${labels[k]})`] : [])));
    assert.deepEqual(ws.flatMap(chart => chart.marks).sort(), [...pairs].sort());
    assert.deepEqual(sp.flatMap(chart => chart.marks).sort(), [...pairs].sort());
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Aspect graph: a popup with T, T60 and T90 on both boards; helping and hard on a page each; Escape and ✕ close it', async () => {
    const { ctx, page, errors, shown } = await board();
    const popup = page.locator('.fd-popup');
    const drawn = () =>
        popup
            .locator('.fa-graph-chart')
            .evaluateAll(all => all.map(c => [...c.querySelectorAll('.fa-orb')].map(o => o.textContent[0]).join('')));
    for (const system of ['Whole sign', 'Sripati']) {
        if (system === 'Sripati') await page.click('#fd-astro button:text("Sripati →")');
        await shown.getByRole('button', { name: 'Aspect graph' }).click();
        assert.match(await popup.locator('h3').innerText(), new RegExp(`^Aspect graph — Doncaster Rovers v Oxford United ?${system}`));
        assert.deepEqual(await popup.locator('.fa-graph-title').evaluateAll(all => all.map(t => t.firstChild.textContent)), [
            'T (Inception)',
            'T60 (Inception + 60 minutes)',
            'T90 (Inception + 90 minutes)',
        ]);
        const helping = await drawn();
        assert.ok(helping.join('').length > 0);
        assert.match(helping.join(''), /^[☌⚹△]*$/);
        assert.match(
            await popup.locator('.fa-line title').first().textContent(),
            /^\w+ (Conjunction|Sextile|Trine) \w+, \d°\d\d′, (applying|separating)$/,
        );
        await popup.getByRole('button', { name: 'Hard' }).click();
        assert.match((await drawn()).join(''), /^[□☍]*$/);
        await popup.getByRole('button', { name: 'Helping' }).click();
        assert.deepEqual(await drawn(), helping);
        if (system === 'Sripati') await popup.locator('.fd-popup-close').click();
        else await page.keyboard.press('Escape');
        assert.equal(await popup.count(), 0);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Copy for the scanner: the rulers of that chart, without team names; says so when it may not copy', async () => {
    const { ctx, page, errors, shown } = await board();
    await page.evaluate(() => {
        const writeText = text => (window.__copied = text) && (window.__refuse ? Promise.reject(new Error('no')) : Promise.resolve());
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    });
    const copy = () => shown.locator('.fa-copy');
    for (const [system, ruler] of [
        ['whole sign', /^\d+\t\w+[ᴿˢ]?, \d+(st|nd|rd|th)$/],
        ['Sripati', /^\d+\t\w+[ᴿˢ]?, \d+(st|nd|rd|th) \(\d+%\)$/],
    ]) {
        if (system === 'Sripati') await page.click('#fd-astro button:text("Sripati →")');
        assert.equal(await copy().count(), 3);
        await copy().nth(1).click();
        assert.equal(await copy().nth(1).textContent(), '✓ Copied');
        const [head, ...rows] = (await page.evaluate(() => window.__copied)).split('\n');
        assert.equal(head, `T60, ${system}`);
        assert.deepEqual(
            rows.map(row => row.split('\t')[0]),
            ['1', '7', '2', '8', '10', '4', '5'],
        );
        for (const row of rows) assert.match(row, ruler);
    }
    await page.evaluate(() => (window.__refuse = true));
    await copy().first().click();
    assert.equal(await copy().first().textContent(), 'Not allowed to copy');
    await page.waitForFunction(() => [...document.querySelectorAll('.fa-copy')].every(b => b.textContent === 'Copy for the scanner'));
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Aspect graph with team names hidden: no name in the popup either', async () => {
    const { ctx, page, errors, shown } = await board();
    await page.evaluate(() => {
        window.GM_setValue('fbt_hiddenNames', { on: true, secret: 'test' });
        window.__heard.filter(([key]) => key === 'fbt_hiddenNames').forEach(([key, fn]) => fn(key, null, null, true));
    });
    // The short names in the tables tell it too: a code in their place, also when pointing at them.
    const who = await shown
        .locator('.fa-who')
        .evaluateAll(all => all.map(e => `${getComputedStyle(e.querySelector('[data-fd-shown]') || e, '::before').content} ${e.title}`));
    assert.match(who[0], /^"[A-Z2-9]{4}" [A-Z2-9]{4}$/);
    assert.doesNotMatch(who.join(' '), /Doncaster|Oxford|DON|OXF/);
    await shown.getByRole('button', { name: 'Aspect graph' }).click();
    const names = page.locator('.fa-graph-teams, .fa-graph h3');
    await page.waitForFunction(() => document.querySelector('.fa-graph-teams [data-fd-shown]'));
    const seen = await names.evaluateAll(all =>
        all
            .flatMap(e => [...e.querySelectorAll('*'), e])
            .flatMap(e => {
                const texts = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data);
                return Number.parseFloat(getComputedStyle(e).fontSize) > 0 ? texts : [getComputedStyle(e, '::before').content];
            }),
    );
    assert.doesNotMatch(seen.join(' '), /Doncaster|Oxford/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Tropical or Sidereal: the switch turns both boards, and the other game’s; tropical again when the panel is opened anew', async () => {
    const { ctx, page, errors, shown } = await board();
    const pressed = () => shown.locator('[aria-label="Zodiac"] [aria-pressed="true"]').textContent();
    const asc = async () => (await shown.locator('.fa-box-foot').first().innerText()).match(/Ascendant .*?(\d+°\d+′ \w+|\w+ \d+°\d+′)/)[1];
    const copies = () => shown.locator('button:text("Copy for the scanner")').count();
    assert.equal(await pressed(), 'Tropical');
    assert.equal(await asc(), '25°30′ Leo');
    assert.equal(await copies(), 3);

    await shown.locator('summary:text("Positions")').click();
    await shown.locator('.fa-switch button:text("Sidereal")').click();
    assert.equal(await pressed(), 'Sidereal');
    assert.equal(await asc(), '1°16′ Leo', '24°13′ back');
    assert.match(await shown.locator('> .fa-muted').textContent(), /sidereal zodiac \(Lahiri, 24°13′\)/);
    assert.equal(await copies(), 0, 'the scanner has tropical charts only');
    assert.equal(await shown.locator('details[open] summary').textContent(), 'Positions', 'still unfolded');

    await shown.locator('button:text("Sripati →")').click();
    assert.equal(await pressed(), 'Sidereal');
    assert.equal(await asc(), 'Leo 1°16′');
    await shown.locator('button:text("Aspect graph")').click();
    assert.match(await page.locator('[role="dialog"]').innerText(), /Sripati, sidereal/);
    await page.keyboard.press('Escape');

    // Changed here, it is changed on the whole-sign board too.
    await shown.locator('.fa-switch button:text("Tropical")').click();
    assert.equal(await asc(), 'Leo 25°30′');
    await shown.locator('button:text("← Back")').click();
    assert.equal(await pressed(), 'Tropical');
    assert.equal(await asc(), '25°30′ Leo');

    await shown.locator('.fa-switch button:text("Sidereal")').click();
    await page.click('#fd-astro .fa-close');
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    await page.click('#fd-astro button:text("Continue →")');
    await shown.locator('.fa-switch').waitFor();
    assert.equal(await pressed(), 'Tropical');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Strengths, folded on the Sripati board: what the two columns are made of', async () => {
    const { ctx, page, errors, shown } = await board();
    await page.click('#fd-astro button:text("Sripati →")');
    await shown.locator('button:text("Advanced")').click();
    const table = await cellsOf(shown.locator('.fa-board > .fa-box').first().locator('tbody tr'));
    const part = shown.locator('details:has(summary:text("Strengths"))');
    await part.locator('summary').click();
    const planets = await cellsOf(part.locator('table').nth(0).locator('tbody tr'));
    const houses = await cellsOf(part.locator('table').nth(1).locator('tbody tr'));
    assert.equal(planets.length, 7);
    assert.equal(houses.length, 12);
    const placed = row => `${row.at(-2)} ${row.at(-1)}`; // index and rank
    for (const [house, , , ruler, graha, bhava, strength] of table) {
        const planet = planets.find(([name]) => ruler.startsWith(name.split(' ')[0]));
        assert.equal(graha.replace(/\D+$/, ''), placed(planet), `ruler of ${house}`);
        assert.equal(bhava.replace(/\D+$/, ''), placed(houses[house - 1]), `house ${house}`);
        const weighed = 0.43 * Number.parseInt(graha) + 0.57 * Number.parseInt(bhava);
        assert.ok(Math.abs(Number(strength.replace(/\D/g, '')) - weighed) <= 1, `strength of ${house}`);
    }
    assert.deepEqual(
        planets.map(row => row.at(-1)),
        ['1', '2', '3', '4', '5', '6', '7'],
    );
    assert.equal(planets[0].at(-2), '100%');
    // The parts make up the whole, within rounding.
    for (const row of planets)
        assert.ok(Math.abs(row.slice(1, 7).reduce((sum, x) => sum + Number(x), 0) - Number(row[7])) <= 3, row.join());
    for (const row of houses) assert.ok(Math.abs(row.slice(1, 4).reduce((sum, x) => sum + Number(x), 0) - Number(row[4])) <= 2, row.join());
    assert.match(await part.innerText(), /Lords: hour \w+ · day Mars/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Simple or Advanced on the Sripati board: with or without the strengths; remembered', async () => {
    const { ctx, page, errors, shown } = await board();
    assert.equal(await shown.locator('[aria-label="Columns"]').count(), 0, 'the whole-sign board has no strengths');
    await page.click('#fd-astro button:text("Sripati →")');
    const heads = () => shown.locator('.fa-board > .fa-box').first().locator('th').allTextContents();
    const parts = () => shown.locator('details summary').allTextContents();
    const simple = ['House', 'Designate', 'Planets', 'Ruler'];
    assert.deepEqual(await heads(), simple);
    assert.deepEqual(await parts(), ['Significator Aspects', 'Positions']);

    await shown.locator('summary:text("Positions")').click();
    await shown.locator('button:text("Advanced")').click();
    assert.deepEqual(await heads(), [...simple, 'Graha', 'Bhava', 'Strength']);
    assert.deepEqual(await parts(), ['Strengths', 'Significator Aspects', 'Positions']);
    assert.deepEqual(await shown.locator('details[open] summary').allTextContents(), ['Positions'], 'still unfolded, and only that');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Advanced', 'the switch keeps the keyboard');
    assert.deepEqual(await gmGet(page, 'fbt_astroView'), { detail: 'advanced' });

    await page.click('#fd-astro .fa-close');
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    await page.click('#fd-astro button:text("Continue →")');
    await shown.locator('button:text("Sripati →")').click();
    assert.equal((await heads()).length, 7);
    await shown.locator('button:text("Simple")').click();
    assert.deepEqual(await heads(), simple);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('pointing at a house’s number marks that house in every chart, pointing elsewhere in the row does not', async () => {
    const { ctx, page, errors, shown } = await board();
    // The marked rows of each chart: those with another background than the row at the end.
    const marked = () =>
        shown.locator('.fa-board > .fa-box').evaluateAll(boxes =>
            boxes.map(box => {
                const rows = [...box.querySelectorAll('tbody tr')].map(row =>
                    [...row.cells].map(cell => getComputedStyle(cell).backgroundColor),
                );
                const plain = rows.at(-1)[0];
                return [...box.querySelectorAll('tbody tr')]
                    .filter((_, i) => rows[i].every(colour => colour !== plain))
                    .map(row => row.cells[0].textContent);
            }),
        );
    const row7 = shown.locator('.fa-board > .fa-box').nth(1).locator('tbody tr').nth(1);
    for (const system of ['whole sign', 'Sripati']) {
        if (system === 'Sripati') await page.click('#fd-astro button:text("Sripati →")');
        await row7.locator('td').nth(0).hover();
        assert.deepEqual(await marked(), [['7'], ['7'], ['7']], system);
        await row7.locator('td').nth(3).hover();
        assert.deepEqual(await marked(), [[], [], []], system);
        // The graph is above the tables.
        const [graph, tables] = [shown.getByRole('button', { name: 'Aspect graph' }), shown.locator('.fa-board')];
        assert.ok((await graph.boundingBox()).y < (await tables.boundingBox()).y);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
});
