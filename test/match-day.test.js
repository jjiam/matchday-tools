// The match's own day number on head-to-head pages, under the xG card: exact number, power number and power date.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, settled, gmSet } from './helpers/browser.js';

const WF = 'https://www.worldfootball.net';
const H2H = '/match-report/co50/netherlands-eerste-divisie/ma12136399/fc-emmen_helmond-sport/head-to-head/';
const EMMEN = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const NEVER_MET = '/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History';
const ROUTES = {
    [EMMEN]: 'matchup-helmond-emmen.html',
    [NEVER_MET]: 'matchup-braga-egnatia.html',
    [WF + H2H]: 'wf-h2h-emmen-helmond.html',
};

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const words = async page => (await page.locator('#fd-day').innerText()).replace(/\s+/g, ' ').trim();
// What Analyze Exact Date says for a day: [team, wins, draws, losses] of both.
const analysed = async (page, day) => {
    await page.click('#fd-btn');
    await page.fill('#fd-input', String(day));
    await page.click('#fd-analyze-exact-btn');
    return page.$$eval('.fd-team-card', cards =>
        cards.map(c => [
            c.querySelector('.fd-team-name').textContent,
            ...['Wins', 'Draws', 'Losses'].map(k => Number(c.innerText.match(new RegExp(`(\\d+) ${k}`))[1])),
        ]),
    );
};

const NOT_READ = 'Power date and power no. not read yet: click ⚡ Power dates on the day’s matches page.';

test('the match’s day: a message until its meetings are read; then the values of the day’s matches page', async () => {
    const team = (id, name) => ({ id, name, path: `/en/squads/${id}/${name.replace(' ', '-')}-Stats` });
    // Counted by hand in both saved pages: the meetings on the day of the month, and those of them in the match's month.
    for (const [date, onDay, onDate] of [
        ['2027-02-13', 4, 2],
        ['2027-01-03', 2, 0],
        ['2027-01-14', 1, 0],
        ['2027-01-20', 0, 0],
    ]) {
        const day = Number(date.slice(8));
        const links = {
            home: team('01888db1', 'Emmen'),
            away: team('9eb5fbc7', 'Helmond Sport'),
            utc: Date.parse(`${date}T19:00:00Z`),
            date,
        };
        const prepare = p => gmSet(p, 'fbt_teamLinks', { '01888db1/9eb5fbc7': { ...links, at: Date.parse('2026-12-14T08:00:00Z') } });
        const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-14T09:00:00' });
        await (await open(ctx, WF + H2H)).page.close();
        const { page, errors } = await open(ctx, 'https://fbref.com' + EMMEN, { before: prepare });
        await settled(page, 500);
        assert.equal(await words(page), NOT_READ);
        assert.equal(await page.locator('#fd-day a').getAttribute('href'), `https://fbref.com/en/matches/${date}`);
        assert.equal(await page.locator('#fd-xg > #fd-day:last-child').count(), 1, 'under the xG card');

        // Analyze takes worldfootball's list for this pair, as the reading does; the values follow by themselves.
        const teams = await analysed(page, day);
        // Violentmonkey tells the page of every saved change; the test browser only notes who listens.
        await page.evaluate(() => window.__heard.filter(([key]) => key === 'fbt_worldfootballLists').forEach(([key, fn]) => fn(key)));
        const [, won, drawn, lost] = teams[0] || ['', 0, 0, 0]; // no cards without a match
        assert.equal(won + drawn + lost, onDay);
        const holder = teams.find(([, w, , l]) => w && !l);
        const power = holder ? `${holder[0]} ${holder[1]}W${holder[2] ? ` ${holder[2]}D` : ''}` : '–';
        const matches = n => (n ? ` (${n} ${n === 1 ? 'match' : 'matches'})` : '');
        const wanted = `Exact no. ${day}${matches(onDay)} ${power} Power date ${date.slice(5)}${matches(onDate) || ' –'}`;
        assert.equal(await words(page), wanted);
        const listed = await page.locator('#fd-day > span').first().getAttribute('title');
        assert.equal(listed ? listed.split('\n').length : 0, onDay, 'hovering lists them');
        assert.deepEqual(errors, []);
        await ctx.close();
    }
});

test('⚙️ xG off: the message is under the average', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-17T09:00:00' });
    const off = page => gmSet(page, 'fbt_xgSettings', { show: 'off' });
    const { page, errors } = await open(ctx, 'https://fbref.com' + NEVER_MET, { before: off });
    await settled(page, 400);
    assert.equal(await words(page), NOT_READ);
    assert.equal(await page.locator('#fd-form > .fd-h2h-avg + #fd-day').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
});
