// ⚙️ Font: FBref's own, Inter or Droid Sans, for FBref's pages and the script's boxes.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, gmGet, gmSet, open, settled } from './helpers/browser.js';

const DAY = '/en/matches/2026-12-17';
const PAIR = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const ROUTES = { [DAY]: 'daily-2026-12-17.html', [PAIR]: 'matchup-helmond-emmen.html' };
// FBref's own rules.
const FBREF_CSS = 'html,body{font:14px/1.25 "Helvetica Neue",helvetica,arial,sans-serif}.stats_table{font-family:Verdana,sans-serif}';

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const fontOf = (page, selector) =>
    page
        .locator(selector)
        .first()
        .evaluate(e => getComputedStyle(e).fontFamily.split(',')[0].replaceAll('"', ''));
const openPage = async (path, font) => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-17T09:00:00' });
    const { page, errors } = await open(ctx, 'https://fbref.com' + path, {
        mock: [['xgaura', '<html></html>']],
        before: async p => {
            await p.addStyleTag({ content: FBREF_CSS });
            if (font) await gmSet(p, 'fbt_pageFont', { font });
        },
    });
    await settled(page, 400);
    return { ctx, page, errors };
};
const loaded = page => page.evaluate(() => document.getElementById('fd-page-font').textContent);

test('Default changes nothing and loads nothing; a choice works at once, is kept, and Default takes it back', async () => {
    const { ctx, page, errors } = await openPage(DAY);
    assert.equal(await loaded(page), '');
    assert.deepEqual([await fontOf(page, 'h1'), await fontOf(page, '.stats_table td')], ['Helvetica Neue', 'Verdana']);

    await page.click('#fd-watchlist-trigger');
    await page.click('#fd-saved-list-panel button[title^="Settings"]');
    const select = page.locator('select.fd-font');
    assert.deepEqual(await select.locator('option').allTextContents(), ['Default', 'Inter', 'Droid Sans']);
    assert.equal(await select.inputValue(), 'default');
    for (const [value, name] of [
        ['inter', 'Inter'],
        ['droid', 'Droid Sans'],
    ]) {
        await select.selectOption(value);
        for (const place of ['h1', '.stats_table td', '#fd-saved-list-panel', '#fd-warm'])
            assert.equal(await fontOf(page, place), name, place);
        assert.match(await loaded(page), /^@import url\("https:\/\/fonts\.googleapis\.com\//);
        assert.deepEqual(await gmGet(page, 'fbt_pageFont'), { font: value });
    }
    await select.selectOption('default');
    assert.equal(await loaded(page), '');
    assert.equal(await fontOf(page, 'h1'), 'Helvetica Neue');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('head-to-head pages have it too, with the script’s boxes and panels', async () => {
    const { ctx, page, errors } = await openPage(PAIR, 'inter');
    await page.click('#fd-btn');
    await page.click('#fd-astro-btn');
    for (const place of [
        'h1',
        '.stats_table td',
        '#fd-h2h-boxes',
        '#fd-venue-record',
        '#fd-dashboard',
        '#fd-dashboard .fd-btn',
        '#fd-astro',
    ])
        assert.equal(await fontOf(page, place), 'Inter', place);
    assert.deepEqual(errors, []);
    await ctx.close();
});
