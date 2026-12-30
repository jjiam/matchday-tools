// The home team of the match the page is about: first and marked with a house, in every part of the head-to-head page.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, fixture, open, settled, gmSet } from './helpers/browser.js';

// Doncaster are at home on 15 December 2026, Oxford United on 13 April 2027. Oxford United comes first in FBref's table.
const PAGE = '/en/stathead/matchup/teams/604617a2/03d10d77/Oxford-United-vs-Doncaster-Rovers-History';
const FILE = 'matchup-oxford-doncaster.html';

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const openPage = async ({ now, prepare, change = html => html }) => {
    const ctx = await fbrefContext(browser, { [PAGE]: FILE }, { now: `${now}T12:00:00` });
    const body = change(fixture(FILE));
    await ctx.route('https://fbref.com' + PAGE, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
    const { page, errors } = await open(ctx, 'https://fbref.com' + PAGE, { before: prepare });
    await page.click('#fd-btn');
    await page.fill('#fd-input', '9');
    await page.click('#fd-analyze-btn');
    await page.locator('.fd-team-card').first().click();
    await page.click('#fd-astro-btn');
    await settled(page, 500);
    return { ctx, page, errors };
};
// The two teams as each part lists them, the marked one with a ⌂.
const teamsIn = page =>
    page.evaluate(() => {
        const name = e => e.textContent.trim() + (getComputedStyle(e, '::after').content.includes('⌂') ? ' ⌂' : '');
        const all = (selector, n = 2) => [...document.querySelectorAll(selector)].slice(0, n).map(name).join(' | ');
        return {
            venueRecord: all('.fd-vr > strong', 6),
            comparing: all('.fd-parsed .fd-team-a, .fd-parsed .fd-team-b'),
            cards: all('.fd-team-name'),
            details: all('.fd-box-title .fd-team-a'),
            average: all('.fd-h2h-row .fd-form-team > span'),
            xg: all('#fd-xg .fd-xg-h > span'),
            astro: all('#fd-astro .fa-grid dd strong > span'),
        };
    });
const both = (home, away) => ({
    venueRecord: `${home} ⌂ | ${away} | Draw | ${home} ⌂ | ${away} | Draw`,
    comparing: `${home} ⌂ | ${away}`,
    cards: `${home} ⌂ | ${away}`,
    details: `${home} ⌂`,
    average: `${home} ⌂ | ${away}`,
    xg: `${home} ⌂`,
    astro: `${home} ⌂`,
});

test('the home team of the next match is first and marked everywhere; it follows the match', async () => {
    for (const [now, home, away] of [
        ['2026-12-14', 'Doncaster', 'Oxford United'],
        ['2027-01-10', 'Oxford United', 'Doncaster'],
    ]) {
        const { ctx, page, errors } = await openPage({ now });
        assert.deepEqual(await teamsIn(page), both(home, away), now);
        // The numbers went along: the card shows this team's own record.
        const wins = await page.$$eval('.fd-team-card', cards =>
            cards.map(c => ['.fd-wtext', '.fd-ltext'].map(s => c.querySelector(s).textContent)),
        );
        assert.deepEqual(wins[0], [...wins[1]].reverse());
        assert.deepEqual(errors, []);
        await ctx.close();
    }
});

test('opened from the day’s matches: that match decides, also when it is not the next one', async () => {
    const team = (id, name, path) => ({ id, name, path: `/en/squads/${id}/${path}-Stats` });
    const links = {
        home: team('604617a2', 'Oxford United', 'Oxford-United'),
        away: team('03d10d77', 'Doncaster', 'Doncaster-Rovers'),
        utc: Date.parse('2027-04-13T18:45:00Z'),
        date: '2027-04-13',
        at: Date.parse('2026-12-14T12:00:00Z'),
    };
    const prepare = page => gmSet(page, 'fbt_teamLinks', { '03d10d77/604617a2': links });
    const { ctx, page } = await openPage({ now: '2026-12-14', prepare });
    const { astro, ...rest } = await teamsIn(page);
    const wanted = both('Oxford United', 'Doncaster');
    delete wanted.astro;
    assert.deepEqual(rest, wanted);
    assert.equal(astro, 'Doncaster ⌂', 'Astro shows its own game, with that game’s home team');
    const form = await page.$$eval('#fd-form .fd-form-row .fd-form-team a', all =>
        all.map(a => [a.textContent, getComputedStyle(a, '::after').content]),
    );
    assert.deepEqual(form, [
        ['Oxford United', '"⌂"'],
        ['Doncaster', 'none'],
    ]);
    await ctx.close();
});

test('no match ahead: the home team is not known; FBref’s order, and no mark but Astro’s', async () => {
    const change = html => html.replace(/<tr[^>]*>(?:(?!<\/tr>)[^])*202[67]-(?:12-15|04-13)(?:(?!<\/tr>)[^])*<\/tr>/g, '');
    const { ctx, page, errors } = await openPage({ now: '2026-12-14', change });
    const { astro, ...rest } = await teamsIn(page);
    assert.doesNotMatch(JSON.stringify(rest), /⌂/);
    assert.equal(rest.cards, 'Oxford United | Doncaster');
    assert.match(astro, /⌂$/, 'the previous game’s home team');
    assert.deepEqual(errors, []);
    await ctx.close();
});
