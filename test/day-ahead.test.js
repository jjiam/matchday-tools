// The day's matches page without the columns that say little before a match: today and later. Past days as FBref shows them.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmGet } from './helpers/browser.js';

const DAY = '/en/matches/2026-12-16';
const HIDDEN = ['round', 'gameweek', 'score', 'attendance', 'referee'];
const SHOWN = ['start_time', 'home_team', 'away_team', 'venue', 'match_report', 'notes'];

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

// Which of FBref's columns are on screen, in heading and rows, on this day.
const columnsOn = async now => {
    const ctx = await fbrefContext(browser, { [DAY]: 'daily-2026-12-16.html' }, { now: `${now}T12:00:00` });
    const { page, errors } = await open(ctx, `https://fbref.com${DAY}`);
    const shown = await page.$$eval('#sched_2026-2027_181 [data-stat]', cells => [
        ...new Set(cells.filter(c => c.getClientRects().length > 0).map(c => c.getAttribute('data-stat'))),
    ]);
    // What is hidden is still read: a starred match is saved as before.
    await page.locator('#sched_2026-2027_181 .fd-save-btn').first().click();
    const [saved] = await gmGet(page, 'fbt_watchlist');
    assert.equal(saved.id, '2026-12-16|Champions League|Manchester City|Landhaus');
    assert.deepEqual(errors, []);
    await ctx.close();
    return shown.sort();
};

test('today and days to come: round, week, score, attendance and referee are left out', async () => {
    assert.deepEqual(await columnsOn('2026-12-16'), [...SHOWN].sort());
    assert.deepEqual(await columnsOn('2026-12-10'), [...SHOWN].sort());
});

test('a day that is over: FBref’s own layout', async () => {
    assert.deepEqual(await columnsOn('2026-12-17'), [...SHOWN, ...HIDDEN].sort());
});
