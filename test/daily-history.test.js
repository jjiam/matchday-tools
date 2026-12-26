// Older meetings from the day's matches page: the warm-up, and one match after another in a background tab
// (src/pages/daily-history.js, domain/past-meetings/worldfootball-tab.js). The tabs are stand-ins: the test plays worldfootball.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, settled, fromOtherTab, gmGet, gmSet } from './helpers/browser.js';

const DAY = '/en/matches/2026-12-17';
const WF = 'https://www.worldfootball.net';
const DAY_URL = `${WF}/matches-today/dn2026-12-17/`;
const MATCH = '/match-report/co1/europa-conference-league/ma777/sc-braga_fk-egnatia/';
const PAIR = '3ae11b52/69d84c29';
const KO = Date.parse('2026-12-17T20:00:00Z');
const GAME = { id: '777', t: KO, tk: true, h: 'Braga', a: 'FK Egnatia', hs: 'Braga', as: 'Egnatia', c: 'Europe', g: 'male', u: MATCH };
const LIST = {
    teams: [
        { id: 'te1', name: 'Braga' },
        { id: 'te2', name: 'FK Egnatia' },
    ],
    matches: [
        { id: '1', date: '2019-12-17', home: 'te1', away: 'te2', hg: 2, ag: 1, comp: '' },
        { id: '2', date: '2018-08-02', home: 'te2', away: 'te1', hg: 0, ag: 1, comp: '' },
    ],
    url: `${MATCH}head-to-head/`,
};

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

// GM_openInTab gives the tab back, as Violentmonkey does.
const withTabs = page =>
    page.evaluate(() => {
        window.__tabs = [];
        window.GM_openInTab = (url, o) => {
            const tab = { url, front: o.active, closed: false, onclose: null };
            tab.close = () => {
                tab.closed = true;
                if (tab.onclose) tab.onclose();
            };
            window.__tabs.push(tab);
            return tab;
        };
    });
const tabs = page => page.evaluate(() => window.__tabs.map(({ url, front, closed }) => ({ url, front, closed })));
const visit = async (page, url, count, check = false) =>
    fromOtherTab(page, 'fbt_worldfootballVisit', { at: await page.evaluate(() => Date.now()), url, count, check });
const dayComes = async (page, games = [GAME]) => {
    await fromOtherTab(page, 'fbt_worldfootballDays', { '2026-12-17': { at: KO, games } });
    await visit(page, '/matches-today/dn2026-12-17/', games.length);
};
const listComes = async page => {
    const at = await page.evaluate(() => Date.now());
    await fromOtherTab(page, 'fbt_worldfootballLists', { 'te1/te2': { ...LIST, at, fbrefPairs: [] } });
    await visit(page, LIST.url, 2);
};
const openDay = async (prepare = null) => {
    const ctx = await fbrefContext(browser, { [DAY]: 'daily-2026-12-17.html' }, { now: '2026-12-17T14:30:00' });
    const first = async page => {
        await withTabs(page);
        if (prepare) await prepare(page);
    };
    const { page, errors } = await open(ctx, `https://fbref.com${DAY}`, { before: first });
    await settled(page, 500);
    const row = page.locator('tr', { has: page.locator('a[href*="/teams/69d84c29/3ae11b52/"]') }).first();
    return { ctx, page, errors, cell: row.locator('.fd-hist-col button') };
};
const look = cell => cell.evaluate(b => [b.getAttribute('data-look'), b.getAttribute('data-v')]);
const bar = page => page.locator('#fd-warm').innerText();
const waitFor = (page, n) => page.waitForFunction(count => window.__tabs.length === count, n);

