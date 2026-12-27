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

// FBref's head-to-head page of any pair: these meetings [date, home, score, away].
const fbrefPage = meetings => {
    const cells = ([date, home, score, away]) =>
        Object.entries({ date, home_team: home, score, away_team: away }).map(([stat, text]) => `<td data-stat="${stat}">${text}</td>`);
    const rows = meetings.map(m => `<tr>${cells(m).join('')}</tr>`).join('');
    return `<title>A vs. B Historical Head-to-Head | FBref.com</title><table class="stats_table"><tbody>${rows}</tbody></table>`;
};
const serveFBref = async (ctx, answer) => {
    ctx.__asked = [];
    await ctx.route('https://fbref.com/en/stathead/matchup/teams/**', route => {
        ctx.__asked.push(new URL(route.request().url()).pathname);
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', ...answer });
    });
};
// Two meetings worldfootball has too, and an older one that only FBref has.
const BOTH = [
    ['2019-12-17', 'Braga', '2–1', 'FK Egnatia'],
    ['2018-08-02', 'FK Egnatia', '0–1', 'Braga'],
];
const OLDER = ['2010-03-17', 'Braga', '1–0', 'FK Egnatia'];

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
        // The script's long waits (2 seconds and more) pass 20 times as fast.
        const wait = window.setTimeout.bind(window);
        window.setTimeout = /** @type {any} */ ((fn, ms, ...rest) => wait(fn, ms >= 2000 ? ms / 20 : ms, ...rest));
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
const visit = async (page, url, count, problem = '') =>
    fromOtherTab(page, 'fbt_worldfootballVisit', { at: await page.evaluate(() => Date.now()), url, count, problem });
const dayComes = async (page, games = [GAME]) => {
    await fromOtherTab(page, 'fbt_worldfootballDays', { '2026-12-17': { at: KO, games } });
    await visit(page, '/matches-today/dn2026-12-17/', games.length);
};
const listComes = async page => {
    const at = await page.evaluate(() => Date.now());
    await fromOtherTab(page, 'fbt_worldfootballLists', { 'te1/te2': { ...LIST, at, fbrefPairs: [] } });
    await visit(page, LIST.url, 2);
};
const openDay = async (prepare = null, answer = { body: fbrefPage([...BOTH, OLDER]) }) => {
    const ctx = await fbrefContext(browser, { [DAY]: 'daily-2026-12-17.html' }, { now: '2026-12-17T14:30:00' });
    await serveFBref(ctx, answer);
    const first = async page => {
        await withTabs(page);
        if (prepare) await prepare(page);
    };
    const { page, errors } = await open(ctx, `https://fbref.com${DAY}`, { before: first });
    await settled(page, 500);
    const row = page.locator('tr', { has: page.locator('a[href*="/teams/69d84c29/3ae11b52/"]') }).first();
    return { ctx, page, errors, cell: row.locator('.fd-hist-col button'), power: row.locator('td.fd-power-no') };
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
    await visit(page, '/matches-today/dn2026-12-17/', 0, 'check');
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
    await page.waitForFunction(() => document.querySelector('[data-look="done"], [data-look="power"]'));
    assert.deepEqual(await look(cell), ['power', '⚡ 1']);
    assert.equal((await tabs(page))[1].closed, true);
    assert.deepEqual((await gmGet(page, 'fbt_worldfootballLists'))['te1/te2'].fbrefPairs, [PAIR], 'for its FBref page');
    assert.deepEqual(errors, []);
    await ctx.close();
});

const ready = async page => {
    const at = await page.evaluate(() => Date.now());
    await gmSet(page, 'fbt_worldfootballDays', { '2026-12-17': { at, games: [GAME] } });
    await gmSet(page, 'fbt_worldfootballVisit', { at, url: '/matches-today/dn2026-12-17/', count: 1, problem: '' });
};

test('a list saved already is used without opening a tab', async () => {
    const { ctx, page, cell } = await openDay(async p => {
        await ready(p);
        const at = await p.evaluate(() => Date.now());
        await gmSet(p, 'fbt_worldfootballLists', { 'te1/te2': { ...LIST, at, fbrefPairs: [] } });
    });
    await cell.click();
    await page.waitForFunction(() => document.querySelector('[data-look="done"], [data-look="power"]'));
    assert.deepEqual(await look(cell), ['power', '⚡ 1']);
    assert.deepEqual(await tabs(page), []);
    await ctx.close();
});

const KEPT = (at, meetings) => ({
    at,
    teams: ['Braga', 'FK Egnatia'],
    matches: meetings.map(([dateStr, home, score, away]) => ({ dateStr, home, away, score })),
});
const wrong = page => page.waitForFunction(() => document.querySelector('[data-look="wrong"]'));

