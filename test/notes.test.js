// Your note on a match: its rules, and the three places it is written and read (head-to-head page, watchlist, the day's matches).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MOST, noteFrom, whenText } from '../src/domain/notes/notes.js';
import { launch, fbrefContext, open, settled, fixture, fromOtherTab, gmGet, gmSet } from './helpers/browser.js';

const MIN = 60e3;
const START = Date.parse('2026-12-17T20:00:00Z');

test('a note: up to 140 characters on one line; empty is no note', () => {
    const times = { now: START - 30 * MIN, kickOff: START };
    assert.deepEqual(noteFrom(null, '  Out if level\n at 60  ', times), { text: 'Out if level at 60', at: times.now, kickOff: START });
    assert.equal(noteFrom(null, 'x'.repeat(200), times).text.length, MOST);
    assert.equal(noteFrom({ text: 'a', at: 1 }, '   ', times), null);
    assert.deepEqual(noteFrom(null, 'a', { now: 5 }), { text: 'a', at: 5 }, 'no kick-off known');
});

test('a note changed after kick-off keeps its time and says so; before, it is simply the newer one', () => {
    const old = { text: 'Home', at: START - 60 * MIN, kickOff: START };
    assert.equal(noteFrom(old, 'Home', { now: START + MIN }), old, 'the same text: nothing changes');
    assert.deepEqual(noteFrom(old, 'Away', { now: START - MIN }), { text: 'Away', at: START - MIN, kickOff: START });
    const late = noteFrom(old, 'I knew it', { now: START + 100 * MIN });
    assert.deepEqual(late, { ...old, text: 'I knew it', changed: START + 100 * MIN });
    assert.match(whenText(old), /, before kick-off$/);
    assert.match(whenText(late), /, before kick-off · changed .+, after kick-off$/);
    assert.doesNotMatch(whenText({ text: 'a', at: START }), /kick-off/, 'no kick-off known: only the time');
});

// ── On the pages ──
const DAY = '/en/matches/2026-12-17';
const GAME = '/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History';
const ROUTES = { [DAY]: 'daily-2026-12-17.html', [GAME]: 'matchup-braga-egnatia.html' };
const MOCK = [
    ['xgaura\\.com/today-predictions', fixture('xgaura-today-2026-12-17.html')],
    ['xgaura\\.com/', '<html></html>'],
];
const TEXT = 'Scalp. Out if level at 60.';

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const context = (now = '2026-12-17T14:30:00') => fbrefContext(browser, ROUTES, { now });
const openPage = async (ctx, path, first) => {
    const { page, errors } = await open(ctx, `https://fbref.com${path}`, { mock: MOCK, before: first });
    await settled(page, 900);
    return { page, errors };
};
// The day's matches, with a click on the game's Head-to-Head link (staying on the page): then its page knows the game.
const openDay = async (ctx, first) => {
    const day = await openPage(ctx, DAY, first);
    await day.page.evaluate(() => document.addEventListener('click', e => e.target.closest('a') && e.preventDefault()));
    await day.page.locator('a[href*="/matchup/teams/69d84c29/3ae11b52/"]').first().click();
    await settled(day.page, 400);
    return day;
};
const notes = async page => Object.entries((await gmGet(page, 'fbt_matchNotes')) || {});
const saved = async page => ((await gmGet(page, 'fbt_watchlist')) || []).map(m => m.id);
const write = async (place, text) => {
    await place.locator('textarea').fill(text);
    await place.locator('textarea').press('Enter');
};