test('the warm-up button opens the list of the day in front; when it has come, the tab closes and worldfootball is ready', async () => {
    const { ctx, page, errors } = await openDay();
    assert.match(await bar(page), /Warm up worldfootball\s+not visited yet/);
    await page.click('#fd-warm button');
    assert.deepEqual(await tabs(page), [{ url: DAY_URL, front: true, closed: false }]);
    assert.match(await bar(page), /waiting for worldfootball/);
    // The browser check is not the page we wait for.
    await visit(page, '/matches-today/dn2026-12-17/', 0, true);
    assert.match(await bar(page), /waiting for worldfootball/);
    await dayComes(page);
    await page.waitForFunction(() => /ready/.test(document.querySelector('#fd-warm').textContent));
    assert.equal((await tabs(page))[0].closed, true);
    assert.match(await bar(page), /list of the day saved, 1 matches/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a match before worldfootball is ready: asks to warm up, then reads it in a background tab by itself', async () => {
    const { ctx, page, errors, cell } = await openDay();
    assert.deepEqual(await look(cell), ['none', 'read']);
    // Before the odds and xG columns, however often those are drawn.
    const extra = await page.$eval('#fd-warm ~ * tbody tr, table.stats_table tbody tr', row =>
        [...row.querySelectorAll('.fd-hist-col, .fd-xg-col, .fd-odds-col')].map(c => c.classList[0]),
    );
    assert.equal(extra.indexOf('fd-hist-col'), 0);
    await cell.click();
    assert.match(await page.locator('.fd-ask').innerText(), /Warm up worldfootball first\?/);
    await page.click('.fd-ask-no');
    assert.deepEqual(await tabs(page), [], 'not now: nothing is opened');

    await cell.click();
    await page.click('.fd-ask-yes');
    await waitFor(page, 1);
    await dayComes(page);
    await waitFor(page, 2);
    assert.deepEqual(await tabs(page), [
        { url: DAY_URL, front: true, closed: true },
        { url: `${WF}${LIST.url}`, front: false, closed: false },
    ]);
    assert.deepEqual(await look(cell), ['reading', '⏳']);
    await listComes(page);
    await page.waitForFunction(() => document.querySelector('[data-look="done"]'));
    assert.deepEqual(await look(cell), ['done', '✓ 2']);
    assert.equal((await tabs(page))[1].closed, true);
    assert.deepEqual((await gmGet(page, 'fbt_worldfootballLists'))['te1/te2'].fbrefPairs, [PAIR], 'for its FBref page');
    assert.deepEqual(errors, []);
    await ctx.close();
});

const ready = async page => {
    const at = await page.evaluate(() => Date.now());
    await gmSet(page, 'fbt_worldfootballDays', { '2026-12-17': { at, games: [GAME] } });
    await gmSet(page, 'fbt_worldfootballVisit', { at, url: '/matches-today/dn2026-12-17/', count: 1, check: false });
};

test('a list saved already is used without opening a tab', async () => {
    const { ctx, page, cell } = await openDay(async p => {
        await ready(p);
        const at = await p.evaluate(() => Date.now());
        await gmSet(p, 'fbt_worldfootballLists', { 'te1/te2': { ...LIST, at, fbrefPairs: [] } });
    });
    await cell.click();
    await page.waitForFunction(() => document.querySelector('[data-look="done"]'));
    assert.deepEqual(await look(cell), ['done', '✓ 2']);
    assert.deepEqual(await tabs(page), []);
    await ctx.close();
});

test('a browser check on the way: ⚠, the tab stays, and a warm-up is asked for; ⚠ opens the page by hand', async () => {
    const { ctx, page, errors, cell } = await openDay(ready);
    await cell.click();
    await waitFor(page, 1);
    await visit(page, LIST.url, 0, true);
    await page.waitForFunction(() => document.querySelector('[data-look="wrong"]'));
    assert.match(await cell.getAttribute('title'), /asks for a browser check/);
    assert.equal((await tabs(page))[0].closed, false);
    assert.match(await bar(page), /doesn’t answer any more: warm up again/);

    await cell.click();
    assert.deepEqual((await tabs(page))[1], { url: `${WF}${LIST.url}`, front: true, closed: false });
    const detour = await gmGet(page, 'fbt_worldfootballDetour');
    assert.equal(detour.pairKey, PAIR);
    assert.equal(detour.wfMatchId, '777');
    assert.match(detour.fbrefUrl, /^\/en\/stathead\/matchup\/teams\/69d84c29\/3ae11b52\/.*#fbref-tools-dd$/);
    // The page by hand saves the list for this pair: the row follows, and worldfootball answers again.
    const at = await page.evaluate(() => Date.now());
    await visit(page, LIST.url, 2);
    await fromOtherTab(page, 'fbt_worldfootballLists', { 'te1/te2': { ...LIST, at, fbrefPairs: [PAIR] } });
    assert.deepEqual(await look(cell), ['done', '✓ 2']);
    assert.match(await bar(page), /ready/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('no meetings on the page, a closed tab, and a match that is not recognised', async () => {
    const { ctx, page, errors, cell } = await openDay(ready);
    await cell.click();
    await waitFor(page, 1);
    await visit(page, LIST.url, 0);
    await page.waitForFunction(() => document.querySelector('[data-look="wrong"]'));
    assert.match(await cell.getAttribute('title'), /No past meetings/);
    assert.match(await bar(page), /ready/, 'worldfootball has answered');

    // Another row, not in the day's list: found out without a tab; by hand the day's list opens.
    const other = page.locator('.fd-hist-col button[data-look="none"]').first();
    await other.evaluate(b => b.setAttribute('id', 'other'));
    await other.click();
    await page.waitForFunction(() => document.querySelectorAll('[data-look="wrong"]').length === 2);
    assert.equal((await tabs(page)).length, 1);
    const unknown = page.locator('.fd-hist-col button[title*="not recognised"]');
    await unknown.click();
    assert.equal((await tabs(page))[1].url, DAY_URL);
    assert.deepEqual(errors, []);
    await ctx.close();

    const again = await openDay(ready);
    await again.cell.click();
    await waitFor(again.page, 1);
    await again.page.evaluate(() => window.__tabs[0].close());
    await again.page.waitForFunction(() => document.querySelector('[data-look="wrong"]'));
    assert.match(await again.cell.getAttribute('title'), /No answer/);
    await again.ctx.close();
});

test('worldfootball’s pages say that they have come, and with how much; a browser check says what it is', async () => {
    const H2H = '/match-report/co50/netherlands-eerste-divisie/ma12136399/fc-emmen_helmond-sport/head-to-head/';
    const ctx = await fbrefContext(browser, {
        [`${WF}/matches-today/dn2026-12-14/`]: 'wf-today-2026-12-14.html',
        [`${WF}${H2H}`]: 'wf-h2h-emmen-helmond.html',
    });
    const seen = async path => {
        const { page } = await open(ctx, WF + path);
        const { url, count, check } = await gmGet(page, 'fbt_worldfootballVisit');
        await page.close();
        return { url, count, check };
    };
    assert.deepEqual(await seen('/matches-today/dn2026-12-14/'), { url: '/matches-today/dn2026-12-14/', count: 77, check: false });
    assert.deepEqual(await seen(H2H), { url: H2H, count: 52, check: false });
    const other = '/matches-today/dn2026-12-15/'; // not a saved page: something else comes, as with a browser check
    assert.deepEqual(await seen(other), { url: other, count: 0, check: true });
    await ctx.close();
});
