// The over/under pick from the past meetings: the numbers, and the box under xGaura's pick on head-to-head pages.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chanceOver, overUnder } from '../src/domain/meetings-summary/over-under.js';
import { launch, fbrefContext, fixture, gmSet, open, settled } from './helpers/browser.js';

const DATE = '2026-12-30';
const met = (home, away, dateStr = '2020-01-01') => ({ dateStr, goals: home === null ? null : [home, away] });
const list = (n, home, away) => Array.from({ length: n }, () => met(home, away));
const percent = chance => Math.round(chance * 100);

test('the chance of more than a number of goals', () => {
    assert.deepEqual(
        [1.5, 2.5, 3.5].map(line => percent(chanceOver(line, 3.12))),
        [82, 60, 38],
    );
    assert.equal(chanceOver(0.5, 0), 0);
});

test('Brisbane v Perth: 202 goals in 62 meetings, pulled towards an ordinary match: over 2.5, 60%', () => {
    const meetings = [...list(60, 2, 1), ...list(2, 6, 5)]; // 202 goals
    const { games, average, expected, over, pick } = overUnder(meetings, DATE);
    assert.deepEqual([games, average.toFixed(2), expected.toFixed(2), percent(over[2.5]), pick], [62, '3.26', '3.12', 60, 'over']);
});

test('few meetings give no clear pick; many with few goals give under', () => {
    assert.equal(overUnder(list(2, 2, 2), DATE).pick, null);
    assert.equal(overUnder(list(30, 1, 0), DATE).pick, 'under');
});

test('only meetings before the match count, and only those with a score', () => {
    const own = [...list(10, 1, 1), met(9, 9, DATE), met(9, 9, '2027-01-01'), met(null, null)];
    assert.deepEqual(overUnder(own, DATE), overUnder(list(10, 1, 1), DATE));
    assert.equal(overUnder([met(1, 1, DATE)], DATE), null);
});

// ── On the page ──
const PAST = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const ROUTES = { [PAST]: 'matchup-helmond-emmen.html' };
// xGaura's list with this match: still to come, or finished.
const LIST = fixture('xgaura-today-2026-12-17.html');

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});
const boxOf = async page => (await page.locator('.fd-goals-pick').innerText()).replace(/\s+/g, ' ').trim();

test('under the xG card’s note when xGaura doesn’t have the match; under the average when ⚙️ xG is off', async () => {
    // 45 goals in 16 meetings before 14 December 2026: 2.81 a match, 2.74 when pulled.
    for (const [show, place] of [
        [null, '#fd-xg .fd-xg-grid > .fd-goals-pick'],
        ['off', '#fd-form > .fd-h2h-avg + .fd-goals-pick'],
    ]) {
        const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-14T09:00:00' });
        const { page, errors } = await open(ctx, 'https://fbref.com' + PAST, {
            mock: [['xgaura', '<html></html>']],
            before: async p => show && gmSet(p, 'fbt_xgSettings', { show }),
        });
        await settled(page, 500);
        assert.equal(await page.locator(place).count(), 1);
        assert.match(await boxOf(page), /^H2H AVERAGE No clear pick \(over 2\.5: 5\d%\)$/);
        assert.match(await page.locator('.fd-goals-pick').getAttribute('title'), /^Average of 16 earlier meetings: 2\.81 goals\n/);
        assert.deepEqual(errors, []);
        await ctx.close();
    }
});

test('graded with the final score on xGaura’s list; not before it, and not after penalties', async () => {
    const PAIR = '/en/stathead/matchup/teams/8ef52968/e4a775cb/Sunderland-vs-Nottingham-Forest-History';
    const team = (id, name, path) => ({ id, name, path: `/en/squads/${id}/${path}-Stats` });
    const link = {
        home: team('8ef52968', 'Sunderland', 'Sunderland'),
        away: team('e4a775cb', 'Nottingham', 'Nottingham-Forest'),
        date: '2026-12-17',
        at: Date.parse('2026-12-17T08:00:00Z'),
    };
    for (const [home, away, title, hour = '12'] of [
        ['PSM Makassar', 'Garudayaksa', 'H2H CORRECT ✓'], // 2–3
        ['Persinab Nabire', 'Persipani Paniai', 'H2H WRONG ×'], // 0–0
        ['Bucaramanga', 'Santa Fe', 'H2H AVERAGE'], // 1–3, penalties
        ['SC Braga', 'Egnatia Rrogozhinë', 'H2H AVERAGE', '20'], // still to come
    ]) {
        const day = LIST.replaceAll(home, 'Sunderland').replaceAll(away, 'Nottingham Forest');
        const ctx = await fbrefContext(browser, {}, { now: '2026-12-17T14:30:00' });
        // One meeting with more goals, for a clear pick.
        const html = fixture('matchup-sunderland-forest.html').replaceAll('5–2', '9–2');
        await ctx.route('https://fbref.com' + PAIR, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
        const { page, errors } = await open(ctx, 'https://fbref.com' + PAIR, {
            mock: [
                ['xgaura\\.com/today-predictions', day],
                ['xgaura', '<html></html>'],
            ],
            before: p => gmSet(p, 'fbt_teamLinks', { '8ef52968/e4a775cb': { ...link, utc: Date.parse(`2026-12-17T${hour}:00:00Z`) } }),
        });
        await page.locator('#fd-xg .fd-xg-pick').waitFor({ timeout: 8000 });
        assert.match(await boxOf(page), new RegExp(`^${title} Over 2\\.5 5\\d%$`), home);
        assert.equal(await page.locator('.fd-xg-picks > .fd-xg-pick + .fd-goals-pick').count(), 1, 'under xGaura’s own pick');
        assert.deepEqual(errors, []);
        await ctx.close();
    }
});
