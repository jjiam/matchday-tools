// Venue Record (src/domain/venue-record): the numbers, and the box above FBref's match table.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, fixture, open } from './helpers/browser.js';
import { meeting } from '../src/domain/past-meetings/meeting.js';
import { formScore } from '../src/domain/form/form-score.js';
import { atVenue, lastMeetings, recordOf, withoutVenue } from '../src/domain/venue-record/record.js';

const MATCHUP = '/en/stathead/matchup/teams/e4a775cb/8ef52968/Nottingham-Forest-vs-Sunderland-History';
const NEVER_MET = '/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History';
const TABS = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const RENAMED = '/en/stathead/matchup/teams/22222222/33333333/Oxford-United-vs-Doncaster-History';
const ROUTES = {
    [RENAMED]: 'matchup-oxford-doncaster.html',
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

test('Venue Record: the wins of each team and the draws, as counts and weighted, whatever the order they come in', () => {
    // Newest first: 2022 draw, 2021 A, 2020 draw, 2019 A, 2018 B → 0.28, 0.24, 0.20, 0.16, 0.12.
    const all = { count: 5, wins: [2, 1], draws: 2, weighted: { wins: [40, 12], draws: 48 } };
    assert.deepEqual(recordOf(list, ['A', 'B']), all);
    assert.deepEqual(recordOf([...list].reverse(), ['A', 'B']), all);
    assert.deepEqual(recordOf(list.slice(2, 3), ['A', 'B']), { count: 1, wins: [0, 1], draws: 0, weighted: { wins: [0, 100], draws: 0 } });
    // Two: the newer counts 7, the older 3.
    assert.deepEqual(recordOf(list.slice(2, 4), ['A', 'B']).weighted, { wins: [70, 30], draws: 0 });
    assert.deepEqual(recordOf([], ['A', 'B']), { count: 0, wins: [0, 0], draws: 0, weighted: null });
});

test('Venue Record: weighted for five as the Form score weights them', () => {
    const results = { A: 'W', B: 'L', Draw: 'D' };
    const oldestFirst = [...list].sort((a, b) => a.time - b.time);
    const { wins, draws } = recordOf(list, ['A', 'B']).weighted;
    assert.equal(formScore(oldestFirst.map(m => results[m.winner])), (wins[0] + draws / 2) / 100);
});

test('Venue Record, all venues: the last 5 meetings, newest first; all of them when there are fewer', () => {
    const more = [...list, meeting({ dateStr: '1999-01-01', home: 'A', away: 'B', score: '1–0' })];
    assert.deepEqual(dates(lastMeetings(more)), ['2022-12-05', '2021-05-17', '2020-03-08', '2019-12-17', '2018-12-26']);
    assert.equal(lastMeetings(list.slice(0, 2)).length, 2);
});

test('Venue Record, same venue: every meeting there, by FBref’s name for it; those without a venue are told apart', () => {
    const at = (dateStr, home, away, venue) => meeting({ dateStr, home, away, score: '1–0', venue });
    const all = [
        at('1990-01-01', 'A', 'B', ''),
        at('2001-01-01', 'A', 'B', 'Old Park'),
        at('2020-01-01', 'A', 'B', 'New Park'),
        at('2021-01-01', 'B', 'A', ''),
    ];
    assert.deepEqual(dates(atVenue(all, ' new park', 'A')), ['2020-01-01']);
    assert.deepEqual(dates(atVenue(all, 'Elsewhere', 'A')), []);
    assert.deepEqual(dates(withoutVenue(all, 'A')), ['1990-01-01']);
});

test('Venue Record, same venue: one ground written in several ways is one ground; two grounds stay two', () => {
    const at = (venue, home = 'A') => meeting({ dateStr: '2020-01-01', home, away: home === 'A' ? 'B' : 'A', score: '1–0', venue });
    const same = (venue, other, home) => atVenue([at(other, home)], venue, 'A').length === 1;
    for (const [one, other] of [
        ['St Mary’s Stadium', "St. Mary's Stadium"],
        ['The City Ground', 'City Ground'],
        ['Estádio do Dragão', 'Dragão'],
        ['Estádio do Dragão', 'Estadio Do Dragao'],
        ['Stade Pierre-Mauroy', 'Stade Pierre Mauroy'],
        ['Hillsborough', 'Hillsborough Stadium'],
    ]) {
        assert.ok(same(one, other), `${one} = ${other}`);
        assert.ok(same(other, one), `${other} = ${one}`);
    }
    for (const [one, other] of [
        ['Highbury Stadium', 'Emirates Stadium'],
        ['Estadio San Mamés', 'San Mamés Barria'],
        ['Stadium', 'The Stadium'],
        ['Allianz Arena', 'Allianz Stadium'],
    ])
        assert.ok(!same(one, other), `${one} ≠ ${other}`);
    // At the other team's home only the same name counts, however it is spelled.
    assert.ok(!same('Olympic Stadium', 'Olympic', 'B'));
    assert.ok(same('St Mary’s Stadium', "St. Mary's Stadium", 'B'));
});

const HEAD = (a, b) => `Count Weighted (experimental) ${a} ${b} Draw ${a} ${b} Draw`;
const words = async page => (await page.locator('#fd-venue-record').innerText()).replace(/\s+/g, ' ').trim();

test('Venue Record: the venue of the next match, all matches there and the last 5 at all venues', async () => {
    const { ctx, page, errors } = await openPage(TABS);
    // At De Oude Meerdijk: 2 Emmen, 3 Helmond Sport, 3 draws.
    const text = await words(page);
    assert.ok(text.startsWith('Venue Record · De Oude Meerdijk Count'), text);
    const [, helmondFirst] = text.match(/Weighted \(experimental\) (Helmond Sport)?/);
    assert.match(text, helmondFirst ? /Same venue \(8 matches\) 3 2 3 / : /Same venue \(8 matches\) 2 3 3 /);
    assert.match(text, /All venues \(last 5 matches\) \d \d \d \d+% \d+% \d+%$/);
    assert.doesNotMatch(text, /Not counted/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Venue Record: no match at the venue yet; matches of the host without a venue are mentioned', async () => {
    // Newest first at all venues: draw, Nottingham, Sunderland, Nottingham, draw.
    const ALL = 'All venues (last 5 matches) 1 2 2 20% 40% 40%'; // Sunderland is at home: first
    const { ctx, page } = await openPage(MATCHUP);
    assert.equal(
        await words(page),
        `Venue Record · Stadium of Light ${HEAD('Sunderland', 'Nottingham')} Same venue (no matches at this venue) 0 0 0 – – – ${ALL}`,
    );
    await ctx.close();

    // The same page as FBref shows old matches: Roker Park without its name.
    const html = fixture('matchup-sunderland-forest.html').replaceAll('Roker Park', '');
    const other = await fbrefContext(browser, ROUTES);
    await other.route('https://fbref.com' + MATCHUP, route => route.fulfill({ contentType: 'text/html', body: html }));
    const old = await open(other, 'https://fbref.com' + MATCHUP);
    assert.ok((await words(old.page)).endsWith(`${ALL} Not counted: 2 matches hosted by Sunderland, for which FBref gives no venue.`));
    await other.close();
});

test('Venue Record, selected venue: a renamed ground, counted from the rows left by FBref’s "Show Only Selected Rows"', async () => {
    const { ctx, page, errors } = await openPage(RENAMED);
    // What FBref's script does (sr_st_statline_rowHighlight, sr_st_statline_rowSelect).
    const pick = wanted =>
        page.evaluate(name => {
            for (const row of document.querySelectorAll('#games_history_all tbody tr'))
                row.classList.toggle('rowSum', row.textContent.includes(name));
        }, wanted);
    const isolate = on => page.evaluate(v => document.querySelector('#games_history_all').classList.toggle('isolate', v), on);
    const start = await words(page);
    assert.match(start, /^Venue Record · Eco-Power Stadium .*Same venue \(no matches at this venue\)/);
    assert.doesNotMatch(start, /Selected venue/);
    await pick('Keepmoat Stadium');
    assert.equal(await words(page), start, 'picked only: not yet');
    await isolate(true);
    // 2 wins each and a draw.
    assert.match(await words(page), /All venues \(.*?\) .*% Selected venue \(5 matches\) 2 2 1 \d+% \d+% \d+%$/);
    await isolate(false);
    assert.equal(await words(page), start);
    // A fixture still to be played doesn't count.
    await pick('Eco-Power Stadium');
    await isolate(true);
    assert.equal(await words(page), start);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Venue Record: without a venue for the match only the last matches; the row under the cursor is highlighted', async () => {
    const html = fixture('matchup-sunderland-forest.html').replaceAll('Stadium of Light', '');
    const ctx = await fbrefContext(browser, ROUTES);
    await ctx.route('https://fbref.com' + MATCHUP, route => route.fulfill({ contentType: 'text/html', body: html }));
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    const text = await words(page);
    assert.ok(text.startsWith('Venue Record Count'), text);
    assert.doesNotMatch(text, /Same venue|Not counted/);
    const colours = () => page.$$eval('.fd-vr-row > *', all => [...new Set(all.map(e => getComputedStyle(e).backgroundColor))]);
    assert.deepEqual(await colours(), ['rgba(0, 0, 0, 0)']);
    await page.locator('.fd-vr-row > strong').nth(4).hover();
    assert.deepEqual(await colours(), ['rgb(255, 255, 136)'], 'the whole row');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Venue Record is never wider than the match table, also when the table changes', async () => {
    const { ctx, page } = await openPage(MATCHUP);
    const widths = () =>
        page.evaluate(() =>
            ['#fd-venue-record', 'table.stats_table'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().width)),
        );
    for (const width of ['900px', '620px', '1000px']) {
        await page.$eval('table.stats_table', (table, w) => (table.style.cssText = `width:${w};min-width:0;font-size:9px`), width);
        await page.waitForTimeout(100);
        const [box, table] = await widths();
        assert.equal(box, table, width);
    }
    await ctx.close();
});

test('Venue Record stands right above the match table, without a click; Day Numbers and Astro open above it', async () => {
    const { ctx, page, errors } = await openPage(MATCHUP);
    const order = () =>
        page.$$eval('#fd-venue-record, #fd-dashboard, #fd-astro, table.stats_table', all => all.slice(0, 4).map(e => e.id || 'table'));
    const above = () => page.$eval('#fd-venue-record', box => box.nextElementSibling.matches('table.stats_table'));
    assert.equal(await page.locator('#fd-venue-record').isVisible(), true);
    assert.equal(await above(), true);
    await page.click('#fd-btn');
    await page.click('#fd-astro-btn');
    await page.locator('#fd-astro').waitFor();
    assert.deepEqual((await order()).slice(0, 3), ['fd-astro', 'fd-dashboard', 'fd-venue-record']);
    assert.equal(await above(), true);
    assert.equal(await page.locator('#fd-dashboard .fd-vr').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Venue Record moves along to the table of the FBref tab that is opened, and back; panels stay above it', async () => {
    const { ctx, page, errors } = await openPage(TABS);
    // Opens a tab as FBref does: its container gets the class current, and only that one is shown.
    const openTab = async name => {
        await page.addStyleTag({ content: '#switcher_games_history > :not(.current) { display: none }' });
        await page.evaluate(id => {
            for (const part of document.querySelectorAll('#switcher_games_history > *')) part.classList.toggle('current', part.id === id);
        }, `div_games_history_${name}`);
    };
    const under = () => page.$eval('#fd-venue-record', box => box.nextElementSibling.id);
    const same = await page.locator('#fd-venue-record').innerText();
    await openTab('all');
    assert.equal(await under(), 'games_history_all');
    for (const name of ['team_1_win', 'tie', 'team_2_win']) {
        await openTab(name);
        assert.equal(await under(), `games_history_${name}`);
        assert.equal(await page.locator('#fd-venue-record').isVisible(), true);
        assert.equal(await page.locator('#fd-venue-record').innerText(), same, 'the same numbers on every tab');
    }
    await openTab('all');
    assert.equal(await under(), 'games_history_all');
    await page.click('#fd-btn');
    assert.equal(await page.$eval('#fd-dashboard', panel => panel.nextElementSibling.id), 'fd-venue-record');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Venue Record: no box when the teams have never met', async () => {
    const { ctx, page, errors } = await openPage(NEVER_MET);
    await page.locator('#fd-form').waitFor();
    assert.equal(await page.locator('#fd-venue-record').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});
