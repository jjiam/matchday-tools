// The match's own day number on head-to-head pages, under the xG card: exact number and power number.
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

test('exact and power number of the match’s day, as Analyze Exact Date shows them; both sites when both are read', async () => {
    const team = (id, name) => ({ id, name, path: `/en/squads/${id}/${name.replace(' ', '-')}-Stats` });
    let holders = 0;
    for (const [day, both] of [
        [3, false],
        [3, true],
        [12, true],
        [20, true],
    ]) {
        // Opened for a match on that day of January.
        const date = `2027-01-${String(day).padStart(2, '0')}`;
        const links = {
            home: team('01888db1', 'Emmen'),
            away: team('9eb5fbc7', 'Helmond Sport'),
            utc: Date.parse(`${date}T19:00:00Z`),
            date,
        };
        const prepare = p => gmSet(p, 'fbt_teamLinks', { '01888db1/9eb5fbc7': { ...links, at: Date.parse('2026-12-14T08:00:00Z') } });
        const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-14T09:00:00' });
        if (both) await (await open(ctx, WF + H2H)).page.close();
        const { page, errors } = await open(ctx, 'https://fbref.com' + EMMEN, { before: prepare });
        await settled(page, 500);
        const text = await words(page);
        const teams = await analysed(page, day);
        const [, won, drawn, lost] = teams[0] || ['', 0, 0, 0]; // no cards without a match
        const count = won + drawn + lost;
        const holder = teams.find(([, w, , l]) => w && !l);
        const power = holder ? `${holder[0]} ${holder[1]}W${holder[2] ? ` ${holder[2]}D` : ''}` : '–';
        if (holder) holders++;
        const matches = `${count} ${count === 1 ? 'match' : 'matches'}${both ? '' : ' · FBref only'}`;
        assert.equal(text, `Exact no. ${day} (${matches}) Power no. ${day} ${power}`);
        assert.equal(await page.locator('#fd-xg > #fd-day:last-child').count(), 1, 'under the xG card');
        const listed = await page.locator('#fd-day .fd-day-exact').getAttribute('title');
        assert.equal(listed ? listed.split('\n').length : 0, count, 'hovering lists them');
        assert.deepEqual(errors, []);
        await ctx.close();
    }
    assert.ok(holders > 0);
});

test('⚙️ xG off: under the average; teams that never met: no match, and nobody holds the number', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-17T09:00:00' });
    const off = page => gmSet(page, 'fbt_xgSettings', { show: 'off' });
    const { page, errors } = await open(ctx, 'https://fbref.com' + NEVER_MET, { before: off });
    await settled(page, 400);
    assert.equal(await words(page), 'Exact no. 17 (0 matches · FBref only) Power no. 17 –');
    assert.equal(await page.locator('#fd-form > .fd-h2h-avg + #fd-day').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
});