for (const [problem, title] of [
    ['check', 'worldfootball asks for a browser check'],
    ['blocked', 'worldfootball has blocked you for now'],
])
    test(`Cloudflare's page in the background (${problem}): the reading stops, a message says so, and the page opens in front`, async () => {
        const { ctx, page, errors, cell } = await openDay(ready);
        await cell.click();
        await waitFor(page, 1);
        await page.locator('.fd-hist-col button[data-look="none"]').first().click(); // another one waits
        await visit(page, LIST.url, 0, problem);
        await page.locator('.fd-ask').waitFor();
        assert.match(await page.locator('.fd-ask').innerText(), new RegExp(`^${title}\\s+The reading has stopped`));
        assert.deepEqual(await tabs(page), [
            { url: `${WF}${LIST.url}`, front: false, closed: true },
            { url: `${WF}${LIST.url}`, front: true, closed: false },
        ]);
        assert.equal(await page.locator('.fd-ask button').count(), 1);
        await page.click('.fd-ask-yes');
        assert.match(await bar(page), new RegExp(title));
        assert.deepEqual(await look(cell), ['none', 'read']);
        assert.equal(await page.locator('[data-look="waiting"], [data-look="reading"], [data-look="wrong"]').count(), 0);

        // The owner has passed it: the page there saved its list, and a click uses it without another page.
        await listComes(page);
        assert.match(await bar(page), /ready/);
        await cell.click();
        await page.waitForFunction(() => document.querySelector('[data-look="done"], [data-look="power"]'));
        assert.equal((await tabs(page)).length, 2);
        assert.deepEqual(errors, []);
        await ctx.close();
    });

