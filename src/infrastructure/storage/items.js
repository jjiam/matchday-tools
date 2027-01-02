// Everything the script saves: each item's name, what it holds, and how to tell a good value from a damaged one.
// Reading (storage.js) leaves out what doesn't fit, so code elsewhere can rely on the shapes below, whatever is in
// Violentmonkey. All of it is per installation: a new computer starts with the defaults.

// ── What a value may be ──
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string';
const number = v => typeof v === 'number' && Number.isFinite(v);
const flag = v => typeof v === 'boolean';
const optional = fits => v => v === undefined || v === null || fits(v);
const oneOf =
    (...values) =>
    v =>
        values.includes(v);
const listOf = fits => v => Array.isArray(v) && v.every(entry => fits(entry));
const mapOf = fits => v => isMap(v) && Object.values(v).every(entry => fits(entry));
// An object with at least these fields.
const shape = fields => v => isMap(v) && Object.entries(fields).every(([name, fits]) => fits(v[name]));

// ── How long it is kept ──
// Matches and what belongs to them are kept until 5 days after they are played; what the script can find again, 5 days.
// When read, older entries are left out like damaged ones; the next save of the item deletes them. Exceptions, with their
// own times: older meetings and the detour (worldfootball-store.js), and Astro's places (geo.js). Settings and what you
// taught the script stay.
const DAY = 864e5;
const KEEP_DAYS = 5;
const keptSince = () => Date.now() - KEEP_DAYS * DAY;
// The entries of `kind` whose time(entry, key), in ms, is not too long ago; one without a time stays.
const forDays = (kind, time) => ({
    read: v => {
        const since = keptSince();
        return Object.fromEntries(Object.entries(kind.read(v)).filter(([key, entry]) => !(time(entry, key) < since)));
    },
});
const savedOn = entry => entry.at;
// A match id starts with the date, and day lists are saved by date: the end of that day.
const endOfDay = id => (/^\d{4}-\d{2}-\d{2}/.test(id) ? Date.parse(id.slice(0, 10)) + DAY : Number.NaN);

// ── Kinds of items: read(value) → what is good of it ──
// Entries by key; a bad entry is left out.
const entries = fits => ({
    read: v => (isMap(v) ? Object.fromEntries(Object.entries(v).filter(([, entry]) => fits(entry))) : {}),
});
// A list; a bad entry is left out.
const list = fits => ({ read: v => (Array.isArray(v) ? v.filter(entry => fits(entry)) : []) });
// A default that is a list is copied, so nobody changes the original. (Not structuredClone: in Firefox a script may get
// an object of the page back from it, which it is not allowed to use.)
const fresh = standard => (Array.isArray(standard) ? [...standard] : standard);
// Settings: { field: [default, fits] }; a bad or missing field gets its default, an unknown one is left out.
const settings = fields => ({
    read: v =>
        Object.fromEntries(
            Object.entries(fields).map(([name, [standard, fits]]) => [name, isMap(v) && fits(v[name]) ? v[name] : fresh(standard)]),
        ),
});
// One thing that is there or not: null unless it is whole.
const single = fits => ({ read: v => (fits(v) ? v : null) });

const prices = names => optional(shape(Object.fromEntries(names.map(n => [n, number]))));
const ODDS = { h2h: prices(['home', 'draw', 'away']), dc: prices(['homeDraw', 'homeAway', 'drawAway']) };
const teamLink = shape({ id: text, name: text, path: text });