test('head-to-head page: written under the card, starred with it, changed and deleted', async () => {
    const ctx = await context();
    await (await openDay(ctx)).page.close();
    const { page, errors } = await openPage(ctx, GAME);
    const note = page.locator('#fd-h2h-boxes .fd-note');
    await note.getByRole('button', { name: 'Add a note' }).click();
    await note.locator('textarea').fill('not this');
    await note.locator('textarea').press('Escape');
    assert.deepEqual(await notes(page), []);

    await note.getByRole('button', { name: 'Add a note' }).click();
    await note.locator('textarea').pressSequentially('x'.repeat(MOST + 5));
    assert.match(await note.locator('.fd-note-count').textContent(), /^140 \/ 140/);
    await write(note, TEXT);
    const [[id, kept]] = await notes(page);
    assert.match(id, /^2026-12-17\|.+\|Braga\|/);
    assert.deepEqual([kept.text, kept.kickOff], [TEXT, START]);
    assert.equal(await note.locator('.fd-note-text').textContent(), TEXT);
    assert.match(await note.locator('small').textContent(), /, before kick-off$/);
    assert.deepEqual(await saved(page), [id], 'the game is in the watchlist');
    assert.equal(await page.locator('#fd-xg .fd-save-btn').getAttribute('aria-pressed'), 'true');

    // Without its star the note stays, and changing it doesn't star the game again.
    await page.locator('#fd-xg .fd-save-btn').click();
    await note.getByTitle('Change the note').click();
    assert.equal(await note.locator('textarea').inputValue(), TEXT);
    await note.locator('textarea').fill('Home or draw');
    await note.getByRole('button', { name: 'Save' }).click();
    assert.equal((await notes(page))[0][1].text, 'Home or draw');
    assert.deepEqual(await saved(page), []);

    await note.getByTitle('Change the note').click();
    await write(note, ' ');
    assert.deepEqual(await notes(page), []);
    assert.equal(await note.getByRole('button', { name: 'Add a note' }).count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('head-to-head page opened directly: the game’s id is not known, so there is no note, as there is no star', async () => {
    const ctx = await context();
    const { page, errors } = await openPage(ctx, GAME);
    assert.equal(await page.locator('.fd-note').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('watchlist: only the ✎ beside ✕; a click shows the note, another hides it; Escape leaves the panel open', async () => {
    const ctx = await context();
    const { page, errors } = await openPage(ctx, DAY);
    const cell = page
        .locator('td, th')
        .filter({ has: page.locator('.fd-save-btn') })
        .first();
    const cellText = await cell.textContent();
    await cell.locator('.fd-save-btn').click();
    await page.click('#fd-watchlist-trigger');
    const item = page.locator('.fd-watch-item');
    const pencil = item.locator('.fd-note-btn');
    assert.deepEqual(
        await item.locator('.fd-item-buttons button').evaluateAll(all => all.map(b => b.title)),
        ['Add a note', 'Remove'],
        'beside each other',
    );
    assert.equal(await item.locator('.fd-note').count(), 0);

    await pencil.click();
    await item.locator('textarea').press('Escape');
    assert.ok(await page.locator('#fd-saved-list-panel').evaluate(p => p.classList.contains('open')));
    await item.getByRole('button', { name: '✎ Add a note' }).click();
    await write(item, TEXT);
    assert.equal(await item.locator('.fd-note-text').textContent(), TEXT);
    assert.match(await item.locator('.fd-note small').textContent(), /kick-off$/, 'the kick-off comes from the row');
    await pencil.click();
    assert.equal(await item.locator('.fd-note').count(), 0);
    assert.match(await pencil.getAttribute('title'), new RegExp(`^${TEXT}\n`));

    // On the page: ✎ beside the star, without text in FBref's cell. A click opens the note.
    const mark = cell.locator('.fd-save-btn + .fd-note-btn.fd-noted');
    assert.equal(await mark.count(), 1);
    assert.equal(await cell.textContent(), cellText);
    await page.locator('#fd-saved-list-panel button[title="Close"]').click();
    await mark.click();
    const popup = page.locator('.fd-popup');
    assert.match(await popup.locator('h3').textContent(), / vs /);
    await popup.getByTitle('Change the note').click();
    await write(popup, '');
    assert.deepEqual(await notes(page), []);
    assert.equal(await mark.count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('what you are writing stays when the panel is drawn again; a note from another tab is shown', async () => {
    const ctx = await context();
    const { page, errors } = await openPage(ctx, DAY);
    await page.locator('.fd-save-btn').first().click();
    await page.click('#fd-watchlist-trigger');
    const item = page.locator('.fd-watch-item').first();
    await item.locator('.fd-note-btn').click();
    await item.locator('textarea').pressSequentially('half a th');
    await fromOtherTab(page, 'fbt_watchlist', await gmGet(page, 'fbt_watchlist'));
    await page.keyboard.type('ought');
    assert.equal(await item.locator('textarea').inputValue(), 'half a thought');
    await item.getByRole('button', { name: 'Cancel' }).click();

    const [{ id }] = await gmGet(page, 'fbt_watchlist');
    await fromOtherTab(page, 'fbt_matchNotes', { [id]: { text: 'from there', at: 1 } });
    assert.equal(await item.locator('.fd-note-text').textContent(), 'from there');
    assert.equal(await page.locator('.fd-save-btn + .fd-noted').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('hidden team names: the note is hidden with them, everywhere, and shown with them again', async () => {
    const ctx = await context();
    const seed = async p => gmSet(p, 'fbt_hiddenNames', { on: true, secret: 'test' });
    const day = await openDay(ctx, seed);
    await day.page.close();
    const { page, errors } = await openPage(ctx, GAME);
    const [id] = Object.values(await gmGet(page, 'fbt_teamLinks')).map(link => link.matchId);
    await fromOtherTab(page, 'fbt_matchNotes', { [id]: { text: 'Braga at home', at: 1 } });
    const note = page.locator('#fd-h2h-boxes .fd-note');
    assert.equal(await note.textContent(), 'Your note is hidden with the team names.');
    await page.locator('#fd-h2h-boxes .fd-eye').click();
    assert.equal(await note.locator('.fd-note-text').textContent(), 'Braga at home');
    await page.locator('#fd-h2h-boxes .fd-eye').click();
    await page.close();

    const again = await openPage(ctx, DAY);
    const mark = again.page.locator('.fd-save-btn + .fd-noted');
    assert.equal(await mark.getAttribute('title'), 'Your note is hidden with the team names');
    assert.deepEqual([...errors, ...again.errors], []);
    await ctx.close();
});
