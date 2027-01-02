// The filter above the day's matches: xGdiff from, odd under.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, settled, fixture, gmGet, gmSet } from './helpers/browser.js';
import { fitsFilter } from '../src/pages/day-filter.js';

const DAY = '/en/matches/2026-12-16';
const MOCK = [
    ['xgaura\\.com/predictions/2026-12-17', fixture('xgaura-2026-12-17.html')],
    ['xgaura\\.com/', fixture('xgaura-2026-12-16.html')],
];
const game = (id, home, away, at, h2h) => ({ id, home, away, start: new Date(at * 1000).toISOString(), source: '1xBet', h2h });
// Made-up odds of two games of the EFL Cup; the other games have none.
const ODDS = {
    soccer_england_efl_cup: {
        at: 1,
        dates: ['2026-12-16'],
        events: [
            game('1', 'Crystal Palace', 'Sunderland', 1797449400, { home: 1.95, draw: 3.4, away: 4.1 }),
            game('2', 'Liverpool', 'Bournemouth', 1797451200, { home: 1.4, draw: 5, away: 7 }),
        ],
    },
};

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

async function onDay(check, { now = '2026-12-16T09:00:00', filter = null } = {}) {
    const ctx = await fbrefContext(browser, { [DAY]: 'daily-2026-12-16.html' }, { now });
    const seed = async page => {
        await gmSet(page, 'fbt_oddsSettings', { apiKey: 'test-key' });
        await gmSet(page, 'fbt_keptOdds', ODDS);
        if (filter) await gmSet(page, 'fbt_dayFilter', filter);
    };
    const { page, errors } = await open(ctx, `https://fbref.com${DAY}`, { mock: MOCK, before: seed });
    await page.waitForFunction(() => (window.__xgReqs || []).length >= 2, null, { timeout: 8000 });
    await settled(page, 400);
    const homes = () =>
        page.$$eval('table.stats_table tbody tr', rows =>
            rows
                .filter(row => row.querySelector('.fd-save-btn') && row.getClientRects().length)
                .map(row => row.querySelector('[data-stat="home_team"] a').textContent),
        );
    await check({
        page,
        homes,
        diff: page.getByLabel('xGdiff from'),
        odd: page.getByLabel('Odd under'),
        says: page.locator('.fd-day-filter [role="status"]'),
    });
    assert.deepEqual(errors, []);
    await ctx.close();
}

test('which games fit: at least that difference, whoever is better; odds under, not equal; not known is neither', () => {
    const odds = { home: 1.5, draw: 4, away: 6 };
    const any = { diff: null, odd: null };
    assert.equal(fitsFilter({ diff: 2.1 - 1.1, odds: null }, { ...any, diff: 1 }), true);
    assert.equal(fitsFilter({ diff: -1.2, odds: null }, { ...any, diff: 1 }), true);
    assert.equal(fitsFilter({ diff: 0.99, odds: null }, { ...any, diff: 1 }), false);
    assert.equal(fitsFilter({ diff: null, odds }, { ...any, odd: 1.51 }), true);
    assert.equal(fitsFilter({ diff: null, odds }, { ...any, odd: 1.5 }), false);
    assert.equal(fitsFilter({ diff: null, odds }, { ...any, diff: 1 }), null);
    assert.equal(fitsFilter({ diff: 1, odds: null }, { ...any, odd: 2 }), null);
    // With both, the odds of the team with the better xG: here the away team's 6, not the favourite's.
    assert.equal(fitsFilter({ diff: -1.2, odds }, { diff: 1, odd: 1.8 }), false);
    assert.equal(fitsFilter({ diff: 1.2, odds }, { diff: 1, odd: 1.8 }), true);
});

test('typing filters the games and their competitions; Clear shows all again', async () => {
    await onDay(async ({ page, homes, diff, odd, says }) => {
        const all = await homes();
        assert.equal(all.length, 33);
        assert.equal(await says.textContent(), '');
        assert.equal(await page.getByRole('button', { name: 'Clear' }).isVisible(), false);

        await diff.fill('0.5');
        assert.deepEqual((await homes()).sort(), ['Al-Fayha', 'Liverpool', 'Napoli']);
        assert.match(await says.textContent(), /^3 of 33 games · 28 hidden without xG$/);
        assert.equal(await page.locator('.table_wrapper:visible').count(), 3, 'no empty competitions');

        await odd.fill('1.5');
        assert.deepEqual(await homes(), ['Liverpool']);
        await diff.fill('');
        await odd.fill('2');
        assert.deepEqual(await homes(), ['Crystal Palace', 'Liverpool']);
        assert.match(await says.textContent(), /^2 of 33 games · 31 hidden without odds$/);
        assert.deepEqual(await gmGet(page, 'fbt_dayFilter'), { diff: null, odd: 2 });

        await page.getByRole('button', { name: 'Clear' }).click();
        assert.deepEqual(await homes(), all);
        assert.equal(await odd.inputValue(), '');
    });
});

test('what you typed is remembered; a day that is over has no filter and shows every game', async () => {
    const filter = { diff: 1, odd: null };
    await onDay(
        async ({ homes, diff }) => {
            assert.equal(await diff.inputValue(), '1');
            assert.deepEqual(await homes(), ['Liverpool']);
        },
        { filter },
    );
    await onDay(
        async ({ page, homes }) => {
            assert.equal(await page.locator('.fd-day-filter').count(), 0);
            assert.equal((await homes()).length, 33);
        },
        { filter, now: '2026-12-20T09:00:00' },
    );
});