export const ITEMS = {
    // ── Yours ──
    // Saved matches; id = "<date>|<competition>|<home>|<away>"
    // (until 5 days after the match; damaged extras are left out, not the match)
    watchlist: {
        read: v => {
            const texts = ['date', 'comp', 'home', 'away', 'time', 'score', 'notes', 'url'];
            const extras = {
                ...Object.fromEntries(texts.map(n => [n, text])),
                power: shape({ date: text, count: number }),
                odds: shape(ODDS),
            };
            const good = m => Object.fromEntries(Object.entries(m).filter(([name, value]) => !extras[name] || extras[name](value)));
            const since = keptSince();
            return list(shape({ id: text }))
                .read(v)
                .filter(m => !(endOfDay(m.id) < since))
                .map(good);
        },
    },
    // "<match id>": "1" | "X" | "2" | "1X" | "12" | "X2"
    // (until 5 days after the match)
    selectedOdds: forDays(entries(text), (_, id) => endOfDay(id)),
    // "<team id>/<team id>": head-to-head pages with a power date (5 days)
    powerDates: forDays(entries(shape({ powerDate: text, count: number, savedAt: number })), found => found.savedAt),
    oddsSettings: settings({
        enabled: [true, flag],
        autoFetch: [false, flag],
        // The keys are kept in Violentmonkey only.
        apiKey: ['', text],
        oddspapiKey: ['', text],
        // Bookmaker for both providers; the other one is the fallback.
        book: ['1xbet', oneOf('1xbet', 'marathonbet')],
        // Exceptions: leagues never fetched, whatever the switches say.
        disabled: [[], listOf(text)],
        // "All leagues on the page": Fetch odds covers every covered league on the page (exceptions aside).
        // Off: leagues are bought one at a time with the Odds button on their headings.
        allLeagues: [true, flag],
        // Women's competitions are fetched too, unless switched off.
        includeWomen: [true, flag],
    }),
    // Which xG columns: 'full' = HxG, AxG, xGdiff; 'basic' = HxG, AxG; 'diff' = xGdiff; 'off' = none (and nothing is asked from xGaura)
    xgSettings: settings({ show: ['full', oneOf('full', 'basic', 'diff', 'off')] }),
    // The font of FBref's pages; 'default' = FBref's own
    pageFont: settings({ font: ['default', oneOf('default', 'inter', 'droid')] }),
    worldfootballSettings: settings({ include: [true, flag] }),
    placeSettings: settings({ osm: [true, flag] }),
    astroView: settings({ detail: ['simple', oneOf('simple', 'advanced')] }),
    // The filter above the day's matches: xGdiff at least, odds under; null = any
    dayFilter: settings({ diff: [null, optional(number)], odd: [null, optional(number)] }),
    matchBrowser: settings({ on: [false, flag] }),
    // Team names hidden; the secret makes this browser's codes its own
    hiddenNames: settings({ on: [false, flag], secret: ['', text] }),
    // "<match id>": when you chose to see its names (until 5 days after the match)
    revealedNames: forDays(entries(number), (_, id) => endOfDay(id)),
    // "<FBref name, lower case>": the names you taught the script for it
    teamNames: entries(listOf(text)),
    // "<venue, lower case>": your own coordinates for it
    venueFixes: entries(shape({ lat: number, lon: number })),

    // "<match id>": your note on it, when it was written, and when it was changed after kick-off (until you delete it)
    matchNotes: entries(shape({ text, at: number, kickOff: optional(number), changed: optional(number) })),
    // "<date>|<home>|<away>" (FBref's team ids): the kick-off its Astro chart was last made for, and whether you chose it
    // (until 5 days after the match)
    astroKickOffs: forDays(entries(shape({ utc: number, chosen: flag })), (_, key) => endOfDay(key)),

    // ── Bought ──
    // "<league key>": all its upcoming games, and played ones until 5 days after kick-off; dates: the page dates it was bought for
    // (paid for: one damaged game must not cost the whole league)
    keptOdds: {
        read: v => {
            const leagues = entries(shape({ at: number, dates: listOf(text), events: Array.isArray })).read(v);
            const game = shape({ home: text, away: text, start: text, source: text, ...ODDS });
            const since = keptSince();
            const firstDay = new Date(since).toISOString().slice(0, 10);
            const kept = Object.entries(leagues).map(([key, lg]) => {
                const events = lg.events.filter(e => game(e) && (!e.start || Date.parse(e.start) > since));
                return [key, { ...lg, events, dates: lg.dates.filter(d => d >= firstDay) }];
            });
            return Object.fromEntries(kept.filter(([, lg]) => lg.events.length || lg.dates.length));
        },
    },
    oddsCredits: single(shape({ remaining: number, at: number })),
    oddspapiCredits: single(shape({ limit: number, used: number, at: number })),

    // ── Read from other sites, and read again when needed ──
    // "<date>": worldfootball day lists (until 5 days after that day)
    worldfootballDays: forDays(entries(shape({ at: number, games: listOf(shape({ id: text, h: text, a: text, u: text })) })), (_, date) =>
        endOfDay(date),
    ),
    // "<their team id>/<their team id>": worldfootball head-to-head lists, the FBref pages they belong to, your decisions
    worldfootballLists: entries(
        shape({
            at: number,
            url: text,
            teams: v => Array.isArray(v) && v.length === 2 && v.every(shape({ id: text, name: text })),
            matches: listOf(shape({ date: text, home: text, away: text, hg: number, ag: number })),
            fbrefPairs: optional(listOf(text)),
            accepted: optional(mapOf(mapOf(text))),
        }),
    ),
    // "<FBref pair>": the meetings in FBref's own head-to-head table (5 days after they were read)
    fbrefMeetings: forDays(
        entries(
            shape({
                at: number,
                teams: listOf(text),
                matches: listOf(shape({ dateStr: text, home: text, away: text, score: text })),
            }),
        ),
        savedOn,
    ),
    // The detour to worldfootball: where to return to, and for which game (3 hours)
    worldfootballDetour: single(shape({ at: number, pairKey: optional(text), teams: listOf(text) })),
    // The last page of worldfootball the script ran on: how many games or meetings it had;
    // problem: 'check' or 'blocked' when Cloudflare's page came instead
    worldfootballVisit: single(shape({ at: number, url: text, count: number, problem: text })),
    // "<date>": xGaura lists (5 days after they were read)
    xgDays: forDays(
        entries(shape({ at: number, from: text, games: listOf(shape({ id: text, h: text, a: text, xh: number, xa: number })) })),
        savedOn,
    ),
    // "<team id>/<team id>": both teams' links, from the day's matches (5 days)
    teamLinks: forDays(entries(shape({ at: number, home: teamLink, away: teamLink })), savedOn),
    // "<team id>": results read from its FBref page (5 days)
    teamForm: forDays(
        entries(shape({ at: number, path: text, games: listOf(shape({ date: text, result: text })), next: optional(number) })),
        savedOn,
    ),
    // "<team id>": its home grounds, from Wikidata
    venueTeams: entries(shape({ at: number, team: optional(shape({ grounds: listOf(shape({ names: listOf(text) })) })) })),
    // "<venue>|<team id>": where it was found
    venues: entries(shape({ level: text, at: number })),

    // ── The script's own ──
    // Spacing and pause of requests to FBref
    fbrefRequests: settings({ lastAt: [0, number], pausedUntil: [0, number] }),
    install: settings({ schema: [0, number], version: ['', text] }),
};