test('no answer, or its tab closed: ⚠ on that row, and the next match is read', async () => {
    const { ctx, page, errors } = await openLeague();
    const { text, heading } = await headed(page);
    const n = Number(text.split('· ')[1]);
    await heading.getByRole('button', { name: 'Power dates' }).click();
    await waitFor(page, 2); // the first one was not answered
    await wrong(page);
    assert.match(await page.locator('[data-look="wrong"]').getAttribute('title'), /No answer/);
    await page.evaluate(() => window.__tabs[1].close());
    await waitFor(page, 3);
    assert.equal(await page.locator('[data-look="wrong"]').count(), 2);
    await pageComes(page);
    await page.waitForFunction(() => document.querySelector('[data-look="done"], [data-look="power"]'));
    assert.match(await heading.innerText(), new RegExp(`⚡ Power dates · 3 of ${n}`));
    assert.equal(await page.locator('.fd-ask').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a tab that can’t be opened: ⚠ on that row, and the reading goes on instead of getting stuck', async () => {
    const { ctx, page, errors, cell } = await openDay(ready);
    await page.evaluate(() => {
        const works = window.GM_openInTab;
        window.GM_openInTab = () => {
            window.GM_openInTab = works; // refused once
            throw new Error('refused');
        };
    });
    await cell.click();
    await page.waitForFunction(() => document.querySelector('[data-look="wrong"]'), null, { timeout: 4000 });
    assert.equal(await page.locator('#fd-warm button').first().isDisabled(), false);
    await cell.click(); // by hand
    assert.equal((await tabs(page))[0].front, true);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('something unexpected while reading: ⚠ on that row, a click tries again, and the others are read', async () => {
    const { ctx, page, cell } = await openDay(async p => {
        await ready(p);
        await p.evaluate(() => {
            const get = window.GM_getValue;
            window.__broken = false;
            window.GM_getValue = (key, ...rest) => {
                if (window.__broken && key === 'fbt_worldfootballLists') {
                    window.__broken = false; // once
                    throw new Error('storage');
                }
                return get(key, ...rest);
            };
        });
    });
    await cell.click();
    await waitFor(page, 1);
    await page.evaluate(() => (window.__broken = true));
    await visit(page, LIST.url, 2);
    await page.waitForFunction(() => document.querySelector('[data-look="wrong"]'), null, { timeout: 4000 });
    assert.match(await cell.getAttribute('title'), /unexpected/);
    await cell.click();
    await waitFor(page, 2);
    await listComes(page);
    await page.waitForFunction(() => document.querySelector('[data-look="power"]'), null, { timeout: 4000 });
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
    // The page by hand saves the list for this pair, and the head-to-head page FBref's meetings: the row follows.
    const at = KO;
    await fromOtherTab(page, 'fbt_worldfootballLists', { 'te1/te2': { ...LIST, at, fbrefPairs: [PAIR] } });
    await fromOtherTab(page, 'fbt_fbrefMeetings', { [PAIR]: KEPT(at, BOTH) });
    assert.deepEqual(await look(cell), ['power', '⚡ 1']);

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
    await serveFBref(ctx, { body: fbrefPage([]) });
    const { page, errors } = await open(ctx, `https://fbref.com${LEAGUE_DAY}`, { before: withTabs });
    await settled(page, 500);
    // worldfootball's list of the day has every match of the page.
    const games = await page.$$eval('table.stats_table tbody tr', rows =>
        rows.flatMap((row, i) => {
            const text = stat => (row.querySelector(`[data-stat="${stat}"] a`) || { textContent: '' }).textContent.trim(); // without the country's code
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
    const { h, a } = (await gmGet(page, 'fbt_worldfootballDays'))['2026-12-16'].games.find(g => g.id === id);
    const teams = [
        { id: `h${id}`, name: h },
        { id: `a${id}`, name: a },
    ];
    const matches = [{ id: '1', date: '2019-12-15', home: `h${id}`, away: `a${id}`, hg: 1, ag: 0, comp: '' }];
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

test('a league: its matches are read one after another, until none is left', async () => {
    const { ctx, page, errors } = await openLeague();
    const { text, heading } = await headed(page);
    const n = Number(text.split('· ')[1]);
    const label = async () => (await heading.locator('.fd-league-history').allInnerTexts()).join(' | ');
    await heading.locator('.fd-league-history').click();
    await waitFor(page, 1);
    assert.equal(await label(), `⚡ Power dates · 0 of ${n} | stop`);
    assert.equal(await page.locator('[data-look="waiting"]').count(), n - 1);
    await pageComes(page);
    await waitFor(page, 2);
    assert.equal(await label(), `⚡ Power dates · 1 of ${n} | stop`);

    for (let i = 2; i <= n; i++) {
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
    const total = Number((await other.innerText()).match(/⚡ Power dates · (\d+)/)[1]);
    await other.locator('.fd-league-history').click();
    assert.match(await other.innerText(), new RegExp(`⚡ Power dates · 0 of ${total}`));
    await page.locator('h2[data-first]').getByRole('button', { name: 'stop' }).click();
    assert.match(await page.locator('h2[data-first]').innerText(), /⚡ Power dates · \d+$/);
    assert.equal(await page.locator('[data-look="done"]').count(), 1);
    assert.equal((await tabs(page))[1].closed, true);
    await waitFor(page, 3);
    assert.match(await other.innerText(), new RegExp(`⚡ Power dates · 0 of ${total}`));
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('both sites are read and merged: power date and power number, on the row and in the watchlist', async () => {
    const { ctx, page, errors, cell, power } = await openDay(ready);
    const row = page.locator('tr', { has: page.locator('a[href*="/teams/69d84c29/3ae11b52/"]') }).first();
    await row.locator('.fd-save-btn').click();
    const inWatchlist = async () => (await gmGet(page, 'fbt_watchlist'))[0].power;
    assert.equal(await page.locator('th.fd-power-no').first().getAttribute('data-label'), 'Power no. 17');
    await cell.click();
    await waitFor(page, 1);
    await listComes(page);
    await page.waitForFunction(() => document.querySelector('[data-look="power"]'));
    assert.deepEqual(ctx.__asked, ['/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History']);
    assert.deepEqual(await look(cell), ['power', '⚡ 1']);
    assert.equal(await cell.getAttribute('title'), 'Power dates on 17 Dec: 2019 · 3 past meetings');
    // On a 17th: 17 December 2019 (both sites) and 17 March 2010 (FBref's only).
    const holder = () => power.evaluate(td => [...td.children].map(e => e.getAttribute('data-v')).join(''));
    assert.equal(await holder(), 'Braga 2W');
    assert.equal(await power.getAttribute('title'), 'Day 17, no losses\nWon: 2010-03-17 1–0, 2019-12-17 2–1');
    const { url, ...found } = await inWatchlist();
    assert.deepEqual(found, { date: '12-17', count: 1 });
    assert.match(url, /^\/en\/stathead\/matchup\/teams\/69d84c29\/3ae11b52\//);

    // One loss on that day, and nobody holds it; draws alone don't either.
    const at = KO + 1;
    const now = async meetings => {
        await fromOtherTab(page, 'fbt_fbrefMeetings', { [PAIR]: KEPT(at + meetings.length, meetings) });
        return holder();
    };
    assert.equal(await now([...BOTH, OLDER, ['2009-05-17', 'Braga', '1–1', 'FK Egnatia']]), 'Braga 2W 1D');
    assert.equal(await now([...BOTH, OLDER, OLDER, ['2009-05-17', 'Braga', '0–2', 'FK Egnatia']]), '–');
    // With hidden names a code stands there.
    await fromOtherTab(page, 'fbt_hiddenNames', { on: true, secret: 's' });
    await fromOtherTab(page, 'fbt_fbrefMeetings', { [PAIR]: KEPT(at + 9, BOTH) });
    assert.match(await holder(), /^[^ ]{4} 1W$/);
    assert.doesNotMatch(await power.evaluate(td => td.outerHTML), /Braga|Egnatia/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('worldfootball read already: only FBref is asked, without a warm-up; its list for other teams is not used', async () => {
    const { ctx, page, cell, power } = await openDay(
        async p => {
            const at = await p.evaluate(() => Date.now());
            await gmSet(p, 'fbt_worldfootballDays', { '2026-12-17': { at, games: [GAME] } });
            await gmSet(p, 'fbt_worldfootballLists', { 'te1/te2': { ...LIST, at, fbrefPairs: [PAIR] } });
        },
        {
            body: fbrefPage([
                ['2019-12-17', 'Braga', '0–4', 'FK Egnatia'],
                ['2020-01-01', 'Braga', '3–3', 'FK Egnatia'],
            ]),
        },
    );
    assert.deepEqual(await look(cell), ['none', 'read']);
    await cell.click();
    await wrong(page);
    assert.match(await cell.getAttribute('title'), /doesn’t match FBref’s meetings/);
    assert.equal(await power.evaluate(td => td.children.length), 0);
    assert.deepEqual(await tabs(page), []);
    assert.equal(ctx.__asked.length, 1);
    await cell.click();
    assert.match((await tabs(page))[0].url, /^https:\/\/fbref\.com\/en\/stathead\/matchup\/teams\/69d84c29\/3ae11b52\/.*#fbref-tools-dd$/);
    await ctx.close();
});

test('FBref refuses: the reading stops with a message, and nothing more is asked for an hour', async () => {
    const { ctx, page, cell } = await openDay(ready, { status: 429, body: 'rate limit' });
    await cell.click();
    await waitFor(page, 1);
    await page.locator('.fd-hist-col button[data-look="none"]').first().click();
    await listComes(page);
    await page.locator('.fd-ask').waitFor();
    assert.match(await page.locator('.fd-ask').innerText(), /^FBref asks the script to slow down[^]*It can go on at 0?3:30/);
    await page.click('.fd-ask-yes');
    assert.equal(await page.locator('[data-look="waiting"], [data-look="reading"]').count(), 0);
    assert.deepEqual(await look(cell), ['none', 'read']);
    await cell.click();
    await page.locator('.fd-ask').waitFor();
    assert.equal(ctx.__asked.length, 1, 'not asked again');
    await ctx.close();
});

test('FBref asks for a browser check: the head-to-head page opens in front; once passed, a click goes on', async () => {
    const { ctx, page, cell } = await openDay(ready, { status: 403, body: '<title>Just a moment...</title>' });
    await cell.click();
    await waitFor(page, 1);
    await listComes(page);
    await page.locator('.fd-ask').waitFor();
    assert.match(await page.locator('.fd-ask').innerText(), /^FBref asks for a browser check/);
    assert.deepEqual((await tabs(page))[1], {
        url: 'https://fbref.com/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History',
        front: true,
        closed: false,
    });
    await page.click('.fd-ask-yes');
    // Passed: FBref answers again, and no hour has to go by.
    await ctx.route('https://fbref.com/en/stathead/matchup/teams/**', route =>
        route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fbrefPage(BOTH) }),
    );
    await cell.click();
    await page.waitForFunction(() => document.querySelector('[data-look="power"]'));
    await ctx.close();
});

test('worldfootball’s pages say that they have come, and with how much; Cloudflare’s two pages are told apart', async () => {
    const H2H = '/match-report/co50/netherlands-eerste-divisie/ma12136399/fc-emmen_helmond-sport/head-to-head/';
    const ctx = await fbrefContext(browser, {
        [`${WF}/matches-today/dn2026-12-14/`]: 'wf-today-2026-12-14.html',
        [`${WF}${H2H}`]: 'wf-h2h-emmen-helmond.html',
    });
    // Cloudflare's two pages, cut down to what they are recognised by.
    const served = {
        '/matches-today/dn2026-12-15/': '<title>Just a moment...</title><script>window._cf_chl_opt = {};</script>',
        '/matches-today/dn2026-12-16/': '<h1 data-translate="block_headline">Sorry, you have been blocked</h1>',
    };
    for (const [path, body] of Object.entries(served))
        await ctx.route(WF + path, route => route.fulfill({ status: 403, contentType: 'text/html', body }));
    const seen = async path => {
        const { page } = await open(ctx, WF + path);
        const { url, count, problem } = await gmGet(page, 'fbt_worldfootballVisit');
        await page.close();
        assert.equal(url, path);
        return [count, problem];
    };
    assert.deepEqual(await seen('/matches-today/dn2026-12-14/'), [77, '']);
    assert.deepEqual(await seen(H2H), [52, '']);
    assert.deepEqual(await seen('/matches-today/dn2026-12-15/'), [0, 'check']);
    assert.deepEqual(await seen('/matches-today/dn2026-12-16/'), [0, 'blocked']);
    await ctx.close();
});
