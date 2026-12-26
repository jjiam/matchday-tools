// Spatial Domination (src/domain/spatial): the numbers, and the box above FBref's match table.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open } from './helpers/browser.js';
import { meeting } from '../src/domain/past-meetings/meeting.js';
import { formScore } from '../src/domain/form/form-score.js';
import { lastMeetings, spatial } from '../src/domain/spatial/spatial.js';

const MATCHUP = '/en/stathead/matchup/teams/e4a775cb/8ef52968/Nottingham-Forest-vs-Sunderland-History';
const NEVER_MET = '/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History';
const TABS = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const ROUTES = {
    [TABS]: 'matchup-helmond-emmen.html',
    [MATCHUP]: 'matchup-sunderland-forest.html',
    [NEVER_MET]: 'matchup-braga-egnatia.html',
};

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});
const openPage = async path => {
    const ctx = await fbrefContext(browser, ROUTES);
    return { ctx, ...(await open(ctx, 'https://fbref.com' + path)) };
};

const list = [
    ['2019-12-17', 'A', 'B', '2–1'],
    ['2020-03-08', 'B', 'A', '0–0'],
    ['2018-12-26', 'B', 'A', '3–1'],
    ['2021-05-17', 'A', 'B', '1–0'],
    ['2022-12-05', 'A', 'B', '4–4'],
].map(([dateStr, home, away, score]) => meeting({ dateStr, home, away, score }));
const dates = ms => ms.map(m => m.dateStr);

test('Spatial: the wins of each team and the draws, as counts and weighted, whatever the order they come in', () => {
    // Newest first: 2022 draw, 2021 A, 2020 draw, 2019 A, 2018 B → 0.28, 0.24, 0.20, 0.16, 0.12.
    const all = { count: 5, wins: [2, 1], draws: 2, weighted: { wins: [40, 12], draws: 48 } };
    assert.deepEqual(spatial(list, ['A', 'B']), all);
    assert.deepEqual(spatial([...list].reverse(), ['A', 'B']), all);
    assert.deepEqual(spatial(list.slice(2, 3), ['A', 'B']), { count: 1, wins: [0, 1], draws: 0, weighted: { wins: [0, 100], draws: 0 } });
    // Two: the newer counts 7, the older 3.
    assert.deepEqual(spatial(list.slice(2, 4), ['A', 'B']).weighted, { wins: [70, 30], draws: 0 });
    assert.deepEqual(spatial([], ['A', 'B']), { count: 0, wins: [0, 0], draws: 0, weighted: null });
});

test('Spatial: weighted for five as the Form score weights them', () => {
    const results = { A: 'W', B: 'L', Draw: 'D' };
    const oldestFirst = [...list].sort((a, b) => a.time - b.time);
    const { wins, draws } = spatial(list, ['A', 'B']).weighted;
    assert.equal(formScore(oldestFirst.map(m => results[m.winner])), (wins[0] + draws / 2) / 100);
});

test('Spatial any: the last 5 meetings, newest first; all of them when there are fewer', () => {
    const more = [...list, meeting({ dateStr: '1999-01-01', home: 'A', away: 'B', score: '1–0' })];
    assert.deepEqual(dates(lastMeetings(more)), ['2022-12-05', '2021-05-17', '2020-03-08', '2019-12-17', '2018-12-26']);
    assert.equal(lastMeetings(list.slice(0, 2)).length, 2);
});

test('Spatial: the last 5 games always, and the rows left by FBref’s "Show Only Selected Rows" until all are shown again', async () => {
    const { ctx, page, errors } = await openPage(MATCHUP);
    // What FBref's script does (sr_st_statline_rowHighlight, sr_st_statline_rowSelect).
    const pick = wanted =>
        page.evaluate(which => {
            for (const row of document.querySelectorAll('table.stats_table tbody tr'))
                row.classList.toggle('rowSum', which === 'all' || which.some(d => row.textContent.includes(d)));
        }, wanted);
    const isolate = on => page.evaluate(v => document.querySelector('table.stats_table').classList.toggle('isolate', v), on);
    const words = async () => (await page.locator('#fd-spatial .fd-sp-paper').innerText()).replace(/\s+/g, ' ').trim();
    const HEAD = 'COUNT 🧪 WEIGHTED Nottingham Sunderland Draw Nottingham Sunderland Draw';
    // Newest first: draw, Nottingham, Sunderland, Nottingham, draw.
    const ANY = 'Spatial any (last 5 games) 2 1 2 40% 20% 40%';

    await pick('all'); // the fixture still to be played as well
    assert.equal(await words(), `${HEAD} ${ANY}`, 'picked only: not yet');
    await isolate(true);
    const all = await words();
    assert.match(all, /Draw Spatial exact \(6 selected rows\) 2 2 2 \d+% \d+% \d+% Spatial any/);
    assert.ok(all.startsWith(HEAD) && all.endsWith(ANY));
    await isolate(false);
    assert.equal(await words(), `${HEAD} ${ANY}`);
    await pick(['1903-12-13']);
    await isolate(true);
    assert.equal(await words(), `${HEAD} Spatial exact (1 selected row) 1 0 0 100% 0% 0% ${ANY}`);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Spatial stands right above the match table, without a click; Day Numbers and Astro open above it', async () => {
    const { ctx, page, errors } = await openPage(MATCHUP);
    const order = () =>
        page.$$eval('#fd-spatial, #fd-dashboard, #fd-astro, table.stats_table', all => all.slice(0, 4).map(e => e.id || 'table'));
    const above = () => page.$eval('#fd-spatial', box => box.nextElementSibling.matches('table.stats_table'));
    assert.equal(await page.locator('#fd-spatial').isVisible(), true);
    assert.equal(await above(), true);
    await page.click('#fd-btn');
    await page.click('#fd-astro-btn');
    await page.locator('#fd-astro').waitFor();
    assert.deepEqual((await order()).slice(0, 3), ['fd-astro', 'fd-dashboard', 'fd-spatial']);
    assert.equal(await above(), true);
    assert.equal(await page.locator('#fd-dashboard .fd-sp').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Spatial moves along to the table of the FBref tab that is opened, and back; panels stay above it', async () => {
    const { ctx, page, errors } = await openPage(TABS);
    // Opens a tab as FBref does: its container gets the class current, and only that one is shown.
    const openTab = async name => {
        await page.addStyleTag({ content: '#switcher_games_history > :not(.current) { display: none }' });
        await page.evaluate(id => {
            for (const part of document.querySelectorAll('#switcher_games_history > *')) part.classList.toggle('current', part.id === id);
        }, `div_games_history_${name}`);
    };
    const under = () => page.$eval('#fd-spatial', box => box.nextElementSibling.id);
    const words = await page.locator('#fd-spatial').innerText();
    await openTab('all');
    assert.equal(await under(), 'games_history_all');
    for (const name of ['team_1_win', 'tie', 'team_2_win']) {
        await openTab(name);
        assert.equal(await under(), `games_history_${name}`);
        assert.equal(await page.locator('#fd-spatial').isVisible(), true);
        assert.equal(await page.locator('#fd-spatial').innerText(), words, 'the same numbers on every tab');
    }
    await openTab('all');
    assert.equal(await under(), 'games_history_all');
    await page.click('#fd-btn');
    assert.equal(await page.$eval('#fd-dashboard', panel => panel.nextElementSibling.id), 'fd-spatial');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Spatial: no box when the teams have never met', async () => {
    const { ctx, page, errors } = await openPage(NEVER_MET);
    await page.locator('#fd-form').waitFor();
    assert.equal(await page.locator('#fd-spatial').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});
