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
        // The script's long waits (8 seconds and more) pass 20 times as fast.
        const wait = window.setTimeout.bind(window);
        window.setTimeout = /** @type {any} */ ((fn, ms, ...rest) => wait(fn, ms >= 8000 ? ms / 20 : ms, ...rest));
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

const wrong = page => page.waitForFunction(() => document.querySelector('[data-look="wrong"]'));
const heldNow = page => page.waitForFunction(() => document.querySelector('[data-look="held"]'));

test('a browser check that passes by itself: nothing is asked of you', async () => {
    const { ctx, page, cell } = await openDay(ready);
    await cell.click();
    await waitFor(page, 1);
    await visit(page, LIST.url, 0, true);
    assert.deepEqual(await look(cell), ['reading', '⏳']);
    await listComes(page);
    await page.waitForFunction(() => document.querySelector('[data-look="done"]'));
    await page.waitForTimeout(700); // longer than the script waits for that
    assert.match(await bar(page), /ready/);
    assert.equal((await tabs(page)).length, 1);
    await ctx.close();
});

test('a browser check that stays: the reading is held; the check opens in front, and once passed it goes on', async () => {
    const { ctx, page, errors, cell } = await openDay(ready);
    await cell.click();
    await waitFor(page, 1);
    await visit(page, LIST.url, 0, true);
    await heldNow(page);
    assert.match(await bar(page), /⏸ worldfootball asks for a browser check/);
    assert.equal((await tabs(page))[0].closed, false);
    await page.getByRole('button', { name: 'Open the check' }).click();
    assert.deepEqual(await tabs(page), [
        { url: `${WF}${LIST.url}`, front: false, closed: true },
        { url: `${WF}${LIST.url}`, front: true, closed: false },
    ]);
    await visit(page, LIST.url, 0, true); // the check itself, in front now
    await listComes(page);
    await page.waitForFunction(() => document.querySelector('[data-look="done"]'));
    assert.deepEqual(await look(cell), ['done', '✓ 2']);
    assert.equal((await tabs(page))[1].closed, true);
    assert.match(await bar(page), /ready/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('no answer, or its tab closed: held as well; Stop gives up and leaves the row as it was', async () => {
    const { ctx, page, errors, cell } = await openDay(ready);
    await cell.click();
    await waitFor(page, 1);
    await heldNow(page);
    assert.match(await bar(page), /doesn’t answer/);
    await cell.click(); // as the button in the line above
    await page.evaluate(() => window.__tabs[1].close());
    await heldNow(page);
    assert.match(await bar(page), /tab was closed/);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    assert.deepEqual(await look(cell), ['none', 'read']);
    assert.match(await bar(page), /ready/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the warm-up tab closed by hand: nothing is held, and nothing is read', async () => {
    const { ctx, page, cell } = await openDay();
    await cell.click();
    await page.click('.fd-ask-yes');
    await waitFor(page, 1);
    await page.evaluate(() => window.__tabs[0].close());
    await page.waitForFunction(() => /not visited yet/.test(document.querySelector('#fd-warm').textContent));
    assert.deepEqual(await look(cell), ['none', 'read']);
    await ctx.close();
});

test('no meetings on the page, and a match that is not recognised: ⚠, which opens the page by hand', async () => {
    const { ctx, page, errors, cell } = await openDay(ready);
    await cell.click();
    await waitFor(page, 1);
    await visit(page, LIST.url, 0);
    await wrong(page);
    assert.match(await cell.getAttribute('title'), /No past meetings/);
    assert.match(await bar(page), /ready/, 'worldfootball has answered');
    await cell.click();
    assert.deepEqual((await tabs(page))[1], { url: `${WF}${LIST.url}`, front: true, closed: false });
    const detour = await gmGet(page, 'fbt_worldfootballDetour');
    assert.equal(detour.pairKey, PAIR);
    assert.equal(detour.wfMatchId, '777');
    assert.match(detour.fbrefUrl, /^\/en\/stathead\/matchup\/teams\/69d84c29\/3ae11b52\/.*#fbref-tools-dd$/);
    // The page by hand saves the list for this pair: the row follows.
    await fromOtherTab(page, 'fbt_worldfootballLists', { 'te1/te2': { ...LIST, at: KO, fbrefPairs: [PAIR] } });
    assert.deepEqual(await look(cell), ['done', '✓ 2']);

    // Another row, not in the day's list: found out without a tab; by hand the day's list opens.
    await page.locator('.fd-hist-col button[data-look="none"]').first().click();
    await wrong(page);
    assert.equal((await tabs(page)).length, 2);
    await page.locator('.fd-hist-col button[title*="not recognised"]').click();
    assert.equal((await tabs(page))[2].url, DAY_URL);
    assert.deepEqual(errors, []);
    await ctx.close();
});

// ── A whole league ──
const LEAGUE_DAY = '/en/matches/2026-12-16';
const openLeague = async () => {
    const ctx = await fbrefContext(browser, { [LEAGUE_DAY]: 'daily-2026-12-16.html' }, { now: '2026-12-16T09:00:00' });
    const { page, errors } = await open(ctx, `https://fbref.com${LEAGUE_DAY}`, { before: withTabs });
    await settled(page, 500);
    // worldfootball's list of the day has every match of the page.
    const games = await page.$$eval('table.stats_table tbody tr', rows =>
        rows.flatMap((row, i) => {
            const text = stat => (row.querySelector(`[data-stat="${stat}"]`) || { textContent: '' }).textContent.trim();
            const time = row.querySelector('.venuetime[data-venue-epoch]');
            const [h, a] = [text('home_team'), text('away_team')];
            if (!h || !a || !time) return [];
            const id = String(1000 + i);
            return [
                {
                    id,
                    t: Number(time.dataset.venueEpoch) * 1000,
                    tk: true,
                    h,
                    a,
                    hs: h,
                    as: a,
                    c: '',
                    u: `/match-report/co1/x/ma${id}/a_b/`,
                },
            ];
        }),
    );
    const at = await page.evaluate(() => Date.now());
    await fromOtherTab(page, 'fbt_worldfootballDays', { '2026-12-16': { at, games } });
    await visit(page, '/matches-today/dn2026-12-16/', games.length);
    return { ctx, page, errors };
};
// The page the last tab asked for comes, with one meeting.
const pageComes = async page => {
    const url = new URL((await tabs(page)).at(-1).url).pathname;
    const id = url.match(/\/ma(\d+)\//)[1];
    const at = await page.evaluate(() => Date.now());
    const teams = [
        { id: `h${id}`, name: 'H' },
        { id: `a${id}`, name: 'A' },
    ];
    const matches = [{ id: '1', date: '2019-12-16', home: `h${id}`, away: `a${id}`, hg: 1, ag: 0, comp: '' }];
    const lists = (await gmGet(page, 'fbt_worldfootballLists')) || {};
    await fromOtherTab(page, 'fbt_worldfootballLists', { ...lists, [`h${id}/a${id}`]: { teams, matches, url, at, fbrefPairs: [] } });
    await visit(page, url, 1);
};
const headed = async page => {
    const buttons = page.locator('.fd-league-history');
    const all = await buttons.allInnerTexts();
    const n = all.findIndex(text => Number(text.split('· ')[1]) >= 3);
    const heading = page.locator('h2', { has: buttons }).nth(n);
    await heading.evaluate(h => h.setAttribute('data-first', '')); // it loses its button at the end
    return { text: all[n], heading: page.locator('h2[data-first]') };
};

test('a league: its matches are read one after another; a check holds them all and none is lost; done at the end', async () => {
    const { ctx, page, errors } = await openLeague();
    const { text, heading } = await headed(page);
    const n = Number(text.split('· ')[1]);
    const label = async () => (await heading.locator('.fd-league-history').allInnerTexts()).join(' | ');
    await heading.locator('.fd-league-history').click();
    await waitFor(page, 1);
    assert.equal(await label(), `History · 0 of ${n} | stop`);
    assert.equal(await page.locator('[data-look="waiting"]').count(), n - 1);
    await pageComes(page);
    await waitFor(page, 2);
    assert.equal(await label(), `History · 1 of ${n} | stop`);

    await visit(page, new URL((await tabs(page))[1].url).pathname, 0, true);
    await heldNow(page);
    assert.equal(await page.locator('[data-look="waiting"]').count(), n - 2, 'the others still wait');
    assert.equal(await label(), `History · 1 of ${n} | ⏸ Open the check | stop`, 'where the league is, too');
    await heading.getByRole('button', { name: 'Open the check' }).click();
    await waitFor(page, 3);
    for (let i = 3; i <= n + 1; i++) {
        await waitFor(page, i);
        await pageComes(page);
    }
    await page.waitForFunction(count => document.querySelectorAll('[data-look="done"]').length === count, n);
    await page.waitForFunction(() => !document.querySelector('[data-look="reading"], [data-look="waiting"]'));
    assert.equal(await label(), '', 'nothing left to read');
    assert.equal((await tabs(page)).filter(tab => !tab.closed).length, 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('stop ends a league and keeps what has been read; another league queued behind it goes on', async () => {
    const { ctx, page, errors } = await openLeague();
    const { heading } = await headed(page);
    await heading.locator('.fd-league-history').click();
    await waitFor(page, 1);
    await pageComes(page);
    await waitFor(page, 2);
    const other = page.locator('h2:not([data-first])', { has: page.locator('.fd-league-history') }).first();
    const total = Number((await other.innerText()).match(/History · (\d+)/)[1]);
    await other.locator('.fd-league-history').click();
    assert.match(await other.innerText(), new RegExp(`History · 0 of ${total}`));
    await page.locator('h2[data-first]').getByRole('button', { name: 'stop' }).click();
    assert.match(await page.locator('h2[data-first]').innerText(), /History · \d+$/);
    assert.equal(await page.locator('[data-look="done"]').count(), 1);
    assert.equal((await tabs(page))[1].closed, true);
    await waitFor(page, 3);
    assert.match(await other.innerText(), new RegExp(`History · 0 of ${total}`));
    assert.deepEqual(errors, []);
    await ctx.close();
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
