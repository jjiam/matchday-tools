// ==UserScript==
// @name         FBref Tools — Daily Watchlist + Day Numbers
// @namespace    http://tampermonkey.net/
// @version      3.37.0
// @description  FBref daily pages: match watchlist with odds, xG and power dates. FBref head-to-head pages: Day Numbers (with older meetings from worldfootball.net) and the Astro board.
// @author       AI Collaborator
// @homepageURL  https://github.com/jjiam/matchday-tools
// @supportURL   https://github.com/jjiam/matchday-tools/issues
// @updateURL    https://raw.githubusercontent.com/jjiam/matchday-tools/main/dist/fbref-tools.user.js
// @downloadURL  https://raw.githubusercontent.com/jjiam/matchday-tools/main/dist/fbref-tools.user.js
// @license      AGPL-3.0-or-later
// @match        https://fbref.com/en/matches
// @match        https://fbref.com/en/matches/*
// @match        https://fbref.com/en/stathead/matchup/teams/*
// @match        https://www.worldfootball.net/matches-today/*
// @match        https://www.worldfootball.net/match-report/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @connect      api.the-odds-api.com
// @connect      api.oddspapi.io
// @connect      query.wikidata.org
// @connect      www.wikidata.org
// @connect      nominatim.openstreetmap.org
// @connect      www.xgaura.com
// @run-at       document-idle
// @noframes
// ==/UserScript==
//
// BUILT FILE — do not edit here. Edit src/ and run `npm run build` (see docs/guide.md).
'use strict';
(() => {
  // src/infrastructure/storage/items.js
  var isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  var text = (v) => typeof v === "string";
  var number = (v) => typeof v === "number" && Number.isFinite(v);
  var flag = (v) => typeof v === "boolean";
  var optional = (fits) => (v) => v === void 0 || v === null || fits(v);
  var oneOf = (...values) => (v) => values.includes(v);
  var listOf = (fits) => (v) => Array.isArray(v) && v.every((entry) => fits(entry));
  var mapOf = (fits) => (v) => isMap(v) && Object.values(v).every((entry) => fits(entry));
  var shape = (fields) => (v) => isMap(v) && Object.entries(fields).every(([name, fits]) => fits(v[name]));
  var DAY = 864e5;
  var KEEP_DAYS = 5;
  var keptSince = () => Date.now() - KEEP_DAYS * DAY;
  var forDays = (kind, time) => ({
    read: (v) => {
      const since = keptSince();
      return Object.fromEntries(Object.entries(kind.read(v)).filter(([key, entry]) => !(time(entry, key) < since)));
    }
  });
  var savedOn = (entry) => entry.at;
  var endOfDay = (id) => /^\d{4}-\d{2}-\d{2}/.test(id) ? Date.parse(id.slice(0, 10)) + DAY : Number.NaN;
  var entries = (fits) => ({
    read: (v) => isMap(v) ? Object.fromEntries(Object.entries(v).filter(([, entry]) => fits(entry))) : {}
  });
  var list = (fits) => ({ read: (v) => Array.isArray(v) ? v.filter((entry) => fits(entry)) : [] });
  var fresh = (standard) => Array.isArray(standard) ? [...standard] : standard;
  var settings = (fields) => ({
    read: (v) => Object.fromEntries(
      Object.entries(fields).map(([name, [standard, fits]]) => [name, isMap(v) && fits(v[name]) ? v[name] : fresh(standard)])
    )
  });
  var single = (fits) => ({ read: (v) => fits(v) ? v : null });
  var prices = (names) => optional(shape(Object.fromEntries(names.map((n2) => [n2, number]))));
  var ODDS = { h2h: prices(["home", "draw", "away"]), dc: prices(["homeDraw", "homeAway", "drawAway"]) };
  var teamLink = shape({ id: text, name: text, path: text });
  var ITEMS = {
    // ── Yours ──
    // Saved matches; id = "<date>|<competition>|<home>|<away>"
    // (until 5 days after the match; damaged extras are left out, not the match)
    watchlist: {
      read: (v) => {
        const texts = ["date", "comp", "home", "away", "time", "score", "notes", "url"];
        const extras = {
          ...Object.fromEntries(texts.map((n2) => [n2, text])),
          power: shape({ date: text, count: number }),
          odds: shape(ODDS)
        };
        const good = (m) => Object.fromEntries(Object.entries(m).filter(([name, value]) => !extras[name] || extras[name](value)));
        const since = keptSince();
        return list(shape({ id: text })).read(v).filter((m) => !(endOfDay(m.id) < since)).map(good);
      }
    },
    // "<match id>": "1" | "X" | "2" | "1X" | "12" | "X2"
    // (until 5 days after the match)
    selectedOdds: forDays(entries(text), (_, id) => endOfDay(id)),
    // "<team id>/<team id>": head-to-head pages with a power date (5 days)
    powerDates: forDays(entries(shape({ powerDate: text, count: number, savedAt: number })), (found2) => found2.savedAt),
    oddsSettings: settings({
      enabled: [true, flag],
      autoFetch: [false, flag],
      // The keys are kept in Violentmonkey only.
      apiKey: ["", text],
      oddspapiKey: ["", text],
      // Bookmaker for both providers; the other one is the fallback.
      book: ["1xbet", oneOf("1xbet", "marathonbet")],
      // Exceptions: leagues never fetched, whatever the switches say.
      disabled: [[], listOf(text)],
      // "All leagues on the page": Fetch odds covers every covered league on the page (exceptions aside).
      // Off: leagues are bought one at a time with the Odds button on their headings.
      allLeagues: [true, flag],
      // Women's competitions are fetched too, unless switched off.
      includeWomen: [true, flag]
    }),
    // Which xG columns: 'full' = HxG, AxG, xGdiff; 'basic' = HxG, AxG; 'diff' = xGdiff; 'off' = none (and nothing is asked from xGaura)
    xgSettings: settings({ show: ["full", oneOf("full", "basic", "diff", "off")] }),
    // The font of FBref's pages; 'default' = FBref's own
    pageFont: settings({ font: ["default", oneOf("default", "inter", "droid")] }),
    worldfootballSettings: settings({ include: [true, flag] }),
    placeSettings: settings({ osm: [true, flag] }),
    astroView: settings({ detail: ["simple", oneOf("simple", "advanced")] }),
    // The filter above the day's matches: xGdiff at least, odds under; null = any
    dayFilter: settings({ diff: [null, optional(number)], odd: [null, optional(number)] }),
    matchBrowser: settings({ on: [false, flag] }),
    // Team names hidden; the secret makes this browser's codes its own
    hiddenNames: settings({ on: [false, flag], secret: ["", text] }),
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
      read: (v) => {
        const leagues3 = entries(shape({ at: number, dates: listOf(text), events: Array.isArray })).read(v);
        const game = shape({ home: text, away: text, start: text, source: text, ...ODDS });
        const since = keptSince();
        const firstDay = new Date(since).toISOString().slice(0, 10);
        const kept = Object.entries(leagues3).map(([key, lg]) => {
          const events = lg.events.filter((e) => game(e) && (!e.start || Date.parse(e.start) > since));
          return [key, { ...lg, events, dates: lg.dates.filter((d) => d >= firstDay) }];
        });
        return Object.fromEntries(kept.filter(([, lg]) => lg.events.length || lg.dates.length));
      }
    },
    oddsCredits: single(shape({ remaining: number, at: number })),
    oddspapiCredits: single(shape({ limit: number, used: number, at: number })),
    // ── Read from other sites, and read again when needed ──
    // "<date>": worldfootball day lists (until 5 days after that day)
    worldfootballDays: forDays(
      entries(shape({ at: number, games: listOf(shape({ id: text, h: text, a: text, u: text })) })),
      (_, date) => endOfDay(date)
    ),
    // "<their team id>/<their team id>": worldfootball head-to-head lists, the FBref pages they belong to, your decisions
    worldfootballLists: entries(
      shape({
        at: number,
        url: text,
        teams: (v) => Array.isArray(v) && v.length === 2 && v.every(shape({ id: text, name: text })),
        matches: listOf(shape({ date: text, home: text, away: text, hg: number, ag: number })),
        fbrefPairs: optional(listOf(text)),
        accepted: optional(mapOf(mapOf(text)))
      })
    ),
    // "<FBref pair>": the meetings in FBref's own head-to-head table (5 days after they were read)
    fbrefMeetings: forDays(
      entries(
        shape({
          at: number,
          teams: listOf(text),
          matches: listOf(shape({ dateStr: text, home: text, away: text, score: text }))
        })
      ),
      savedOn
    ),
    // The detour to worldfootball: where to return to, and for which game (3 hours)
    worldfootballDetour: single(shape({ at: number, pairKey: optional(text), teams: listOf(text) })),
    // The last page of worldfootball the script ran on: how many games or meetings it had;
    // problem: 'check' or 'blocked' when Cloudflare's page came instead
    worldfootballVisit: single(shape({ at: number, url: text, count: number, problem: text })),
    // "<date>": xGaura lists (5 days after they were read)
    xgDays: forDays(
      entries(shape({ at: number, from: text, games: listOf(shape({ id: text, h: text, a: text, xh: number, xa: number })) })),
      savedOn
    ),
    // "<team id>/<team id>": both teams' links, from the day's matches (5 days)
    teamLinks: forDays(entries(shape({ at: number, home: teamLink, away: teamLink })), savedOn),
    // "<team id>": results read from its FBref page (5 days)
    teamForm: forDays(
      entries(shape({ at: number, path: text, games: listOf(shape({ date: text, result: text })), next: optional(number) })),
      savedOn
    ),
    // "<team id>": its home grounds, from Wikidata
    venueTeams: entries(shape({ at: number, team: optional(shape({ grounds: listOf(shape({ names: listOf(text) })) })) })),
    // "<venue>|<team id>": where it was found
    venues: entries(shape({ level: text, at: number })),
    // ── The script's own ──
    // Spacing and pause of requests to FBref
    fbrefRequests: settings({ lastAt: [0, number], pausedUntil: [0, number] }),
    install: settings({ schema: [0, number], version: ["", text] })
  };

  // src/infrastructure/storage/storage.js
  var PREFIX = "fbt_";
  var keyOf = (name) => PREFIX + name;
  var fitting = (name, value) => ITEMS[name].read(value);
  var read = (name) => fitting(name, GM_getValue(keyOf(name)));
  function write(name, value) {
    GM_setValue(keyOf(name), value);
  }
  function onChange(name, fn) {
    if (typeof GM_addValueChangeListener !== "function") return;
    GM_addValueChangeListener(keyOf(name), (key, oldValue, newValue, remote) => fn(remote));
  }
  var SCHEMA = 2;
  function startStorage(version) {
    const { schema, version: before } = read("install");
    if (schema === SCHEMA && before === version) return;
    if (!schema) {
      const old = GM_getValue("fbref_odds_settings") || {};
      const { apiKey, oddspapiKey } = read("oddsSettings");
      write("oddsSettings", {
        ...read("oddsSettings"),
        apiKey: apiKey || old.apiKey || "",
        oddspapiKey: oddspapiKey || old.oddspapiKey || ""
      });
      const { pausedUntil: pausedUntil2 } = GM_getValue("fbref_form_state") || {};
      if (pausedUntil2 > Date.now()) write("fbrefRequests", { lastAt: 0, pausedUntil: pausedUntil2 });
    }
    GM_deleteValue(PREFIX + "worldfootballTrip");
    write("install", { schema: SCHEMA, version });
  }
  function purge(now = Date.now()) {
    const { apiKey, oddspapiKey } = read("oddsSettings");
    const { pausedUntil: pausedUntil2 } = read("fbrefRequests");
    const kept = {};
    if (apiKey || oddspapiKey) kept[keyOf("oddsSettings")] = { apiKey, oddspapiKey };
    if (pausedUntil2 > now) kept[keyOf("fbrefRequests")] = { pausedUntil: pausedUntil2 };
    for (const [key, value] of Object.entries(kept)) GM_setValue(key, value);
    for (const key of GM_listValues()) if (!(key in kept)) GM_deleteValue(key);
  }

  // src/infrastructure/dom/dates.js
  var MONTHS = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december"
  ];
  var pad = (n2) => String(n2).padStart(2, "0");
  var isoFromParts = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  function todayISO() {
    const d = /* @__PURE__ */ new Date();
    return isoFromParts(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function addDays(iso, n2) {
    const d = /* @__PURE__ */ new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n2);
    return d.toISOString().slice(0, 10);
  }
  var DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function longDate(iso) {
    const d = /* @__PURE__ */ new Date(iso + "T12:00:00Z");
    return `${DAY_ABBR[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_ABBR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
  function localDate(iso) {
    const d = /* @__PURE__ */ new Date(iso + "T12:00:00Z");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(void 0, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  var dottedDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

  // src/infrastructure/dom/dom.js
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else if (k === "on") for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
      else if (k in node) node[k] = v;
      else node.setAttribute(k, v);
    }
    for (const c of children.flat()) {
      if (c !== null && c !== void 0 && c !== false && c !== "") node.append(c);
    }
    return node;
  }
  var button = (label2, click, props = {}) => el("button", { type: "button", ...props, on: { click } }, label2);
  var esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  var cellText = (cell) => cell ? clean(cell.textContent) : "";

  // src/infrastructure/dom/theme.js
  function parseRGB(c) {
    const m = c && c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  var rgb = (p) => `rgb(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)})`;
  var rgba = (p, a) => `rgba(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)}, ${a})`;
  var opaque = (c) => {
    const p = parseRGB(c);
    return p && p.a > 0.5 ? p : null;
  };
  var mix = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: 1 });
  function lum({ r, g, b }) {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function contrast(a, b) {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  }
  function bgOf(el2) {
    for (let n2 = el2; n2 && n2.nodeType === 1; n2 = n2.parentElement) {
      const p = opaque(getComputedStyle(n2).backgroundColor);
      if (p) return p;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }
  var LIGHT = {
    text: parseRGB("rgb(34, 34, 34)"),
    accent: parseRGB("rgb(0, 87, 184)"),
    head: parseRGB("rgb(236, 236, 236)"),
    border: parseRGB("rgb(204, 204, 204)"),
    win: parseRGB("rgb(26, 127, 55)"),
    draw: parseRGB("rgb(138, 90, 0)"),
    loss: parseRGB("rgb(180, 35, 24)"),
    teamA: parseRGB("rgb(31, 78, 154)"),
    teamB: parseRGB("rgb(123, 50, 148)"),
    winBg: 0.12,
    // how strongly a result colours its background
    drawBg: 0.14,
    lossBg: 0.1
  };
  var DARK = {
    text: parseRGB("rgb(235, 235, 235)"),
    accent: parseRGB("rgb(138, 180, 255)"),
    head: parseRGB("rgb(48, 48, 48)"),
    border: parseRGB("rgb(80, 80, 80)"),
    win: parseRGB("rgb(111, 220, 140)"),
    draw: parseRGB("rgb(242, 193, 78)"),
    loss: parseRGB("rgb(255, 138, 128)"),
    teamA: parseRGB("rgb(138, 180, 255)"),
    teamB: parseRGB("rgb(215, 166, 240)"),
    winBg: 0.18,
    // how strongly a result colours its background
    drawBg: 0.18,
    lossBg: 0.18
  };
  var WHITE = parseRGB("rgb(255, 255, 255)");
  function headOf(table2) {
    const th = table2.querySelector("thead th");
    return th && opaque(getComputedStyle(th).backgroundColor);
  }
  function borderOf(table2) {
    const td = table2.querySelector("tbody td");
    const s = td && getComputedStyle(td);
    return s && Number.parseFloat(s.borderBottomWidth) > 0 ? opaque(s.borderBottomColor) : null;
  }
  function themeOf(table2) {
    const bg = bgOf(table2);
    const dark = lum(bg) < 0.35;
    const own = dark ? DARK : LIGHT;
    const legible = (p, fallback) => p && contrast(p, bg) >= 4.5 ? p : fallback;
    const tcs = getComputedStyle(table2);
    const text3 = legible(parseRGB(tcs.color), own.text);
    const link = table2.querySelector("a[href]") || document.querySelector("a[href]");
    const accent = legible(link && parseRGB(getComputedStyle(link).color), own.accent);
    const head = headOf(table2);
    const headBg = head && contrast(head, bg) >= 1.04 && contrast(text3, head) >= 4.5 ? head : own.head;
    const line2 = borderOf(table2);
    const border = line2 && contrast(line2, bg) >= 1.2 ? line2 : own.border;
    return {
      dark,
      font: tcs.fontFamily || "inherit",
      bg: rgb(bg),
      text: rgb(text3),
      muted: rgb(mix(text3, bg, 0.35)),
      accent: rgb(accent),
      onAccent: contrast(WHITE, accent) >= 4.5 ? "#fff" : "#000",
      headBg: rgb(headBg),
      subtle: rgb(mix(bg, headBg, 0.5)),
      stripe: rgb(mix(bg, headBg, 0.35)),
      border: rgb(border),
      win: rgb(own.win),
      winBg: rgba(own.win, own.winBg),
      draw: rgb(own.draw),
      drawBg: rgba(own.draw, own.drawBg),
      loss: rgb(own.loss),
      lossBg: rgba(own.loss, own.lossBg),
      teamA: rgb(own.teamA),
      teamB: rgb(own.teamB)
    };
  }
  var PLAIN = {
    dark: false,
    font: "inherit",
    bg: "#fff",
    text: "#222",
    muted: "#5c5c5c",
    accent: "#0057b8",
    onAccent: "#fff",
    headBg: "#ececec",
    subtle: "#f6f6f6",
    stripe: "#f8f8f8",
    border: "#ccc",
    win: "#1a7f37",
    winBg: "rgba(26,127,55,.12)",
    draw: "#8a5a00",
    drawBg: "rgba(138,90,0,.14)",
    loss: "#b42318",
    lossBg: "rgba(180,35,24,.1)",
    teamA: "#1f4e9a",
    teamB: "#7b3294"
  };
  function readTheme(table2) {
    try {
      return themeOf(table2);
    } catch (e) {
      return PLAIN;
    }
  }
  function grainURL(shade, alpha) {
    const svg2 = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${shade} 0 0 0 0 ${shade} 0 0 0 0 ${shade} 0 0 0 ${alpha} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg2)}")`;
  }

  // src/infrastructure/dom/look.js
  var COLOR = {
    gold: "#d4af37",
    // The script's green: boxes, titles, buttons, links, what can be clicked, the better side
    panelGreen: "#1d6b40",
    panelGreenHover: "#15532f",
    panelGreenSoft: "#e6f2ea",
    greenLine: "#c9dccf",
    greenTint: "#f4f8f5",
    // behind small boxes
    boxGrey: "#f9f9f9",
    // behind larger ones
    // Won and lost; what went wrong
    win: "#1a7f37",
    red: "#b42318",
    // Model figures and the power number; the away side is better
    power: "#6b3fb0",
    awayBetter: "#a8431a",
    pickTint: "#f6f5fe",
    // behind a pick
    // Text, and less important text (both readable on white: 16:1 and 6.7:1)
    text: "#222",
    quiet: "#5c5c5c",
    // Lines around boxes, and lighter ones between rows
    line: "#ccc",
    rowLine: "#e0e0e0"
  };
  var PAPER = "#f6f3ec";
  var ON_LIGHT = {
    title: COLOR.panelGreen,
    fill: COLOR.panelGreen,
    fillHover: COLOR.panelGreenHover,
    soft: COLOR.panelGreenSoft,
    softHover: "#d3e9da",
    softText: COLOR.panelGreen,
    warn: "#8a5a00"
  };
  var ON_DARK = {
    title: "#7ad19b",
    fill: "#2a7a4b",
    fillHover: "#33905a",
    soft: "#203a2b",
    softHover: "#28503a",
    softText: "#9be0b5",
    warn: "#f0b35a"
  };
  var panelGreens = (dark) => dark ? ON_DARK : ON_LIGHT;
  function buttonLook(g = ON_LIGHT, important = "") {
    const look2 = (background, color) => [
      `background: ${background}`,
      `color: ${color}`,
      `border: 1px solid ${g.fill}`,
      "border-radius: 4px",
      "font-size: 13px",
      "font-weight: bold"
    ].map((rule) => `${rule}${important};`).join(" ");
    return { solid: look2(g.fill, "#fff"), soft: look2(g.soft, g.softText) };
  }
  var titleLook = (g = ON_LIGHT) => `color: ${g.title}; font-size: 14px; font-weight: bold;`;
  var NOTE = `color: ${COLOR.quiet}; font-size: 12px; font-weight: normal;`;
  var WRONG = `color: ${COLOR.red}; font-size: 12px; font-weight: normal;`;
  var paperOf = (t) => `background-color: ${t.dark ? t.subtle : PAPER}; background-image: ${grainURL(t.dark ? 1 : 0, t.dark ? 0.06 : 0.1)};`;
  var LIGHT_PAPER = paperOf({ dark: false });
  var paperPanel = (id, t) => `
        ${id} { ${paperOf(t)}
               color: ${t.text}; font-family: ${t.font}; font-size: 13px; line-height: 1.5; text-align: left;
               border: 1px solid ${t.border}; border-top: 3px solid ${t.accent}; border-radius: 4px; padding: 16px 18px; margin: 0 0 20px; }
        ${id}, ${id} * { box-sizing: border-box; }
        ${id} .fd-title { margin: 0 0 12px; padding: 0; line-height: 24px; ${titleLook(panelGreens(t.dark))}
                         border: 0; background: none; }`;
  var FONT = "var(--fd-font,system-ui),sans-serif";
  var LAYER = {
    matchBrowser: 99997,
    watchlistButton: 99998,
    watchlist: 99999,
    overPage: 2147483646,
    // dialogs, the message on worldfootball.net, the way back to the first tab
    wholePage: 2147483647
    // the match browser's empty second tab
  };
  function addStyles(id, css) {
    let style = document.getElementById(id);
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      document.head.append(style);
    }
    if (style.textContent !== css) style.textContent = css;
  }

  // src/infrastructure/dom/dialog.js
  var DIALOG_CSS = `
    .fd-ask-overlay { position: fixed; inset: 0; z-index: ${LAYER.overPage}; background: rgba(0,0,0,.35); }
    .fd-ask-overlay .fd-ask { max-width: 380px; margin: 18vh auto 0; padding: 18px 20px; border-radius: 10px;
        background: #fff; color: ${COLOR.text}; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px/1.45 ${FONT}; }
    .fd-ask h3 { margin: 0 0 8px; font-size: 16px; }
    .fd-ask p { margin: 0 0 6px; }
    .fd-ask p.fd-ask-note { margin: 0 0 14px; ${NOTE} }
    .fd-ask-buttons { display: flex; gap: 8px; justify-content: flex-end; }
    .fd-ask .fd-ask-buttons button { padding: 6px 14px; font-family: ${FONT}; cursor: pointer; ${buttonLook().soft} }
    .fd-ask .fd-ask-buttons .fd-ask-yes { ${buttonLook().solid} }
`;
  function overPage(box2, onLeave) {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onLeave();
    };
    const overlay = el("div", { class: "fd-ask-overlay", on: { click: (e) => e.target === overlay && onLeave() } }, box2);
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      overlay.remove();
    };
  }
  function ask({ title, body, yes, no = "Not now" }) {
    return new Promise((resolve) => {
      const done = (answer) => {
        remove();
        resolve(answer);
      };
      const go = button(yes, () => done(true), { class: "fd-ask-yes" });
      const buttons = el("div", { class: "fd-ask-buttons" }, no ? button(no, () => done(false), { class: "fd-ask-no" }) : null, go);
      const box2 = el("div", { class: "fd-ask", role: "dialog", "aria-modal": "true" }, el("h3", {}, ...title), ...body, buttons);
      const remove = overPage(box2, () => done(false));
      go.focus();
    });
  }
  var POPUP_CSS = `
    .fd-popup { position: relative; box-sizing: border-box; width: fit-content; max-width: 96vw; max-height: 92vh; margin: 4vh auto 0; padding: 16px 20px;
        overflow: auto; border-radius: 10px; background: #fff; box-shadow: 0 10px 40px rgba(0,0,0,.35); }
    .fd-popup button { padding: 3px 12px; font-family: inherit; cursor: pointer; ${buttonLook().soft} }
    .fd-popup button.fd-popup-main { ${buttonLook().solid} }
    .fd-popup button.fd-popup-close { position: absolute; top: 8px; right: 12px; padding: 4px; border: 0; background: none; color: ${COLOR.quiet}; font-size: 16px; }
`;
  function popup(body, name) {
    addStyles("fd-popup-css", DIALOG_CSS + POPUP_CSS);
    const close = button("✕", () => remove(), { class: "fd-popup-close", title: "Close" });
    const remove = overPage(
      el("div", { class: "fd-popup", role: "dialog", "aria-modal": "true", "aria-label": name }, close, body),
      () => remove()
    );
    close.focus();
  }

  // src/infrastructure/dom/tabs.js
  function openTab(url, { front }) {
    try {
      return GM_openInTab(url, { active: front, insert: true }) || null;
    } catch (err) {
      console.warn("[FBref Tools] Could not open a tab:", err);
      return null;
    }
  }

  // src/infrastructure/dom/time.js
  function utcOffsetMinutes(utcMs, localHHMM) {
    const m = String(localHHMM || "").match(/^(\d{1,2}):(\d{2})/);
    if (!utcMs || !m) return null;
    const d = new Date(utcMs);
    let diff = +m[1] * 60 + +m[2] - (d.getUTCHours() * 60 + d.getUTCMinutes());
    if (diff > 14 * 60) diff -= 1440;
    if (diff < -12 * 60) diff += 1440;
    return Math.round(diff / 15) * 15;
  }
  function formatOffset(min) {
    if (min === null || min === void 0) return "";
    if (min === 0) return "UTC±0";
    const a = Math.abs(min);
    return `UTC${min > 0 ? "+" : "−"}${Math.floor(a / 60)}${a % 60 ? ":" + String(a % 60).padStart(2, "0") : ""}`;
  }
  var localClock = (ms) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  var localDay = (ms) => new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });
  var localStamp = (ms) => new Date(ms).toLocaleString([], { dateStyle: "short", timeStyle: "short" });
  var utcClock = (ms) => new Date(ms).toISOString().slice(11, 16) + " UTC";
  var utcStamp = (ms) => `${new Date(ms).toISOString().slice(0, 10)} ${utcClock(ms)}`;

  // src/shared/home-team.js
  var HOME_CLASS = "fd-home-team";
  var HOME_TEAM_CSS = `
.${HOME_CLASS}::after { content: '⌂'; margin-left: 4px; font-weight: normal; }
`;
  var homeClass = (isHome) => isHome ? HOME_CLASS : "";

  // src/shared/time.js
  var MINUTE = 6e4;
  var HOUR = 60 * MINUTE;
  var DAY2 = 24 * HOUR;

  // src/shared/kick-offs.js
  function kickOffTimes(said) {
    const times = [];
    for (const { source, utc } of said) {
      if (!utc) continue;
      const same = times.find((t) => Math.abs(t.utc - utc) < MINUTE);
      if (same) same.sources.push(source);
      else times.push({ utc, sources: [source] });
    }
    return times;
  }

  // src/shared/order.js
  var ascending = (a, b) => {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  };

  // src/shared/pair-key.js
  var pairKey = (a, b) => a && b ? [a, b].sort(ascending).join("/") : null;

  // src/shared/team-match.js
  var STOP = /* @__PURE__ */ new Set([
    // Women's-team suffixes: FBref writes "Manchester City", odds feeds "Manchester City Women".
    "women",
    "womens",
    "ladies",
    "femenino",
    "feminino",
    "frauen",
    "fc",
    "afc",
    "cf",
    "sc",
    "ac",
    "ssc",
    "as",
    "cd",
    "ud",
    "rcd",
    "sv",
    "vfl",
    "vfb",
    "tsg",
    "fk",
    "sk",
    "bk",
    "sl",
    "gd",
    "ss",
    "us",
    "nk",
    "hnk",
    "gnk",
    "kv",
    "krc",
    "kaa",
    "rsc",
    "bsc",
    "pfc",
    "ofk",
    "rc",
    "sd",
    "ks",
    "cs",
    "ca",
    "se",
    "ec",
    "cr",
    "ad",
    "rb",
    "spvgg",
    "club",
    "clube",
    "de",
    "del",
    "da",
    "do",
    "the",
    "and",
    "calcio",
    "1"
  ]);
  var TOKEN_ALIASES = { utd: "united", munchen: "munich", st: "saint", dep: "deportivo" };
  var NAME_ALIASES = {
    "nott ham forest": "nottingham forest",
    wolves: "wolverhampton wanderers",
    spurs: "tottenham hotspur",
    "paris s g": "paris saint germain",
    psg: "paris saint germain",
    internazionale: "inter milan",
    qpr: "queens park rangers",
    "sporting cp": "sporting lisbon",
    "athletic club": "athletic bilbao",
    "mk dons": "milton keynes dons"
  };
  var FOLD = { ø: "o", æ: "ae", œ: "oe", ß: "ss", đ: "d", ł: "l", ı: "i", þ: "th", ð: "d" };
  var normCache = /* @__PURE__ */ new Map();
  function norm(name) {
    if (normCache.has(name)) return normCache.get(name);
    let s = String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[øæœßđłıþð]/g, (c) => FOLD[c]).replace(/\b[a-z](?:\.[a-z])+\.?(?![a-z])/g, (m) => m.replace(/\./g, "")).replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
    s = s.replace(/\b[a-z](?: [a-z]\b)+/g, (m) => m.replace(/ /g, ""));
    s = NAME_ALIASES[s] || s;
    const toks = s.split(" ").map((t) => TOKEN_ALIASES[t] || t).filter((t) => t && !STOP.has(t));
    normCache.set(name, toks);
    return toks;
  }
  var sameWord = (x, y) => x === y || x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x) || x.endsWith(y) || y.endsWith(x));
  function similarity(a, b) {
    const A = norm(a), B = norm(b);
    if (!A.length || !B.length) return 0;
    if (A.join("") === B.join("")) return 1;
    const used = /* @__PURE__ */ new Set();
    let hit = 0;
    for (const x of A) {
      const j = B.findIndex((y, idx) => !used.has(idx) && sameWord(x, y));
      if (j >= 0) {
        used.add(j);
        hit++;
      }
    }
    const dice = 2 * hit / (A.length + B.length);
    const shorter = A.length <= B.length ? A : B;
    const contained = hit === shorter.length && shorter.some((t) => t.length >= 3);
    return contained ? Math.max(dice, 0.8) : dice;
  }
  var bestSimilarity = (names, other) => Math.max(0, ...names.filter(Boolean).map((n2) => similarity(n2, other)));

  // src/shared/same-match.js
  var BOTH_TEAMS = 0.6;
  var CLEAR = 0.9;
  var LOOSE = 0.4;
  var SAME_KICKOFF = 5 * MINUTE;
  var SAME_GAME = 3 * HOUR;
  var SAME_DAY = 36 * HOUR;
  var words = (name) => norm(name).filter((w) => w.length >= 3);
  var shareWord = (names, others) => {
    const known2 = new Set(others.flatMap(words));
    return names.some((n2) => words(n2).some((w) => known2.has(w)));
  };
  var nameScore = (names, others) => Math.max(0, ...others.filter(Boolean).map((o) => bestSimilarity(names, o)));
  function pairTeams(a, b) {
    const score = (swapped2) => {
      const home = nameScore(a.home, swapped2 ? b.away : b.home);
      const away = nameScore(a.away, swapped2 ? b.home : b.away);
      return { swapped: swapped2, home, away, lo: Math.min(home, away), hi: Math.max(home, away) };
    };
    const [straight, swapped] = [score(false), score(true)];
    const rank = (s) => s.lo + s.hi / 100;
    return rank(swapped) > rank(straight) ? swapped : straight;
  }
  function timeGap(fixture, candidate, anyTime) {
    let gap = null;
    let limit = SAME_DAY;
    const at = candidate.utc || candidate.near;
    if (fixture.utc && candidate.utc) {
      gap = Math.abs(fixture.utc - candidate.utc);
      limit = SAME_GAME;
    } else if (fixture.date && at) gap = Math.abs(Date.parse(`${fixture.date}T12:00:00Z`) - at);
    if (anyTime) return gap ?? 0;
    return gap !== null && gap <= limit ? gap : null;
  }
  var otherSex = (a, b) => typeof a.women === "boolean" && typeof b.women === "boolean" && a.women !== b.women;
  function judge(fixture, candidate, anyTime) {
    const gap = timeGap(fixture, candidate, anyTime);
    if (gap === null || otherSex(fixture, candidate)) return null;
    const sameKickoff = !!fixture.utc && !!candidate.utc && Math.abs(fixture.utc - candidate.utc) <= SAME_KICKOFF;
    const teams = pairTeams(fixture, candidate);
    const { lo, hi, swapped } = teams;
    const weaker = teams.home <= teams.away ? "home" : "away";
    const loosely = lo >= LOOSE || shareWord(fixture[weaker], candidate[swapped ? otherSide(weaker) : weaker]);
    return {
      candidate,
      swapped,
      score: lo + hi / 100,
      gap,
      both: lo >= BOTH_TEAMS || sameKickoff && hi >= CLEAR && loosely,
      one: (sameKickoff || anyTime) && hi >= CLEAR
    };
  }
  var better = (a, b) => a.score > b.score || a.score === b.score && a.gap < b.gap;
  function findSameMatch(fixture, candidates, { oneTeam = false, anyTime = false } = {}) {
    const judged = candidates.map((c) => judge(fixture, c, anyTime)).filter(Boolean);
    const pick = ({ candidate, swapped }) => ({ candidate, swapped });
    const both = judged.filter((j) => j.both);
    if (both.length) return pick(both.reduce((best, j) => better(j, best) ? j : best));
    const one = judged.filter((j) => j.one);
    return oneTeam && one.length === 1 ? pick(one[0]) : null;
  }
  var otherSide = (side) => side === "home" ? "away" : "home";

  // src/shared/short-names.js
  var CLUB = /* @__PURE__ */ new Set([
    "FC",
    "AFC",
    "CF",
    "SC",
    "AC",
    "SSC",
    "AS",
    "CD",
    "UD",
    "RCD",
    "SV",
    "VFL",
    "VFB",
    "TSG",
    "FK",
    "SK",
    "BK",
    "NK",
    "SS",
    "US",
    "KV",
    "SD",
    "CA"
  ]);
  var SMALL = /* @__PURE__ */ new Set(["AND", "OF", "THE", "DE", "DEL", "DA", "DO", "LADIES", "WOMEN"]);
  var COMMON = /* @__PURE__ */ new Set([
    "MANCHESTER",
    "SHEFFIELD",
    "BRISTOL",
    "WEST",
    "REAL",
    "SPORTING",
    "RACING",
    "DEPORTIVO",
    "BORUSSIA",
    "UNION",
    "NEW",
    "RED",
    "SAN"
  ]);
  var LETTERS = { Ø: "O", Ł: "L", Đ: "D", Æ: "AE", Œ: "OE", Þ: "TH" };
  var fullName = (names, name) => names && names[1] || name;
  function wordsOf(name) {
    const plain = name.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[ØŁĐÆŒÞ]/g, (letter) => LETTERS[letter]).replace(/['’.]/g, "");
    const all = plain.split(/[^\p{L}]+/u).filter(Boolean);
    const telling = all.filter((word) => !CLUB.has(word) && !SMALL.has(word));
    return telling.length ? telling : all;
  }
  var firstAndNext = ([first, next = ""]) => (first.slice(0, 2) + (next || first.slice(2))).slice(0, 3);
  function shortOf(words2) {
    if (words2.length > 2)
      return words2.map((word) => word[0]).join("").slice(0, 3);
    return words2[0].length > 2 && !COMMON.has(words2[0]) ? words2[0].slice(0, 3) : firstAndNext(words2);
  }
  function byDifference(all, other) {
    const at = [...all].findIndex((letter, i) => letter !== other[i]);
    return all.slice(0, 2) + (at < 2 ? all[2] || "" : all[at]);
  }
  function tellingWords(names) {
    const words2 = wordsOf(names[0]);
    return words2.length === 1 && words2[0].length > 2 ? words2 : wordsOf(fullName(names, names[0]));
  }
  function shortNames(home, away) {
    const teams = [home, away].map(tellingWords);
    if (teams.some((words2) => !words2.length)) return [home[0], away[0]];
    const different = ([a, b]) => a !== b;
    const [first, second] = teams.map((words2) => words2.join(""));
    const ways = [teams.map(shortOf), teams.map(firstAndNext), [byDifference(first, second), byDifference(second, first)]];
    return ways.find(different) || [home[0], away[0]];
  }

  // src/shared/team-names.js
  var aliasKey = (n2) => String(n2 || "").trim().toLowerCase();
  var teamAliases = () => read("teamNames");
  function withAliases(names) {
    const map = teamAliases();
    const out = names.filter(Boolean);
    names.forEach((n2) => (map[aliasKey(n2)] || []).forEach((a) => out.includes(a) || out.push(a)));
    return out;
  }
  function learnAlias(fbrefName, otherNames) {
    if (!fbrefName) return;
    const map = teamAliases();
    const k = aliasKey(fbrefName);
    const list2 = new Set(map[k] || []);
    otherNames.filter(Boolean).forEach((n2) => list2.add(n2));
    map[k] = [...list2];
    write("teamNames", map);
  }

  // src/shared/women.js
  var WOMEN_COMPS = new Set(
    [
      // International
      106,
      180,
      161,
      162,
      158,
      157,
      156,
      181,
      // England, Spain, France, Germany, Italy
      189,
      230,
      193,
      183,
      520,
      208,
      // Other leagues
      196,
      286,
      296,
      206,
      893,
      195,
      185,
      894,
      187,
      182,
      884,
      340
    ].map(String)
  );
  var womenName = (name) => /\b(women|womens|ladies|femenin[ao]|feminin[ao]|frauen|dames)\b|\(w\)/i.test(name) ? name : `${name} (Women)`;
  var BADGE_CSS = `
    .fbt-women { display: inline-block !important; margin-left: 6px !important; padding: 0 6px !important; border-radius: 4px !important;
        background: #ad1457 !important; color: #fff !important; font: bold 11px/17px ${FONT} !important; vertical-align: middle !important;
        letter-spacing: 0 !important; text-transform: none !important; }
`;
  function womenBadge() {
    addStyles("fd-women-css", BADGE_CSS);
    return el("span", { class: "fbt-women", title: "Women's competition" }, "W");
  }
  var womenLabel = (name) => [womenName(name), womenBadge()];

  // src/adapters/fbref/addresses.js
  var FBREF = "https://fbref.com";
  var DAILY_PAGES = /^\/en\/matches\/?(\d{4}-\d{2}-\d{2}\/?)?$/;
  var dayPath = (date = "") => `/en/matches/${date}`;
  var dateOfDayPath = (path) => (String(path || "").match(/^\/en\/matches\/(\d{4}-\d{2}-\d{2})\/?$/) || [])[1] || null;
  var MATCHUP_PAGES = /^\/en\/stathead\/matchup\/teams\/[A-Za-z0-9]{8}\/[A-Za-z0-9]{8}(\/|$)/;
  var MATCHUP_LINK = 'a[href*="/en/stathead/matchup/teams/"]';
  var matchupLinks = (root = document) => (
    /** @type {any} */
    [...root.querySelectorAll(MATCHUP_LINK)]
  );
  var matchupLinkAt = (target) => target instanceof Element ? target.closest(MATCHUP_LINK) : null;
  function keyFromHref(href) {
    const m = String(href || "").match(/\/en\/stathead\/matchup\/teams\/([A-Za-z0-9]{8})\/([A-Za-z0-9]{8})/);
    return m ? pairKey(m[1], m[2]) : null;
  }
  var matchupPath = (href, key) => keyFromHref(href) === key ? new URL(href, FBREF).pathname : `/en/stathead/matchup/teams/${key}/`;
  var COMP_LINK = 'a[href*="/en/comps/"]';
  var compIdOfHref = (href) => (String(href || "").match(/\/en\/comps\/(\d+)\//) || [])[1] || null;

  // src/adapters/fbref/fonts.js
  var FONT_PLACES = "html, body, .stats_table";

  // src/adapters/fbref/kick-off.js
  function kickOffOf(node) {
    const time = node && node.querySelector("[data-venue-epoch]");
    const epoch = time ? Number(time.getAttribute("data-venue-epoch")) : Number.NaN;
    return epoch > 0 ? epoch * 1e3 : null;
  }

  // src/adapters/fbref/team-links.js
  var teamLink2 = (cell) => cell && cell.querySelector('a[href*="/en/squads/"]');
  function squadIdOf(cell) {
    const a = teamLink2(cell);
    const m = a && a.getAttribute("href").match(/\/en\/squads\/([A-Za-z0-9]{8})\//);
    return m ? m[1] : null;
  }
  function fullNameOfPath(path) {
    const m = String(path || "").match(/\/([^/]+)-Stats(?:$|[?#])/);
    return m ? decodeURIComponent(m[1]).replace(/-/g, " ") : "";
  }
  var fullNameOf = (cell) => fullNameOfPath(teamLink2(cell)?.getAttribute("href"));
  function teamOf(cell) {
    const link = teamLink2(cell);
    const id = squadIdOf(cell);
    if (!link || !id) return null;
    return { id, name: cellText(link), path: new URL(link.getAttribute("href"), location.origin).pathname };
  }

  // src/adapters/fbref/women.js
  var WOMEN_SQUAD = /\/en\/squads\/[0-9a-f]{8}\/[^/?#]*-Women-Stats/;
  var SQUAD = /\/en\/squads\/[0-9a-f]{8}\//;
  function mostlyWomenSquads(root) {
    const links = [...root.querySelectorAll('a[href*="/en/squads/"]')].map((a) => a.getAttribute("href") || "").filter((h) => SQUAD.test(h));
    return links.length >= 2 && links.filter((h) => WOMEN_SQUAD.test(h)).length * 2 >= links.length;
  }
  var isWomenTable = (table2, compId) => WOMEN_COMPS.has(String(compId)) || mostlyWomenSquads(table2);
  function isWomenMatchup(root) {
    const comps = [...root.querySelectorAll(COMP_LINK)].map((a) => compIdOfHref(a.getAttribute("href")));
    return comps.some((id) => id && WOMEN_COMPS.has(id)) || mostlyWomenSquads(root);
  }

  // src/adapters/fbref/daily-page.js
  var LOG = "[FBref Watchlist]";
  var UNPLAYABLE = /postponed|cancel|abandon|suspend|awarded/i;
  function getPageDate() {
    const path = location.pathname;
    if (!DAILY_PAGES.test(path)) return null;
    const direct = dateOfDayPath(path);
    if (direct) return direct;
    const hm = cellText(document.querySelector("h1")).match(/(?<![a-z])([a-z]+) (\d{1,2}), ?(\d{4})/i);
    if (hm) {
      const mi = MONTHS.indexOf(hm[1].toLowerCase());
      if (mi >= 0) return isoFromParts(hm[3], mi + 1, Number(hm[2]));
    }
    const dayOf2 = (sel) => dateOfDayPath(document.querySelector(sel)?.getAttribute("href"));
    const prev2 = dayOf2(".prevnext a.prev");
    if (prev2) return addDays(prev2, 1);
    const next = dayOf2(".prevnext a.next");
    if (next) return addDays(next, -1);
    console.warn(`${LOG} Could not read the page date; using your local date.`);
    return todayISO();
  }
  var scheduleTables = () => [...document.querySelectorAll("table.stats_table")];
  function compIdOf(table2) {
    const m = (table2.id || "").match(/^sched_.+_(\d+)$/);
    return m ? m[1] : null;
  }
  var nameIn = (table2) => cellText(table2.querySelector("caption a") || table2.querySelector("caption")).replace(/ ?Table$/i, "");
  var compNameOf = (table2) => nameIn(table2) || "Unknown Competition";
  var gamesToPlay = (table2) => [...table2.querySelectorAll("tbody tr")].filter(
    (row4) => row4.querySelector('[data-stat="home_team"]') && !cellText(row4.querySelector('[data-stat="score"]')) && !UNPLAYABLE.test(cellText(row4.querySelector('[data-stat="notes"]')))
  ).length;
  function pageCompetitions() {
    const out = [];
    scheduleTables().forEach((t) => {
      const compId = compIdOf(t);
      if (!compId) return;
      out.push({ compId, name: nameIn(t) || t.id, games: gamesToPlay(t), women: isWomenTable(t, compId) });
    });
    return out;
  }
  var teamName = (cell) => cellText(cell.querySelector("a") || cell);
  function readRow(row4, about) {
    const homeCell = row4.querySelector('[data-stat="home_team"]');
    const awayCell = row4.querySelector('[data-stat="away_team"]');
    if (!homeCell || !awayCell) return null;
    const home = teamName(homeCell);
    const away = teamName(awayCell);
    if (!home || !away) return null;
    const timeCell = row4.querySelector('[data-stat="start_time"]');
    const reportLink = row4.querySelector('[data-stat="match_report"] a[href]');
    const h2hLink = matchupLinks(row4)[0];
    return {
      ...about,
      home,
      away,
      homeNames: [home, fullNameOf(homeCell)],
      awayNames: [away, fullNameOf(awayCell)],
      utc: kickOffOf(timeCell),
      time: timeCell ? cellText(timeCell.querySelector(".venuetime") || timeCell) : "",
      score: cellText(row4.querySelector('[data-stat="score"]')),
      notes: cellText(row4.querySelector('[data-stat="notes"]')),
      url: reportLink ? reportLink.href : "",
      // Its head-to-head link, else its two team IDs.
      h2hKey: h2hLink && keyFromHref(h2hLink.getAttribute("href")) || pairKey(squadIdOf(homeCell), squadIdOf(awayCell))
    };
  }
  var nameCells = (row4) => ({
    home: row4.querySelector('[data-stat="home_team"]'),
    away: row4.querySelector('[data-stat="away_team"]'),
    venue: row4.querySelector('[data-stat="venue"]'),
    star: starCell(row4)
  });
  function gameOfMatchupLink(link) {
    const row4 = link.closest("tr");
    if (!row4) return null;
    const home = teamOf(row4.querySelector('[data-stat="home_team"]'));
    const away = teamOf(row4.querySelector('[data-stat="away_team"]'));
    const key = keyFromHref(link.getAttribute("href"));
    if (!home || !away || !key) return null;
    const table2 = row4.closest("table");
    return { key, row: row4, home, away, utc: kickOffOf(row4), compId: table2 ? compIdOf(table2) : null };
  }
  var competitionOf = (table2) => document.getElementById(`all_${table2.id}`) || table2.closest(".table_wrapper") || table2;
  function firstCompetition() {
    const [table2] = scheduleTables();
    return table2 ? competitionOf(table2) : null;
  }
  function headingOf(table2) {
    const wrap = document.getElementById(`all_${table2.id}`) || table2.closest(".table_wrapper");
    return wrap && wrap.querySelector(".section_heading h2");
  }
  var isHeaderRow = (tr) => tr.classList.contains("thead");
  function extraCells(row4, { cls, columns, heading: heading2, onNew }) {
    const old = [...row4.querySelectorAll(`:scope > .${cls}`)];
    if (old.length === columns.length) return old;
    old.forEach((cell) => cell.remove());
    return columns.map((column3) => {
      const cell = document.createElement(heading2 || isHeaderRow(row4) ? "th" : "td");
      cell.className = cls;
      if (heading2) asHeading(cell, column3);
      onNew(cell, column3);
      row4.append(cell);
      return cell;
    });
  }
  function asHeading(cell, { label: label2, tip }) {
    cell.setAttribute("scope", "col");
    cell.setAttribute("data-label", label2);
    cell.title = tip;
    const keepFromSorting = (e) => {
      e.stopPropagation();
      e.preventDefault();
    };
    cell.addEventListener("click", keepFromSorting, true);
  }
  var SPARE_COLUMNS = ["score", "attendance", "referee", "gameweek", "round"].map((name) => `[data-stat="${name}"]`);
  var starCell = (row4) => row4.querySelector('[data-stat="notes"]') || row4.querySelector('[data-stat="match_report"]') || row4.lastElementChild;

  // src/adapters/fbref/scorebox.js
  var KINDS = { win: "w", draw: "d", loss: "l", goal: "goals" };
  var TEAM_PICTURES = "img.teamlogo";
  var scoreboxTeamNames = () => [...document.querySelectorAll("#sb_h2h .scorebox_team strong a")].map((a) => a.textContent);
  function readScorebox() {
    const boxes = [...document.querySelectorAll("#sb_h2h .scorebox_team")].flatMap((box2) => {
      const link = box2.querySelector("strong a");
      return link ? [{ box: box2, name: link.textContent.trim(), counts: countsOf(box2) }] : [];
    });
    return { boxes, meta: document.querySelector("#sb_h2h .scorebox_meta") };
  }
  function countsOf(box2) {
    return [...box2.children].flatMap((line2) => {
      const m = line2.tagName === "DIV" && line2.textContent.trim().match(/^(\d+)\s+(win|draw|loss|goal)/);
      return m ? [{ line: line2, kind: KINDS[m[2]], n: Number(m[1]) }] : [];
    });
  }

  // src/adapters/fbref/matchup-page.js
  var historyTable = (doc = document) => doc.querySelector("table.stats_table") || doc.querySelector("table");
  var MATCHUP_MARK = "Historical Head-to-Head";
  var blockOf = (table2) => table2.closest(".table_wrapper") || table2;
  var SWITCHED = "#switcher_games_history";
  var SWITCHER = `.filter.switcher[data-controls="${SWITCHED}"]`;
  function fbrefSwitcher() {
    const el2 = document.querySelector(SWITCHER);
    return el2 && el2.getClientRects().length > 0 ? el2 : null;
  }
  function onHistoryTab(table2, onShow) {
    const parts = [...document.querySelectorAll(`${SWITCHED} > *`)].filter((part) => part.querySelector("table"));
    let last = null;
    const look2 = () => {
      const open = parts.find((part) => part.getClientRects().length > 0);
      const shown3 = open && open.querySelector("table") || table2;
      if (shown3 !== last) onShow(shown3);
      last = shown3;
    };
    look2();
    const observer = new MutationObserver(look2);
    parts.forEach((part) => observer.observe(part, { attributes: true, attributeFilter: ["class", "style"] }));
  }
  var ON_TABLE = "fd-on-table";
  function panelSpot(table2) {
    const above = table2.previousElementSibling;
    return above && above.classList.contains(ON_TABLE) ? above : table2;
  }
  var SWITCHER_LINK = "sr_preset";
  function makeSwitcher() {
    const own = document.createElement("div");
    own.className = "filter switcher";
    own.setAttribute("data-controls", SWITCHED);
    return own;
  }
  function switcherSpot(table2) {
    const before = document.getElementById("switcher_games_history") || document.getElementById("div_games_history_all") || table2 && table2.closest(".table_container");
    return before && before.parentElement ? { parent: before.parentElement, before } : null;
  }
  var cells = (row4) => ({
    dateCell: row4.querySelector('td[data-stat="date"]') || row4.querySelector('th[data-stat="date"]') || row4.querySelector("td"),
    scoreCell: row4.querySelector('td[data-stat="score"]'),
    homeCell: row4.querySelector('td[data-stat="home_team"]') || row4.querySelector('td[data-stat="home"]'),
    awayCell: row4.querySelector('td[data-stat="away_team"]') || row4.querySelector('td[data-stat="away"]')
  });
  function namesWithoutMeetings(table2) {
    const two = (list2) => {
      const names = [...new Set(list2.map((s) => s.trim()).filter(Boolean))];
      return names.length === 2 ? names : null;
    };
    const fixtures = [...table2.querySelectorAll("tbody tr")].map(cells).filter((c) => c.dateCell && c.homeCell && c.awayCell);
    const [teams, rest] = cellText(document.querySelector("h1")).split(/ (?:Historical|Head-to-Head)/i);
    return two(fixtures.flatMap((c) => [c.homeCell.textContent, c.awayCell.textContent])) || two(scoreboxTeamNames()) || two(rest === void 0 ? [] : teams.split(/ vs\.? /i)) || [];
  }
  function tellingTexts(table2) {
    const rows = [...table2.querySelectorAll("tbody tr")].map((row4) => ({ venue: row4.querySelector('[data-stat="venue"]'), ...cells(row4) }));
    const teamCells = rows.flatMap(({ homeCell, awayCell }) => [homeCell, awayCell]).filter(Boolean);
    const [teams, rest] = cellText(document.querySelector("h1")).split(/ (?:Historical|Head-to-Head)/i);
    const inHeading = rest === void 0 ? [] : teams.split(/ vs\.? /i);
    const names = [...teamCells.flatMap((cell) => [cellText(cell), fullNameOf(cell)]), ...scoreboxTeamNames(), ...inHeading];
    const tidy = (texts) => [...new Set(texts.map((text3) => text3.trim()).filter(Boolean))];
    return { names: tidy(names), venues: tidy(rows.map(({ venue }) => cellText(venue))) };
  }
  var playedRows = (table2) => [...table2.querySelectorAll("tbody tr")].map((row4) => ({ row: row4, ...cells(row4) })).filter((c) => c.dateCell && c.scoreCell && c.homeCell && c.awayCell && /[–-]/.test(c.scoreCell.textContent));
  var dateText = (cell) => (cell.textContent.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/) || [cell.textContent.trim()])[0];
  var matchOfRow = ({ row: row4, dateCell, scoreCell: scoreCell2, homeCell, awayCell }) => {
    const venueCell = row4.querySelector('[data-stat="venue"]');
    return {
      dateStr: dateText(dateCell),
      score: scoreCell2.textContent.trim(),
      home: homeCell.textContent.trim(),
      away: awayCell.textContent.trim(),
      venue: venueCell ? venueCell.textContent.trim() : ""
    };
  };
  function readHistory(table2) {
    const matches3 = playedRows(table2).map(matchOfRow);
    const teams = [...new Set(matches3.flatMap((m) => [m.home, m.away]))];
    const t = teams.length ? teams : namesWithoutMeetings(table2);
    return { matches: matches3, teams: [t[0] || "Home Team", t[1] || "Away Team"] };
  }
  function groundOn(table2, date) {
    for (const row4 of table2.querySelectorAll("tbody tr")) {
      const { dateCell, homeCell } = cells(row4);
      if (!dateCell || !homeCell || dateText(dateCell) !== date) continue;
      const venue = cellText(row4.querySelector('[data-stat="venue"]'));
      return venue ? { host: homeCell.textContent.trim(), venue } : null;
    }
    return null;
  }
  var selectedMatches = (table2) => table2.classList.contains("isolate") ? playedRows(table2).filter(({ row: row4 }) => row4.classList.contains("rowSum")).map(matchOfRow) : null;
  function onSelection(table2, onChange2) {
    new MutationObserver(onChange2).observe(table2, { attributes: true, attributeFilter: ["class"] });
  }
  var historyDates = (table2) => playedRows(table2).map(({ dateCell }) => ({ cell: dateCell, dateStr: dateText(dateCell) }));
  function gameOfRow(row4) {
    const { dateCell, homeCell, awayCell } = cells(row4);
    if (!dateCell || !homeCell || !awayCell) return null;
    const text3 = (stat) => cellText(row4.querySelector(`[data-stat="${stat}"]`));
    const date = (dateCell.textContent.match(/\d{4}-\d{2}-\d{2}/) || [])[0];
    const [home, away] = [homeCell, awayCell].map((cell) => cell.textContent.trim());
    if (!date || !home || !away) return null;
    const vt = row4.querySelector(".venuetime[data-venue-epoch]");
    return {
      date,
      utc: kickOffOf(row4),
      localTime: vt ? vt.getAttribute("data-venue-time") || "" : "",
      home,
      away,
      homeNames: [home, fullNameOf(homeCell)].filter(Boolean),
      awayNames: [away, fullNameOf(awayCell)].filter(Boolean),
      homeSquad: squadIdOf(homeCell),
      awaySquad: squadIdOf(awayCell),
      comp: text3("comp"),
      compId: compIdOfHref(row4.querySelector(`[data-stat="comp"] ${COMP_LINK}`)?.getAttribute("href")),
      round: text3("round"),
      day: text3("dayofweek"),
      venue: text3("venue")
    };
  }
  var hasScore = (row4) => /\d/.test(cellText(cells(row4).scoreCell));
  function gamesIn(table2, wanted) {
    const women = isWomenMatchup(table2);
    const rows = [...table2.querySelectorAll("tbody tr")].filter((row4) => wanted(row4));
    const games = rows.map((row4) => gameOfRow(row4)).filter(Boolean);
    return games.map((game) => ({ ...game, women })).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  var readUpcoming = (table2) => gamesIn(table2, (row4) => !hasScore(row4));
  function gamesAround(table2, today) {
    const calledOff = (row4) => !hasScore(row4) && UNPLAYABLE.test(cellText(row4.querySelector('[data-stat="notes"]')));
    const games = gamesIn(table2, (row4) => !calledOff(row4));
    const previous = games.filter((game) => game.date < today).pop();
    return { next: games.find((game) => game.date >= today) || null, previous: previous ? { ...previous, past: true } : null };
  }
  function nextGame(upcoming2, today) {
    return upcoming2.find((u) => u.date >= today) || upcoming2[upcoming2.length - 1] || null;
  }

  // src/infrastructure/http/http.js
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function parseHeaders(raw) {
    const out = {};
    String(raw || "").split(/\r?\n/).forEach((line2) => {
      const i = line2.indexOf(":");
      if (i > 0) out[line2.slice(0, i).trim().toLowerCase()] = line2.slice(i + 1).trim();
    });
    return out;
  }
  function request(url, { headers = {}, timeout = 2e4 } = {}) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: "GET",
        url,
        headers,
        timeout,
        onload: (r) => resolve({
          status: r.status,
          ok: r.status >= 200 && r.status < 300,
          headers: parseHeaders(r.responseHeaders),
          text: r.responseText || ""
        }),
        onerror: () => reject(new Error("Network error")),
        ontimeout: () => reject(new Error("Request timed out"))
      });
    });
  }
  function parseJSON(text3) {
    try {
      return JSON.parse(text3);
    } catch (err) {
      throw new Error("Unreadable response", { cause: err });
    }
  }
  var lastAt = /* @__PURE__ */ new Map();
  var queues = /* @__PURE__ */ new Map();
  function queued(url, { headers = {}, gapMs = 0, timeout = 2e4 } = {}) {
    const host = new URL(url).host;
    const run = async () => {
      const wait = (lastAt.get(host) || 0) + gapMs - Date.now();
      if (wait > 0) await sleep(wait);
      lastAt.set(host, Date.now());
      const answer = await request(url, { headers, timeout });
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      return answer.text;
    };
    const p = (queues.get(host) || Promise.resolve()).then(run, run);
    queues.set(
      host,
      p.catch(() => {
      })
    );
    return p;
  }
  var getJSON = (url, opts = {}) => queued(url, { ...opts, headers: { Accept: "application/json", ...opts.headers } }).then(parseJSON);
  var getText = (url, opts = {}) => queued(url, { ...opts, headers: { Accept: "text/html", ...opts.headers } });

  // src/infrastructure/http/in-turn.js
  var HANDOVER = 500;
  function inTurn(name, fn) {
    const locks = typeof navigator !== "undefined" && navigator.locks;
    if (!locks) return Promise.resolve().then(fn);
    return new Promise((resolve, reject) => {
      const hold = async () => {
        await Promise.resolve().then(fn).then(resolve, reject);
        await sleep(HANDOVER);
      };
      locks.request(name, hold).catch(reject);
    });
  }

  // src/adapters/fbref/requests.js
  var GAP = 3e3;
  var TIMEOUT = 2e4;
  var PAUSE = HOUR;
  var requests = () => read("fbrefRequests");
  var lastRequest = () => Number(requests().lastAt) || 0;
  var pausedUntil = () => Math.max(0, Number(requests().pausedUntil) || 0);
  var noteRequest = () => write("fbrefRequests", { ...requests(), lastAt: Date.now() });
  var pauseUntil = (time) => write("fbrefRequests", { ...requests(), pausedUntil: time });
  var isCheck = (html) => html.includes("_cf_chl_opt") || /<title>Just a moment/i.test(html);
  var isRefusal = (html, mark) => !html.includes(mark) && /rate limit|too many requests/i.test(html);
  var FBrefError = class extends Error {
    /** @param {'check'|'paused'|'refused'|'failed'} kind */
    constructor(kind, message) {
      super(message);
      this.kind = kind;
    }
  };
  var chain = Promise.resolve();
  function askFBref(ready, fn) {
    const turn2 = async () => {
      const wait = ready() ? 0 : lastRequest() + GAP - Date.now();
      if (wait > 0) await sleep(Math.min(wait, GAP));
      const got = ready();
      if (got) return got;
      if (pausedUntil() > Date.now()) throw new FBrefError("paused", "FBref asked us to slow down; trying again later.");
      noteRequest();
      return fn();
    };
    const run = chain.then(() => inTurn("fbref-tools:team-pages", turn2));
    chain = run.catch(() => {
    });
    return run;
  }
  async function fetchPage(path) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT);
    try {
      const res = await fetch(path, { credentials: "same-origin", signal: stop.signal });
      return { status: res.status, ok: res.ok, html: await res.text() };
    } catch (err) {
      throw new FBrefError("failed", "Could not reach FBref.");
    } finally {
      clearTimeout(timer);
    }
  }
  async function fetchFBref(path, mark) {
    const { html, status, ok } = await fetchPage(path);
    if (isCheck(html)) throw new FBrefError("check", "FBref asks for a browser check. Open one of its pages, then try again.");
    if ([403, 429, 503].includes(status) || isRefusal(html, mark)) {
      pauseUntil(Date.now() + PAUSE);
      throw new FBrefError("refused", "FBref refused the request (too many requests). Paused for an hour.");
    }
    if (!ok) throw new FBrefError("failed", `FBref answered ${status}.`);
    return new DOMParser().parseFromString(html, "text/html");
  }

  // src/adapters/fbref/team-page.js
  var TEAM_MARK = "matchlogs_for";
  var KEEP = 10;
  function readTeamGames(doc) {
    const table2 = doc.querySelector("table#matchlogs_for");
    if (!table2) return null;
    const games = [];
    let next = null;
    table2.querySelectorAll("tbody tr").forEach((row4) => {
      const txt = (stat) => cellText(row4.querySelector(`[data-stat="${stat}"]`));
      const date = (txt("date").match(/\d{4}-\d{2}-\d{2}/) || [])[0];
      if (!date) return;
      const utc = kickOffOf(row4);
      const result = txt("result").charAt(0);
      if (!result || !"WDL".includes(result)) {
        if (next === null) next = utc || Date.parse(date + "T12:00:00Z");
        return;
      }
      const oppCell = row4.querySelector('[data-stat="opponent"]');
      const oppLink = oppCell && oppCell.querySelector("a");
      games.push({
        date,
        utc,
        comp: txt("comp"),
        venue: { Home: "H", Away: "A", Neutral: "N" }[txt("venue")] || "",
        result,
        gf: txt("goals_for"),
        ga: txt("goals_against"),
        opp: cellText(oppLink || oppCell)
      });
    });
    return { games: games.slice(-KEEP), next };
  }

  // src/match-browser/match-browser.js
  var CHANNEL = "fbref-tools-match-browser";
  var TAG = "#match-browser";
  var TAB_NAME = "fbref-match-browser";
  var matchBrowser = {
    isOn: () => read("matchBrowser").on,
    setOn: (on) => write("matchBrowser", { on: !!on })
  };
  function isAllowedTarget(href) {
    try {
      const u = new URL(href, FBREF);
      return u.origin === FBREF && MATCHUP_PAGES.test(u.pathname);
    } catch {
      return false;
    }
  }
  function withTag(href) {
    const u = new URL(href, FBREF);
    u.hash = TAG;
    return u.href;
  }
  function splitState(selfVisible, other) {
    if (!other) return "none";
    return selfVisible && other.visible ? "split" : "hidden";
  }

  // src/match-browser/session.js
  var STALE = 4e3;
  var OPENING = 8e3;
  var AWAY = 30 * MINUTE;
  var newSession = (on) => ({
    on,
    steps: on,
    dismissed: false,
    settled: false,
    wasSplit: false,
    tab: null,
    openedAt: 0,
    leftAt: 0,
    loadedAt: 0,
    notice: ""
  });
  var isPresent = (s, now) => !!s.tab && now - s.tab.at < STALE;
  var isAway = (s, now) => !isPresent(s, now) && s.leftAt > s.loadedAt && now - s.leftAt < AWAY;
  var splitOf = (s, now, onScreen2) => splitState(onScreen2, isPresent(s, now) ? s.tab : null);
  var isOpening = (s, now) => now - s.openedAt < OPENING;
  var answered = (s, { visible, w }, now) => ({ ...s, tab: { visible: !!visible, w, at: now } });
  var loaded = (s, now) => ({ ...s, loadedAt: now, tab: { ...s.tab || { visible: false }, at: now } });
  var left = (s, now) => ({ ...s, leftAt: now });
  var gone = (s) => ({ ...s, tab: null });
  var forgetStale = (s, now) => isPresent(s, now) ? s : gone(s);
  var opened = (s, now) => ({ ...s, openedAt: now, leftAt: 0 });
  var settle = (s) => ({ ...s, settled: true });
  var notify = (s, notice) => ({ ...s, notice });
  var linkSent = (s, split) => split !== "split" && !s.dismissed ? { ...s, steps: true } : s;
  var dismissSteps = (s) => ({ ...s, dismissed: true, steps: false });
  var askForSteps = (s) => ({ ...s, dismissed: false, steps: true });
  var turnOn = (s) => ({ ...askForSteps(s), on: true, settled: true });
  var turnOff = (s) => ({ ...s, on: false, settled: false, tab: null });
  function noteSplit(s, split) {
    if (split === "split") return { ...s, steps: false, wasSplit: true };
    return s.wasSplit ? { ...s, wasSplit: false, dismissed: false } : s;
  }
  function tabText(s, now) {
    if (s.notice) return s.notice;
    if (isAway(s, now)) return "second tab: away on another site (← Back to FBref returns it)";
    if (!isPresent(s, now)) return isOpening(s, now) ? "second tab: opening…" : "second tab: not found";
    return `second tab: ${s.tab.visible ? "visible" : "hidden"}${s.tab.w ? `, ${s.tab.w} px` : ""}`;
  }
  function viewOf(s, now, onScreen2) {
    if (!s.on) return null;
    const split = splitOf(s, now, onScreen2);
    const text3 = tabText(s, now);
    if (s.steps && split !== "split")
      return { mode: "prompt", split, text: text3, canOpen: split === "none" && (isAway(s, now) || !isOpening(s, now)) };
    return { mode: "chip", split, text: text3, canOpen: split === "none" };
  }

  // src/match-browser/ui/status-box.js
  var OFF = { title: "Turn the match browser off" };
  var steps = ({ text: text3, canOpen }, on) => [
    el("div", { class: "fd-mb-h" }, "⇆ Match browser: open Split View"),
    el(
      "div",
      {},
      "In the tab bar, hold Alt and click the “⇆ Match browser” tab (or right-click it → Open in Split View). This message goes away when the two sides are on screen."
    ),
    el("div", { class: "fd-mb-diag" }, text3),
    el(
      "div",
      { class: "fd-mb-btns" },
      canOpen ? button("Open the tab again", on.openTab, { class: "fd-mb-main" }) : null,
      button("Continue without split", on.dismiss),
      button("Turn off", on.off, OFF)
    )
  ];
  var line = ({ split, text: text3, canOpen }, on) => [
    el("span", { class: "fd-mb-h" }, `⇆ Match browser · ${split === "split" ? "split" : "not split"}`),
    el("span", { class: "fd-mb-diag" }, text3),
    canOpen ? button("Open tab", on.openTab) : null,
    split === "split" ? null : button("Steps", on.steps),
    button("✕", on.off, OFF)
  ];
  function createStatusBox(on) {
    let box2 = null;
    let drawn = "";
    return function show(view) {
      const next = view ? JSON.stringify(view) : "";
      if (next === drawn) return;
      drawn = next;
      if (!view) {
        box2.hidden = true;
        return;
      }
      if (!box2) {
        box2 = el("div", { id: "fd-mb" });
        document.body.appendChild(box2);
      }
      box2.hidden = false;
      box2.dataset.mode = view.mode;
      box2.replaceChildren(...(view.mode === "prompt" ? steps(view, on) : line(view, on)).filter(Boolean));
    };
  }

  // src/match-browser/ui/opener.js
  var BEAT = 1500;
  var ACK_WAIT = 700;
  var SETTLE = 800;
  var NOTICE = 5e3;
  var isDayUrl = (url) => typeof url === "string" && url.startsWith(`${FBREF}/`) && !!dateOfDayPath(url.slice(FBREF.length));
  var isPlainClick = (e) => !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  var onScreen = () => document.visibilityState === "visible";
  var unmarkRow = () => document.querySelectorAll("tr.fd-mb-row").forEach((r) => r.classList.remove("fd-mb-row"));
  function markRow(href) {
    unmarkRow();
    const key = keyFromHref(href);
    const link = key && matchupLinks().find((a) => keyFromHref(a.getAttribute("href")) === key);
    link?.closest("tr")?.classList.add("fd-mb-row");
  }
  var openInTab = (url) => openTab(withTag(url || location.origin + dayPath()), { front: false });
  function createMatchBrowser() {
    let now = newSession(matchBrowser.isOn());
    let onState = () => {
    };
    const split = () => splitOf(now, Date.now(), onScreen());
    const show = createStatusBox({
      openTab: () => openTab2(),
      dismiss: () => redraw2(dismissSteps(now)),
      steps: () => redraw2(askForSteps(now)),
      off: () => turn2(false)
    });
    function redraw2(next) {
      now = next;
      show(viewOf(now, Date.now(), onScreen()));
    }
    function change(next) {
      now = next;
      const s = split();
      now = noteSplit(now, s);
      onState(s);
      if (now.settled) redraw2(now);
    }
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
    const send = (message) => channel && channel.postMessage({ from: "opener", ...message });
    let count4 = 0;
    const waiting = /* @__PURE__ */ new Map();
    const heard = {
      pong: (m) => change(answered(now, m, Date.now())),
      ack({ n: n2 }) {
        clearTimeout(waiting.get(n2));
        waiting.delete(n2);
      },
      // "Other fixtures" in the second tab: show that day here.
      day({ url }) {
        if (!isDayUrl(url)) return;
        send({ type: "dayack" });
        if (location.href.split("#")[0] !== url) location.assign(url);
      },
      away: () => change(left(now, Date.now())),
      loaded({ href }) {
        markRow(href);
        change(loaded(now, Date.now()));
      }
    };
    if (channel)
      channel.onmessage = (e) => {
        const m = e.data || {};
        if (m.from === "viewer" && Object.hasOwn(heard, m.type)) heard[m.type](m);
      };
    function openTab2(url) {
      now = opened(now, Date.now());
      openInTab(url);
    }
    function onClick(e) {
      const link = isPlainClick(e) && matchupLinkAt(e.target);
      if (!link) return;
      e.preventDefault();
      if (isAway(now, Date.now())) sayAway();
      else sendLink(link.href);
      markRow(link.getAttribute("href"));
    }
    function sayAway() {
      change(notify(now, "The second tab is on another site: use ← Back to FBref there first."));
      setTimeout(() => change(notify(now, "")), NOTICE);
    }
    function sendLink(url) {
      const n2 = ++count4;
      const noAnswer = () => {
        waiting.delete(n2);
        now = gone(now);
        openTab2(url);
        change(now);
      };
      send({ type: "go", url, n: n2 });
      waiting.set(n2, setTimeout(noAnswer, ACK_WAIT));
      change(linkSent(now, split()));
    }
    let beat = 0;
    function ping() {
      send({ type: "ping", n: ++count4 });
      change(forgetStale(now, Date.now()));
    }
    function startBeat() {
      if (beat) return;
      document.addEventListener("click", onClick, false);
      beat = setInterval(ping, BEAT);
      setTimeout(() => change(settle(now)), SETTLE);
      ping();
    }
    function stopBeat() {
      clearInterval(beat);
      beat = 0;
      document.removeEventListener("click", onClick, false);
      for (const timer of waiting.values()) clearTimeout(timer);
      waiting.clear();
    }
    const makeRoom = () => document.body.classList.toggle("fd-mb-compact", now.on);
    function turn2(on) {
      matchBrowser.setOn(on);
      if (on) {
        const found2 = isPresent(now, Date.now());
        now = turnOn(now);
        makeRoom();
        if (!found2) openTab2();
        startBeat();
        change(now);
      } else {
        send({ type: "close" });
        stopBeat();
        unmarkRow();
        redraw2(turnOff(now));
        makeRoom();
        change(now);
      }
    }
    return {
      isOn: () => now.on,
      toggle: () => turn2(!now.on),
      // the page just opened: carry on if it was left on
      start() {
        makeRoom();
        if (now.on) startBeat();
      },
      // for the panel button
      onState: (fn) => {
        onState = fn;
      },
      state: split
    };
  }

  // src/match-browser/ui/styles.js
  var MATCH_BROWSER_CSS = `
    #fd-saved-list-panel .fd-panel-header button.fd-mb-on { background: ${COLOR.gold}; color: ${COLOR.text}; border-radius: 4px; }
    tr.fd-mb-row td, tr.fd-mb-row th { box-shadow: inset 0 -2px 0 #1565c0; background-color: #e3f0ff !important; }
    /* Room for the split: the columns that matter least while games are opened beside the table. */
    ${SPARE_COLUMNS.map((column3) => `body.fd-mb-compact table ${column3}`).join(", ")} { display: none !important; }
    #fd-mb { position: fixed; left: 20px; bottom: 20px; z-index: ${LAYER.matchBrowser}; font: 13px var(--fd-font, sans-serif); color: ${COLOR.panelGreen};
        background: #fff; border: 2px solid ${COLOR.panelGreen}; border-radius: 8px; box-shadow: 0 6px 14px rgba(0,0,0,.25);
        max-width: 340px; padding: 10px 12px; }
    #fd-mb .fd-mb-h { font-weight: bold; margin-bottom: 4px; }
    #fd-mb .fd-mb-diag { color: ${COLOR.quiet}; font-size: 11px; margin-top: 4px; }
    #fd-mb .fd-mb-btns { margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; }
    #fd-mb button { cursor: pointer; padding: 3px 8px; ${buttonLook().soft} }
    #fd-mb button.fd-mb-main { ${buttonLook().solid} }
    #fd-mb[data-mode="chip"] { padding: 5px 10px; border-radius: 16px; display: flex; gap: 8px; align-items: center; }
    #fd-mb[data-mode="chip"] .fd-mb-h { margin: 0; }
    #fd-mb[data-mode="chip"] .fd-mb-diag { margin: 0; }
    #fd-mb[hidden] { display: none !important; }
`;
  var SECOND_TAB_CSS = `
    #fd-mb-placeholder { position: fixed; inset: 0; z-index: ${LAYER.wholePage}; background: ${COLOR.greenTint}; display: flex; align-items: center;
        justify-content: center; font: 16px sans-serif; color: ${COLOR.panelGreen}; text-align: center; padding: 2em; }
`;

  // src/match-browser/ui/viewer.js
  var FLAG = "fbref_match_browser_tab";
  function flagged() {
    try {
      return sessionStorage.getItem(FLAG) === "1";
    } catch {
      return false;
    }
  }
  function isViewer() {
    return location.hash === TAG || window.name === TAB_NAME || flagged();
  }
  function isPlaceholder() {
    return location.hash === TAG && DAILY_PAGES.test(location.pathname);
  }
  function showPlaceholder() {
    document.title = "⇆ Match browser";
    addStyles("fd-mb-tab-css", SECOND_TAB_CSS);
    const box2 = document.createElement("div");
    box2.id = "fd-mb-placeholder";
    box2.textContent = "⇆ Match browser. Click a Head-to-Head link on the day’s matches page in the other tab and it opens here.";
    document.body.appendChild(box2);
  }
  function askMatchesPageToShow(url) {
    return new Promise((resolve) => {
      if (typeof BroadcastChannel === "undefined") return resolve(false);
      const ch = new BroadcastChannel(CHANNEL);
      const done = (ok) => {
        clearTimeout(timer);
        ch.close();
        resolve(ok);
      };
      const timer = setTimeout(() => done(false), 700);
      ch.onmessage = (e) => {
        if (e.data && e.data.from === "opener" && e.data.type === "dayack") done(true);
      };
      ch.postMessage({ from: "viewer", type: "day", url });
    });
  }
  function startViewer() {
    if (!isViewer()) return false;
    window.name = TAB_NAME;
    try {
      sessionStorage.setItem(FLAG, "1");
    } catch {
    }
    if (typeof BroadcastChannel === "undefined") return false;
    const ch = new BroadcastChannel(CHANNEL);
    const send = (m) => ch.postMessage({ from: "viewer", ...m });
    let loading2 = false;
    window.addEventListener("pagehide", () => {
      if (!loading2) send({ type: "away" });
    });
    ch.onmessage = (e) => {
      const m = e.data || {};
      if (m.from !== "opener") return;
      if (m.type === "ping") {
        send({
          type: "pong",
          n: m.n,
          visible: document.visibilityState === "visible",
          w: window.innerWidth,
          ow: window.outerWidth,
          href: location.href
        });
      } else if (m.type === "go" && isAllowedTarget(m.url)) {
        send({ type: "ack", n: m.n });
        loading2 = true;
        location.assign(withTag(m.url));
      } else if (m.type === "close") {
        window.close();
      }
    };
    if (isPlaceholder()) showPlaceholder();
    send({ type: "loaded", href: location.href });
    return true;
  }

  // src/domain/watchlist/watchlist-store.js
  function loadWatchlist() {
    const seen = /* @__PURE__ */ new Set();
    return read("watchlist").filter((m) => !seen.has(m.id) && seen.add(m.id));
  }
  function saveWatchlist(list2) {
    write("watchlist", list2);
  }

  // src/domain/hidden-names/styles.js
  var CODE = "font: 600 13px ui-monospace, Consolas, monospace; letter-spacing: .06em;";
  var HIDDEN_NAMES_CSS = `
    [data-fd-code] { font-size: 0 !important; }
    [data-fd-code] > * { display: none !important; }
    [data-fd-code]::before { content: attr(data-fd-code); ${CODE} color: ${COLOR.text}; }
    .fd-cover { font-size: 0 !important; }
    .fd-cover::before { content: attr(data-fd-shown); font-size: var(--fd-size); line-height: var(--fd-line); }
    .fd-hidden-note { font-size: 0 !important; }
    .fd-match-title.fd-code { ${CODE} }
    .fd-eye { cursor: pointer; background: transparent; border: none; margin: 0 0 0 4px; padding: 0 4px; font-size: 15px; line-height: 1;
        vertical-align: middle; opacity: .45; }
    .fd-eye::before { content: '👁'; }
    .fd-eye:hover, .fd-eye.fd-eye-open { opacity: 1; }
`;

  // src/domain/hidden-names/cover.js
  var SHOWN = "data-fd-shown";
  var COVER = "fd-cover";
  var LEAVE = "script, style, noscript, textarea, select";
  var HINTS = ["title", "aria-label"];
  function createCover({ swap, silent, mute, muted }) {
    const hints = /* @__PURE__ */ new Map();
    let observer = null;
    function texts() {
      const walker = document.createTreeWalker(document.body, window.NodeFilter.SHOW_TEXT);
      const found2 = [];
      while (walker.nextNode()) {
        const node = (
          /** @type {Text} */
          walker.currentNode
        );
        if (node.data.trim() && !node.parentElement.closest(LEAVE)) found2.push(node);
      }
      return found2;
    }
    function coverText(node) {
      const around2 = node.parentElement;
      const shown3 = around2.closest(mute) ? muted : swap(node.data);
      const covered = around2.classList.contains(COVER);
      if (shown3 === node.data) {
        if (covered) uncover(around2);
        return;
      }
      if (covered) {
        around2.setAttribute(SHOWN, shown3);
        return;
      }
      const { fontSize, lineHeight } = getComputedStyle(around2);
      const cover = document.createElement("span");
      cover.className = COVER;
      cover.setAttribute(SHOWN, shown3);
      cover.style.setProperty("--fd-size", fontSize);
      cover.style.setProperty("--fd-line", lineHeight);
      node.replaceWith(cover);
      cover.append(node);
    }
    const uncover = (cover) => cover.replaceWith(...cover.childNodes);
    function coverHints() {
      for (const e of document.body.querySelectorAll("[title], [aria-label]"))
        for (const name of HINTS) {
          const text3 = e.getAttribute(name);
          const shown3 = e.matches(silent) ? "" : swap(text3 || "");
          if (!text3 || shown3 === text3) continue;
          hints.set(e, { ...hints.get(e), [name]: { was: text3, shown: shown3 } });
          e.setAttribute(name, shown3);
        }
    }
    function coverAll() {
      texts().forEach(coverText);
      coverHints();
      observer.takeRecords();
    }
    function start() {
      if (observer) return;
      observer = new MutationObserver(coverAll);
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: HINTS });
      coverAll();
    }
    function stop() {
      if (!observer) return;
      observer.disconnect();
      observer = null;
      document.querySelectorAll(`.${COVER}`).forEach(uncover);
      for (const [e, all] of hints)
        for (const [name, { was, shown: shown3 }] of Object.entries(all)) if (e.getAttribute(name) === shown3) e.setAttribute(name, was);
      hints.clear();
    }
    return { start, stop };
  }

  // src/domain/hidden-names/eye.js
  function eyeButton(hidden, onToggle) {
    const title = hidden ? "Show the team names of this match" : "Hide the team names of this match";
    const click = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onToggle();
    };
    return button("", click, { class: `fd-eye${hidden ? "" : " fd-eye-open"}`, title, "aria-label": title });
  }

  // src/domain/hidden-names/code.js
  var SIGNS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var LENGTH = 4;
  function numberOf(text3) {
    let n2 = 2166136261;
    for (const sign of text3) n2 = Math.imul(n2 ^ sign.codePointAt(0), 16777619);
    n2 = Math.imul(n2 ^ n2 >>> 15, 739982445);
    n2 = Math.imul(n2 ^ n2 >>> 12, 695872825);
    return (n2 ^ n2 >>> 15) >>> 0;
  }
  function codeOf(name, date, secret) {
    const n2 = numberOf(`${secret}|${date}|${name}`);
    return Array.from({ length: LENGTH }, (_, i) => SIGNS[(n2 >>> 5 * i) % SIGNS.length]).join("");
  }

  // src/domain/hidden-names/hidden-names-store.js
  var hidingSettings = () => read("hiddenNames");
  var saveHidingSettings = (settings3) => write("hiddenNames", { ...hidingSettings(), ...settings3 });
  var isRevealed = (id) => id in read("revealedNames");
  function saveRevealed(id, revealed) {
    const all = { ...read("revealedNames") };
    if (revealed) all[id] = Date.now();
    else delete all[id];
    write("revealedNames", all);
  }

  // src/domain/hidden-names/hidden-names.js
  var isHiding = () => hidingSettings().on;
  var isHidden = (id) => isHiding() && !isRevealed(id);
  var toggleNames = (id) => saveRevealed(id, isHidden(id));
  function switchHiding(on) {
    const secret = hidingSettings().secret || crypto.randomUUID();
    saveHidingSettings({ on, secret });
  }
  function shownNames({ id, date, home, away, notes = "" }) {
    if (!isHidden(id)) return { hidden: false, home, away, notes };
    const { secret } = hidingSettings();
    const [homeCode, awayCode] = [home, away].map((name) => codeOf(name, date, secret));
    return { hidden: true, home: homeCode, away: awayCode, notes: notes.replaceAll(home, homeCode).replaceAll(away, awayCode) };
  }

  // src/domain/hidden-names/rows.js
  var MARK = "data-fd-code";
  function createHiddenRows({ infoOf: infoOf2, onToggle }) {
    function mark(row4, info) {
      const { hidden, home, away, notes } = shownNames({ id: info.id, ...info.record });
      const cells4 = nameCells(row4);
      const codes = [
        [cells4.home, home],
        [cells4.away, away],
        [cells4.venue, "–"]
      ];
      for (const [cell, code] of codes) {
        if (!cell) continue;
        if (hidden) cell.setAttribute(MARK, code);
        else cell.removeAttribute(MARK);
      }
      cells4.star.classList.toggle("fd-hidden-note", hidden && notes !== info.record.notes);
      const eye = row4.querySelector(".fd-eye");
      if (eye) eye.remove();
      if (!isHiding()) return;
      const toggle = () => {
        toggleNames(info.id);
        onToggle();
      };
      cells4.star.append(eyeButton(hidden, toggle));
    }
    function render() {
      for (const table2 of scheduleTables())
        for (const row4 of table2.querySelectorAll("tbody tr")) {
          const info = infoOf2(row4);
          if (info) mark(row4, info);
        }
    }
    return { render };
  }

  // src/domain/hidden-names/settings-section.js
  function hiddenNamesSection({ apply: apply2 }) {
    const change = (e) => {
      switchHiding(e.target.checked);
      apply2();
    };
    return [
      el("h4", {}, "Team names"),
      el("label", {}, el("input", { type: "checkbox", class: "fd-hide-names", checked: isHiding(), on: { change } }), "Hide team names"),
      el(
        "p",
        { class: "fd-hint" },
        "Codes in place of the names, new ones every day, so you judge a match before you know who plays. The eye beside a match shows its names."
      )
    ];
  }

  // src/domain/hidden-names/swap.js
  var escaped = (text3) => text3.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  function swapper(pairs) {
    const known2 = new Map(pairs.filter(([text3]) => text3 && text3.length > 1));
    if (!known2.size) return (text3) => text3;
    const any = [...known2.keys()].sort((a, b) => b.length - a.length).map(escaped).join("|");
    const words2 = new RegExp(`(?<![\\p{L}\\p{N}])(?:${any})(?![\\p{L}\\p{N}])`, "gu");
    return (text3) => text3.replace(words2, (found2) => known2.get(found2));
  }

  // src/domain/notes/notes-store.js
  var noteOf = (id) => read("matchNotes")[id] || null;
  var notedIds = () => new Set(Object.keys(read("matchNotes")));
  function saveNote(id, note) {
    const all = { ...read("matchNotes") };
    if (note) all[id] = note;
    else delete all[id];
    write("matchNotes", all);
  }

  // src/domain/notes/notes.js
  var MOST = 140;
  function noteFrom(old, written, { now, kickOff }) {
    const text3 = clean(written).slice(0, MOST).trim();
    if (!text3) return null;
    if (old && old.text === text3) return old;
    const start = kickOff || old && old.kickOff || null;
    if (old && start && now >= start) return { ...old, text: text3, kickOff: start, changed: now };
    return { text: text3, at: now, ...start ? { kickOff: start } : {} };
  }
  var moment = (at, kickOff) => {
    const side = at < kickOff ? ", before kick-off" : ", after kick-off";
    return `${localDay(at)} ${localClock(at)}${kickOff ? side : ""}`;
  };
  var whenText = ({ at, kickOff, changed }) => moment(at, kickOff) + (changed ? ` · changed ${moment(changed, kickOff)}` : "");

  // src/domain/notes/note-box.js
  function createNoteBox({ id, kickOff = null, writing = false, onSaved = () => {
  } }) {
    const element = el("div", { class: "fd-note" });
    let busy = false;
    function show() {
      busy = false;
      const note = noteOf(id);
      if (note && isHidden(id)) return element.replaceChildren(el("small", {}, "Your note is hidden with the team names."));
      if (!note) return element.replaceChildren(button("✎ Add a note", write2, { class: "fd-note-add" }));
      element.replaceChildren(
        button("✎", write2, { class: "fd-note-change", title: "Change the note" }),
        el("span", { class: "fd-note-text" }, note.text),
        el("small", {}, whenText(note))
      );
    }
    function write2() {
      busy = true;
      const old = noteOf(id);
      const count4 = el("small", { class: "fd-note-count" });
      const area = (
        /** @type {HTMLTextAreaElement} */
        el("textarea", { rows: 3, maxLength: MOST, "aria-label": "Your note" })
      );
      const tell = () => count4.textContent = `${area.value.length} / ${MOST} · Enter saves, Esc cancels`;
      const save = () => {
        const note = noteFrom(noteOf(id), area.value, { now: Date.now(), kickOff });
        if (note !== old) saveNote(id, note);
        show();
        onSaved({ note, isNew: !!note && !old });
      };
      area.value = old ? old.text : "";
      area.addEventListener("input", tell);
      area.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") show();
        if (e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        save();
      });
      tell();
      const buttons = [button("Cancel", show, { class: "fd-note-act" }), button("Save", save, { class: "fd-note-act fd-solid" })];
      element.replaceChildren(area, el("div", { class: "fd-note-foot" }, count4, ...buttons));
      area.focus();
    }
    show();
    if (writing && !noteOf(id) && !isHidden(id)) write2();
    return {
      element,
      update: () => {
        if (!busy) show();
      },
      focus: () => element.querySelector("textarea")?.focus()
    };
  }

  // src/domain/notes/note-button.js
  function noteButton(onClick) {
    const click = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    };
    return button("", click, { class: "fd-note-btn" });
  }
  function showNoteButton(noteBtn, id) {
    const note = noteOf(id);
    const text3 = isHidden(id) ? "Your note is hidden with the team names" : note && `${note.text}
${whenText(note)}`;
    noteBtn.classList.toggle("fd-noted", !!note);
    noteBtn.title = note ? text3 : "Add a note";
    noteBtn.setAttribute("aria-label", note ? "Your note" : "Add a note");
  }

  // src/domain/notes/styles.js
  var NOTES_CSS = `
    .fd-note { font-size: 13px; line-height: 18px; color: ${COLOR.text}; text-align: left; overflow-wrap: anywhere; }
    .fd-note small { display: block; margin-top: 1px; color: ${COLOR.quiet}; font-size: 11px; }
    .fd-note .fd-note-add, .fd-note .fd-note-change { padding: 0; border: 0; background: none; color: ${COLOR.panelGreen}; font: inherit; cursor: pointer; }
    .fd-note .fd-note-add { text-decoration: underline; }
    .fd-note .fd-note-change { margin-right: 6px; font-weight: bold; }
    .fd-note textarea { display: block; width: 100%; box-sizing: border-box; padding: 5px 8px; border: 1px solid ${COLOR.panelGreen}; border-radius: 4px;
        background: #fff; color: ${COLOR.text}; font: inherit; resize: none; }
    .fd-note .fd-note-foot { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; margin-top: 6px; }
    .fd-note .fd-note-count { margin: 0 auto 0 0; }
    .fd-note .fd-note-act { padding: 2px 12px; font: inherit; line-height: 20px; cursor: pointer; ${buttonLook().soft} }
    .fd-note .fd-note-act.fd-solid { ${buttonLook().solid} }

    .fd-note-popup { width: 340px; max-width: 86vw; }
    .fd-note-popup h3 { margin: 0 28px 8px 0; font-size: 14px; }

    .fd-note-btn { padding: 0 4px; border: 0; background: none; color: ${COLOR.line}; font-size: 15px; font-weight: bold; line-height: 1; vertical-align: middle; cursor: pointer; }
    .fd-note-btn::before { content: '✎'; }
    .fd-note-btn.fd-noted { color: ${COLOR.panelGreen}; }
    .fd-note-btn:hover { color: ${COLOR.panelGreenHover}; }
`;

  // src/domain/odds/odds-leagues.js
  var LEAGUES = [
    [9, "soccer_epl", "Premier League"],
    [10, "soccer_efl_champ", "Championship"],
    [15, "soccer_england_league1", "League One"],
    [16, "soccer_england_league2", "League Two"],
    [690, "soccer_england_efl_cup", "EFL Cup"],
    [514, "soccer_fa_cup", "FA Cup"],
    // Spain: La Liga (12) only among the leagues; Segunda División (17) left out on purpose.
    [12, "soccer_spain_la_liga", "La Liga"],
    [569, "soccer_spain_copa_del_rey", "Copa del Rey"],
    // 2. Bundesliga (33) left out on purpose.
    [20, "soccer_germany_bundesliga", "Bundesliga"],
    [521, "soccer_germany_dfb_pokal", "DFB-Pokal"],
    [183, "soccer_germany_bundesliga_women", "Frauen-Bundesliga"],
    [59, "soccer_germany_liga3", "3. Liga"],
    // Italy: Serie A (11) only; Serie B (18) left out on purpose.
    [11, "soccer_italy_serie_a", "Serie A"],
    [529, "soccer_italy_coppa_italia", "Coppa Italia"],
    [13, "soccer_france_ligue_one", "Ligue 1"],
    [60, "soccer_france_ligue_two", "Ligue 2"],
    // 60 (unverified)
    [518, "soccer_france_coupe_de_france", "Coupe de France"],
    [23, "soccer_netherlands_eredivisie", "Eredivisie"],
    [32, "soccer_portugal_primeira_liga", "Primeira Liga"],
    [40, "soccer_spl", "Scottish Premiership"],
    [37, "soccer_belgium_first_div", "Belgian Pro League"],
    [26, "soccer_turkey_super_league", "Süper Lig"],
    [27, "soccer_greece_super_league", "Super League Greece"],
    [56, "soccer_austria_bundesliga", "Austrian Bundesliga"],
    [57, "soccer_switzerland_superleague", "Swiss Super League"],
    [36, "soccer_poland_ekstraklasa", "Ekstraklasa"],
    [28, "soccer_norway_eliteserien", "Eliteserien"],
    [29, "soccer_sweden_allsvenskan", "Allsvenskan"],
    [50, "soccer_denmark_superliga", "Danish Superliga"],
    [43, "soccer_finland_veikkausliiga", "Veikkausliiga"],
    [30, "soccer_russia_premier_league", "Russian Premier League"],
    [8, "soccer_uefa_champs_league", "Champions League"],
    [181, "soccer_uefa_champs_league_women", "Champions League (Women)"],
    [19, "soccer_uefa_europa_league", "Europa League"],
    // (unverified)
    [882, "soccer_uefa_europa_conference_league", "Conference League"],
    // (unverified)
    [677, "soccer_uefa_nations_league", "UEFA Nations League"],
    [22, "soccer_usa_mls", "MLS"],
    [31, "soccer_mexico_ligamx", "Liga MX"],
    [35, "soccer_chile_campeonato", "Chilean Liga de Primera"],
    [24, "soccer_brazil_campeonato", "Brazil Série A"],
    [21, "soccer_argentina_primera_division", "Argentina Liga Profesional"],
    [14, "soccer_conmebol_copa_libertadores", "Copa Libertadores"],
    [70, "soccer_saudi_arabia_pro_league", "Saudi Pro League"],
    [65, "soccer_australia_aleague", "A-League Men"],
    [25, "soccer_japan_j_league", "J1 League"],
    [55, "soccer_korea_kleague1", "K League 1"],
    [62, "soccer_china_superleague", "Chinese Super League"],
    // National-team tournaments (no games until each one is played).
    [1, "soccer_fifa_world_cup", "FIFA World Cup"],
    [106, "soccer_fifa_world_cup_womens", "Women's World Cup"],
    [676, "soccer_uefa_european_championship", "UEFA Euro"],
    [685, "soccer_conmebol_copa_america", "Copa América"],
    [681, "soccer_concacaf_gold_cup", "CONCACAF Gold Cup"],
    [656, "soccer_africa_cup_of_nations", "Africa Cup of Nations"]
  ].map(([fb, key, name]) => ({
    fb: String(fb),
    key: String(key),
    name: String(name),
    women: WOMEN_COMPS.has(String(fb)),
    provider: "theoddsapi"
  }));
  var ODDSPAPI = [
    [63, 170, "Croatia HNL"],
    [66, 172, "Czech First League"],
    [46, 187, "Hungary NB I"],
    [47, 152, "Romania Liga I"],
    [54, 210, "Serbia SuperLiga"],
    [39, 218, "Ukrainian Premier League"],
    [67, 247, "Bulgarian First League"],
    [69, 9, "Challenger Pro League"],
    [51, 131, "Eerste Divisie"],
    [41, 241, "Colombia Primera A"],
    [58, 240, "Ecuador Liga Pro"],
    [44, 406, "Peru Liga 1"],
    [61, 693, "Paraguay División de Honor"],
    [74, 866, "Bolivia División Profesional"],
    [45, 278, "Uruguay Liga AUF"],
    [105, 231, "Venezuela Primera División"],
    [905, 28538, "Argentina Copa de la Liga"],
    [211, 28432, "Canadian Premier League"],
    [577, 495, "US Open Cup"],
    [82, 1900, "Indian Super League"],
    [64, 915, "Persian Gulf Pro League"],
    [52, 358, "South African Premiership"],
    [664, 246, "AFC Asian Cup"],
    [189, 1044, "Women's Super League"],
    [230, 1127, "Liga F (Women)"],
    [193, 1139, "Première Ligue (Women)"],
    [208, 20808, "Serie A (Women)"],
    [520, 686, "DFB-Pokal Frauen"],
    [196, 1894, "A-League Women"],
    [286, 14197, "ÖFB Frauen-Bundesliga"],
    [296, 2268, "Belgian Women's Super League"],
    [195, 2270, "Vrouwen Eredivisie (Women)"],
    [893, 34590, "WE League (Women)"],
    [206, 15091, "Brazil Série A1 (Women)"],
    [185, 201, "Toppserien (Women)"],
    [187, 214, "Damallsvenskan (Women)"],
    [894, 29918, "Swiss Women's Super League"],
    [182, 1690, "NWSL (Women)"],
    [884, 33115, "NWSL Fall Series (Women)"],
    [162, 477, "Women's Euro"],
    [180, 437, "Olympics (Women)"],
    [158, 36571, "Copa América Femenina"],
    [156, 14604, "Women's AFCON"],
    [157, 1954, "CONCACAF W Championship (Women)"],
    [161, 1692, "AFC Women's Asian Cup"],
    [340, 14193, "A-Liga (Women)"]
  ].map(([fb, tid, name]) => ({
    fb: String(fb),
    key: `op_${tid}`,
    tid: Number(tid),
    name: String(name),
    women: WOMEN_COMPS.has(String(fb)),
    provider: "oddspapi"
  }));
  LEAGUES.push(...ODDSPAPI);
  var BY_FB = new Map(LEAGUES.map((l) => [l.fb, l]));
  var leagueForComp = (compId) => BY_FB.get(String(compId)) || null;
  var leagueByKey = (key) => LEAGUES.find((l) => l.key === key) || null;

  // src/domain/odds/odds-settings.js
  var BOOKS = ["1xbet", "marathonbet"];
  var BOOK_NAMES = { "1xbet": "1xBet", marathonbet: "Marathonbet" };
  var bookOrder = () => {
    const def = settings2().book;
    return [def, ...BOOKS.filter((b) => b !== def)];
  };
  var settings2 = () => read("oddsSettings");
  function saveSettings(patch) {
    const next = { ...settings2(), ...patch };
    write("oddsSettings", next);
    return next;
  }
  var leagues = () => LEAGUES.slice().sort((a, b) => a.name.localeCompare(b.name));
  var hasKey = (l) => !!l && !!(l.provider === "oddspapi" ? settings2().oddspapiKey : settings2().apiKey);
  var leagueForComp2 = (compId) => {
    const l = leagueForComp(compId);
    return hasKey(l) ? l : null;
  };
  var isTicked = (key) => !settings2().disabled.includes(key);
  var isException = (key) => {
    const l = leagueByKey(key);
    return !isTicked(key) || !!(l && l.women && !settings2().includeWomen);
  };
  function setEnabled(key, on) {
    const off = new Set(settings2().disabled);
    if (on) off.delete(key);
    else off.add(key);
    saveSettings({ disabled: [...off] });
  }
  var clearExceptions = () => saveSettings({ disabled: [] });
  var exceptAll = () => saveSettings({ disabled: LEAGUES.map((l) => l.key) });

  // src/domain/odds/kept-odds.js
  function dayWindow(date) {
    const midnight = Date.parse(`${date}T00:00:00Z`);
    const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
    return { from: iso(midnight - 4 * HOUR), to: iso(midnight + DAY2 + 8 * HOUR) };
  }
  var inWindow = (ev, { from, to }) => ev.start >= from && ev.start <= to;
  var keptOdds = () => read("keptOdds");
  var league = (key) => keptOdds()[key] || null;
  function isHeld(key, date) {
    const lg = league(key);
    if (!lg) return false;
    const win = dayWindow(date);
    return lg.dates.includes(date) || lg.events.some((e) => inWindow(e, win));
  }
  function oddsFor(date) {
    const all = keptOdds();
    const win = dayWindow(date);
    const out = {};
    for (const [key, lg] of Object.entries(all)) {
      const events = lg.events.filter((e) => inWindow(e, win));
      if (events.length || lg.dates.includes(date)) out[key] = { at: lg.at, events };
    }
    return Object.keys(out).length ? out : null;
  }
  function keepLeague(key, { at, events }, date) {
    const kept = keptOdds();
    const old = kept[key] || { events: [], dates: [] };
    kept[key] = { at, events: mergeEvents(old.events, events), dates: [.../* @__PURE__ */ new Set([...old.dates, date])] };
    write("keptOdds", kept);
  }
  function addKeptOdds(leagues3) {
    const kept = keptOdds();
    for (const [key, theirs] of Object.entries(leagues3)) {
      const ours = kept[key];
      if (!ours) {
        kept[key] = theirs;
        continue;
      }
      const [newer, older] = ours.at >= theirs.at ? [ours, theirs] : [theirs, ours];
      const known2 = new Set(newer.events.map((e) => e.id));
      kept[key] = {
        at: newer.at,
        events: [...newer.events, ...older.events.filter((e) => !known2.has(e.id))],
        dates: [.../* @__PURE__ */ new Set([...newer.dates, ...older.dates])]
      };
    }
    write("keptOdds", kept);
  }
  function mergeEvents(old, fresh2, now = Date.now()) {
    const started = (e) => e.start && Date.parse(e.start) <= now;
    const keep2 = old.filter(started);
    const ids = new Set(keep2.map((e) => e.id));
    return [...keep2, ...fresh2.filter((e) => !ids.has(e.id) && !(started(e) && keep2.some((k) => k.home === e.home && k.away === e.away)))];
  }

  // src/domain/odds/find-odds.js
  var fixtureOf = ({ homeNames, awayNames, utc, women }) => ({ utc, women, home: withAliases(homeNames), away: withAliases(awayNames) });
  var candidatesOf = (events, leagueKey) => (events || []).map((ev) => ({
    utc: ev.start ? Date.parse(ev.start) : null,
    home: [ev.home],
    away: [ev.away],
    women: !!(leagueByKey(leagueKey) || {}).women,
    ev,
    leagueKey
  }));
  function oddsOf(ev, swapped, leagueKey, at) {
    const h2h = ev.h2h && (swapped ? { home: ev.h2h.away, draw: ev.h2h.draw, away: ev.h2h.home } : ev.h2h);
    const lgInfo = leagueByKey(leagueKey);
    let dc = ev.dc || null;
    if (dc && swapped) dc = { homeDraw: dc.drawAway, homeAway: dc.homeAway, drawAway: dc.homeDraw };
    return { league: lgInfo ? lgInfo.name : leagueKey, leagueKey, source: ev.source, h2h, dc, at };
  }
  function onDay(date, leagueKey, game) {
    const day2 = oddsFor(date);
    const lg = day2 && day2[leagueKey];
    if (!lg) return null;
    const hit = findSameMatch(fixtureOf(game), candidatesOf(lg.events, leagueKey), { anyTime: true, oneTeam: true });
    return hit && { ev: hit.candidate.ev, swapped: hit.swapped, leagueKey, at: lg.at };
  }
  function anywhere(game) {
    const date = game.date || (game.utc ? new Date(game.utc).toISOString().slice(0, 10) : null);
    if (!date) return null;
    const own = leagueForComp(game.compId);
    const asOnMatchesPage = own && onDay(date, own.key, game);
    if (asOnMatchesPage) return asOnMatchesPage;
    const kept = keptOdds();
    const fixture = fixtureOf(game);
    const inOwn = own && game.utc ? candidatesOf((kept[own.key] || {}).events, own.key) : [];
    const hit = findSameMatch(fixture, inOwn, { oneTeam: true }) || onlyMatch(fixture, date);
    if (!hit) return null;
    const { ev, leagueKey } = hit.candidate;
    return { ev, swapped: hit.swapped, leagueKey, at: kept[leagueKey].at };
  }
  function onlyMatch(fixture, date) {
    const thatDay = Object.entries(oddsFor(date) || {}).flatMap(([key, lg]) => candidatesOf(lg.events, key));
    const find = (candidates) => findSameMatch(fixture, candidates, { anyTime: true });
    const hit = find(thatDay);
    return hit && !find(thatDay.filter((c) => c !== hit.candidate)) ? hit : null;
  }
  var shown = (found2) => found2 && oddsOf(found2.ev, found2.swapped, found2.leagueKey, found2.at);
  var matchFixture = (date, leagueKey, game) => shown(onDay(date, leagueKey, game));
  var findKept = (game) => shown(anywhere(game));
  function keptKickOff(game) {
    const found2 = anywhere(game);
    const utc = found2 && Date.parse(found2.ev.start);
    return utc ? { utc, at: found2.at } : null;
  }

  // src/domain/odds/odds-summary.js
  var round2 = (x) => Math.round(x * 100) / 100;
  var dutch = (a, b) => 1 / (1 / a + 1 / b);
  function readGames(games, toStored) {
    return games.flatMap((game) => {
      try {
        return [toStored(game)];
      } catch (err) {
        console.warn("[FBref Tools] A game in the odds answer could not be read:", err, game);
        return [];
      }
    });
  }
  function bookPrices(e, b) {
    const m = (b.markets || []).find((x) => x.key === "h2h");
    const price = (name) => {
      const o = m && (m.outcomes || []).find((x) => x.name === name);
      return o && o.price > 1 ? o.price : null;
    };
    const h = price(e.home_team), d = price("Draw"), a = price(e.away_team);
    return h && d && a ? { h, d, a } : null;
  }
  function priced(game, { h, d, a }, source) {
    return {
      ...game,
      source,
      h2h: { home: round2(h), draw: round2(d), away: round2(a) },
      dc: { homeDraw: round2(dutch(h, d)), homeAway: round2(dutch(h, a)), drawAway: round2(dutch(d, a)) }
    };
  }
  function summarize(e, order, names = {}) {
    const base = { id: e.id, home: e.home_team, away: e.away_team, start: e.commence_time };
    for (const key of order) {
      const b = (e.bookmakers || []).find((x) => x.key === key);
      const p = b && bookPrices(e, b);
      if (p) return priced(base, p, names[key] || b.title);
    }
    return base;
  }

  // src/domain/odds/odds-error.js
  var OddsError = class extends Error {
    /** @param {'no key'|'refused'|'failed'} kind  refused: the key is not accepted or its credits are used up */
    constructor(kind, message) {
      super(message);
      this.kind = kind;
    }
  };
  var STATUSES = [401, 429];
  var CODES = /^(INVALID_KEY|OUT_OF_USAGE|REQUEST_LIMIT_EXCEEDED)/;
  var kindOf = (status, code) => STATUSES.includes(status) || CODES.test(code || "") ? "refused" : "failed";
  var stopsBuying = (err) => err instanceof OddsError && err.kind !== "failed";

  // src/domain/odds/the-odds-api.js
  var API = "https://api.the-odds-api.com";
  var GAP2 = 250;
  var BOOK_KEYS = { "1xbet": "onexbet", marathonbet: "marathonbet" };
  var NAMES = Object.fromEntries(BOOKS.map((b) => [BOOK_KEYS[b], BOOK_NAMES[b]]));
  var credits = () => read("oddsCredits");
  function keepCredits(headers) {
    if (headers["x-requests-remaining"] === void 0) return;
    write("oddsCredits", {
      remaining: Number(headers["x-requests-remaining"]),
      used: Number(headers["x-requests-used"]),
      at: Date.now()
    });
  }
  function reasonOf(text3) {
    try {
      return JSON.parse(text3) || {};
    } catch (err) {
      return {};
    }
  }
  async function ask2(path, params = {}) {
    const key = settings2().apiKey;
    if (!key) throw new OddsError("no key", "No API key set");
    const answer = await request(`${API}${path}?${new URLSearchParams(params)}`, {
      headers: { "x-api-key": key, Accept: "application/json" }
    });
    keepCredits(answer.headers);
    if (answer.ok) return answer;
    const { message, error_code: code } = reasonOf(answer.text);
    throw new OddsError(kindOf(answer.status, code), `HTTP ${answer.status}${message ? ` — ${message}` : ""}`);
  }
  async function checkTheOddsApi() {
    const { headers } = await ask2("/v4/sports");
    if (headers["x-requests-remaining"] === void 0) throw new Error("No credit count in the answer");
  }
  async function buyFromTheOddsApi(keys, { onStep, save, onError }) {
    const books = bookOrder().map((b) => BOOK_KEYS[b]);
    for (const key of keys) {
      const { name } = leagueByKey(key) || { name: key };
      onStep(name);
      try {
        const answer = await ask2(`/v4/sports/${key}/odds`, {
          bookmakers: books.join(","),
          markets: "h2h",
          // 1X2 only: double chance is worked out from it
          oddsFormat: "decimal",
          dateFormat: "iso"
        });
        const events = parseJSON(answer.text);
        if (!Array.isArray(events)) throw new Error("Unreadable response");
        save(key, { at: Date.now(), events: readGames(events, (e) => summarize(e, books, NAMES)).filter((e) => e.h2h) });
      } catch (err) {
        onError(`${name}: ${err.message}`);
        if (stopsBuying(err)) break;
      }
      await sleep(GAP2);
    }
  }

  // src/domain/odds/oddspapi.js
  var API2 = "https://api.oddspapi.io";
  var BATCH = 5;
  var GAP3 = 1100;
  var requestsFor = (leagueCount) => Math.ceil(leagueCount / BATCH);
  var opCredits = () => read("oddspapiCredits");
  async function get(path, params = {}) {
    const key = settings2().oddspapiKey;
    if (!key) throw new OddsError("no key", "No OddsPapi key set");
    const answer = await request(`${API2}${path}?${new URLSearchParams({ ...params, apiKey: key })}`, {
      headers: { Accept: "application/json" },
      timeout: 3e4
    });
    let body = null;
    try {
      body = JSON.parse(answer.text);
    } catch (err) {
    }
    if (answer.ok && body) return body;
    const e = body && body.error;
    const why = e ? ` — ${e.code || ""}${e.message ? ` ${e.message}` : ""}` : "";
    throw new OddsError(kindOf(answer.status, e && e.code), `HTTP ${answer.status}${why}`);
  }
  async function checkOddspapi() {
    const a = await get("/v4/account") || {};
    const subs = Array.isArray(a.subscriptions) ? a.subscriptions : [];
    const sub = subs.find((x) => x && x.subscription_id === a.current_subscription_id) || subs[0] || a;
    const limit = Number(sub.request_limit);
    const used = Number(sub.request_count);
    if (!Number.isFinite(limit) || !Number.isFinite(used)) throw new Error("No request counts in the account answer");
    const books = sub.bookmakers && typeof sub.bookmakers === "object" ? Object.keys(sub.bookmakers) : [];
    write("oddspapiCredits", { limit, used, at: Date.now(), books });
  }
  function summarizeOp(fx, slug) {
    const book = fx.bookmakerOdds && fx.bookmakerOdds[slug];
    const outcomes = book && book.markets && book.markets["101"] && book.markets["101"].outcomes;
    const priceOf = (id) => {
      const o = outcomes && outcomes[id];
      const p = o && (o.players && o.players["0"] && o.players["0"].price ? o.players["0"].price : o.price);
      return p > 1 ? Number(p) : null;
    };
    const h = priceOf("101"), d = priceOf("102"), a = priceOf("103");
    const start = fx.startTime ? new Date(fx.startTime).toISOString().replace(/\.\d{3}Z$/, "Z") : "";
    const base = { id: fx.fixtureId, home: fx.participant1Name || "", away: fx.participant2Name || "", start };
    return h && d && a ? priced(base, { h, d, a }, BOOK_NAMES[slug] || slug) : base;
  }
  async function upcoming(leagues3, book) {
    const fixtures = await get("/v4/odds-by-tournaments", {
      tournamentIds: leagues3.map((l) => l.tid).join(","),
      bookmaker: book,
      verbosity: 3
    });
    const list2 = Array.isArray(fixtures) ? fixtures : Object.values(fixtures || {});
    return list2.filter((f) => f && (f.statusId === 0 || f.statusId === void 0));
  }
  async function buyBatch(batch, { save, onError }) {
    const [book, fallback] = bookOrder();
    const saveLeague = (l, events) => save(l.key, { at: Date.now(), events: events.filter((e) => e.h2h) });
    const list2 = await upcoming(batch, book);
    const gaps = [];
    for (const l of batch) {
      const events = readGames(
        list2.filter((f) => Number(f.tournamentId) === l.tid),
        (f) => summarizeOp(f, book)
      );
      if (events.some((e) => !e.h2h)) gaps.push({ l, events });
      else saveLeague(l, events);
    }
    if (!gaps.length) return;
    await sleep(GAP3);
    const byId = /* @__PURE__ */ new Map();
    try {
      const more = await upcoming(
        gaps.map((g) => g.l),
        fallback
      );
      readGames(more, (f) => summarizeOp(f, fallback)).forEach((e) => byId.set(String(e.id), e));
    } catch (err) {
      onError(`OddsPapi fallback ${fallback}: ${err.message}`);
    }
    for (const { l, events } of gaps) {
      const filled = events.map((e) => e.h2h ? e : byId.get(String(e.id)) || e);
      saveLeague(l, filled);
    }
  }
  async function buyFromOddspapi(keys, { onStep, save, onError }) {
    if (!keys.length) return;
    for (let i = 0; i < keys.length; i += BATCH) {
      const batch = keys.slice(i, i + BATCH).map(leagueByKey).filter(Boolean);
      const names = batch.map((l) => l.name).join(", ");
      onStep(names);
      try {
        await buyBatch(batch, { save, onError });
      } catch (err) {
        onError(`OddsPapi (${names}): ${err.message}`);
        if (stopsBuying(err)) break;
      }
      if (i + BATCH < keys.length) await sleep(GAP3);
    }
    await checkOddspapi().catch((err) => console.warn("[FBref Tools] OddsPapi requests left:", err));
  }

  // src/domain/odds/buy-odds.js
  var isOp = (key) => (leagueByKey(key) || {}).provider === "oddspapi";
  var byProvider = (keys) => ({ op: keys.filter(isOp), toa: keys.filter((k) => !isOp(k)) });
  function costOf(keys) {
    const { op, toa } = byProvider(keys);
    return { credits: toa.length, requests: requestsFor(op.length) };
  }
  function costText({ credits: cr, requests: rq }) {
    return rq ? cr ? `${cr} cr + ${rq} req` : `${rq} req` : `${cr} cr`;
  }
  var boughtSince = (key, time) => {
    const lg = league(key);
    return !!lg && lg.at > time;
  };
  async function fetchOdds(date, keys, { force = false, onProgress = () => {
  } } = {}) {
    if (!settings2().enabled) throw new Error("Odds are switched off in ⚙️ settings");
    const asked2 = Date.now();
    const needed = (key) => !boughtSince(key, asked2) && (force || !isHeld(key, date));
    return inTurn("fbref-tools:odds", () => buy(date, keys, needed, onProgress));
  }
  async function buy(date, keys, needed, onProgress) {
    const wanted = [...new Set(keys)].filter((key) => needed(key));
    const { op, toa } = byProvider(wanted);
    const steps2 = requestsFor(op.length) + toa.length;
    let step = 0;
    let fetched = 0;
    const errors = [];
    const report = {
      onStep: (name) => onProgress(++step, steps2, name),
      onError: (message) => errors.push(message),
      save: (key, bought) => {
        keepLeague(key, bought, date);
        fetched++;
      }
    };
    await buyFromOddspapi(op, report);
    await buyFromTheOddsApi(toa, report);
    return { fetched, skipped: keys.length - wanted.length, errors };
  }

  // src/domain/odds/odds.js
  var Odds = {
    // settings and leagues
    settings: settings2,
    saveSettings,
    BOOK_NAMES,
    bookOrder,
    leagues,
    leagueByKey,
    leagueForComp: leagueForComp2,
    hasKey,
    isTicked,
    isException,
    setEnabled,
    clearExceptions,
    exceptAll,
    // kept odds
    isHeld,
    league,
    matchFixture,
    findKept,
    // buying
    costOf,
    costText,
    fetchOdds,
    credits,
    checkTheOddsApi,
    opCredits,
    checkOddspapi
  };

  // src/domain/odds/selected-odds.js
  var selectedOdds = () => read("selectedOdds");
  function toggleSelectedOdd(id, label2) {
    const p = selectedOdds();
    if (p[id] === label2) delete p[id];
    else p[id] = label2;
    write("selectedOdds", p);
    return p;
  }

  // src/domain/odds/odds-ui/format.js
  var OUTCOMES = [
    { label: "1", get: (o) => o.h2h && o.h2h.home, tip: "Home win" },
    { label: "X", get: (o) => o.h2h && o.h2h.draw, tip: "Draw" },
    { label: "2", get: (o) => o.h2h && o.h2h.away, tip: "Away win" },
    { label: "1X", get: (o) => o.dc && o.dc.homeDraw, tip: "Home or draw (double chance)" },
    { label: "12", get: (o) => o.dc && o.dc.homeAway, tip: "Home or away (double chance)" },
    { label: "X2", get: (o) => o.dc && o.dc.drawAway, tip: "Draw or away (double chance)" }
  ];
  var fmt = (price) => price ? price.toFixed(2) : "–";
  function oddsTitle(o) {
    const lines = [`${o.source} · ${o.league}`];
    if (o.dc) lines.push("Double chance = splitting a stake across both results at these 1X2 prices");
    if (o.at) lines.push("Fetched " + localStamp(o.at));
    return lines.join("\n");
  }
  function oddsBoxes(o, picked, onPick) {
    const box2 = (k, v, dc) => {
      const has = !!v;
      return el(
        "span",
        {
          class: "fd-pill" + (dc ? " fd-pill-dc" : "") + (has ? " fd-pickable" : "") + (picked === k ? " fd-picked" : ""),
          on: {
            click: (e) => {
              e.stopPropagation();
              if (has) onPick(k);
            }
          }
        },
        el("span", { class: "fd-pill-k" }, k),
        el("span", { class: "fd-pill-v" }, fmt(v))
      );
    };
    const cells4 = [];
    if (o.h2h) cells4.push(box2("1", o.h2h.home), box2("X", o.h2h.draw), box2("2", o.h2h.away));
    if (o.dc) cells4.push(box2("1X", o.dc.homeDraw, true), box2("12", o.dc.homeAway, true), box2("X2", o.dc.drawAway, true));
    return cells4.length ? el("div", { class: "fd-odds-grid", title: oddsTitle(o) }, cells4) : null;
  }

  // src/domain/odds/odds-ui/targets.js
  var pageLeagues = () => pageCompetitions().map((p) => ({ ...p, league: Odds.leagueForComp(p.compId) }));
  function oddsTargets(pageDate) {
    const all = Odds.settings().allLeagues;
    const byKey = /* @__PURE__ */ new Map();
    pageLeagues().forEach((p) => {
      if (!p.league || !p.games || Odds.isException(p.league.key)) return;
      if (!all && !(pageDate && Odds.isHeld(p.league.key, pageDate))) return;
      const t = byKey.get(p.league.key) || { key: p.league.key, name: p.league.name, games: 0 };
      t.games += p.games;
      byKey.set(p.league.key, t);
    });
    return [...byKey.values()];
  }
  var isPastDate = (date) => date < todayISO();
  var warned = false;
  function oddsForInfo(info) {
    if (!info || !info.leagueKey || !Odds.settings().enabled || Odds.isException(info.leagueKey)) return null;
    try {
      return Odds.matchFixture(info.record.date, info.leagueKey, info);
    } catch (err) {
      if (!warned) console.warn("[FBref Tools] Could not look up kept odds:", err);
      warned = true;
      return null;
    }
  }

  // src/domain/odds/odds-ui/columns.js
  var COLUMNS = OUTCOMES.map(({ label: label2, tip }, i) => ({ label: label2, tip: tip + (i >= 3 ? " — calculated from the 1X2 prices" : "") }));
  function createOddsColumns({ infoOf: infoOf2, onPick }) {
    function place2(row4, heading2) {
      const onNew = (cell, { label: label2 }) => {
        if (cell.tagName !== "TD") return;
        cell.addEventListener("click", () => {
          const info = infoOf2(row4);
          if (info && cell.getAttribute("data-v")) onPick(info, label2);
        });
      };
      return extraCells(row4, { cls: "fd-odds-col", columns: COLUMNS, heading: heading2, onNew });
    }
    function render() {
      const on = Odds.settings().enabled;
      const pk = selectedOdds();
      scheduleTables().forEach((t) => {
        const compId = compIdOf(t);
        const lg = compId && Odds.leagueForComp(compId);
        if (!on || !lg || Odds.isException(lg.key)) {
          t.querySelectorAll(".fd-odds-col").forEach((c) => c.remove());
          return;
        }
        t.querySelectorAll("thead tr").forEach((tr) => place2(tr, true));
        t.querySelectorAll("tbody tr").forEach((tr) => {
          const cells4 = place2(tr, false);
          const info = infoOf2(tr);
          const odds = info ? oddsForInfo(info) : null;
          cells4.forEach((c, i) => {
            const v = odds ? OUTCOMES[i].get(odds) : null;
            const has = !!v;
            c.setAttribute("data-v", has ? v.toFixed(2) : "");
            c.classList.toggle("fd-pickable", !!info && has);
            c.classList.toggle("fd-picked", !!info && has && pk[info.id] === OUTCOMES[i].label);
            c.title = !info ? "" : has ? `${OUTCOMES[i].label} · ${odds.source} · click to select` : odds ? "No price" : 'No odds yet — use "Fetch odds" in the 📋 watchlist';
          });
        });
      });
    }
    return { render };
  }

  // src/domain/odds/odds-ui/enable-dialog.js
  function askEnableLeague({ league: league2, keptAgo, cost, canFetch, womenOff }) {
    const what = keptAgo ? `Its odds are already kept (fetched ${keptAgo} ago) and will fill the table. No credits.` : canFetch ? cost === "1 req" ? "Its odds will be fetched: 1 OddsPapi request." : `Its odds will be fetched: ${cost === "1 cr" ? "1 credit" : cost} (free if it has no games).` : "No odds are kept for it yet. Add its provider key in ⚙️ to fetch them.";
    return ask({
      title: [`Enable ${league2.name}?`, league2.women ? womenBadge() : null],
      body: [
        el("p", {}, `${league2.name} is one of your exceptions, so its odds aren't fetched or shown.`),
        el("p", {}, what),
        womenOff ? el("p", {}, "This also turns on Include women's competitions.") : null,
        el("p", { class: "fd-ask-note" }, "The game stays in your watchlist either way.")
      ],
      yes: "Enable"
    });
  }

  // src/domain/odds/odds-ui/heading.js
  var ago = (ms) => {
    const m = Math.round((Date.now() - ms) / 6e4);
    return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
  };
  function renderHeadingRefresh({ pageDate, refresh, buy: buy2, busy, past }) {
    const s = Odds.settings();
    scheduleTables().forEach((table2) => {
      const h2 = headingOf(table2);
      if (!h2) return;
      const old = h2.querySelector(".fd-league-refresh, .fd-league-buy");
      const league2 = Odds.leagueForComp(compIdOf(table2));
      const usable = league2 && s.enabled && Odds.hasKey(league2) && !past && !Odds.isException(league2.key);
      const kept = usable && Odds.isHeld(league2.key, pageDate) ? Odds.league(league2.key) : null;
      const cost = Odds.costText(Odds.costOf([league2 ? league2.key : ""]));
      let btn = null;
      if (kept) btn = refreshButton(league2, { kept, cost, busy, refresh });
      else if (usable && !s.allLeagues && gamesToPlay(table2) > 0) btn = buyButton(league2, { cost, busy, buy: buy2 });
      if (!btn) {
        if (old) old.remove();
        return;
      }
      if (old) old.replaceWith(btn);
      else h2.append(btn);
    });
  }
  function buyButton(league2, { cost, busy, buy: buy2 }) {
    return button(
      `Odds · ${cost}`,
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        buy2(league2.key);
      },
      {
        class: "fd-league-buy",
        disabled: !!busy,
        title: `Fetch ${league2.name} odds: all its upcoming games, kept until played (${cost}${league2.provider === "oddspapi" ? ", OddsPapi" : "; free if it has no games"}).`
      }
    );
  }
  function refreshButton(league2, { kept, cost, busy, refresh }) {
    return button(
      "↻",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        refresh(league2.key);
      },
      {
        class: "fd-league-refresh",
        disabled: !!busy,
        title: `${league2.name}: odds fetched ${ago(kept.at)} ago. ↻ buys them again (${cost === "1 cr" ? "1 credit" : cost === "1 req" ? "1 OddsPapi request" : cost}).`
      }
    );
  }

  // src/domain/odds/odds-ui/settings-section.js
  var heading = (text3) => el("h4", {}, text3);
  var hint = (text3) => el("p", { class: "fd-hint fd-intro" }, text3);
  var row = (...content) => el("div", { class: "fd-row" }, ...content);
  var smallButton = (label2, click) => button(label2, click, { class: "fd-small-btn" });
  var saveButton = (click) => button("Save", click, { class: "fd-small-btn fd-solid" });
  var checkbox = (checked, onChange2, more = {}) => el("input", { type: "checkbox", checked, ...more, on: { change: (e) => onChange2(e.target.checked) } });
  var keyInput = (value, placeholder) => el("input", {
    type: "password",
    value,
    placeholder,
    title: "Kept in Violentmonkey only, never in the code",
    class: "fd-key"
  });
  function creditsText(who, credits2, none) {
    if (!credits2) return `${who} · ${none}`;
    const at = localStamp(credits2.at);
    return `${who} · Credits left: ${credits2.remaining} (used ${credits2.used}) · ${at}`;
  }
  function provider({ name, setting, credits: credits2, check }, s, save) {
    const input = keyInput(s[setting], `${name} key`);
    const line2 = el("p", { class: "fd-hint fd-credits" }, creditsText(name, credits2, "Credits left: shown after Save."));
    const saveKey = () => {
      const key = input.value.trim();
      Odds.saveSettings({ [setting]: key });
      if (!key) return save({});
      line2.textContent = "Checking…";
      check().then(
        () => save({}),
        (err) => line2.textContent = `Check failed: ${err.message}`
      );
    };
    return [row(input, saveButton(saveKey)), line2];
  }
  var theOddsApi = (s, save) => provider({ name: "The Odds API", setting: "apiKey", credits: Odds.credits(), check: Odds.checkTheOddsApi }, s, save);
  function oddsPapi(s, save) {
    const c = Odds.opCredits();
    const credits2 = c && { remaining: c.limit - c.used, used: c.used, at: c.at };
    return provider({ name: "OddsPapi", setting: "oddspapiKey", credits: credits2, check: Odds.checkOddspapi }, s, save);
  }
  function bookmaker(save) {
    const [def, other] = Odds.bookOrder();
    const select = el(
      "select",
      {
        class: "fd-book",
        title: `${Odds.BOOK_NAMES[other]} is used where ${Odds.BOOK_NAMES[def]} has no price`,
        on: { change: (e) => save({ book: e.target.value }) }
      },
      el("option", { value: def, selected: true }, `${Odds.BOOK_NAMES[def]} (default)`),
      el("option", { value: other }, Odds.BOOK_NAMES[other])
    );
    return el("div", { class: "fd-row fd-books" }, el("span", { class: "fd-label" }, "Bookmaker:"), select);
  }
  function gamesOnPage() {
    const games = /* @__PURE__ */ new Map();
    pageLeagues().forEach((p) => {
      if (p.league) games.set(p.league.key, (games.get(p.league.key) || 0) + p.games);
    });
    return games;
  }
  function leagueRow(l, s, games, onTick) {
    const off = l.women && !s.includeWomen;
    const providerTip = s.oddspapiKey ? "Odds from OddsPapi" : "Needs an OddsPapi key";
    return el(
      "label",
      { title: `${l.key} · FBref competition ${l.fb}` },
      checkbox(Odds.isTicked(l.key) && !off, (on) => onTick(l.key, on), { disabled: off }),
      l.name,
      l.provider === "oddspapi" ? el("span", { class: "fd-provider", title: providerTip }, "OddsPapi") : null,
      Odds.isException(l.key) ? el("span", { class: "fd-exception" }, "exception") : null,
      l.women ? womenBadge() : null,
      games.has(l.key) ? el("span", { class: "fd-games" }, `${games.get(l.key)} on this page`) : null
    );
  }
  function leagues2(s, save, changed) {
    const games = gamesOnPage();
    const then = (act) => () => {
      act();
      changed();
    };
    const tick = (key, on) => then(() => Odds.setEnabled(key, on))();
    return [
      heading("Leagues"),
      el(
        "label",
        { class: "fd-master" },
        checkbox(s.allLeagues, (allLeagues) => save({ allLeagues })),
        "All leagues on the page"
      ),
      hint(
        s.allLeagues ? '"Fetch odds" covers every league with odds coverage on the page you are on, except the exceptions below.' : 'Off: buy leagues one at a time with "Odds · 1 cr" on their headings. Exceptions below never get that button.'
      ),
      hint("Exceptions (unticked) are never fetched, whichever way the switch is set."),
      el(
        "div",
        { class: "fd-row fd-above" },
        smallButton("Clear exceptions", then(Odds.clearExceptions)),
        smallButton("Make all exceptions", then(Odds.exceptAll))
      ),
      el(
        "label",
        { class: "fd-women-switch" },
        checkbox(s.includeWomen, (includeWomen) => save({ includeWomen })),
        "Include women's competitions",
        womenBadge()
      ),
      el(
        "div",
        { class: "fd-league-list" },
        Odds.leagues().map((l) => leagueRow(l, s, games, tick))
      )
    ];
  }
  function oddsSection({ rerender, applyOdds }) {
    const s = Odds.settings();
    const changed = () => {
      rerender();
      applyOdds();
    };
    const save = (patch) => {
      Odds.saveSettings(patch);
      changed();
    };
    return [
      heading("Odds"),
      el(
        "label",
        {},
        checkbox(s.enabled, (enabled) => save({ enabled })),
        "Show leagues with games and odds"
      ),
      el(
        "label",
        {},
        checkbox(s.autoFetch, (autoFetch) => save({ autoFetch })),
        "Fetch odds automatically when a daily page opens (uses credits)"
      ),
      ...theOddsApi(s, save),
      ...oddsPapi(s, save),
      bookmaker(save),
      ...leagues2(s, save, changed)
    ];
  }

  // src/domain/odds/odds-ui/styles.js
  var ODDS_CSS = `
    /* Odds in watchlist entries: one compact row of small bordered boxes */
    .fd-odds-grid { display: flex; flex-wrap: nowrap; gap: 3px; margin-top: 5px; cursor: help; }
    .fd-pill { flex: 1 1 0; min-width: 0; display: flex; justify-content: center; align-items: baseline; gap: 3px;
        padding: 1px 2px; border: 1px solid ${COLOR.greenLine}; border-radius: 2px; background: ${COLOR.greenTint};
        font-size: 11px; line-height: 1.35; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .fd-pill-k { color: ${COLOR.quiet}; font-size: 11px; }
    .fd-pill-v { color: ${COLOR.panelGreen}; font-weight: bold; }
    .fd-pill.fd-pill-dc { background: #fff; }
    .fd-pill.fd-pickable { cursor: pointer; }
    .fd-pill.fd-pickable:hover { border-color: ${COLOR.panelGreen}; }
    /* Selected odd (style D: solid green fill) */
    .fd-pill.fd-picked { background: ${COLOR.panelGreen}; border-color: ${COLOR.panelGreen}; }
    .fd-pill.fd-picked .fd-pill-k, .fd-pill.fd-picked .fd-pill-v { color: #fff; }

    /* Odds columns appended to FBref tables. Values are drawn from data attributes,
       so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-odds-col, td.fd-odds-col { min-width: 2.8em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-odds-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-odds-col::after { content: attr(data-label); }
    td.fd-odds-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; }
    td.fd-odds-col.fd-pickable { cursor: pointer; }
    td.fd-odds-col.fd-pickable:hover { box-shadow: inset 0 0 0 1px ${COLOR.panelGreen}; }
    td.fd-odds-col.fd-picked { background: ${COLOR.panelGreen} !important; color: #fff !important; font-weight: bold; }
    td.fd-odds-col::after { content: attr(data-v); }

    /* The line on top of the watchlist, and the leagues in the settings */
    .fd-odds-strip { padding: 8px 15px; background: ${COLOR.panelGreenSoft}; border-bottom: 1px solid ${COLOR.greenLine}; font-size: 12px;
        display: flex; flex-wrap: wrap; gap: 6px; align-items: center; color: ${COLOR.text}; }
    .fd-odds-strip .fd-strip-text { flex: 1 1 100%; cursor: default; }
    .fd-league-list { border: 1px solid ${COLOR.rowLine}; border-radius: 4px; max-height: 230px; overflow-y: auto; padding: 4px 8px; }
    .fd-league-list .fd-games { margin-left: auto; color: ${COLOR.panelGreen}; font-weight: bold; font-size: 11px; white-space: nowrap; }
    .fd-league-list .fd-provider { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #e3ecf7; color: #1f4a7a; font-size: 11px; font-weight: bold; }
    .fd-league-list .fd-exception { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #fde2e2; color: #8a1c1c; font-size: 11px; font-weight: bold; }

    /* Inside FBref's own headings, so !important: its styles must not win. */
    .fd-league-buy, .fd-league-refresh { margin-left: 8px !important; padding: 0 7px !important; cursor: pointer !important; font: 13px/18px ${FONT} !important;
        vertical-align: middle !important; ${buttonLook(void 0, " !important").soft} }

`;

  // src/domain/odds/odds-ui/strip.js
  function oddsStrip({ pageDate, status, fetchMissing, refreshAll }) {
    const s = Odds.settings();
    if (!s.enabled) return null;
    if (!s.apiKey && !s.oddspapiKey) {
      return el(
        "div",
        { class: "fd-odds-strip" },
        el("span", { class: "fd-strip-text" }, "⚽ Odds: add your The Odds API key (and/or OddsPapi key) in ⚙️ settings.")
      );
    }
    const busy = status.busy;
    const all = pageLeagues();
    const covered = all.filter((p) => p.league && p.games);
    const targets = oddsTargets(pageDate);
    const held = new Set(targets.filter((t) => Odds.isHeld(t.key, pageDate)).map((t) => t.key));
    const missing = targets.filter((t) => !held.has(t.key));
    const cost = Odds.costText(Odds.costOf(missing.map((t) => t.key)));
    const op = Odds.opCredits();
    const games = targets.reduce((n2, t) => n2 + t.games, 0);
    const past = isPastDate(pageDate);
    const text3 = busy || `⚽ ${pageDate}: ${covered.length} of ${all.length} competitions have odds coverage · ${targets.length} enabled (${games} game${games === 1 ? "" : "s"}) · odds for ${targets.length - missing.length}/${targets.length}` + (past ? " · past date, nothing to fetch" : "") + (!s.allLeagues && !past ? ' · "All leagues on the page" is off: use Odds on a competition heading' : "") + (s.oddspapiKey && op ? ` · OddsPapi: ${op.limit - op.used} left` : "");
    const tip = [
      "Enabled leagues with games:",
      ...targets.map((t) => `  ${t.name}: ${t.games}${held.has(t.key) ? " ✓ kept" : ""}`),
      "",
      "No odds coverage:",
      ...all.filter((p) => !p.league).map((p) => `  ${p.name}`)
    ].join("\n");
    return el(
      "div",
      { class: "fd-odds-strip" },
      el("span", { class: "fd-strip-text", title: tip }, text3),
      button(`Fetch odds (${cost})`, fetchMissing, {
        class: "fd-small-btn fd-solid",
        disabled: !!busy || past || !missing.length,
        title: `The Odds API: one request per league not held yet, 1 credit each, free when a league has no games. OddsPapi: one request per 5 leagues ("req"), counted even when empty. Odds are kept until the games are played, so other days reuse them.`
      }),
      button(
        "Refresh all",
        () => {
          if (confirm(`Refresh odds for ${targets.length} league(s)? Uses ${Odds.costText(Odds.costOf(targets.map((t) => t.key)))}.`))
            refreshAll();
        },
        {
          class: "fd-small-btn",
          disabled: !!busy || past || !targets.length,
          title: `Fetch again for all ${targets.length} enabled leagues`
        }
      ),
      status.errors.length ? el("div", { class: "fd-err", title: status.errors.join("\n") }, `⚠ ${status.errors.length} error(s) — hover for details`) : null
    );
  }

  // src/domain/odds/enable-league.js
  function enableOffer(key, pageDate, past) {
    const s = settings2();
    const league2 = key && leagueByKey(key);
    if (!league2 || !s.enabled || !isException(key)) return null;
    const held = isHeld(key, pageDate);
    const canFetch = hasKey(league2) && !past;
    return {
      league: league2,
      keptAt: held ? league(key).at : null,
      cost: costText(costOf([key])),
      canFetch,
      womenOff: !!league2.women && !s.includeWomen,
      mustBuy: !held && canFetch
    };
  }
  function acceptOffer({ league: league2, womenOff }) {
    setEnabled(league2.key, true);
    if (womenOff) saveSettings({ includeWomen: true });
  }

  // src/domain/watchlist/saved-matches.js
  function matchOf(row4) {
    const { pageDate, comp, home, away, time, score, notes, url } = row4;
    return {
      id: `${pageDate}|${comp}|${home}|${away}`,
      // women: shown as "(Women)" + W; not part of the id, so saved entries keep matching.
      record: { date: pageDate, comp, home, away, time, score, notes, url, ...row4.women ? { women: true } : {} },
      h2hKey: row4.h2hKey,
      compId: row4.compId,
      utc: row4.utc,
      homeNames: row4.homeNames,
      awayNames: row4.awayNames
    };
  }
  function toggleMatch(list2, info, look2, now = Date.now()) {
    if (list2.some((m) => m.id === info.id)) return { list: list2.filter((m) => m.id !== info.id), added: false };
    return { list: [...list2, { id: info.id, ...info.record, savedAt: now, ...known(look2(info)) }], added: true };
  }
  function updateMatches(list2, infos, look2) {
    const next = [...list2];
    let changed = false;
    for (const info of infos) {
      const i = next.findIndex((m) => m.id === info.id);
      if (i < 0) continue;
      const old = next[i];
      const merged2 = { ...old, ...info.record, id: info.id, url: info.record.url || old.url || "", ...known(look2(info)) };
      if (JSON.stringify(merged2) === JSON.stringify(old)) continue;
      next[i] = merged2;
      changed = true;
    }
    return changed ? next : null;
  }
  var known = (found2) => Object.fromEntries(Object.entries(found2).filter(([, value]) => value));
  function sortMatches(list2) {
    const s = (v) => v || "";
    return [...list2].sort(
      (a, b) => s(a.date).localeCompare(s(b.date)) || s(a.time).localeCompare(s(b.time)) || s(a.comp).localeCompare(s(b.comp)) || s(a.home).localeCompare(s(b.home))
    );
  }
  function resultText(m, today) {
    if (m.score) return `Score: ${m.score}` + (m.notes ? ` · ${m.notes}` : "");
    if (m.notes) return m.notes;
    return isPastMatch(m, today) ? "No result recorded (open that day's page to refresh)" : null;
  }
  var isPastMatch = (m, today) => !!m.date && m.date < today;
  var withoutPast = (list2, today) => list2.filter((m) => !isPastMatch(m, today));

  // src/domain/watchlist/item.js
  function joinWithDots(parts) {
    const out = [];
    parts.filter(Boolean).forEach((p, i) => {
      if (i) out.push(" • ");
      out.push(p);
    });
    return out;
  }
  function powerMark({ date, count: count4 }) {
    const title = `Power date ${date}: ${count4} match${count4 === 1 ? "" : "es"} on that day in the head-to-head`;
    return el("span", { class: "fd-power", title }, "⚡");
  }
  function matchItem(m, { today, picked, hiding, note, onPick, onRemove, onNames }) {
    const { hidden, home, away, notes } = shownNames(m);
    const title = `${home || "?"} vs ${away || "?"}`;
    const titleClass = `fd-match-title${hidden ? " fd-code" : ""}`;
    const day2 = m.date ? el("a", { href: dayPath(m.date) }, m.date) : null;
    const comp = m.women ? el("span", {}, ...womenLabel(m.comp)) : m.comp;
    const result = resultText({ ...m, notes }, today);
    return el(
      "div",
      { class: "fd-watch-item" },
      el(
        "div",
        { class: "fd-match-info" },
        m.url ? el("a", { class: titleClass, href: m.url }, title) : el("span", { class: titleClass }, title),
        hiding ? eyeButton(hidden, onNames) : null,
        m.power ? powerMark(m.power) : null,
        el("div", { class: "fd-match-meta" }, joinWithDots([day2, m.time, comp])),
        result ? el("div", { class: "fd-match-meta" }, result) : null,
        m.odds ? oddsBoxes(m.odds, picked, onPick) : null,
        note.open
      ),
      el("div", { class: "fd-item-buttons" }, note.button, button("✕", onRemove, { class: "fd-remove-btn", title: "Remove" }))
    );
  }

  // src/domain/watchlist/panel.js
  function redraw(panel, view, header, body) {
    const same = panel.dataset.view === view;
    const topOf = (selector) => same && panel.querySelector(selector)?.scrollTop || 0;
    const top2 = topOf(".fd-panel-body");
    const listTop = topOf(".fd-league-list");
    panel.replaceChildren(header, body);
    panel.dataset.view = view;
    if (top2) body.scrollTop = top2;
    const leagues3 = body.querySelector(".fd-league-list");
    if (listTop && leagues3) leagues3.scrollTop = listTop;
  }
  function createWatchlistPanel({ update, onPick, onNames, kickOffOf: kickOffOf2, onNote, matchBrowser: matchBrowser2, strip, settings: settings3 }) {
    let view = "list";
    let opened2 = null;
    const badge = el("span", { class: "fd-badge", hidden: true });
    const panel = el("div", { id: "fd-saved-list-panel" });
    const isOpen = () => panel.classList.contains("open");
    const close = () => panel.classList.remove("open");
    const openOrClose = () => {
      const open = !isOpen();
      if (open) render();
      panel.classList.toggle("open", open);
    };
    const trigger = el(
      "button",
      { id: "fd-watchlist-trigger", type: "button", title: "Open watchlist", on: { click: openOrClose } },
      "📋",
      badge
    );
    document.body.append(trigger, panel);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
    function show(next) {
      view = next;
      render();
    }
    function removePast() {
      if (confirm("Remove all saved matches from before today?")) update((list2) => withoutPast(list2, todayISO()));
    }
    function removeAll() {
      if (confirm("Clear all saved matches?")) update(() => []);
    }
    function matchBrowserButton() {
      const on = matchBrowser2.isOn();
      const title = on ? "Match browser is on: Head-to-Head links open in the second tab (click to turn off)" : "Match browser: open Head-to-Head links in a second tab beside this one";
      const click = () => {
        matchBrowser2.toggle();
        render();
      };
      return button("⇆", click, { class: on ? "fd-mb-on" : "", title });
    }
    function header(list2, today) {
      const inSettings = view === "settings";
      const hasPast = list2.some((m) => isPastMatch(m, today));
      return el(
        "div",
        { class: "fd-panel-header" },
        el("span", {}, inSettings ? "⚙️ Settings" : `📋 Watchlist (${list2.length})`),
        el(
          "div",
          {},
          inSettings ? button("📋", () => show("list"), { title: "Back to watchlist" }) : button("⚙️", () => show("settings"), { title: "Settings (odds, leagues, backup)" }),
          matchBrowser2 ? matchBrowserButton() : null,
          button("🧹", removePast, { title: "Remove matches from before today", disabled: !hasPast }),
          button("🗑️", removeAll, { title: "Clear all", disabled: list2.length === 0 }),
          button("✕", close, { title: "Close" })
        )
      );
    }
    function noteOfItem(id) {
      const toggle = () => {
        const saved = ({ note }) => {
          if (!note) opened2 = null;
          onNote();
        };
        opened2 = opened2?.id === id ? null : { id, box: createNoteBox({ id, kickOff: kickOffOf2(id), writing: true, onSaved: saved }) };
        render();
        opened2?.box.focus();
      };
      const open = opened2?.id === id ? opened2.box : null;
      const btn = noteButton(toggle);
      btn.setAttribute("aria-expanded", String(!!open));
      showNoteButton(btn, id);
      open?.update();
      return { button: btn, open: open && open.element };
    }
    function matches3(list2, today) {
      if (!list2.length) return el("div", { class: "fd-empty" }, "No matches saved.", el("br"), "Click the ☆ on any row to add one.");
      const picked = selectedOdds();
      const hiding = isHiding();
      return sortMatches(list2).map(
        (m) => matchItem(m, {
          today,
          picked: picked[m.id],
          hiding,
          note: noteOfItem(m.id),
          onPick: (label2) => onPick(m.id, label2),
          onNames: () => {
            toggleNames(m.id);
            onNames();
          },
          onRemove: () => update((all) => all.filter((x) => x.id !== m.id))
        })
      );
    }
    function render(list2 = loadWatchlist()) {
      const typing = document.activeElement?.tagName === "TEXTAREA" && panel.contains(document.activeElement);
      const today = todayISO();
      const content = view === "settings" ? [settings3()] : [strip(), matches3(list2, today)].flat();
      redraw(panel, view, header(list2, today), el("div", { class: "fd-panel-body" }, content));
      if (typing) opened2?.box.focus();
    }
    return {
      render,
      renderIfOpen: (list2) => {
        if (isOpen()) render(list2);
      },
      // The count on the 📋 button.
      setCount: (n2) => {
        badge.textContent = String(n2);
        badge.hidden = n2 === 0;
      },
      isOpen,
      showList: () => show("list")
    };
  }

  // src/domain/watchlist/star.js
  function starButton(onClick) {
    const click = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    };
    return button("", click, { class: "fd-save-btn" });
  }
  function fillStar(star, saved) {
    const label2 = saved ? "Remove from watchlist" : "Add to watchlist";
    star.classList.toggle("saved", saved);
    star.setAttribute("aria-pressed", String(saved));
    star.setAttribute("aria-label", label2);
    star.title = label2;
  }

  // src/domain/watchlist/styles.js
  var STAR_CSS = `
    .fd-save-btn {
        cursor: pointer; background: transparent; border: none; font-size: 18px;
        color: ${COLOR.panelGreen}; margin-left: 8px; padding: 0 4px; line-height: 1;
        transition: transform 0.1s, color 0.2s; vertical-align: middle;
    }
    /* Star drawn with CSS so it adds no text to the cell (keeps FBref's CSV export clean). */
    .fd-save-btn::before { content: '☆'; }
    .fd-save-btn.saved::before { content: '★'; }
    .fd-save-btn:hover { transform: scale(1.3); color: ${COLOR.gold}; }
    .fd-save-btn.saved { color: ${COLOR.gold}; }
`;
  var WATCHLIST_CSS = `${STAR_CSS}${NOTES_CSS}
    .fd-saved-row td, .fd-saved-row th { background-color: #fff9c4 !important; }

    #fd-watchlist-trigger {
        position: fixed; bottom: 20px; right: 20px; z-index: ${LAYER.watchlistButton};
        background: ${COLOR.panelGreen}; color: #fff; border: none; border-radius: 50%;
        width: 60px; height: 60px; font-size: 24px; cursor: pointer;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3); display: flex;
        align-items: center; justify-content: center;
    }
    #fd-watchlist-trigger:hover { background: ${COLOR.panelGreenHover}; }
    #fd-watchlist-trigger .fd-badge {
        position: absolute; top: -2px; right: -2px; min-width: 20px; height: 20px;
        padding: 0 5px; box-sizing: border-box; border-radius: 10px;
        background: ${COLOR.gold}; color: ${COLOR.text}; font: bold 11px/20px var(--fd-font, sans-serif); text-align: center;
    }
    #fd-watchlist-trigger .fd-badge[hidden] { display: none; }

    #fd-saved-list-panel {
        position: fixed; bottom: 90px; right: 20px; width: 360px; max-height: 60vh;
        background: #fff; border: 2px solid ${COLOR.panelGreen}; border-radius: 8px;
        box-shadow: 0 8px 16px rgba(0,0,0,0.2); z-index: ${LAYER.watchlist};
        display: none; flex-direction: column; font-family: var(--fd-font, sans-serif);
        font-size: 13px; overflow: hidden;
    }
    #fd-saved-list-panel.open { display: flex; }

    .fd-panel-header {
        background: ${COLOR.panelGreen}; color: #fff; padding: 12px 15px; font-weight: bold;
        display: flex; justify-content: space-between; align-items: center;
    }
    .fd-panel-header button {
        background: transparent; border: none; color: #fff; cursor: pointer; font-size: 16px;
    }
    .fd-panel-header button:disabled { opacity: 0.35; cursor: default; }
    .fd-panel-body { overflow-y: auto; flex: 1; background: ${COLOR.boxGrey}; }

    .fd-watch-item {
        padding: 10px 15px; border-bottom: 1px solid ${COLOR.rowLine}; display: flex;
        justify-content: space-between; align-items: flex-start; gap: 10px; background: #fff;
    }
    .fd-match-info { flex: 1; line-height: 1.4; }
    .fd-match-title { color: ${COLOR.text}; font-size: 13px; font-weight: bold; }
    .fd-power { margin-left: 4px; cursor: help; }
    a.fd-match-title { text-decoration: none; }
    a.fd-match-title:hover { text-decoration: underline; }
    .fd-match-meta { color: ${COLOR.quiet}; font-size: 11px; margin-top: 2px; }
    .fd-match-meta a { color: ${COLOR.panelGreen}; }

    .fd-item-buttons { display: flex; gap: 4px; align-items: center; }
    .fd-watch-item .fd-note { margin-top: 6px; }
    .fd-remove-btn {
        background: #fff; color: ${COLOR.red}; border: 1px solid ${COLOR.red}; border-radius: 4px;
        padding: 2px 6px; cursor: pointer; font-size: 11px; font-weight: bold;
    }
    .fd-remove-btn:hover { background: ${COLOR.red}; color: #fff; }

    .fd-empty { text-align: center; color: ${COLOR.quiet}; padding: 30px 15px; font-style: italic; }
    /* Settings view, and the small buttons */
    .fd-small-btn { font: inherit; padding: 0 8px; cursor: pointer; ${buttonLook().soft} height: 24px; line-height: 22px; box-sizing: border-box; margin: 0; }
    .fd-small-btn.fd-solid { ${buttonLook().solid} }
    .fd-small-btn:disabled { opacity: .45; cursor: default; }
    .fd-settings { padding: 10px 15px; background: #fff; }
    .fd-settings h4 { margin: 12px 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: ${COLOR.quiet}; }
    .fd-settings h4:first-child { margin-top: 0; }
    .fd-settings label { display: flex; align-items: center; gap: 6px; font-size: 12px; margin: 3px 0; color: ${COLOR.text}; cursor: pointer; }
    /* One compact height for keys, dropdowns and buttons; !important so a host page's select/input styles can't win. */
    #fd-saved-list-panel .fd-settings input[type="password"], #fd-saved-list-panel .fd-settings input[type="text"],
    #fd-saved-list-panel .fd-settings select, #fd-saved-list-panel .fd-small-btn {
        height: 24px !important; min-height: 0 !important; line-height: 22px !important; margin: 0 !important;
        box-sizing: border-box !important; font-size: 12px !important; vertical-align: middle; }
    #fd-saved-list-panel .fd-settings input[type="password"], #fd-saved-list-panel .fd-settings input[type="text"],
    #fd-saved-list-panel .fd-settings select {
        font-family: inherit; padding: 0 6px !important; border: 1px solid ${COLOR.line}; border-radius: 4px; background: #fff; color: ${COLOR.text}; }
    #fd-saved-list-panel .fd-settings input[type="password"] { min-width: 0 !important; }
    #fd-saved-list-panel .fd-settings select { width: auto !important; min-width: 0 !important; max-width: 170px !important; padding-right: 2px !important; }
    #fd-saved-list-panel .fd-small-btn { padding: 0 8px !important; font-size: 12px !important; } /* 13 px would wrap the backup buttons */
    #fd-saved-list-panel input[type="checkbox"] { width: 14px !important; height: 14px !important; min-width: 0 !important;
        min-height: 0 !important; padding: 0 !important; margin: 0 !important; flex: none; }
    .fd-settings .fd-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 3px 0; }
    .fd-settings .fd-label { width: 72px; font-size: 12px; color: ${COLOR.text}; }
    .fd-settings .fd-row.fd-apart { margin-top: 10px; }
    .fd-settings .fd-row.fd-above { margin-bottom: 6px; }
    .fd-settings .fd-row.fd-books { margin-top: 8px; }
    .fd-settings .fd-key { flex: 1; }
    .fd-settings .fd-file { display: none; }
    .fd-settings .fd-hint { ${NOTE} margin: 2px 0 0; }
    .fd-settings .fd-hint.fd-intro { margin: 0 0 6px; }
    .fd-settings .fd-row > .fd-hint { margin: 0; }
    .fd-err { ${WRONG} cursor: help; }
    .fd-settings label.fd-master { font-weight: bold; margin-bottom: 6px; }
    .fd-settings .fd-ok { color: ${COLOR.panelGreen}; font-size: 12px; margin: 4px 0 0; }
`;

  // src/domain/form/form-store.js
  function saveLinks(key, rec) {
    if (!key || !rec.home || !rec.away) return;
    write("teamLinks", { ...read("teamLinks"), [key]: { ...rec, at: Date.now() } });
  }
  var linksFor = (key) => key && read("teamLinks")[key] || null;
  var keptTeam = (id) => read("teamForm")[id] || null;
  var keepTeam = (id, rec) => write("teamForm", { ...read("teamForm"), [id]: rec });

  // src/domain/form/form.js
  var FORM_GAMES = 5;
  var AFTER_KICKOFF = 3 * HOUR;
  var RECHECK = 6 * HOUR;
  function isFresh(rec, now = Date.now()) {
    if (!rec || !rec.at) return false;
    const done = rec.next ? rec.next + AFTER_KICKOFF : 0;
    if (done > rec.at) return now < done;
    return now - rec.at < RECHECK;
  }
  async function readTeamPage(path) {
    const results = readTeamGames(await fetchFBref(path, TEAM_MARK));
    if (!results) throw new FBrefError("failed", "No Scores & Fixtures table on the team page.");
    return results;
  }
  async function formOf(team) {
    const kept = keptTeam(team.id);
    const ready = () => {
      const rec = keptTeam(team.id);
      return isFresh(rec) ? { rec, kept: true } : null;
    };
    const have = ready();
    if (have) return have;
    try {
      return await askFBref(ready, async () => {
        const results = await readTeamPage(team.path);
        const rec = { at: Date.now(), path: team.path, ...results };
        keepTeam(team.id, rec);
        return { rec, kept: false };
      });
    } catch (err) {
      if (kept && kept.games) return { rec: kept, kept: true, stale: err };
      throw err;
    }
  }
  var linksOfPage = () => linksFor(keyFromHref(location.pathname));

  // src/domain/form/form-score.js
  var VALUE = { W: 1, D: 0.5, L: 0 };
  var WEIGHTS = [0.12, 0.16, 0.2, 0.24, 0.28];
  var GOOD = 0.6;
  var POOR = 0.4;
  function formScore(results) {
    const last = results.slice(-WEIGHTS.length);
    if (last.length < WEIGHTS.length) return null;
    const score = last.reduce((sum2, result, i) => sum2 + VALUE[result] * WEIGHTS[i], 0);
    return Math.round(score * 100) / 100;
  }
  function scoreLevel(score) {
    if (score >= GOOD) return "good";
    return score < POOR ? "poor" : "average";
  }

  // src/domain/form/form-ui/box.js
  var FORM_CSS = `
#fd-form{flex:1 1 380px;min-width:300px}
#fd-form .fd-form-h{display:flex;justify-content:space-between;gap:12px;margin-bottom:6px;${titleLook()}}
#fd-form .fd-form-h small{${NOTE}}
#fd-form .fd-form-h a.fd-form-fixtures{font-size:12px;font-weight:normal;color:${COLOR.panelGreen};text-decoration:underline}
#fd-form .fd-form-h a.fd-form-fixtures:hover{color:${COLOR.panelGreenHover}}
#fd-form .fd-form-h .fd-eye{margin:-3px 0 0 auto}
#fd-form .fd-form-row{display:flex;align-items:center;gap:10px;padding:4px 0;border-top:1px solid ${COLOR.rowLine}}
#fd-form .fd-form-team{min-width:190px;max-width:260px}
#fd-form .fd-form-team a{font-weight:bold;text-decoration:none}
#fd-form .fd-form-side{color:${COLOR.quiet};font-size:11px;margin-left:4px}
#fd-form .fd-form-chips{display:flex;gap:4px}
#fd-form .fd-form-g{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-form .fd-fm{display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:4px;color:#fff;font-weight:bold;cursor:default}
#fd-form .fd-fm-w{background:${COLOR.win}}#fd-form .fd-fm-d{background:#8a8f98}#fd-form .fd-fm-l{background:${COLOR.red}}
#fd-form .fd-form-v{font-size:11px;color:${COLOR.quiet};line-height:1}
#fd-form .fd-form-sum{color:${COLOR.quiet};font-size:12px}
#fd-form .fd-form-score{font-size:16px;font-weight:bold;color:${COLOR.quiet};cursor:default}
#fd-form .fd-form-score.fd-good{color:${COLOR.win}}#fd-form .fd-form-score.fd-poor{color:${COLOR.red}}
#fd-form .fd-form-note{margin:2px 0;${NOTE}}
#fd-form .fd-form-err{${WRONG}}
`;
  var VENUE = { H: "Home", A: "Away", N: "Neutral" };
  function chip(g) {
    const where = VENUE[g.venue] ? `${VENUE[g.venue]} v ` : "v ";
    const title = `${localDate(g.date)} · ${g.comp}
${where}${g.opp} · ${g.gf}–${g.ga}`;
    return el(
      "span",
      { class: "fd-form-g" },
      el("span", { class: `fd-fm fd-fm-${g.result.toLowerCase()}`, title }, g.result),
      el("span", { class: "fd-form-v" }, g.venue || "·")
    );
  }
  function teamCell(team, side) {
    return el(
      "span",
      { class: "fd-form-team" },
      el("a", { class: homeClass(side === "home"), href: team.path, title: "FBref team page" }, team.name),
      el("span", { class: "fd-form-side" }, side)
    );
  }
  function scoreCell(games) {
    const score = formScore(games.map((g) => g.result));
    if (score === null) return "";
    const level = scoreLevel(score);
    const title = `Form score: ${level}
Last ${FORM_GAMES} results as one number, newer ones count more: 0 = all lost, 0.50 = average, 1 = all won.
It does not look at how strong the opponents were.`;
    return el("span", { class: `fd-form-score fd-${level}`, title }, score.toFixed(2));
  }
  function fill(row4, team, side, result) {
    const games = result.rec.games.slice(-FORM_GAMES);
    row4.replaceChildren(
      teamCell(team, side),
      games.length ? el("span", { class: "fd-form-chips" }, games.map(chip)) : el("span", { class: "fd-form-note" }, "No results this season yet."),
      scoreCell(games),
      result.stale ? el("span", { class: "fd-form-err", title: result.stale.message }, "(older copy)") : ""
    );
  }
  function failed(row4, team, side, err) {
    const msg = err instanceof FBrefError ? err.message : "Could not read the team page.";
    row4.replaceChildren(teamCell(team, side), el("span", { class: "fd-form-err" }, `⚠ ${msg}`));
  }
  function formPart(links, more) {
    const part = el("div", { id: "fd-form" }, el("div", { class: "fd-form-h" }, "Recent form", more));
    if (!links) {
      const how = "Open this page from the day’s matches (its Head-to-Head link) to see each team’s recent form.";
      part.append(el("p", { class: "fd-form-note" }, how));
      return part;
    }
    const sides = [
      [links.home, "home"],
      [links.away, "away"]
    ];
    for (const [team, side] of sides) {
      const row4 = el("div", { class: "fd-form-row" }, teamCell(team, side), el("span", { class: "fd-form-note" }, "Loading…"));
      part.append(row4);
      formOf(team).then(
        (result) => fill(row4, team, side, result),
        (err) => failed(row4, team, side, err)
      );
    }
    return part;
  }

  // src/domain/form/form-ui/capture.js
  function saveGame(e, idOf) {
    const link = matchupLinkAt(e.target);
    const game = link && gameOfMatchupLink(link);
    if (!game) return;
    const { key, row: row4, home, away, utc, compId } = game;
    try {
      saveLinks(key, { home, away, utc, compId, date: getPageDate(), matchId: idOf(row4) });
    } catch (err) {
      console.warn("[FBref Tools] Could not save team links:", err);
    }
  }
  function captureFormLinks({ idOf }) {
    const onActivate = (e) => saveGame(e, idOf);
    document.addEventListener("mousedown", onActivate, true);
    document.addEventListener("click", onActivate, true);
  }

  // src/domain/xg/xgaura.js
  var XG_ORIGIN = "https://www.xgaura.com";
  var WAT = HOUR;
  var ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
  var addDays2 = (date, n2) => ymd(Date.parse(date + "T12:00:00Z") + n2 * DAY2);
  var xgDateOf = (utc) => ymd(utc + WAT);
  function dayUrl(date, now = Date.now()) {
    const today = xgDateOf(now);
    const named2 = { [addDays2(today, -1)]: "yesterday", [today]: "today", [addDays2(today, 1)]: "tomorrow" }[date];
    return `${XG_ORIGIN}/${named2 ? `${named2}-predictions` : `predictions/${date}`}`;
  }
  var MONTHS2 = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function titleDate(title) {
    const m = String(title || "").match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})\b/);
    const mi = m ? MONTHS2.indexOf(m[2].toLowerCase()) : -1;
    return mi < 0 ? null : `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  var num = (s) => {
    const n2 = Number.parseFloat(String(s || "").replace(/[^\d.+-]/g, ""));
    return Number.isNaN(n2) ? null : n2;
  };
  var onXGaura = (node, attr) => {
    const path = node ? node.getAttribute(attr) : "";
    return /^\/(?!\/)/.test(path) ? XG_ORIGIN + path : null;
  };
  function restOf(doc) {
    return onXGaura(doc.querySelector(".more-wrap[data-src]"), "data-src");
  }
  var fullOf = (doc) => onXGaura(doc.querySelector('a[href$="?all=1"]'), "href");
  var textIn = (node, sel) => clean((node && node.querySelector(sel) || {}).textContent);
  var readPick = (pk) => pk && {
    label: textIn(pk, "b"),
    prob: num(textIn(pk, "em")),
    odds: num(textIn(pk, "u")),
    ev: textIn(pk, "i").replace(/^EV\s*/, ""),
    verdict: textIn(pk, "small")
  };
  function readDay(doc) {
    const games = /* @__PURE__ */ new Map();
    doc.querySelectorAll("a.fm-fx[data-id]").forEach((a) => {
      const q = (sel) => a.querySelector(sel);
      const all = (sel) => [...a.querySelectorAll(sel)].map((b) => clean(b.textContent));
      const names = all(".fm-fx-m .fm-fx-r b");
      const xg = all(".xgr-xg b").map(Number.parseFloat);
      if (names.length < 2 || xg.length < 2 || xg.some(Number.isNaN)) return;
      const ts = q("time[data-ts]");
      const sec = ts ? Number(ts.getAttribute("data-ts")) : Number.NaN;
      const id = a.getAttribute("data-id");
      const sc = all(".fm-fx-m .fm-fx-r em.sc").map(num);
      const gl = all(".xgr-gl b").map(num);
      const section = a.closest("section");
      const lg = section && section.querySelector("h3 span");
      games.set(id, {
        id,
        path: a.getAttribute("href") || "",
        h: names[0],
        a: names[1],
        xh: xg[0],
        xa: xg[1],
        t: sec > 0 ? sec * 1e3 : null,
        p: all(".xgr-1x2 b").map(num),
        o25: gl[0] ?? null,
        btts: gl[1] ?? null,
        pick: readPick(q(".xgr-pk")),
        league: textIn(lg, "a, b"),
        country: textIn(lg, "small"),
        status: ts ? "" : textIn(a, ".fm-fx-t"),
        score: sc.length === 2 && sc.every((n2) => n2 !== null) ? sc : null,
        note: textIn(a, ".fm-fx-m .xt")
      });
    });
    return {
      date: titleDate(doc.title) || titleDate(textIn(doc, ".kick")),
      games: [...games.values()],
      next: restOf(doc),
      full: fullOf(doc)
    };
  }

  // src/domain/xg/xg-store.js
  var xgSettings = () => read("xgSettings");
  function saveXgSettings(patch) {
    write("xgSettings", { ...xgSettings(), ...patch });
  }
  var keptDay = (date) => read("xgDays")[date];
  var keepDay = (date, rec) => write("xgDays", { ...read("xgDays"), [date]: rec });

  // src/domain/xg/xg.js
  var MAX_PARTS = 4;
  var xgDiff = (x) => Math.round((x.home - x.away) * 100) / 100;
  var fmtDiff = (d) => (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d).toFixed(2);
  var FRESH_OPEN = 30 * MINUTE;
  var FRESH_DONE = DAY2;
  var GAP4 = 1500;
  var FULL_TIMEOUT = 6e4;
  var dayOf = (info, pageDate) => info && info.utc ? xgDateOf(info.utc) : pageDate;
  function datesFor(infos, pageDate) {
    const set = new Set(infos.map((i) => dayOf(i, pageDate)));
    if (!set.size) set.add(pageDate);
    return [...set].sort(ascending);
  }
  function isFresh2(rec, date, now = Date.now()) {
    if (!rec) return false;
    if ((rec.next || rec.full) && rec.from !== dayUrl(date, now)) return false;
    return now - rec.at < (date < xgDateOf(now) ? FRESH_DONE : FRESH_OPEN);
  }
  var readPage = async (url, timeout) => readDay(new DOMParser().parseFromString(await getText(url, { gapMs: GAP4, timeout }), "text/html"));
  async function firstPart(date) {
    const kept = keptDay(date);
    if (isFresh2(kept, date)) return kept;
    try {
      const from = dayUrl(date);
      const list2 = await readPage(from);
      if (list2.date && list2.date !== date) throw new Error(`xGaura sent the list for ${list2.date} instead of ${date}`);
      const rec = { at: Date.now(), games: list2.games, next: list2.next, full: list2.full, from };
      keepDay(date, rec);
      return rec;
    } catch (err) {
      if (kept) return { ...kept, next: null, full: null };
      throw err;
    }
  }
  async function loadDay(date, infos, pageDate = date, onPart = null) {
    const withDay = (list2) => list2.games.map((g) => ({ ...g, day: date }));
    const kept = keptDay(date);
    if (kept) onPart?.(withDay(kept));
    let rec = await firstPart(date);
    const missing = () => {
      const games = withDay(rec);
      return infos.some((i) => i && dayOf(i, pageDate) === date && !xgFor(i, pageDate, games));
    };
    for (let n2 = 0; (rec.next || rec.full) && n2 < MAX_PARTS && missing(); n2++) {
      onPart?.(withDay(rec));
      try {
        const part = rec.next ? await readPage(rec.next) : await readPage(rec.full, FULL_TIMEOUT);
        if (!part.games.length) throw new Error("no games in the rest of the list");
        const byId = new Map([...rec.games, ...part.games].map((g) => [g.id, g]));
        const left2 = rec.next ? { next: part.next === rec.next ? null : part.next } : { full: null };
        rec = { ...rec, ...left2, games: [...byId.values()] };
        keepDay(date, rec);
      } catch (err) {
        console.warn("[FBref Tools] xGaura, rest of the list:", err);
        return { games: withDay(rec), short: err.message };
      }
    }
    return { games: withDay(rec), short: "" };
  }
  async function loadDays(infos, pageDate, onPart = null) {
    const games = [], short = [], errors = [];
    for (const date of datesFor(infos, pageDate)) {
      try {
        const day2 = await loadDay(date, infos, pageDate, (part) => onPart?.([...games, ...part]));
        games.push(...day2.games);
        if (day2.short) short.push(date);
      } catch (err) {
        errors.push(`${date}: ${err.message}`);
      }
    }
    return { games, short, errors };
  }
  function inFBrefOrder(game, swapped) {
    const turned = (list2) => swapped ? [...list2].reverse() : list2;
    const [home, away] = turned([game.xh, game.xa]);
    const [homeName, awayName] = turned([game.h, game.a]);
    return {
      home,
      away,
      names: { home: homeName, away: awayName },
      p: turned(game.p || []),
      score: game.score && turned(game.score),
      game,
      swapped
    };
  }
  function xgFor(info, pageDate, games) {
    const fixture = { utc: info.utc, date: pageDate, home: withAliases(info.homeNames), away: withAliases(info.awayNames) };
    const candidates = games.map((g) => ({ utc: g.t, near: g.t || Date.parse(g.day + "T12:00:00Z"), home: [g.h], away: [g.a], game: g }));
    const hit = findSameMatch(fixture, candidates, { oneTeam: true });
    return hit ? inFBrefOrder(hit.candidate.game, hit.swapped) : null;
  }
  function keptXgGame(info) {
    const date = info.utc ? xgDateOf(info.utc) : info.date;
    const list2 = keptDay(date);
    if (!list2) return null;
    const games = list2.games.map((g) => ({ ...g, day: date }));
    return xgFor(info, date, games);
  }

  // src/domain/xg/xg-ui/columns.js
  var ALL = [
    { label: "HxG", tip: "Home team’s expected goals (xGaura model)" },
    { label: "AxG", tip: "Away team’s expected goals (xGaura model)" },
    { label: "xGdiff", tip: "xGdiff = HxG − AxG: positive = home team better, negative = away team better" }
  ];
  var shown2 = () => ({ full: ALL, basic: ALL.slice(0, 2), diff: ALL.slice(2), off: [] })[xgSettings().show];
  var sourceOf = ({ game: g, swapped }) => `xGaura: ${g.h} v ${g.a} · xG ${g.xh.toFixed(2)}–${g.xa.toFixed(2)}${swapped ? " (listed the other way round)" : ""}`;
  var gameTitle = (x) => `${sourceOf(x)}
${XG_ORIGIN}${x.game.path}`;
  function diffContent(x, info) {
    const d = xgDiff(x);
    const [sign, who] = [
      ["away", `advantage ${info.awayNames[0]} (away)`],
      ["level", "level"],
      ["home", `advantage ${info.homeNames[0]} (home)`]
    ][Math.sign(d) + 1];
    const sum2 = `xGdiff = HxG − AxG = ${x.home.toFixed(2)} − ${x.away.toFixed(2)} = ${fmtDiff(d)}`;
    return { v: fmtDiff(d), sign, title: `${sum2} · ${who}
${sourceOf(x)}` };
  }
  function createXgColumns({ infoOf: infoOf2, pageDate, onShown }) {
    let games = null;
    let short = false;
    let more = false;
    let loading2 = null;
    let infosAtLoad = [];
    const paired = /* @__PURE__ */ new Map();
    function place2(row4, heading2, columns) {
      const onNew = (cell, { label: label2 }) => cell.setAttribute("data-col", label2);
      const cells4 = extraCells(row4, { cls: "fd-xg-col", columns, heading: heading2, onNew });
      row4.append(...cells4);
      return cells4;
    }
    function pairing(info) {
      if (!paired.has(info.id)) paired.set(info.id, xgFor(info, pageDate, games));
      return paired.get(info.id);
    }
    function content(label2, x, info) {
      if (!info) return { v: "", title: "" };
      const shows = valueOf(label2, x, info);
      return x && isHidden(info.id) ? { ...shows, title: "The team names are hidden (👁 shows them)" } : shows;
    }
    function valueOf(label2, x, info) {
      if (!x) {
        const partly = "Not found: part of xGaura’s list could not be read. Reload the page to try again.";
        const none = short ? partly : "Not on xGaura’s list";
        return { v: "", title: more ? "Looking through the rest of xGaura’s list…" : none };
      }
      return label2 === "xGdiff" ? diffContent(x, info) : { v: (label2 === "HxG" ? x.home : x.away).toFixed(2), title: gameTitle(x) };
    }
    function fill2(c, { v, title, sign }) {
      c.setAttribute("data-v", v);
      c.title = title;
      if (sign) c.setAttribute("data-sign", sign);
      else c.removeAttribute("data-sign");
    }
    function render() {
      draw();
      onShown();
    }
    function draw() {
      const cols = shown2();
      if (!cols.length || !games || !games.length) {
        document.querySelectorAll(".fd-xg-col").forEach((c) => c.remove());
        return;
      }
      scheduleTables().forEach((t) => {
        t.querySelectorAll("thead tr").forEach((tr) => place2(tr, true, cols));
        t.querySelectorAll("tbody tr").forEach((tr) => {
          const cells4 = place2(tr, false, cols);
          const info = infoOf2(tr);
          const x = info ? pairing(info) : null;
          cells4.forEach((c, i) => fill2(c, content(cols[i].label, x, info)));
        });
      });
    }
    async function load(infos) {
      infosAtLoad = infos;
      if (xgSettings().show === "off") {
        render();
        return null;
      }
      const show = (known2) => {
        games = known2;
        paired.clear();
        render();
      };
      more = true;
      loading2 = loadDays(infos, pageDate, show);
      const res = await loading2;
      more = false;
      if (res.errors.length) console.warn("[FBref Tools] xGaura:", res.errors.join("; "));
      short = res.short.length > 0;
      show(res.games);
      return res;
    }
    function apply2() {
      if (xgSettings().show !== "off" && !games && !loading2) return load(infosAtLoad);
      render();
      return null;
    }
    function diffOf(info) {
      const x = shown2().length && games ? pairing(info) : null;
      return x ? xgDiff(x) : null;
    }
    return { render, load, apply: apply2, diffOf, coming: () => more };
  }

  // src/domain/xg/xg-ui/h2h-card.js
  var XG_CARD_CSS = `
#fd-xg{flex:1 1 360px;min-width:300px;padding:2px 0 2px 14px;border-left:1px solid ${COLOR.rowLine}}
#fd-xg .fd-xg-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:4px}
#fd-xg .fd-xg-h{${titleLook()}}
/* The star takes no room (its width and the gap are taken back) and stands to the left of the odds: they stay where they are without it. */
#fd-xg .fd-save-btn{position:relative;left:-34px;align-self:flex-end;box-sizing:border-box;width:30px;margin:0 -40px 0 auto;padding:0 0 3px;font-size:24px}
#fd-xg .fd-xg-odds{display:flex;align-items:flex-end;gap:6px}
#fd-xg .fd-xg-odds .fd-xg-c b{background:#fff;border:1px solid ${COLOR.line};min-width:34px}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b{cursor:pointer}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b:hover{border-color:${COLOR.panelGreen}}
#fd-xg .fd-xg-odds .fd-xg-c.fd-picked b{background:${COLOR.panelGreen};border-color:${COLOR.panelGreen};color:#fff;font-weight:bold}
#fd-xg .fd-xg-odds > small{font-size:11px;color:${COLOR.quiet};padding-bottom:5px}
#fd-xg .fd-xg-nodds{max-width:220px;${NOTE}}
#fd-xg .fd-xg-lg{color:${COLOR.quiet};font-size:12px;margin-bottom:6px}
#fd-xg .fd-xg-grid{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#fd-xg .fd-xg-teams{display:grid;grid-template-columns:auto auto;column-gap:8px;row-gap:2px;font-size:13px}
#fd-xg .fd-xg-teams .fd-xg-n{font-weight:600}
#fd-xg .fd-xg-teams .fd-xg-v{text-align:right;font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-sc{font-weight:bold}
#fd-xg .fd-xg-cells{display:flex;gap:4px;align-items:flex-end}
#fd-xg .fd-xg-c{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-xg .fd-xg-c small{font-size:11px;color:${COLOR.quiet}}
#fd-xg .fd-xg-c b{display:inline-block;min-width:30px;padding:4px 2px;text-align:center;border-radius:5px;background:#e6e3fb;color:${COLOR.text};font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-goals .fd-xg-c b{background:#d6e2ec}
#fd-xg .fd-xg-c.fd-top b{outline:2px solid ${COLOR.power}}
#fd-xg .fd-xg-diff{font-size:12px;color:${COLOR.quiet}}
#fd-xg .fd-xg-diff b[data-sign="home"]{color:${COLOR.panelGreen}}#fd-xg .fd-xg-diff b[data-sign="away"]{color:${COLOR.awayBetter}}
#fd-xg .fd-xg-pick{border-left:3px solid ${COLOR.power};border-radius:5px;background:${COLOR.pickTint};padding:4px 8px;font-size:12px;line-height:1.35}
#fd-xg .fd-xg-pick small{display:block;color:${COLOR.quiet};text-transform:uppercase;letter-spacing:.04em;font-size:11px}
#fd-xg .fd-xg-pick .fd-ev-up{color:${COLOR.panelGreen}}#fd-xg .fd-xg-pick .fd-ev-dn{color:${COLOR.red}}
#fd-xg .fd-xg-picks{display:flex;flex-direction:column;gap:4px}
#fd-xg .fd-xg-foot{margin-top:6px;font-size:12px}
#fd-xg .fd-xg-note{${NOTE}}
#fd-xg .fd-xg-wrong{${WRONG}}
#fd-xg a{color:${COLOR.panelGreen}}
`;
  var pct = (n2) => n2 === null || n2 === void 0 ? "–" : `${n2}`;
  function kickOffPart(match, xgaura) {
    const odds = keptKickOff(match);
    const [first, ...rest] = kickOffTimes([
      { source: "odds site", utc: odds && odds.utc },
      { source: "FBref", utc: match.utc },
      { source: "xGaura", utc: xgaura }
    ]);
    if (!first) return "";
    const others = rest.map((t) => `${t.sources.join(", ")}: ${localClock(t.utc)}`).join(", ");
    const age = first.sources.includes("odds site") ? `, fetched ${ago(odds.at)} ago (↻ on the day’s matches page gets the latest)` : "";
    return el(
      "span",
      { title: `Kick-off according to ${first.sources.join(", ")}${age}` },
      localClock(first.utc) + (others ? ` (${others})` : "")
    );
  }
  function cells2(labels, values, cls, top2 = -1) {
    return el(
      "span",
      { class: `fd-xg-cells ${cls}` },
      labels.map(
        (l, i) => el("span", { class: `fd-xg-c${i === top2 ? " fd-top" : ""}` }, el("small", {}, l), el("b", {}, pct(values[i])))
      )
    );
  }
  function oddsRow(match) {
    if (!Odds.settings().enabled) return "";
    let o = null;
    try {
      o = Odds.findKept(match);
    } catch (err) {
      console.warn("[FBref Tools] Kept odds:", err);
    }
    if (!o) return el("span", { class: "fd-xg-nodds" }, "No odds kept for this game: fetch them on the day’s matches page.");
    const vals = OUTCOMES.map((c) => {
      const v = c.get(o);
      return v ? v.toFixed(2) : null;
    });
    const matchId = match.matchId || null;
    const picked = matchId ? selectedOdds()[matchId] : null;
    const at = o.at ? ` · fetched ${localStamp(o.at)}` : "";
    return el(
      "span",
      { class: "fd-xg-odds", title: `${o.source} · ${o.league}${at}` },
      el(
        "span",
        { class: "fd-xg-cells" },
        OUTCOMES.map((c, i) => {
          const can = !!matchId && vals[i] !== null;
          return el(
            "span",
            {
              class: `fd-xg-c${can ? " fd-pickable" : ""}${can && picked === c.label ? " fd-picked" : ""}`,
              on: {
                click: () => {
                  if (!can) return;
                  toggleSelectedOdd(matchId, c.label);
                  refreshOdds(match);
                }
              }
            },
            el("small", {}, c.label),
            el("b", {}, pct(vals[i]))
          );
        })
      ),
      el("small", {}, o.source || "avg"),
      matchId ? "" : el("small", { title: NO_PICK }, " (not selectable)")
    );
  }
  var NO_PICK = "Open this page from the day’s matches (its Head-to-Head link) to select an odd; then it counts as a pick everywhere.";
  function refreshOdds(match) {
    const old = document.querySelector("#fd-xg .fd-xg-top > .fd-xg-odds, #fd-xg .fd-xg-top > .fd-xg-nodds");
    if (old && match) old.replaceWith(oddsRow(match) || "");
  }
  var top = (title, match, star) => el("div", { class: "fd-xg-top" }, el("div", { class: "fd-xg-h" }, title), star, match ? oddsRow(match) : "");
  function teamsPart(match, { home, away, names, score }) {
    const line2 = (name, listed, xg, i) => [
      el("span", { class: `fd-xg-n ${homeClass(i === 0)}`, title: `xGaura: ${listed}` }, name),
      el("span", { class: "fd-xg-v" }, xg.toFixed(2), score ? el("span", { class: "fd-xg-sc" }, `  ${score[i]}`) : "")
    ];
    return el("span", { class: "fd-xg-teams" }, line2(match.home, names.home, home, 0), line2(match.away, names.away, away, 1));
  }
  function pickPart(pk) {
    if (!pk || !pk.label) return "";
    const ev = pk.ev ? el("span", { class: /^[-−]/.test(pk.ev) ? "fd-ev-dn" : "fd-ev-up" }, ` EV ${pk.ev}`) : "";
    return el(
      "span",
      { class: "fd-xg-pick" },
      el("small", {}, pk.verdict || "Model pick"),
      el("b", {}, pk.label),
      el("br"),
      pk.prob !== null ? `${pk.prob}%` : "",
      pk.odds !== null ? ` @${pk.odds.toFixed(2)}` : "",
      ev
    );
  }
  function card(box2, match, x, { star, pick, below }) {
    const { game: g, p } = x;
    const d = xgDiff(x);
    const fav = p.length === 3 ? p.indexOf(Math.max(...p)) : -1;
    const when = g.status || kickOffPart(match, g.t);
    if (pick) pick.grade(g.status === "FT" && !g.note ? x.score : null);
    box2.replaceChildren(
      top(`xG ${match.home} vs ${match.away}`, match, star),
      el(
        "div",
        { class: "fd-xg-lg" },
        [g.country, g.league].filter(Boolean).join(" · ") + (when ? " · " : ""),
        when,
        x.swapped ? " · listed the other way round on xGaura" : ""
      ),
      el(
        "div",
        { class: "fd-xg-grid" },
        teamsPart(match, x),
        cells2(["1", "X", "2"], p, "fd-xg-1x2", fav),
        cells2(["O2.5", "BTTS"], [g.o25, g.btts], "fd-xg-goals"),
        el("span", { class: "fd-xg-picks" }, pickPart(g.pick), pick ? pick.element : "")
      ),
      el(
        "div",
        { class: "fd-xg-diff" },
        "xGdiff ",
        el("b", { "data-sign": d > 0 ? "home" : d < 0 ? "away" : "level" }, fmtDiff(d)),
        d ? ` · advantage ${d > 0 ? match.home : match.away}` : " · level",
        g.note ? ` · ${g.note}` : ""
      ),
      el("div", { class: "fd-xg-foot" }, el("a", { href: XG_ORIGIN + g.path, target: "_blank", rel: "noopener" }, "Open on xGaura ↗")),
      ...below
    );
  }
  async function showXgCard(wrap, match, more) {
    if (xgSettings().show === "off") return;
    const box2 = el("div", { id: "fd-xg" });
    wrap.append(box2);
    onChange("selectedOdds", (remote) => {
      if (remote) refreshOdds(match);
    });
    const note = (text3, look2 = "fd-xg-note") => box2.replaceChildren(
      top(match ? ["xG ", el("span", { class: homeClass(true) }, match.home), ` vs ${match.away}`] : "xG (xGaura)", match, more.star),
      el("p", { class: look2 }, text3),
      more.pick ? el("div", { class: "fd-xg-grid" }, more.pick.element) : "",
      ...more.below
    );
    if (!match) {
      note("No upcoming game found for this pair. Open the page from the day’s matches to see xGaura’s numbers.");
      return;
    }
    note("Loading…");
    const utc = match.utc || (keptKickOff(match) || {}).utc || null;
    const date = utc ? xgDateOf(utc) : match.date;
    const info = { utc, homeNames: match.homeNames, awayNames: match.awayNames };
    try {
      let shown3 = "";
      const show = (games2) => {
        const x = xgFor(info, date, games2);
        if (x && JSON.stringify(x) !== shown3) card(box2, match, x, more);
        if (x) shown3 = JSON.stringify(x);
        return x;
      };
      const onPart = (games2) => {
        if (!show(games2) && !shown3) note("Loading… Not among xGaura’s first games, looking through the rest of its list.");
      };
      const { games, short } = await loadDay(date, [info], date, onPart);
      if (show(games) || short && shown3) return;
      if (short) note("Not found: part of xGaura’s list could not be read. Reload the page to try again.");
      else note("This game is not on xGaura’s list.");
    } catch (err) {
      note(`⚠ Could not read xGaura’s list: ${err.message}`, "fd-xg-note fd-xg-wrong");
    }
  }

  // src/domain/xg/xg-ui/settings-section.js
  var CHOICES = [
    ["full", "HxG · AxG · xGdiff"],
    ["basic", "HxG · AxG"],
    ["diff", "xGdiff"],
    ["off", "Off"]
  ];
  function xgSection({ applyXg }) {
    const cur = xgSettings().show;
    return [
      el("h4", {}, "xG (xGaura)"),
      el(
        "div",
        { class: "fd-row" },
        el("span", { class: "fd-label" }, "Columns:"),
        el(
          "select",
          {
            class: "fd-xg-show",
            title: "Which xG columns the day’s matches page shows. Off asks nothing from xGaura.",
            on: {
              change: (e) => {
                saveXgSettings({ show: e.target.value });
                applyXg();
              }
            }
          },
          CHOICES.map(([v, label2]) => el("option", { value: v, selected: v === cur }, label2))
        )
      ),
      el("p", { class: "fd-hint" }, "xGdiff = HxG − AxG: positive = home team better, negative = away team better.")
    ];
  }

  // src/domain/xg/xg-ui/styles.js
  var XG_COLUMNS_CSS = `
    /* Values are drawn from data attributes, so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-xg-col, td.fd-xg-col { min-width: 2.6em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-xg-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-xg-col::after { content: attr(data-label); }
    td.fd-xg-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; color: ${COLOR.power}; }
    td.fd-xg-col::after { content: attr(data-v); }
    td.fd-xg-col[data-sign="home"] { color: ${COLOR.panelGreen}; font-weight: 600; }
    td.fd-xg-col[data-sign="away"] { color: ${COLOR.awayBetter}; font-weight: 600; }
`;

  // src/astro/kick-off-store.js
  var keyOf2 = ({ date, home, away, homeSquad, awaySquad }) => [date, homeSquad || home, awaySquad || away].join("|");
  var lastKickOff = (game) => read("astroKickOffs")[keyOf2(game)];
  var keepKickOff = (game, utc, chosen2) => write("astroKickOffs", { ...read("astroKickOffs"), [keyOf2(game)]: { utc, chosen: chosen2 } });
  function kickOffNow(times, last) {
    const same = (time2) => Math.abs(time2.utc - last.utc) < MINUTE;
    const own = last && last.chosen && times.find(same);
    const time = own || times[0];
    return { time, was: last && time && !same(time) ? last : null };
  }

  // src/astro/zodiac.js
  var SIGNS2 = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces"
  ];
  var SIGN_GLYPHS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"].map((g) => g + String.fromCharCode(65038));
  var norm360 = (x) => (x % 360 + 360) % 360;
  function signOf(lon) {
    const l = norm360(lon);
    let index = Math.floor(l / 30);
    const inSign = l - index * 30;
    let deg = Math.floor(inSign);
    let min = Math.round((inSign - deg) * 60);
    if (min === 60) {
      min = 0;
      deg += 1;
    }
    if (deg === 30) {
      deg = 0;
      index = (index + 1) % 12;
    }
    return {
      index,
      name: SIGNS2[index],
      glyph: SIGN_GLYPHS[index],
      deg,
      min,
      text: `${deg}°${String(min).padStart(2, "0")}′ ${SIGNS2[index]}`
    };
  }
  function houseFromCusps(lon, cusps) {
    const sign = Math.floor(norm360(lon) / 30);
    for (let n2 = 1; n2 <= 12; n2++) if (Math.floor(norm360(cusps[n2]) / 30) === sign) return n2;
    return null;
  }

  // src/astro/significators.js
  var TRADITIONAL = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  var SIG_SORT = ["Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  var HOUSE_ORDER = [1, 7, 2, 8, 10, 4, 5];
  var sixHouses = (rows) => rows.filter(({ house }) => house !== 5);
  var RULER = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
  var ASPECTS = [
    { type: "Conjunction", angle: 0 },
    { type: "Sextile", angle: 60 },
    { type: "Square", angle: 90 },
    { type: "Trine", angle: 120 },
    { type: "Opposition", angle: 180 }
  ];
  var MAX_ORB = 5;
  var MEAN_SPEED = { Mercury: 0.9856, Venus: 0.9856, Mars: 0.524, Jupiter: 0.0831, Saturn: 0.0335 };
  var isStationary = (p) => MEAN_SPEED[p.name] !== void 0 && Math.abs(p.speed) < MEAN_SPEED[p.name] * 0.05;
  var ordinal = (n2) => `${n2}${n2 % 100 >= 11 && n2 % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n2 % 10] || "th"}`;
  function formatOrb(deg) {
    let d = Math.floor(deg);
    let m = Math.round((deg - d) * 60);
    if (m === 60) {
      d += 1;
      m = 0;
    }
    return `${d}.${String(m).padStart(2, "0")}`;
  }
  var houseSign = (chart, house) => Math.floor(norm360(chart.cusps[house]) / 30);
  function significatorTable(chart, { teamA = "TeamA", teamB = "TeamB" } = {}) {
    const DESIGNATE = { 1: teamA, 7: teamB, 2: `${teamA} resources`, 8: `${teamB} resources`, 10: "Referee", 4: "Pitch", 5: "Bookmaker" };
    const byName = Object.fromEntries(chart.planets.map((p) => [p.name, p]));
    return HOUSE_ORDER.map((house) => {
      const name = RULER[houseSign(chart, house)];
      const p = byName[name];
      const retro = !!(p && p.retro), station = !!(p && isStationary(p));
      const mark = retro ? "ᴿ" : station ? "ˢ" : "";
      return {
        house,
        designate: DESIGNATE[house],
        planets: chart.planets.filter((q) => TRADITIONAL.includes(q.name) && q.house === house).map((q) => q.name),
        ruler: { name, retro, station, house: p ? p.house : null, text: p ? `${name}${mark}, ${ordinal(p.house)}` : name }
      };
    });
  }
  var significatorOrder = (rows) => [...new Set(rows.map((r) => r.ruler.name))];
  var separation = (a, b) => Math.abs(norm360(a - b + 180) - 180);
  function aspectsOf(chart) {
    const ps = TRADITIONAL.map((n2) => chart.planets.find((p) => p.name === n2)).filter(Boolean);
    const out = [];
    const dt = 1e-3;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const A = ps[i], B = ps[j];
        const sep = separation(A.lon, B.lon);
        const later = separation(A.lon + A.speed * dt, B.lon + B.speed * dt);
        for (const { type, angle } of ASPECTS) {
          const orb = Math.abs(sep - angle);
          if (orb > MAX_ORB) continue;
          const applying = Math.abs(later - angle) < orb;
          out.push({ a: A.name, b: B.name, type, orb, applying, text: `${A.name} ${type} ${B.name} (${applying ? "A" : "S"})` });
        }
      }
    }
    return out;
  }
  function significatorAspects(chart, rows) {
    const order = significatorOrder(sixHouses(rows));
    return aspectsOf(chart).map((x) => {
      const ia = order.indexOf(x.a), ib = order.indexOf(x.b);
      if (ia < 0 && ib < 0) return null;
      const sig = ia < 0 ? x.b : ib < 0 ? x.a : ia <= ib ? x.a : x.b;
      return { ...x, sig, key: `${[x.a, x.b].sort(ascending).join("|")}|${x.type}|${x.applying ? "A" : "S"}` };
    }).filter(Boolean);
  }
  function mergeAspects(charts) {
    const table2 = [];
    for (const { label: label2, chart, rows } of charts) {
      for (const x of significatorAspects(chart, rows)) {
        let row4 = table2.find((r) => r.key === x.key);
        if (!row4) {
          row4 = { key: x.key, sig: x.sig, text: x.text, orbs: {} };
          table2.push(row4);
        }
        row4.orbs[label2] = formatOrb(x.orb);
      }
    }
    table2.sort((p, q) => SIG_SORT.indexOf(p.sig) - SIG_SORT.indexOf(q.sig) || ascending(p.text, q.text));
    return { labels: charts.map((c) => c.label), rows: table2 };
  }

  // src/astro/panel/styles.js
  var ROWS = HOUSE_ORDER.map((_, i) => i + 1);
  var sameHouse = (panel, look2) => ROWS.map((n2) => {
    const row4 = `tbody tr:nth-child(${n2})`;
    return `${panel} .fa-board:has(${row4} td:first-child:hover) ${row4} td { ${look2} }`;
  }).join(" ");
  function injectAstroStyles(t) {
    const A = "#fd-astro";
    const g = panelGreens(t.dark);
    const button2 = buttonLook(g);
    addStyles(
      "fa-style",
      `${paperPanel(A, t)}
        ${A} { position: relative; }
        ${A} .fa-close { position: absolute; top: 8px; right: 10px; border: 0; background: none; color: ${t.muted}; font-size: 15px; cursor: pointer; }
        ${A} .fa-swap { margin-left: 16px; padding: 0; border: 0; background: none; color: ${g.title}; font: inherit; font-size: 14px;
               font-weight: normal; text-decoration: underline; cursor: pointer; }
        ${A} .fa-grid { display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 6px 16px; margin: 0 0 14px; }
        ${A} .fa-grid dt { color: ${t.muted}; font-weight: normal; margin: 0; }
        ${A} .fa-grid dd { margin: 0; }
        ${A} .fa-grid a { color: ${g.title}; }
        ${A} .fa-note, ${A} .fa-muted { color: ${t.muted}; font-size: 12px; }
        ${A} .fa-level { display: inline-block; padding: 0 6px; border-radius: 3px; font-size: 11px; font-weight: bold; }
        ${A} .fa-high { background: ${g.soft}; color: ${g.softText}; }
        ${A} .fa-medium, ${A} .fa-low { background: ${t.drawBg}; color: ${g.warn}; }
        ${A} .fa-none { background: ${t.lossBg}; color: ${t.loss}; }
        ${A} .fa-warn, ${A} .fa-err { color: ${t.loss}; font-size: 12px; }
        ${A} .fa-ok { color: ${g.title}; }
        ${A} .fa-kick-off { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0 0 14px; padding: 8px 10px; border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-kick-off label { margin: 0; cursor: pointer; }
        ${A} .fa-fix { border-top: 1px solid ${t.border}; padding-top: 12px; }
        ${A} .fa-fix-title { font-size: 12px; color: ${t.muted}; margin-bottom: 6px; }
        ${A} .fa-fix-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; }
        ${A} .fa-fix-row label { display: flex; flex-direction: column; gap: 2px; font-size: 11px; color: ${t.muted}; margin: 0; }
        ${A} .fa-fix-row input { width: 140px; padding: 6px 8px; font: inherit; font-size: 13px; color: ${t.text}; background: ${t.bg};
               border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-btn { padding: 6px 12px; font: inherit; line-height: 18px; cursor: pointer; ${button2.soft} }
        ${A} .fa-btn.fa-solid { ${button2.solid} }
        ${A} .fa-btn.fa-solid:hover { background: ${g.fillHover}; }
        ${A} .fa-msg { display: block; margin-top: 6px; font-size: 12px; min-height: 1em; }
        ${A} .fa-next { margin-left: auto; padding: 8px 22px; line-height: 1.5; }
        ${A} .fa-page[hidden] { display: none; }
        ${A} .fa-top { display: flex; flex-wrap: wrap; gap: 0 16px; align-items: center; margin: 4px 0 8px; }
        ${A} .fa-graph-btn { padding: 4px 14px; font-size: 12px; }
        ${A} .fa-switch { display: inline-flex; }
        ${A} .fa-switch button { padding: 4px 14px; font: inherit; font-size: 12px; line-height: 18px; cursor: pointer; ${button2.soft} border-radius: 0; }
        ${A} .fa-switch button:first-child { border-radius: 4px 0 0 4px; }
        ${A} .fa-switch button:last-child { border-radius: 0 4px 4px 0; }
        ${A} .fa-switch button[aria-pressed="true"] { ${button2.solid} border-radius: 0; }
        ${A} .fa-switch button[aria-pressed="true"]:first-child { border-radius: 4px 0 0 4px; }
        ${A} .fa-switch button[aria-pressed="true"]:last-child { border-radius: 0 4px 4px 0; }
        ${A} .fa-status { margin: 10px 0; }
        ${A} .fa-actions { margin-top: 14px; display: flex; gap: 8px; align-items: center; }
        ${A} .fa-board { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; margin: 6px 0 12px; align-items: start; }
        ${A} .fa-box { min-width: 0; overflow-x: auto; }
        ${A} .fa-box-title { margin: 0 0 2px; padding: 0; font-size: 13px; font-weight: bold; color: ${g.title}; border: 0; background: none; }
        ${A} .fa-same { display: inline-block; margin-left: 8px; padding: 0 8px; font-size: 11px; line-height: 17px; white-space: nowrap; cursor: help;
               border-radius: 9px; background: ${g.fill}; color: #fff; }
        ${A} .fa-box-sub { font-size: 11px; color: ${t.muted}; margin: 0 0 8px; }
        ${A} .fa-box-title { margin-bottom: 6px; }
        ${A} .fa-box-foot { font-size: 11px; color: ${t.muted}; margin: 6px 0 0; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: space-between; }
        ${A} .fa-btn.fa-copy { padding: 3px 8px; font-size: 11px; line-height: 16px; }
        ${A} .fa-box .fa-table { width: 100%; }
        ${A} .fa-nowrap { white-space: nowrap; }
        ${A} .fa-advanced .fa-table th, ${A} .fa-advanced .fa-table td { padding: 4px 5px; }
        ${A} .fa-advanced .fa-num { white-space: nowrap; }
        ${A} .fa-who:not([title='']) { cursor: help; }
        ${A} .fa-advanced .fa-nowrap { white-space: normal; min-width: 72px; }
        ${A} .fa-advanced { grid-template-columns: repeat(auto-fit, minmax(min(100%, 395px), 1fr)); }
        ${A} .fa-rank { display: block; line-height: 12px; color: ${t.muted}; font-size: 10px; }
        ${A} .fa-strengths { display: flex; flex-wrap: wrap; gap: 0 20px; align-items: flex-start; }
        ${A} .fa-details { margin: 4px 0 0; }
        ${A} .fa-details summary { cursor: pointer; color: ${g.title}; font-weight: bold; font-size: 12px; }
        ${A} .fa-details .fa-table { margin-bottom: 10px; }
        ${A} .fa-table { border-collapse: collapse; margin: 4px 0 0; font-size: 13px; background: ${t.bg}; }
        ${A} .fa-table th, ${A} .fa-table td { border: 1px solid ${t.border}; padding: 4px 10px; text-align: left; }
        ${A} .fa-table th { background: ${t.headBg}; font-weight: bold; }
        ${sameHouse(A, `background: ${g.soft};`)}
        ${A} .fa-table .fa-num { text-align: right; font-variant-numeric: tabular-nums; }
    `
    );
  }

  // src/astro/ephemeris.js
  var SWE_VERSION = "1.6.0";
  var SWE_BASE = `https://cdn.jsdelivr.net/npm/@swisseph/browser@${SWE_VERSION}/dist/`;
  var BODIES = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  var loading = null;
  function loadEphemeris(importer = (url) => import(
    /* webpackIgnore: true */
    url
  )) {
    if (!loading) {
      loading = (async () => {
        const mod = await importer(SWE_BASE + "swisseph-browser.js");
        const Swe = mod.SwissEphemeris || mod.default && mod.default.SwissEphemeris;
        if (!Swe) throw new Error("SwissEphemeris not found in the module");
        const swe = new Swe();
        await swe.init(SWE_BASE + "swisseph.wasm");
        let files = true;
        try {
          await swe.loadStandardEphemeris();
        } catch (e) {
          files = false;
          console.warn("[FBref Tools] Swiss Ephemeris files not loaded, using Moshier:", e);
        }
        window.addEventListener("pagehide", () => {
          try {
            swe.close();
          } catch (e) {
          }
        });
        return { swe, mod, files };
      })();
      loading.catch(() => {
        loading = null;
      });
    }
    return loading;
  }
  async function wholeSignChart({ utc, lat, lon }, importer) {
    const { swe, mod, files } = await loadEphemeris(importer);
    const F = mod.CalculationFlag;
    const flags = files ? F.SwissEphemeris | F.Speed : F.MoshierEphemeris | F.Speed;
    const jd = swe.dateToJulianDay(new Date(utc));
    const h = swe.calculateHouses(jd, lat, lon, mod.HouseSystem.WholeSign);
    const planetsFlags = [];
    const planets = BODIES.map((name) => {
      const p = swe.calculatePosition(jd, mod.Planet[name], flags);
      planetsFlags.push(p.flags);
      return {
        name,
        lon: p.longitude,
        lat: p.latitude,
        dist: p.distance,
        speed: p.longitudeSpeed,
        retro: p.longitudeSpeed < 0,
        sign: signOf(p.longitude),
        house: houseFromCusps(p.longitude, h.cusps)
      };
    });
    const used = planets.length ? planetsFlags[0] : 0;
    const ephemeris = used & F.SwissEphemeris ? "Swiss Ephemeris files (JPL-based)" : used & F.JPLEphemeris ? "JPL" : "Moshier";
    return { jd, utc, place: { lat, lon }, asc: h.ascendant, mc: h.mc, cusps: h.cusps, ephemeris, planets };
  }

  // src/astro/sripati.js
  var SANDHI = 0.05;
  var dist = (from, to) => norm360(to - from);
  function madhyas(asc, mc) {
    const M = [];
    M[10] = norm360(mc);
    M[1] = norm360(asc);
    M[4] = norm360(mc + 180);
    M[7] = norm360(asc + 180);
    const Q = dist(M[10], M[1]);
    M[11] = norm360(M[10] + Q / 3);
    M[12] = norm360(M[10] + 2 * Q / 3);
    const R = dist(M[1], M[4]);
    M[2] = norm360(M[1] + R / 3);
    M[3] = norm360(M[1] + 2 * R / 3);
    M[5] = norm360(M[11] + 180);
    M[6] = norm360(M[12] + 180);
    M[8] = norm360(M[2] + 180);
    M[9] = norm360(M[3] + 180);
    return M;
  }
  function sandhis(M) {
    const S = [];
    for (let n2 = 1; n2 <= 12; n2++) S[n2] = norm360(M[n2] + dist(M[n2], M[n2 % 12 + 1]) / 2);
    return S;
  }
  var prev = (n2) => (n2 + 10) % 12 + 1;
  function sripatiFrame(asc, mc) {
    const M = madhyas(asc, mc);
    const S = sandhis(M);
    return Array.from({ length: 12 }, (_, i) => ({ house: i + 1, start: S[prev(i + 1)], mid: M[i + 1], end: S[i + 1] }));
  }
  function placeIn(frame, lon) {
    for (const h of frame) {
      const span = dist(h.start, h.end);
      const along = dist(h.start, lon);
      if (along >= span) continue;
      const toMid = dist(h.start, h.mid);
      const strength = along < toMid ? along / toMid : dist(lon, h.end) / dist(h.mid, h.end);
      return { house: h.house, strength, sandhi: strength < SANDHI };
    }
    return null;
  }
  function signDegree(lon) {
    let i = Math.floor(norm360(lon) / 30);
    let d = Math.floor(norm360(lon) - i * 30);
    let m = Math.round((norm360(lon) - i * 30 - d) * 60);
    if (m === 60) {
      m = 0;
      d += 1;
    }
    if (d === 30) {
      d = 0;
      i = (i + 1) % 12;
    }
    return `${SIGNS2[i]} ${d}°${String(m).padStart(2, "0")}′`;
  }
  var pct2 = (s) => `${Math.round(s * 100)}%`;
  function sripatiTable(chart, { teamA = "TeamA", teamB = "TeamB" } = {}) {
    const DESIGNATE = { 1: teamA, 7: teamB, 2: `${teamA} resources`, 8: `${teamB} resources`, 10: "Referee", 4: "Pitch", 5: "Bookmaker" };
    const frame = sripatiFrame(chart.asc, chart.mc);
    const placed2 = chart.planets.filter((p) => TRADITIONAL.includes(p.name)).map((p) => ({ p, at: placeIn(frame, p.lon) })).filter((x) => x.at);
    const byName = Object.fromEntries(placed2.map((x) => [x.p.name, x]));
    const rows = HOUSE_ORDER.map((house) => {
      const mid = frame[house - 1].mid;
      const name = RULER[Math.floor(mid / 30)];
      const r = byName[name];
      const retro = !!(r && r.p.retro);
      const station = !!(r && isStationary(r.p));
      const mark = retro ? "ᴿ" : station ? "ˢ" : "";
      return {
        house,
        designate: DESIGNATE[house],
        midpoint: signDegree(mid),
        planets: placed2.filter((x) => x.at.house === house).map((x) => ({
          name: x.p.name,
          strength: x.at.strength,
          text: `${x.p.name} (${pct2(x.at.strength)}${x.at.sandhi ? ", sandhi" : ""})`
        })),
        ruler: {
          name,
          retro,
          station,
          house: r ? r.at.house : null,
          strength: r ? r.at.strength : null,
          text: r ? `${name}${mark}, ${ordinal(r.at.house)} (${pct2(r.at.strength)})` : name
        }
      };
    });
    return { frame, rows };
  }

  // src/astro/same-charts.js
  var nameOf = (planet) => planet.name || planet;
  var rowText = ({ house, planets, ruler }) => [house, planets.map((planet) => nameOf(planet)).sort(), ruler.name, ruler.house].join("|");
  var chartText = (rows) => sixHouses(rows).map((row4) => rowText(row4)).join("\n");
  function sameCharts(charts) {
    return charts.flatMap(
      (ws) => charts.filter((sp) => chartText(ws.rows) === chartText(sp.sripati.rows)).map((sp) => ({ ws: ws.label, sp: sp.label, text: `WS(${ws.label}) = SP(${sp.label})` }))
    );
  }

  // src/astro/for-scanner.js
  var forScanner = ({ label: label2, system, rows, xg }) => [
    `${label2}, ${system}`,
    ...xg ? [`xG ${xg.home.toFixed(2)}-${xg.away.toFixed(2)}`] : [],
    ...rows.map(({ house, ruler }) => `${house}	${ruler.text}`)
  ].join("\n");

  // src/astro/aspect-links.js
  var KIND = { Conjunction: "helping", Sextile: "helping", Trine: "helping", Square: "hard", Opposition: "hard" };
  var TEAM = { 1: "home", 2: "home", 7: "away", 8: "away" };
  function sideOf({ occupies, rules }) {
    if (occupies) return TEAM[occupies] || "neutral";
    const teams = new Set(rules.map((house) => TEAM[house]).filter(Boolean));
    return teams.size === 1 ? [...teams][0] : "neutral";
  }
  function rolesOf(rows) {
    const roles = /* @__PURE__ */ new Map();
    const roleOf = (name) => {
      if (!roles.has(name)) roles.set(name, { name, occupies: null, rules: [], strength: null });
      return roles.get(name);
    };
    for (const { house, planets, ruler } of sixHouses(rows)) {
      for (const planet of planets) Object.assign(roleOf(planet.name || planet), { occupies: house, strength: planet.strength ?? null });
      const role = roleOf(ruler.name);
      role.rules.push(house);
      role.strength ?? (role.strength = ruler.strength ?? null);
    }
    for (const role of roles.values()) role.side = sideOf(role);
    return roles;
  }
  var STEPS = [1, 2, 3];
  var strengthOf = (orb) => STEPS.filter((limit) => orb > limit).length + 1;
  function aspectLinks(chart, rows, kind) {
    const roles = rolesOf(rows);
    const links = aspectsOf(chart).filter(({ a, b, type }) => {
      const [one, other] = [roles.get(a), roles.get(b)];
      return KIND[type] === kind && one && other && (one.rules.length > 0 || other.rules.length > 0);
    }).map(({ a, b, type, orb, applying }) => ({ a, b, type, orb, applying, strength: strengthOf(orb) }));
    const linked = new Set(links.flatMap(({ a, b }) => [a, b]));
    return { planets: [...roles.values()].filter(({ name }) => linked.has(name)), links };
  }
  function trianglesOf({ planets, links }) {
    const isLinked = (p, q) => links.some(({ a, b }) => a === p.name && b === q.name || a === q.name && b === p.name);
    const teams = /* @__PURE__ */ new Set();
    planets.forEach(
      (p, i) => planets.slice(i + 1).forEach(
        (q, k) => planets.slice(i + k + 2).forEach((r) => {
          if (!isLinked(p, q) || !isLinked(q, r) || !isLinked(p, r)) return;
          for (const team of ["home", "away"]) if ([p, q, r].filter(({ side }) => side === team).length >= 2) teams.add(team);
        })
      )
    );
    return [...teams];
  }

  // src/astro/panel/graph-layout.js
  var WIDTH = 440;
  var RADIUS = 19;
  var COLUMN = { home: { x: 84, bow: 30 }, neutral: { x: 220, bow: 14 }, away: { x: 356, bow: -30 } };
  var TOP = 62;
  var STEP = 88;
  var BOTTOM = 62;
  var LABEL = { width: 56, height: 18 };
  var TEXT = { width: 96, height: 28 };
  var SIDES = ["home", "neutral", "away"];
  var heightFor = (graphs) => {
    const most = Math.max(3, ...graphs.flatMap(({ planets }) => SIDES.map((s) => planets.filter((p) => p.side === s).length)));
    return TOP + (most - 1) * STEP + BOTTOM;
  };
  function column({ planets, alone }, side, height) {
    const { x, bow } = COLUMN[side];
    const n2 = planets.length;
    return planets.map(({ name }, i) => {
      const part = n2 === 1 ? alone : i / (n2 - 1);
      const out = n2 < 3 ? 0 : bow * (1 - 2 * (2 * part - 1) ** 2);
      const y = TOP + part * (height - TOP - BOTTOM);
      return { name, x: x + out, y, textY: n2 > 1 && i === 0 ? y - 38 : y + 34 };
    });
  }
  var overlap = (p, q) => Math.max(0, Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x)) * Math.max(0, Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y));
  var around = (x, y, { width, height }) => ({ x: x - width / 2, y: y - height / 2, width, height });
  var place = (columns, height) => new Map(columns.flatMap((list2, i) => column(list2, SIDES[i], height)).map((node) => [node.name, node]));
  function distance(point, from, to) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const along = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(point.x - from.x - along * dx, point.y - from.y - along * dy);
  }
  var turn = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  var cross = ([a, b], [c, d]) => turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b);
  function trouble(nodes, links) {
    const lines = links.map(({ a, b }) => [nodes.get(a), nodes.get(b)]);
    let sum2 = 0;
    lines.forEach((line2, i) => {
      for (const node of nodes.values()) {
        if (line2.includes(node)) continue;
        if (distance(node, ...line2) < RADIUS + 6) sum2 += 10;
        if (distance({ x: node.x, y: node.textY + 3 }, ...line2) < TEXT.height / 2 + 4) sum2 += 3;
      }
      for (const other of lines.slice(i + 1)) if (!line2.some((end) => other.includes(end)) && cross(line2, other)) sum2 += 2;
    });
    return sum2;
  }
  var orders = (list2) => list2.length < 2 ? [list2] : list2.flatMap((first) => orders(list2.filter((other) => other !== first)).map((rest) => [first, ...rest]));
  var waysOf = (planets) => planets.length === 1 ? [0.5, 1, 0].map((alone) => ({ planets, alone })) : orders(planets).map((order) => ({ planets: order, alone: 0 }));
  function bestPlaces({ planets, links }, height) {
    const [home, neutral, away] = SIDES.map((side) => waysOf(planets.filter((planet) => planet.side === side)));
    let best = null;
    for (const h of home)
      for (const n2 of neutral)
        for (const a of away) {
          const nodes = place([h, n2, a], height);
          const score = trouble(nodes, links);
          if (!best || score < best.score) best = { nodes, score };
          if (!score) return nodes;
        }
    return best.nodes;
  }
  function layout({ planets, links }, height) {
    const nodes = bestPlaces({ planets, links }, height);
    const taken = [...nodes.values()].flatMap(({ x, y, textY }) => [
      around(x, y, { width: 2 * RADIUS, height: 2 * RADIUS }),
      around(x, textY + 3, TEXT)
    ]);
    const lines = links.map((link) => {
      const [from, to] = [nodes.get(link.a), nodes.get(link.b)];
      const places = [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73].map((t) => {
        const [x, y] = [from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t];
        const box2 = around(x, y, LABEL);
        return { x, y, box: box2, covered: taken.reduce((sum2, other) => sum2 + overlap(box2, other), 0) };
      });
      const least = Math.min(...places.map(({ covered }) => covered));
      const best = places.find(({ covered }) => covered === least);
      taken.push(best.box);
      return { link, from, to, label: { x: best.x, y: best.y } };
    });
    return { nodes, lines };
  }

  // src/astro/panel/graph.js
  var GLYPH = { Sun: "☉", Moon: "☽", Mercury: "☿", Venus: "♀", Mars: "♂", Jupiter: "♃", Saturn: "♄" };
  var SIGN = { Conjunction: "☌", Sextile: "⚹", Trine: "△", Square: "□", Opposition: "☍" };
  var PAGES = [
    { kind: "helping", name: "Helping", signs: "☌ conjunction · ⚹ sextile · △ trine", mark: "△" },
    { kind: "hard", name: "Hard", signs: "□ square · ☍ opposition", mark: "T-square" }
  ];
  var STRENGTHS = [
    ["very strong", "up to 1°"],
    ["strong", "up to 2°"],
    ["medium", "up to 3°"],
    ["weak", "3° to 5°"]
  ];
  var GRAPH_CSS = `
    .fa-graph { width: 1364px; max-width: 100%; color: ${COLOR.text}; font-size: 13px; }
    .fa-graph h3 { margin: 0 28px 10px 0; ${titleLook()} }
    .fa-graph h3 small { margin-left: 8px; ${NOTE} }
    .fa-graph .fa-graph-pages { display: flex; gap: 8px; margin-bottom: 10px; }
    .fa-graph .fa-graph-charts { display: flex; flex-wrap: wrap; gap: 14px; }
    .fa-graph .fa-graph-chart { flex: 1 1 320px; max-width: ${WIDTH + 2}px; box-sizing: border-box; border: 1px solid ${COLOR.line}; border-radius: 4px; overflow: hidden; }
    .fa-graph .fa-graph-title { min-height: 18px; padding: 6px 10px; border-bottom: 1px solid ${COLOR.rowLine}; font-weight: bold; }
    .fa-graph .fa-graph-mark { margin-left: 8px; padding: 0 8px; border-radius: 9px; background: ${COLOR.panelGreen}; color: #fff; font-size: 11px; line-height: 17px; white-space: nowrap; display: inline-block; }
    .fa-graph .fa-graph-teams { display: grid; grid-template-columns: 168fr 104fr 168fr; padding: 6px 0; font-size: 12px; text-align: center; color: ${COLOR.panelGreen}; font-weight: bold;
        background: linear-gradient(to right, ${COLOR.greenTint} 0 38.18%, #fff 38.18% 61.82%, ${COLOR.greenTint} 61.82%); }
    .fa-graph svg { display: block; width: 100%; height: auto; font-family: inherit; }
    .fa-graph .fa-zone { fill: ${COLOR.greenTint}; }
    .fa-graph .fa-line { stroke: ${COLOR.panelGreen}; stroke-linecap: round; }
    .fa-graph .fa-line-1 { stroke-width: 7px; } .fa-graph .fa-line-2 { stroke-width: 4.5px; } .fa-graph .fa-line-3 { stroke-width: 2.5px; }
    .fa-graph .fa-line-4 { stroke-width: 1.5px; stroke-dasharray: 5 5; }
    .fa-graph .fa-node { fill: #fff; stroke: ${COLOR.panelGreen}; stroke-width: 2px; }
    .fa-graph text { fill: ${COLOR.text}; text-anchor: middle; }
    .fa-graph .fa-glyph { font-size: 20px; }
    .fa-graph .fa-planet { font-size: 12px; font-weight: bold; }
    .fa-graph .fa-share { font-weight: normal; }
    .fa-graph .fa-role { font-size: 11px; fill: ${COLOR.quiet}; }
    .fa-graph .fa-planet, .fa-graph .fa-role { paint-order: stroke; stroke: #fff; stroke-width: 4px; stroke-linejoin: round; }
    .fa-graph .fa-orb { font-size: 11px; }
    .fa-graph .fa-orb-box { fill: #fff; stroke: ${COLOR.line}; }
    .fa-graph .fa-graph-legend { display: flex; flex-wrap: wrap; gap: 6px 22px; margin-top: 12px; font-size: 12px; }
    .fa-graph .fa-graph-legend span { display: inline-flex; align-items: center; gap: 6px; }
    .fa-graph .fa-graph-legend svg { width: 44px; }
    .fa-graph .fa-graph-legend small { ${NOTE} }
    .fa-graph[data-kind="hard"] .fa-line { stroke: ${COLOR.red}; }
    .fa-graph[data-kind="hard"] .fa-graph-mark { background: ${COLOR.red}; }
`;
  function svg(tree) {
    const [name, attributes, ...children] = tree;
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    node.append(...children.map((child) => Array.isArray(child) ? svg(child) : child));
    return node;
  }
  var degrees = (orb) => `${formatOrb(orb).replace(".", "°")}′`;
  var roleText = ({ occupies, rules }) => [occupies && `in ${occupies}`, rules.length && `rules ${rules.join(", ")}`].filter(Boolean).join(" · ");
  var strengthText = ({ strength }) => strength === null ? "" : ` ${Math.round(strength * 100)}%`;
  var lineOf = ({ link, from, to }) => [
    "line",
    { x1: from.x, y1: from.y, x2: to.x, y2: to.y, class: `fa-line fa-line-${link.strength}` },
    ["title", {}, `${link.a} ${link.type} ${link.b}, ${degrees(link.orb)}, ${link.applying ? "applying" : "separating"}`]
  ];
  var labelOf = ({ link, label: { x, y } }) => [
    "g",
    {},
    ["rect", { x: x - 27, y: y - 9, width: 54, height: 18, rx: 4, class: "fa-orb-box" }],
    ["text", { x, y: y + 4, class: "fa-orb" }, `${SIGN[link.type]} ${degrees(link.orb)}`]
  ];
  var planetOf = (planet, { x, y, textY }) => [
    "g",
    {},
    ["circle", { cx: x, cy: y, r: RADIUS, class: "fa-node" }],
    ["text", { x, y: y + 7, class: "fa-glyph" }, `${GLYPH[planet.name]}︎`],
    ["text", { x, y: textY, class: "fa-planet" }, planet.name, ["tspan", { class: "fa-share" }, strengthText(planet)]],
    ["text", { x, y: textY + 13, class: "fa-role" }, roleText(planet)]
  ];
  function drawing(graph, height) {
    const { nodes, lines } = layout(graph, height);
    return svg([
      "svg",
      { viewBox: `0 0 ${WIDTH} ${height}`, role: "img" },
      ["rect", { x: 0, y: 0, width: 168, height, class: "fa-zone" }],
      ["rect", { x: 272, y: 0, width: 168, height, class: "fa-zone" }],
      ...lines.map((line2) => lineOf(line2)),
      ...graph.planets.map((planet) => planetOf(planet, nodes.get(planet.name))),
      ...lines.map((line2) => labelOf(line2)),
      ...lines.length ? [] : [["text", { x: WIDTH / 2, y: height / 2, class: "fa-role" }, "No links"]]
    ]);
  }
  function openAspectGraph({ charts, names, system }) {
    addStyles("fa-graph-css", GRAPH_CSS);
    const team = { home: names.teamA, away: names.teamB };
    const body = el("div", { class: "fa-graph" });
    function show(page) {
      const graphs = charts.map(({ chart, rows }) => aspectLinks(chart, rows, page.kind));
      const height = heightFor(graphs);
      const chartOf = ({ label: label2, desc }, i) => el(
        "section",
        { class: "fa-graph-chart" },
        el(
          "div",
          { class: "fa-graph-title" },
          `${label2} (${desc})`,
          trianglesOf(graphs[i]).map((side) => el("span", { class: "fa-graph-mark" }, `${page.mark} ${team[side]}`))
        ),
        el(
          "div",
          { class: "fa-graph-teams" },
          el("span", {}, el("span", { class: homeClass(true) }, team.home)),
          el("span", {}, "Neutral"),
          el("span", {}, team.away)
        ),
        drawing(graphs[i], height)
      );
      body.dataset.kind = page.kind;
      body.replaceChildren(
        el(
          "h3",
          {},
          "Aspect graph — ",
          el("span", { class: homeClass(true) }, team.home),
          ` v ${team.away}`,
          el("small", {}, `${system} · ${page.signs}`)
        ),
        el(
          "div",
          { class: "fa-graph-pages" },
          PAGES.map(
            (p) => button(p.name, () => show(p), { class: p === page ? "fd-popup-main" : "", "aria-pressed": String(p === page) })
          )
        ),
        el("div", { class: "fa-graph-charts" }, charts.map(chartOf)),
        el(
          "div",
          { class: "fa-graph-legend" },
          STRENGTHS.map(
            ([word, orb], i) => el(
              "span",
              {},
              svg([
                "svg",
                { viewBox: "0 0 44 12" },
                ["line", { x1: 4, y1: 6, x2: 40, y2: 6, class: `fa-line fa-line-${i + 1}` }]
              ]),
              word,
              el("small", {}, orb)
            )
          )
        )
      );
    }
    show(PAGES[0]);
    popup(body, "Aspect graph");
  }

  // src/astro/panel/table.js
  function table(headers, rows) {
    const cell = (tag, c) => c && typeof c === "object" ? el(tag, { class: c.cls || "", title: c.title || "" }, c.text) : el(tag, {}, c);
    return el(
      "table",
      { class: "fa-table" },
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          headers.map((h) => cell("th", h))
        )
      ),
      el(
        "tbody",
        {},
        rows.map(
          (r) => el(
            "tr",
            {},
            r.map((c) => cell("td", c))
          )
        )
      )
    );
  }
  var number2 = (text3, title) => ({ text: text3, cls: "fa-num", title });
  var folded = (title, tip, ...content) => el("details", { class: "fa-details" }, el("summary", { title: tip }, title), ...content);

  // src/astro/balas/day-clock.js
  var RAD = Math.PI / 180;
  var OBLIQUITY = 23.44;
  var SUNRISE = -0.833;
  var DAY3 = 864e5;
  var HOURS = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
  var WEEKDAYS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
  var THIRDS = { day: ["Mercury", "Sun", "Saturn"], night: ["Moon", "Venus", "Mars"] };
  var AHARGANA_1970 = 714404148750;
  var rightAscension = (lon) => norm360(Math.atan2(Math.sin(lon * RAD) * Math.cos(OBLIQUITY * RAD), Math.cos(lon * RAD)) / RAD);
  var starts = (day2, length) => WEEKDAYS[Math.floor((AHARGANA_1970 + day2) / length) * (length % 7) % 7];
  function halfDay(sun, lat) {
    const height = Math.sin(OBLIQUITY * RAD) * Math.sin(sun * RAD);
    const cos = (Math.sin(SUNRISE * RAD) - Math.sin(lat * RAD) * height) / (Math.cos(lat * RAD) * Math.sqrt(1 - height * height));
    return Math.abs(cos) < 1 ? Math.acos(cos) / RAD : null;
  }
  function dayClock({ sun, mc, utc, lat, lon }) {
    const fromNoon = norm360(rightAscension(mc) - rightAscension(sun));
    const fromMidnight = Math.abs(180 - fromNoon);
    const half = halfDay(sun, lat);
    if (half === null) return { fromMidnight, lords: null };
    const since = norm360(fromNoon + half);
    const light = 2 * half;
    const third = since < light ? THIRDS.day[Math.floor(3 * since / light)] : THIRDS.night[Math.floor(3 * (since - light) / (360 - light))];
    const day2 = Math.floor(utc / DAY3 + (lon - since) / 360);
    const weekday = WEEKDAYS[((day2 + 4) % 7 + 7) % 7];
    return {
      fromMidnight,
      lords: {
        third,
        hour: HOURS[(HOURS.indexOf(weekday) + Math.floor(since / 15)) % 7],
        day: weekday,
        month: starts(day2, 30),
        year: starts(day2, 360)
      }
    };
  }

  // src/astro/balas/dignity.js
  var MOOLATRIKONA = { Sun: 4, Moon: 1, Mars: 0, Mercury: 5, Jupiter: 8, Venus: 6, Saturn: 10 };
  var FRIENDS = {
    Sun: ["Moon", "Mars", "Jupiter"],
    Moon: ["Sun", "Mercury"],
    Mars: ["Sun", "Moon", "Jupiter"],
    Mercury: ["Sun", "Venus"],
    Jupiter: ["Sun", "Moon", "Mars"],
    Venus: ["Mercury", "Saturn"],
    Saturn: ["Mercury", "Venus"]
  };
  var ENEMIES = {
    Sun: ["Venus", "Saturn"],
    Moon: [],
    Mars: ["Mercury"],
    Mercury: ["Moon"],
    Jupiter: ["Mercury", "Venus"],
    Venus: ["Sun", "Moon"],
    Saturn: ["Sun", "Moon", "Mars"]
  };
  var NEAR = [1, 2, 3, 9, 10, 11];
  var WORTH = { 2: 22.5, 1: 15, 0: 7.5, "-1": 3.75, "-2": 1.875 };
  var OWN = 30;
  var BEST = 45;
  var FIFTHS = [
    { to: 5, lord: "Mars" },
    { to: 10, lord: "Saturn" },
    { to: 18, lord: "Jupiter" },
    { to: 25, lord: "Mercury" },
    { to: 30, lord: "Venus" }
  ];
  var signNo = (lon) => Math.floor(norm360(lon) / 30);
  var isOdd = (sign) => sign % 2 === 0;
  var ninthOf = (lon) => Math.floor(norm360(lon) / (30 / 9)) % 12;
  function divisionLords(lon) {
    const sign = signNo(lon);
    const at = norm360(lon) % 30;
    const odd = isOdd(sign);
    const lordOf = (further) => RULER[(sign + further) % 12];
    return [
      lordOf(0),
      at < 15 === odd ? "Sun" : "Moon",
      lordOf(4 * Math.floor(at / 10)),
      lordOf((odd ? 0 : 6) + Math.floor(at / (30 / 7))),
      RULER[ninthOf(lon)],
      lordOf(Math.floor(at / 2.5)),
      FIFTHS.find(({ to }) => odd ? at < to : 30 - at <= to).lord
    ];
  }
  function friendship(planet, other, lons) {
    const natural = Number(FRIENDS[planet].includes(other)) - Number(ENEMIES[planet].includes(other));
    const further = (signNo(lons[other]) - signNo(lons[planet]) + 12) % 12;
    return natural + (NEAR.includes(further) ? 1 : -1);
  }
  function dignity(planet, lons) {
    const [sign, ...parts] = divisionLords(lons[planet]);
    const worth = (lord) => lord === planet ? OWN : WORTH[friendship(planet, lord, lons)];
    const inSign = signNo(lons[planet]) === MOOLATRIKONA[planet] ? BEST : worth(sign);
    return parts.reduce((sum2, lord) => sum2 + worth(lord), inSign);
  }

  // src/astro/balas/drishti.js
  var CURVE = [
    [0, 0],
    [30, 0],
    [60, 15],
    [90, 45],
    [120, 30],
    [150, 0],
    [180, 60],
    [300, 0],
    [360, 0]
  ];
  var SPECIAL = { Saturn: { at: [60, 270], more: 45 }, Jupiter: { at: [120, 240], more: 30 }, Mars: { at: [90, 210], more: 15 } };
  var isBenefic = (planet) => !["Sun", "Mars", "Saturn"].includes(planet);
  function aspectStrength(planet, ahead) {
    const distance2 = norm360(ahead);
    const next = CURVE.findIndex(([at2]) => distance2 < at2);
    const [[from, low], [to, high]] = [CURVE[next - 1], CURVE[next]];
    const plain = low + (high - low) * (distance2 - from) / (to - from);
    const { at, more } = SPECIAL[planet] || { at: [], more: 0 };
    return at.reduce((sum2, place2) => sum2 + more * Math.max(0, 1 - Math.abs(distance2 - place2) / 30), plain);
  }
  function aspectsOn(lon, lons, weight) {
    return Object.keys(lons).reduce((sum2, planet) => {
      const strength = aspectStrength(planet, lon - lons[planet]) * weight(planet);
      return sum2 + (isBenefic(planet) ? strength : -strength);
    }, 0);
  }

  // src/astro/balas/cheshta.js
  var J2000 = 2451545;
  var CENTURY = 36525;
  var MEAN = {
    Sun: [280.46646, 36000.76983],
    Mercury: [252.250906, 149474.0722491],
    Venus: [181.979801, 58519.2130302],
    Mars: [355.433, 19141.6964471],
    Jupiter: [34.351519, 3036.3027748],
    Saturn: [50.077444, 1223.5110686]
  };
  var INNER = ["Mercury", "Venus"];
  function cheshtaBala(planet, lon, jd) {
    if (planet === "Sun" || planet === "Moon") return 0;
    const meanOf = (name) => MEAN[name][0] + MEAN[name][1] * (jd - J2000) / CENTURY;
    const [mean, fast] = INNER.includes(planet) ? [meanOf("Sun"), meanOf(planet)] : [meanOf(planet), meanOf("Sun")];
    const ahead = norm360(lon - mean + 180) - 180;
    return Math.abs(norm360(fast - mean - ahead / 2 + 180) - 180) / 3;
  }

  // src/astro/balas/graha-bala.js
  var RAD2 = Math.PI / 180;
  var PLANETS = {
    Sun: { fall: 190, weakIn: 4, third: 0, nature: 7, least: 390, north: true },
    Moon: { fall: 213, weakIn: 10, third: 2, nature: 6, least: 360, north: false },
    Mercury: { fall: 345, weakIn: 7, third: 1, nature: 3, least: 420, north: null },
    Venus: { fall: 177, weakIn: 10, third: 2, nature: 5, least: 330, north: true },
    Mars: { fall: 118, weakIn: 4, third: 0, nature: 2, least: 300, north: true },
    Jupiter: { fall: 275, weakIn: 7, third: 0, nature: 4, least: 390, north: true },
    Saturn: { fall: 20, weakIn: 1, third: 1, nature: 1, least: 300, north: false }
  };
  var LORDS = { year: 15, month: 30, day: 45, hour: 60 };
  var TROPIC = 24;
  var AT_WAR = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  var apart = (a, b) => Math.abs(norm360(a - b + 180) - 180);
  var sum = (parts) => Object.values(parts).reduce((total, part) => total + part, 0);
  function sthana(planet, lons, frame) {
    const lon = lons[planet];
    const likesEven = planet === "Moon" || planet === "Venus";
    const halves = [signNo(lon), ninthOf(lon)].filter((sign) => isOdd(sign) !== likesEven).length;
    const { fall, third } = PLANETS[planet];
    return apart(lon, fall) / 3 + dignity(planet, lons) + 15 * halves + [60, 30, 15][(placeIn(frame, lon).house - 1) % 3] + (Math.floor(norm360(lon) % 30 / 10) === third ? 15 : 0);
  }
  function ayana(planet, tropical) {
    const north = Math.asin(Math.sin(TROPIC * RAD2) * Math.sin(tropical * RAD2)) / RAD2;
    const { north: likesNorth } = PLANETS[planet];
    const good = likesNorth === null ? Math.abs(north) : likesNorth ? north : -north;
    return (TROPIC + good) / (2 * TROPIC) * 60 * (planet === "Sun" ? 2 : 1);
  }
  function byLight(planet, fromMidnight) {
    if (planet === "Mercury") return 60;
    return ["Sun", "Jupiter", "Venus"].includes(planet) ? fromMidnight / 3 : 60 - fromMidnight / 3;
  }
  function byMonth(planet, fromSun) {
    if (planet === "Moon") return 2 * fromSun / 3;
    return isBenefic(planet) ? fromSun / 3 : 60 - fromSun / 3;
  }
  function byLords(planet, lords) {
    const third = planet === "Jupiter" || lords && lords.third === planet ? 60 : 0;
    return third + Object.keys(LORDS).reduce((total, what) => total + (lords && lords[what] === planet ? LORDS[what] : 0), 0);
  }
  var warOf = (planet, lons) => AT_WAR.includes(planet) ? AT_WAR.filter((other) => other !== planet && apart(lons[other], lons[planet]) < 1) : [];
  function grahaBalas(chart, clock) {
    const { asc, mc, jd, utc, place: place2, ayanamsa: ayanamsa2 = 0 } = chart;
    const frame = sripatiFrame(asc, mc);
    const lons = Object.fromEntries(chart.planets.filter(({ name }) => PLANETS[name]).map(({ name, lon }) => [name, lon]));
    const { fromMidnight, lords } = clock || dayClock({ sun: lons.Sun + ayanamsa2, mc: mc + ayanamsa2, utc, ...place2 });
    const fromSun = apart(lons.Moon, lons.Sun);
    const strengthOf2 = (planet) => {
      const { weakIn, nature, least } = PLANETS[planet];
      const lon = lons[planet];
      const tropical = lon + ayanamsa2;
      const parts = {
        sthana: sthana(planet, lons, frame),
        dig: apart(lon, frame[weakIn - 1].mid) / 3,
        kala: byLight(planet, fromMidnight) + byMonth(planet, fromSun) + byLords(planet, lords) + ayana(planet, tropical),
        cheshta: cheshtaBala(planet, tropical, jd),
        naisargika: 60 * nature / 7,
        drik: aspectsOn(lon, lons, () => 0.25)
      };
      const total = sum(parts);
      return { parts, total, least, war: warOf(planet, lons) };
    };
    return { frame, lons, lords, planets: Object.fromEntries(Object.keys(lons).map((planet) => [planet, strengthOf2(planet)])) };
  }

  // src/astro/balas/bhava-bala.js
  var WEAK_IN = { human: 7, fourFooted: 4, reptile: 1, watery: 10 };
  var HUMAN = [2, 5, 6, 10];
  var [CANCER, SCORPIO, SAGITTARIUS, CAPRICORN, PISCES] = [3, 7, 8, 9, 11];
  function kindOf2(lon) {
    const sign = signNo(lon);
    const firstHalf = norm360(lon) % 30 < 15;
    if (HUMAN.includes(sign) || sign === SAGITTARIUS && firstHalf) return "human";
    if (sign === CANCER || sign === PISCES || sign === CAPRICORN && !firstHalf) return "watery";
    return sign === SCORPIO ? "reptile" : "fourFooted";
  }
  function rulersStrength({ start, end }, planets) {
    const length = norm360(end - start);
    let strength = 0;
    for (let sign = signNo(start), from = 0; from < length; sign++) {
      const to = Math.min(length, norm360(30 * (signNo(start) + 1) - start) + 30 * (sign - signNo(start)));
      strength += planets[RULER[sign % 12]].total * (to - from) / length;
      from = to;
    }
    return strength;
  }
  function bhavaBalas({ frame, lons, planets }) {
    return frame.map((house) => {
      const weakest = frame[WEAK_IN[kindOf2(house.mid)] - 1].mid;
      const parts = {
        rulers: rulersStrength(house, planets),
        dig: Math.abs(norm360(house.mid - weakest + 180) - 180) / 3,
        // A quarter of every aspect, and those of Jupiter and Mercury whole besides.
        drik: aspectsOn(house.mid, lons, (planet) => planet === "Jupiter" || planet === "Mercury" ? 1.25 : 0.25)
      };
      return { house: house.house, parts, total: parts.rulers + parts.dig + parts.drik };
    });
  }

  // src/astro/balas/strength-index.js
  var WEIGHTS2 = { graha: 0.43, bhava: 0.57 };
  function indexed(strengths) {
    const all = Object.values(strengths);
    const strongest = Math.max(...all);
    const place2 = (value) => ({ index: 100 * value / strongest, rank: 1 + all.filter((other) => other > value).length });
    return Object.fromEntries(Object.entries(strengths).map(([key, value]) => [key, place2(value)]));
  }
  function strengthIndex({ frame, planets }, houses) {
    const shares = Object.fromEntries(Object.entries(planets).map(([name, { total, least }]) => [name, total / least]));
    const graha = indexed(shares);
    const bhava = indexed(Object.fromEntries(houses.map(({ house, total }) => [house, total])));
    const ofHouse = ({ house, mid }) => {
      const ruler = RULER[signNo(mid)];
      return [house, { ruler, ...bhava[house], strength: WEIGHTS2.graha * graha[ruler].index + WEIGHTS2.bhava * bhava[house].index }];
    };
    return {
      planets: Object.fromEntries(Object.entries(graha).map(([name, place2]) => [name, { share: shares[name], ...place2 }])),
      houses: Object.fromEntries(frame.map(ofHouse))
    };
  }

  // src/astro/panel/strengths.js
  var whole = (x) => String(Math.round(x));
  var percent = (x) => `${Math.round(x)}%`;
  var measured = (chart) => {
    const graha = grahaBalas(chart);
    const houses = bhavaBalas(graha);
    return { ...graha, houses, index: strengthIndex(graha, houses) };
  };
  function strengthsOf(chart, near2) {
    const firstLeads = ({ index }) => index.houses[1].strength > index.houses[7].strength;
    const strengths = measured(chart);
    return { ...strengths, unsure: near2.some((other) => firstLeads(measured(other)) !== firstLeads(strengths)) };
  }
  var NOT_KNOWN = "The sun doesn’t rise or set there that day: the lords of the hour, day, month and year are not counted";
  var WEIGHED = `${percent(100 * WEIGHTS2.graha)} Graha and ${percent(100 * WEIGHTS2.bhava)} Bhava`;
  var STRENGTH_HEADS = [
    {
      text: "Graha",
      title: "Graha Bala: how strong the ruler is. 100% = the strongest planet of this chart; behind it its place among the 7"
    },
    {
      text: "Bhava",
      title: "Bhava Bala: how strong the house is. 100% = the strongest house of this chart; behind it its place among the 12"
    },
    { text: "Strength", title: `Ruler and house together: ${WEIGHED}, so that both have the same say` }
  ];
  var UNSURE = "which of the 1st and 7th is stronger changes within 5 minutes of the kick-off";
  var placed = ({ index, rank }) => [percent(index), " ", el("small", { class: "fa-rank" }, ordinal(rank))];
  var needText = ({ total, least }, { share }) => `${whole(total)} of the ${least} it needs, ${percent(100 * share)}: ${share < 1 ? "too weak" : "strong enough"}`;
  function strengthCells({ house, ruler }, { planets, houses, lords, index, unsure }) {
    const own = index.houses[house];
    const doubtful = unsure && (house === 1 || house === 7);
    const missing = lords ? "" : ` · ${NOT_KNOWN}`;
    return [
      number2(placed(index.planets[ruler.name]), `${ruler.name}: ${needText(planets[ruler.name], index.planets[ruler.name])}${missing}`),
      number2(placed(own), `House ${house}: ${whole(houses[house - 1].total)}${missing}`),
      number2(
        `${doubtful ? "≈ " : ""}${percent(own.strength)}${lords ? "" : "*"}`,
        `House ${house}: ${WEIGHED}${doubtful ? ` · ≈ ${UNSURE}` : ""}${missing}`
      )
    ];
  }
  var PLANET_PARTS = [
    ["sthana", "Position", "Sthana Bala: exaltation, whose signs it stands in, odd or even sign, house, third of the sign"],
    [
      "dig",
      "Direction",
      "Dig Bala: Jupiter and Mercury are strong at the 1st house, the Sun and Mars at the 10th, Saturn at the 7th, Venus and the Moon at the 4th"
    ],
    ["kala", "Time", "Kala Bala: day or night, the moon, the season, and the lords of the hour, day, month and year"],
    ["cheshta", "Motion", "Cheshta Bala: most when it is near the earth and retrograde. The Sun’s and the Moon’s is in Time"],
    ["naisargika", "Nature", "Naisargika Bala: always the same"],
    ["drik", "Aspects", "Drik Bala: the aspects of the others on it, good minus bad"]
  ];
  var HOUSE_PARTS = [
    ["rulers", "Rulers", "The Graha Bala of the rulers of its signs, each for its part of the house"],
    ["dig", "Direction", "Bhava Dig Bala: by the kind of sign on its midpoint"],
    ["drik", "Aspects", "Bhava Drishti Bala: the aspects on its midpoint, good minus bad"]
  ];
  var heads = (parts) => parts.map(([, text3, title]) => ({ text: text3, title }));
  var cells3 = (parts, values) => parts.map(([part]) => number2(whole(values[part])));
  var nameCell = (name, war) => war.length ? { text: `${name} ⚔ ${war.join(", ")}`, title: "Within a degree: at war. Not counted, as the books disagree" } : name;
  function partsOf({ planets, houses, lords, index }) {
    const strongestFirst = Object.entries(planets).sort(([a], [b]) => index.planets[a].rank - index.planets[b].rank);
    const lordsText = lords ? `Lords: hour ${lords.hour} · day ${lords.day} · month ${lords.month} · year ${lords.year} · third of the day or night ${lords.third}` : `* ${NOT_KNOWN}.`;
    const placeOf = ({ index: share, rank }) => [number2(percent(share)), number2(whole(rank))];
    return [
      el(
        "div",
        {},
        table(
          ["Planet", ...heads(PLANET_PARTS), "Graha Bala", "Needs", "Has of it", "Index", "Rank"],
          strongestFirst.map(([name, { parts, total, least, war }]) => [
            nameCell(name, war),
            ...cells3(PLANET_PARTS, parts),
            number2(whole(total)),
            number2(whole(least)),
            number2(percent(100 * index.planets[name].share)),
            ...placeOf(index.planets[name])
          ])
        ),
        el("div", { class: "fa-box-sub" }, lordsText)
      ),
      table(
        ["House", ...heads(HOUSE_PARTS), "Bhava Bala", "Index", "Rank"],
        houses.map(({ house, parts, total }) => [
          number2(whole(house)),
          ...cells3(HOUSE_PARTS, parts),
          number2(whole(total)),
          ...placeOf(index.houses[house])
        ])
      )
    ];
  }
  var strengthsPart = (charts) => folded(
    "Strengths",
    "What Graha Bala and Bhava Bala are made of",
    el(
      "p",
      { class: "fa-muted" },
      "After the Sripati Paddhati, in shashtiamsas (60 = 1 rupa). Index: 100% = the strongest planet or house of the chart, by what a planet has of what it needs. The strongest of a weak chart also has 100%. On past matches the team with the stronger house did not win reliably more often than its odds said."
    ),
    ...charts.map(
      ({ label: label2, desc, strengths }) => el(
        "div",
        {},
        el("div", { class: "fa-box-sub" }, `${label2} (${desc})`),
        el("div", { class: "fa-strengths" }, ...partsOf(strengths))
      )
    )
  );

  // src/astro/view-store.js
  var detailShown = () => read("astroView").detail;
  var saveDetail = (detail) => write("astroView", { detail });

  // src/astro/sidereal.js
  var J20002 = 2451545;
  var CENTURY2 = 36525;
  function ayanamsa(jd) {
    const t = (jd - J20002) / CENTURY2;
    return 23.85675 + 1.3969713 * t + 309e-6 * t * t;
  }
  function sidereal(chart) {
    const shift = ayanamsa(chart.jd);
    const back = (lon) => norm360(lon - shift);
    const asc = back(chart.asc);
    const rising = Math.floor(asc / 30) * 30;
    const cusps = [0, ...Array.from({ length: 12 }, (_, i) => norm360(rising + i * 30))];
    const planets = chart.planets.map((planet) => {
      const lon = back(planet.lon);
      return { ...planet, lon, sign: signOf(lon), house: houseFromCusps(lon, cusps) };
    });
    return { ...chart, asc, mc: back(chart.mc), cusps, planets, ayanamsa: shift };
  }

  // src/astro/panel/views.js
  var ZODIACS = {
    tropical: { name: "Tropical", tip: "The signs start at the spring equinox", chartIn: (chart) => chart },
    sidereal: { name: "Sidereal", tip: "The signs are measured from the stars (Lahiri), as in the Sripati Paddhati", chartIn: sidereal }
  };
  var degrees2 = (x) => `${Math.floor(x)}°${String(Math.floor(x % 1 * 60)).padStart(2, "0")}′`;
  var zodiacText = (zodiac, jd) => zodiac === "sidereal" ? `sidereal zodiac (Lahiri, ${degrees2(ayanamsa(jd))})` : "tropical zodiac";
  var DETAILS = {
    simple: { name: "Simple", tip: "House, designate, planets and ruler" },
    advanced: { name: "Advanced", tip: "Also Graha, Bhava and Strength: how strong the ruler and the house are" }
  };
  var viewSwitch = (label2, options, chosen2, pick) => el(
    "div",
    { class: "fa-switch", role: "group", "aria-label": label2 },
    Object.entries(options).map(
      ([key, { name, tip }]) => button(name, () => key !== chosen2 && pick(key), { title: tip, "aria-pressed": String(key === chosen2) })
    )
  );
  var zodiacSwitch = (view, redraw2) => viewSwitch("Zodiac", ZODIACS, view.zodiac, (zodiac) => {
    view.zodiac = zodiac;
    redraw2();
  });
  var detailSwitch = (redraw2) => viewSwitch("Columns", DETAILS, detailShown(), (detail) => {
    saveDetail(detail);
    redraw2();
  });
  var titleOf = (part) => part.querySelector("summary").textContent;
  function drawAgain(page, draw) {
    const open = [...page.querySelectorAll("details[open]")].map(titleOf);
    const used = document.activeElement?.closest(".fa-switch")?.getAttribute("aria-label");
    draw();
    page.querySelectorAll("details").forEach((part) => part.open = open.includes(titleOf(part)));
    if (used) page.querySelector(`.fa-switch[aria-label="${used}"] [aria-pressed="true"]`)?.focus({ preventScroll: true });
  }

  // src/astro/panel/board.js
  var num2 = (x, d = 4) => typeof x === "number" && Number.isFinite(x) ? x.toFixed(d) : "—";
  var namesOf = ({ homeNames, awayNames, home, away }) => ({ home: homeNames || [home], away: awayNames || [away] });
  var teamNames = (game) => {
    const { home, away } = namesOf(game);
    return { teamA: fullName(home, home[0]), teamB: fullName(away, away[0]) };
  };
  var shortTeams = (game) => {
    const { home, away } = namesOf(game);
    const [teamA, teamB] = shortNames(home, away);
    return { teamA, teamB };
  };
  var homeFirst = ({ teamA, teamB }) => [el("span", { class: homeClass(true) }, teamA), ` v ${teamB}`];
  var SAME_TIP = "Whole sign (WS) and Sripati (SP) give the same chart: the same planets, and the same ruler in the same house, in the six houses 1, 7, 2, 8, 10, 4";
  var marks = (same) => same.map(({ text: text3 }) => el("span", { class: "fa-same", title: SAME_TIP }, text3));
  function copyButton(chart, xgNow, zodiac) {
    if (zodiac !== "tropical") return null;
    const LABEL3 = "Copy for the scanner";
    const copy = async () => {
      const said = await navigator.clipboard.writeText(forScanner({ ...chart, xg: xgNow() })).then(
        () => "✓ Copied",
        () => "Not allowed to copy"
      );
      copyIt.textContent = said;
      setTimeout(() => copyIt.textContent = LABEL3, 2e3);
    };
    const copyIt = button(LABEL3, copy, { class: "fa-btn fa-copy", title: "Paste it into the omen scanner, at “Find games like a chart”" });
    return copyIt;
  }
  var box = (title, same, content, ...foot) => el(
    "section",
    { class: "fa-box" },
    el("h4", { class: "fa-box-title" }, title, ...marks(same)),
    content,
    el("div", { class: "fa-box-foot" }, ...foot)
  );
  var rulerCell = (r) => ({
    text: r.ruler.text,
    cls: "fa-nowrap",
    title: r.ruler.retro ? "ᴿ retrograde" : r.ruler.station ? "ˢ stationary" : ""
  });
  var n = (text3) => number2(text3);
  var whoText = (house, { teamA, teamB }) => ({ 1: teamA, 2: teamA, 7: teamB, 8: teamB })[house] || "";
  var significators = (names, rows, planets, strengths) => table(
    ["House", "Designate", "Planets", "Ruler", ...strengths ? STRENGTH_HEADS : []],
    rows.map((r) => [
      n(String(r.house)),
      { text: r.designate, cls: "fa-nowrap fa-who", title: whoText(r.house, names) },
      planets(r).join("; ") || "—",
      rulerCell(r),
      ...strengths ? strengthCells(r, strengths) : []
    ])
  );
  function aspectsPart(charts) {
    const merged2 = mergeAspects(charts);
    const content = merged2.rows.length ? table(
      ["Significator", "Aspect", ...merged2.labels.map((l) => `Orb ${l}`)],
      merged2.rows.map((r) => [r.sig, r.text, ...merged2.labels.map((l) => n(r.orbs[l] || "—"))])
    ) : el("p", { class: "fa-muted" }, "No aspects within 5° involving a significator.");
    const tip = `Longitudinal: conjunction, sextile, square, trine, opposition · orb ≤ ${MAX_ORB}° · (A) applying, (S) separating`;
    return folded("Significator Aspects", tip, content);
  }
  var MOMENTS = [
    { label: "T", desc: "Inception", after: 0 },
    { label: "T60", desc: "Inception + 60 minutes", after: 60 * MINUTE },
    { label: "T90", desc: "Inception + 90 minutes", after: 90 * MINUTE }
  ];
  var momentsText = (utc, according) => {
    const [first, ...later] = MOMENTS;
    const rest = later.map(({ label: label2, after }) => ` · ${label2} = ${utcClock(utc + after)}`).join("");
    return `${first.label} = ${utcStamp(utc)} (${kickOffText(according)})${rest}`;
  };
  var inZodiac = ({ zodiac }) => zodiac === "tropical" ? "" : `, ${zodiac}`;
  var actions = (...buttons) => el("div", { class: "fa-actions" }, ...buttons);
  var topRow = (...buttons) => el("div", { class: "fa-top" }, ...buttons);
  var backButton = (back) => button("← Back", back, { class: "fa-btn" });
  var graphButton = (what) => button("Aspect graph", () => openAspectGraph(what), { class: "fa-btn fa-graph-btn", title: "Which planets help or hinder each team" });
  function positionsBox(charts) {
    const angle = (name, lon, chart) => [
      name,
      n(`${num2(lon)}°`),
      `${signOf(lon).glyph} ${signOf(lon).text}`,
      "—",
      "—",
      n(String(houseFromCusps(lon, chart.cusps)))
    ];
    return folded(
      "Positions",
      "",
      ...charts.map(
        ({ label: label2, chart }) => el(
          "div",
          {},
          el("div", { class: "fa-box-sub" }, `${label2}: Julian day ${num2(chart.jd, 6)}`),
          table(
            ["Point", "Longitude", "Sign", "Latitude", "Speed (°/day)", "House"],
            [
              ...chart.planets.map((p) => [
                p.name,
                n(`${num2(p.lon)}°`),
                `${p.sign.glyph} ${p.sign.text}${p.retro ? " ℞" : ""}`,
                n(`${num2(p.lat)}°`),
                n(num2(p.speed)),
                n(String(p.house))
              ]),
              angle("ASC", chart.asc, chart),
              angle("MC", chart.mc, chart),
              angle("DSC", chart.asc + 180, chart),
              angle("IC", chart.mc + 180, chart)
            ]
          )
        )
      )
    );
  }
  var kickOffText = (according) => according ? `kick-off according to ${according}` : "kick-off";
  function chartsInBoth(utc, results, near2, short) {
    const chartsIn = ({ chartIn }) => MOMENTS.map(({ label: label2, desc, after }, i) => {
      const chart = chartIn(results[i]);
      return {
        label: label2,
        desc,
        utc: utc + after,
        chart,
        rows: significatorTable(chart, short),
        sripati: sripatiTable(chart, short),
        strengths: strengthsOf(chart, near2[i].map(chartIn))
      };
    });
    return Object.fromEntries(Object.entries(ZODIACS).map(([zodiac, way]) => [zodiac, chartsIn(way)]));
  }
  var NEAR2 = [-5 * MINUTE, 5 * MINUTE];
  async function calculateCharts({ utc, lat, lon }, short) {
    const chartAt = (after) => wholeSignChart({ utc: utc + after, lat, lon });
    const results = await Promise.all(MOMENTS.map(({ after }) => chartAt(after)));
    const near2 = await Promise.all(MOMENTS.map(({ after }) => Promise.all(NEAR2.map((more) => chartAt(after + more)))));
    return chartsInBoth(utc, results, near2, short);
  }
  function showWholeSignBoard(page, { game, utc, according, note = "", lat, lon, back, sripati, straightOn = false, swap, view }) {
    const names = teamNames(game);
    const about = el("span", { class: "fa-eph" });
    const drawn = el("div", {}, el("div", { class: "fa-status" }, "Loading the Swiss Ephemeris…"), actions(backButton(back)));
    page.replaceChildren(
      el("h3", { class: "fd-title" }, "Astro — ", ...homeFirst(names), game.women ? womenBadge() : null, swap),
      el(
        "p",
        { class: "fa-muted" },
        `${momentsText(utc, according)} · ${lat.toFixed(4)}, ${lon.toFixed(4)} · whole-sign houses · @swisseph/browser ${SWE_VERSION}`,
        about
      ),
      note,
      drawn
    );
    function draw(both) {
      const charts = both[view.zodiac];
      const same = sameCharts(charts);
      const redraw2 = () => drawAgain(drawn, () => draw(both));
      about.textContent = ` · ${zodiacText(view.zodiac, charts[0].chart.jd)} · ${charts[0].chart.ephemeris}`;
      drawn.replaceChildren(
        topRow(zodiacSwitch(view, redraw2), graphButton({ charts, names, system: `Whole sign${inZodiac(view)}` })),
        el(
          "div",
          { class: "fa-board" },
          ...charts.map(
            (c) => box(
              `Table of Significators — ${c.label} (${c.desc})`,
              same.filter(({ ws }) => ws === c.label),
              significators(names, c.rows, (r) => r.planets),
              `${utcClock(c.utc)} · Ascendant ${signOf(c.chart.asc).glyph} ${signOf(c.chart.asc).text}`,
              copyButton({ label: c.label, system: "whole sign", rows: c.rows }, game.xgNow, view.zodiac)
            )
          )
        ),
        aspectsPart(charts),
        positionsBox(charts),
        actions(
          backButton(back),
          button("Sripati →", () => sripati(both, redraw2), { class: "fa-btn fa-solid fa-next" })
        )
      );
      return redraw2;
    }
    calculateCharts({ utc, lat, lon }, shortTeams(game)).then(
      (both) => {
        const redraw2 = draw(both);
        if (straightOn) sripati(both, redraw2);
      },
      (e) => {
        const status = page.querySelector(".fa-status");
        status.className = "fa-status fa-err";
        status.textContent = `⚠ Couldn't load or run the Swiss Ephemeris: ${e && e.message ? e.message : e}. It is loaded from cdn.jsdelivr.net; the page or a blocker may be stopping it.`;
      }
    );
  }
  function showSripatiBoard(page, { game, both, according, note = "", back, swap, view }) {
    const names = teamNames(game);
    const charts = both[view.zodiac];
    const same = sameCharts(charts);
    const sr = charts.map((c) => ({ ...c, ...c.sripati }));
    const advanced = detailShown() === "advanced";
    const redraw2 = () => drawAgain(page, () => showSripatiBoard(page, { game, both, according, note, back, swap, view }));
    page.replaceChildren(
      el("h3", { class: "fd-title" }, "Astro — Sripati — ", ...homeFirst(names), game.women ? womenBadge() : null, swap),
      el(
        "p",
        { class: "fa-muted" },
        `${momentsText(charts[0].utc, according)} · Sripati houses, rebuilt from the Ascendant and MC · a planet under 5% strength is at the sandhi (house junction) and gives no effect · ${zodiacText(view.zodiac, charts[0].chart.jd)}`
      ),
      note,
      topRow(zodiacSwitch(view, redraw2), detailSwitch(redraw2), graphButton({ charts: sr, names, system: `Sripati${inZodiac(view)}` })),
      el(
        "div",
        { class: advanced ? "fa-board fa-advanced" : "fa-board" },
        ...sr.map(
          (c) => box(
            `Sripati Table of Significators — ${c.label} (${c.desc})`,
            same.filter(({ sp }) => sp === c.label),
            significators(names, c.rows, (r) => r.planets.map((p) => p.text), advanced && c.strengths),
            `${utcClock(c.utc)} · Ascendant ${signDegree(c.chart.asc)} · MC ${signDegree(c.chart.mc)}`,
            copyButton({ label: c.label, system: "Sripati", rows: c.rows }, game.xgNow, view.zodiac)
          )
        )
      ),
      advanced ? strengthsPart(sr) : "",
      aspectsPart(sr),
      folded(
        "Positions",
        "",
        ...sr.map(
          (c) => el(
            "div",
            {},
            el("div", { class: "fa-box-sub" }, `${c.label} (${c.desc})`),
            table(
              ["House", "Arambha sandhi (opening junction)", "Bhava madhya (house midpoint)", "Virama sandhi (closing junction)"],
              c.frame.map((h) => [n(String(h.house)), signDegree(h.start), signDegree(h.mid), signDegree(h.end)])
            )
          )
        )
      ),
      actions(backButton(back))
    );
  }

  // src/adapters/sources/nominatim.js
  var URL_ = "https://nominatim.openstreetmap.org/search";
  var HEADERS = { "User-Agent": "FBref-Tools-userscript/1 (personal use; Violentmonkey)" };
  var OSM_CREDIT = "© OpenStreetMap contributors";
  async function searchPlace(q) {
    const res = await getJSON(`${URL_}?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, { headers: HEADERS, gapMs: 1100 });
    return parsePlaces(res);
  }
  function parsePlaces(res) {
    return (Array.isArray(res) ? res : []).map((r) => ({
      lat: +r.lat,
      lon: +r.lon,
      name: r.display_name || r.name || "",
      stadium: (r.category || r.class) === "leisure" && /stadium|sports_centre|pitch/.test(r.type || "")
    })).filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon)).sort((a, b) => Number(b.stadium) - Number(a.stadium));
  }

  // src/adapters/sources/wikidata.js
  var SPARQL = "https://query.wikidata.org/sparql";
  var API3 = "https://www.wikidata.org/w/api.php";
  var HEADERS2 = { "Api-User-Agent": "FBref-Tools-userscript/1 (personal use)" };
  var GAP5 = 300;
  var VENUE_TYPES = /* @__PURE__ */ new Set(["Q483110", "Q1154710", "Q1076486", "Q641226", "Q17350442", "Q13033698", "Q19827218"]);
  var VENUE_WORDS = /stadium|stadion|stade|estadio|est[aá]dio|stadio|arena|ground|park|field|sportpark|venue/i;
  var qid = (uri) => String(uri || "").split("/").pop();
  function parsePoint(wkt) {
    const m = String(wkt || "").match(/Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i);
    return m ? { lat: +m[2], lon: +m[1] } : null;
  }
  var day = (v) => v ? String(v).slice(0, 10).replace(/^\+/, "") : null;
  function teamQuery(squadId) {
    return `SELECT ?team ?teamLabel ?ground ?groundLabel ?coord ?start ?end
  (GROUP_CONCAT(DISTINCT ?name; separator="|") AS ?names) WHERE {
  ?team wdt:P8642 "${squadId.replace(/[^A-Za-z0-9]/g, "")}" .
  OPTIONAL {
    ?team p:P115 ?st . ?st ps:P115 ?ground .
    OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
    OPTIONAL { ?ground wdt:P625 ?coord }
    OPTIONAL { ?ground rdfs:label|skos:altLabel ?name }
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,nl,de,fr,es,it,pt,mul". }
} GROUP BY ?team ?teamLabel ?ground ?groundLabel ?coord ?start ?end`;
  }
  function parseTeam(json) {
    const rows = json && json.results && json.results.bindings || [];
    if (!rows.length) return null;
    const v = (r, k) => r[k] ? r[k].value : null;
    const grounds = /* @__PURE__ */ new Map();
    for (const r of rows) {
      const g = v(r, "ground");
      const pt = parsePoint(v(r, "coord"));
      if (!g || !pt) continue;
      const key = `${qid(g)}|${day(v(r, "start"))}|${day(v(r, "end"))}`;
      const names = (v(r, "names") || "").split("|").filter(Boolean);
      const label2 = v(r, "groundLabel") || names[0] || qid(g);
      grounds.set(key, {
        qid: qid(g),
        label: label2,
        names: [.../* @__PURE__ */ new Set([label2, ...names])],
        ...pt,
        start: day(v(r, "start")),
        end: day(v(r, "end"))
      });
    }
    return { qid: qid(v(rows[0], "team")), name: v(rows[0], "teamLabel"), grounds: [...grounds.values()] };
  }
  async function teamByFbrefId(squadId) {
    const json = await getJSON(`${SPARQL}?format=json&query=${encodeURIComponent(teamQuery(squadId))}`, { headers: HEADERS2, gapMs: GAP5 });
    return parseTeam(json);
  }
  async function searchVenue(name) {
    const s = await getJSON(
      `${API3}?action=wbsearchentities&format=json&origin=*&type=item&limit=7&language=en&uselang=en&search=${encodeURIComponent(name)}`,
      { headers: HEADERS2, gapMs: GAP5 }
    );
    const ids = (s && s.search || []).map((x) => x.id).filter(Boolean);
    if (!ids.length) return [];
    const e = await getJSON(
      `${API3}?action=wbgetentities&format=json&origin=*&props=claims|labels|aliases|descriptions&ids=${ids.join("|")}`,
      { headers: HEADERS2, gapMs: GAP5 }
    );
    return parseVenues(e, ids);
  }
  function parseVenues(json, order) {
    const ents = json && json.entities || {};
    const out = [];
    for (const id of order) {
      const en = ents[id];
      if (!en || !en.claims) continue;
      const c = en.claims.P625 && en.claims.P625[0] && en.claims.P625[0].mainsnak.datavalue;
      if (!c) continue;
      const types = (en.claims.P31 || []).map((x) => x.mainsnak.datavalue && x.mainsnak.datavalue.value.id).filter(Boolean);
      const labels = Object.values(en.labels || {}).map((l) => l.value);
      const aliases = Object.values(en.aliases || {}).flat().map((a) => a.value);
      const desc = Object.values(en.descriptions || {}).map((d) => d.value).join(" ");
      if (!types.some((t) => VENUE_TYPES.has(t)) && !VENUE_WORDS.test(desc)) continue;
      const label2 = en.labels && en.labels.en && en.labels.en.value || labels[0] || id;
      out.push({ qid: id, label: label2, names: [.../* @__PURE__ */ new Set([label2, ...labels, ...aliases])], lat: c.value.latitude, lon: c.value.longitude });
    }
    return out;
  }

  // src/astro/place-store.js
  var vkey = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  var geoSettings = () => read("placeSettings");
  var saveGeoSettings = (patch) => write("placeSettings", { ...geoSettings(), ...patch });
  var manualPlaces = () => read("venueFixes");
  var fixFor = (venue) => manualPlaces()[vkey(venue)];
  function setManualPlace(venue, place2) {
    const all = manualPlaces();
    if (place2) all[vkey(venue)] = { ...place2, at: Date.now() };
    else delete all[vkey(venue)];
    write("venueFixes", all);
    const cache = read("venues");
    Object.keys(cache).filter((k) => k.startsWith(vkey(venue) + "|")).forEach((k) => delete cache[k]);
    write("venues", cache);
  }
  function keep(item, key, found2) {
    const all = read(item);
    all[key] = { ...found2, at: Date.now() };
    write(item, all);
  }
  var keptTeam2 = (squadId) => read("venueTeams")[squadId];
  var keepTeam2 = (squadId, team) => keep("venueTeams", squadId, { team });
  var placeKey = (venue, squadId) => `${vkey(venue)}|${squadId || ""}`;
  var keptPlace = (key) => read("venues")[key];
  var keepPlace = (key, place2) => keep("venues", key, place2);

  // src/astro/geo.js
  var TEAM_TTL = 90 * DAY2;
  var MISS_TTL = 7 * DAY2;
  var NAME_OK = 0.8;
  var GENERIC = /\b(stadium|stadion|stade|estadio|estádio|estadi|stadio|arena|the|de|of|het)\b/gi;
  function venueSimilarity(a, b) {
    const strip = (s) => {
      const t = String(s || "").replace(GENERIC, " ").replace(/\s+/g, " ").trim();
      return t || String(s || "");
    };
    return Math.max(similarity(strip(a), strip(b)), similarity(a, b) === 1 ? 1 : 0);
  }
  var bestName = (names, venue) => Math.max(0, ...names.map((n2) => venueSimilarity(n2, venue)));
  function parseCoordinates(text3) {
    const s = String(text3 || "").replace(/\s+/g, " ").trim();
    const m = s.match(/(-?\d{1,2}(?:\.\d+)?)(?: ?, ?| )(-?\d{1,3}(?:\.\d+)?)/) || s.match(/[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/) || s.match(/@(-?[\d.]+),(-?[\d.]+)/);
    if (!m) return null;
    const lat = +m[1], lon = +m[2];
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }
  function readCoordinates(latText, lonText) {
    const [lat, lon] = [latText, lonText].map((text3) => text3.trim() ? Number(text3.replace(",", ".")) : Number.NaN);
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }
  var teamPromises = /* @__PURE__ */ new Map();
  function teamFor(squadId) {
    if (!squadId) return Promise.resolve(null);
    const hit = keptTeam2(squadId);
    if (hit && Date.now() - hit.at < (hit.team ? TEAM_TTL : MISS_TTL)) return Promise.resolve(hit.team);
    if (!teamPromises.has(squadId)) {
      teamPromises.set(
        squadId,
        teamByFbrefId(squadId).then((team) => {
          keepTeam2(squadId, team);
          return team;
        }).finally(() => teamPromises.delete(squadId))
      );
    }
    return teamPromises.get(squadId);
  }
  function groundOn2(grounds, date) {
    if (!grounds || !grounds.length) return null;
    const covering = grounds.filter((g) => (!g.start || g.start <= date) && (!g.end || g.end >= date));
    if (covering.length) return { ground: covering[0], dated: !!(covering[0].start || covering[0].end) || grounds.length === 1 };
    const sorted = grounds.slice().sort((a, b) => String(b.start || "").localeCompare(String(a.start || "")));
    return { ground: grounds.length === 1 ? grounds[0] : sorted[0], dated: false };
  }
  var rowPromises = /* @__PURE__ */ new Map();
  function groundAnswer(team, venue, date) {
    const on = team && groundOn2(team.grounds, date);
    if (!on) return null;
    return {
      level: "medium",
      lat: on.ground.lat,
      lon: on.ground.lon,
      label: on.ground.label,
      qid: on.ground.qid,
      source: "ground",
      note: `FBref calls it "${venue}". Wikidata: ${team.name}'s home ground ${on.ground.label}` + (on.dated ? "" : " (no dates in Wikidata, may be a former ground)") + "."
    };
  }
  var cachedTeam = (squadId) => (keptTeam2(squadId) || { team: null }).team;
  async function resolvePlace(row4) {
    const k = placeKey(row4.venue, row4.homeSquad);
    const fix = fixFor(row4.venue);
    if (fix) return { level: "high", lat: fix.lat, lon: fix.lon, label: fix.label || row4.venue, source: "manual", note: "Your fix" };
    if (!row4.venue) return { level: "none", note: "FBref gives no venue for this match." };
    const forDate = (base) => base.source === "ground" ? groundAnswer(cachedTeam(row4.homeSquad), row4.venue, row4.date) || { level: "none", note: "Home ground not known." } : base;
    const hit = keptPlace(k);
    const fresh2 = hit && (hit.level !== "none" || Date.now() - hit.at < MISS_TTL) && (hit.source !== "ground" || cachedTeam(row4.homeSquad));
    if (fresh2) return forDate(hit);
    if (!rowPromises.has(k)) {
      rowPromises.set(
        k,
        lookUp(row4).then((res) => {
          if (!res.failed) keepPlace(k, res.source === "ground" ? { source: "ground", level: "medium" } : res);
          return res;
        }).finally(() => rowPromises.delete(k))
      );
    }
    return forDate(await rowPromises.get(k));
  }
  function named(places, venue) {
    const [best] = places.map((p) => ({ p, s: bestName(p.names, venue) })).sort((a, b) => b.s - a.s);
    return best && best.s >= NAME_OK ? best.p : null;
  }
  var sure = ({ lat, lon, label: label2, qid: qid2 }, of = "") => ({
    level: "high",
    lat,
    lon,
    label: label2,
    qid: qid2,
    source: "wikidata",
    note: `Wikidata: ${label2}${of}`
  });
  async function onOpenStreetMap(venue) {
    const [p] = await searchPlace(venue);
    if (!p) return null;
    return {
      level: p.stadium ? "medium" : "low",
      lat: p.lat,
      lon: p.lon,
      label: p.name.split(",")[0],
      source: "osm",
      note: `OpenStreetMap search for "${venue}": ${p.name}${p.stadium ? "" : " (not marked as a stadium)"}. ${OSM_CREDIT}`
    };
  }
  async function lookUp({ venue, homeSquad, date }) {
    const errors = [];
    const tryTo = async (what, ask3) => {
      try {
        return await ask3();
      } catch (e) {
        errors.push(`${what}: ${e.message}`);
        return null;
      }
    };
    const team = await tryTo("Wikidata team", () => teamFor(homeSquad));
    const home = team && named(team.grounds, venue);
    if (home) return sure(home, `, home ground of ${team.name}`);
    const found2 = await tryTo("Wikidata search", async () => named(await searchVenue(venue), venue));
    if (found2) return sure(found2);
    const ground = groundAnswer(team, venue, date);
    if (ground) return ground;
    const osm = geoSettings().osm && await tryTo("OpenStreetMap", () => onOpenStreetMap(venue));
    if (osm) return osm;
    if (errors.length) return { level: "none", failed: true, note: `Look-up failed (${errors.join("; ")}). Will retry next time.` };
    return { level: "none", note: `"${venue}" was not found. Click to enter it yourself.` };
  }

  // src/astro/panel/place-form.js
  var LEVEL = { high: "sure", medium: "likely", low: "uncertain", none: "not found" };
  var mapLink = (lat, lon) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  function placeParts({ lat, lon, level, note }) {
    if (lat === void 0) return [el("span", { class: "fa-warn" }, "⚠ " + note), " Enter the coordinates below."];
    return [
      el("strong", {}, `${lat.toFixed(4)}, ${lon.toFixed(4)}`),
      " ",
      el("span", { class: `fa-level fa-${level}` }, LEVEL[level]),
      " ",
      el("a", { href: mapLink(lat, lon), target: "_blank", rel: "noopener", title: "Check on the map" }, "map ↗"),
      el("div", { class: "fa-note" }, note)
    ];
  }
  function createPlaceForm(game, onContinue) {
    const venue = game.venue || `${game.home} home`;
    const found2 = el("dd", { class: "fa-place" }, "Looking up…");
    const lat = el("input", { type: "text", inputMode: "decimal", placeholder: "e.g. 53.5096", "aria-label": "Latitude" });
    const lon = el("input", { type: "text", inputMode: "decimal", placeholder: "e.g. -1.1139", "aria-label": "Longitude" });
    const message = el("span", { class: "fa-msg" });
    const coordinates = () => readCoordinates(lat.value, lon.value);
    const fill2 = (c) => {
      lat.value = c.lat;
      lon.value = c.lon;
    };
    const paste = (e) => {
      const c = parseCoordinates(e.clipboardData.getData("text"));
      if (!c) return;
      e.preventDefault();
      fill2(c);
    };
    [lat, lon].forEach((field) => field.addEventListener("paste", paste));
    function say(text3, kind = "") {
      message.className = kind ? `fa-msg fa-${kind}` : "fa-msg";
      message.textContent = text3;
    }
    function show(place2) {
      if (place2.lat !== void 0) fill2(place2);
      found2.replaceChildren(...placeParts(place2));
    }
    function lookUp2() {
      found2.textContent = "Looking up…";
      return resolvePlace({ venue, homeSquad: game.homeSquad, date: game.date }).then(
        show,
        (err) => show({ level: "none", note: `Look-up failed: ${err.message}` })
      );
    }
    function save() {
      const c = coordinates();
      if (!c) return say("Enter a latitude (−90 to 90) and a longitude (−180 to 180).", "err");
      setManualPlace(venue, { ...c, label: game.venue || "" });
      say("Saved for this venue.", "ok");
      void lookUp2();
    }
    function reset() {
      setManualPlace(venue, null);
      say("Your fix removed.");
      void lookUp2();
    }
    const fields = el(
      "div",
      { class: "fa-fix" },
      el("div", { class: "fa-fix-title" }, "Location wrong? Enter it here (kept for this venue):"),
      el(
        "div",
        { class: "fa-fix-row" },
        el("label", {}, "Latitude", lat),
        el("label", {}, "Longitude", lon),
        button("Save", save, { class: "fa-btn fa-solid" }),
        button("Use looked-up", reset, { class: "fa-btn", title: "Forget your fix and look the venue up again" }),
        button("Continue →", onContinue, {
          class: "fa-btn fa-solid fa-next",
          title: "Calculate the positions for this kick-off and place"
        })
      ),
      message
    );
    return { found: found2, fields, coordinates, say, lookUp: lookUp2 };
  }

  // src/astro/panel/panel.js
  var strong = (...content) => el("strong", {}, ...content);
  var yourTime = (ms) => new Date(ms).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
  function offsetOf({ utc, localTime }) {
    const offset = utc ? utcOffsetMinutes(utc, localTime) : null;
    if (offset === null) return "unknown (no kick-off time)";
    const title = `FBref: venue time ${localTime} = ${utcClock(utc)}`;
    return el("span", { title }, strong(formatOffset(offset)), " at the venue that day");
  }
  var aboutGame = (game) => [
    ["Game", strong(el("span", { class: homeClass(true) }, game.home), ` v ${game.away}`)],
    ["Competition", [game.comp, game.round !== game.comp && game.round].filter(Boolean).join(" · ") || "—"],
    ["Date", `${longDate(game.date)} (${game.date})`],
    ["Venue", game.venue || "—"],
    ["Local kick-off", game.localTime ? el("span", {}, strong(game.localTime), " venue time") : `not on FBref${game.past ? "" : " yet"}`],
    ["UTC offset", offsetOf(game)],
    ["Kick-off (UTC)", game.utc ? strong(utcStamp(game.utc)) : "—"],
    ["Your time", game.utc ? yourTime(game.utc) : "—"]
  ];
  function kickOffWarning(times, used, fromFbref, onChoose) {
    const option = (time) => el(
      "label",
      { title: `${yourTime(time.utc)} · ${utcStamp(time.utc)}` },
      el("input", { type: "radio", name: "fa-kick-off", checked: time === used, on: { change: () => onChoose(time) } }),
      strong(localClock(time.utc)),
      ` ${time.sources.join(", ")}`
    );
    const why = fromFbref ? "⚠ Kick-off differs (your time)." : "⚠ FBref has no kick-off time yet (your time).";
    return el(
      "div",
      { class: "fa-kick-off", role: "radiogroup" },
      el("span", { class: "fa-warn" }, why),
      " Calculate with:",
      times.map((time) => option(time))
    );
  }
  var changedNote = (was, now) => el(
    "p",
    { class: "fa-warn" },
    was.chosen ? `⚠ No site says your kick-off, ${localClock(was.utc)}, any more: ${localClock(now.utc)} is used (your time).` : `⚠ The kick-off was ${localClock(was.utc)} when you last made this chart, now it is ${localClock(now.utc)} (your time).`
  );
  function gamePages(game, { times, swap, view }) {
    const [first, wholeSign, sripati] = [false, true, true].map((hidden) => el("div", { class: "fa-page", hidden }));
    const pages = [first, wholeSign, sripati];
    const show = (page) => pages.forEach((p) => p.hidden = p !== page);
    const doubtful = times.length > 1 || !game.utc && times.length > 0;
    const last = lastKickOff(game);
    const { time: found2, was } = kickOffNow(times, last);
    let kickOff = found2;
    let chosen2 = !!(last && last.chosen && !was);
    const choose2 = (time) => {
      [kickOff, chosen2] = [time, true];
      keepKickOff(game, time.utc, true);
      first.querySelector(":scope > .fa-warn")?.remove();
    };
    const note = () => was && kickOff === found2 && !chosen2 ? changedNote(was, found2) : "";
    const swapLink = (page) => swap ? button(swap.label, () => swap.go(page), { class: "fa-swap" }) : null;
    function calculate(straightOn = false) {
      const noTime = game.past ? "FBref has no kick-off time for this game" : "No kick-off time on FBref yet";
      if (!kickOff) return form.say(`${noTime}, so there is nothing to calculate.`, "err");
      const place2 = form.coordinates();
      if (!place2) return form.say("Enter a latitude and longitude first.", "err");
      const according = doubtful ? kickOff.sources.join(", ") : "";
      keepKickOff(game, kickOff.utc, chosen2);
      show(wholeSign);
      showWholeSignBoard(wholeSign, {
        game,
        utc: kickOff.utc,
        according,
        note: note(),
        ...place2,
        back: () => show(first),
        sripati: (both, redraw2) => {
          const backToWholeSign = () => {
            show(wholeSign);
            redraw2();
          };
          show(sripati);
          showSripatiBoard(sripati, { game, both, according, note: note(), back: backToWholeSign, swap: swapLink(2), view });
        },
        straightOn,
        view,
        swap: swapLink(1)
      });
    }
    const form = createPlaceForm(game, () => calculate());
    first.append(
      el("h3", { class: "fd-title" }, `Astro — ${game.past ? "previous" : "next"} game`, game.women ? womenBadge() : null, swapLink(0)),
      el(
        "dl",
        { class: "fa-grid" },
        aboutGame(game).flatMap(([name, value]) => [el("dt", {}, name), el("dd", {}, value)]),
        el("dt", {}, "Location"),
        form.found
      ),
      note(),
      doubtful ? kickOffWarning(times, kickOff, !!game.utc, choose2) : "",
      form.fields
    );
    async function start(page) {
      await form.lookUp();
      if (page && first.isConnected && !first.hidden) calculate(page === 2);
    }
    return { pages, start };
  }
  var fbrefOnly = (game) => kickOffTimes([{ source: "FBref", utc: game.utc }]);
  function openAstroPanel(kickOffsOf2 = fbrefOnly, xgOf2 = () => null) {
    if (document.getElementById("fd-astro")) return;
    const table2 = historyTable();
    if (!table2) {
      alert("⚠ No match history table found on this page.");
      return;
    }
    injectAstroStyles(readTheme(table2));
    const panel = el("div", { id: "fd-astro" });
    const close = button("✕", () => panel.remove(), { class: "fa-close", title: "Close" });
    const anchor = document.getElementById("fd-dashboard") || panelSpot(table2);
    anchor.parentNode.insertBefore(panel, anchor);
    const view = { zodiac: "tropical" };
    const { next, previous } = gamesAround(table2, todayISO());
    function open(game, page = 0) {
      const other = game === next ? previous : next;
      const swap = other && { label: `${other === next ? "next" : "previous"} game`, go: (from) => open(other, from) };
      const times = game === next ? kickOffsOf2(game) : fbrefOnly(game);
      const { pages, start } = gamePages({ ...game, xgNow: () => xgOf2(game) }, { times, swap, view });
      panel.replaceChildren(close, ...pages);
      void start(page);
    }
    if (next || previous) return open(next || previous);
    panel.append(close, el("h3", { class: "fd-title" }, "Astro"), el("p", { class: "fa-muted" }, "No game with a date on this page."));
  }

  // src/astro/panel/places-settings.js
  function placesSection(rerender) {
    const g = geoSettings();
    const fixes = Object.keys(manualPlaces());
    return [
      el("h4", {}, "Places (Astro tab)"),
      el(
        "label",
        {},
        el("input", {
          type: "checkbox",
          checked: g.osm,
          on: {
            change: (e) => {
              saveGeoSettings({ osm: e.target.checked });
              rerender();
            }
          }
        }),
        "Use OpenStreetMap when Wikidata doesn't know a venue"
      ),
      el("p", { class: "fd-hint" }, "Venues are looked up once and remembered. OpenStreetMap data © OpenStreetMap contributors."),
      el(
        "div",
        { class: "fd-row" },
        el(
          "span",
          { class: "fd-hint" },
          fixes.length ? `Your fixed venues: ${fixes.length}` : "No fixed venues (enter coordinates in the Astro tab to fix one)."
        ),
        fixes.length ? button(
          "Clear",
          () => {
            if (confirm(`Remove your ${fixes.length} fixed venue(s)?`)) {
              fixes.forEach((v) => setManualPlace(v, null));
              rerender();
            }
          },
          { class: "fd-small-btn", title: fixes.join("\n") }
        ) : null
      )
    ];
  }

  // src/pages/backup.js
  var BACKED_UP = [
    "watchlist",
    "selectedOdds",
    "powerDates",
    "oddsSettings",
    "keptOdds",
    "xgSettings",
    "pageFont",
    "worldfootballSettings",
    "worldfootballLists",
    "teamNames",
    "placeSettings",
    "astroView",
    "venueFixes",
    "matchNotes"
  ];
  function exportData(version, { withKeys = true } = {}) {
    const data = Object.fromEntries(BACKED_UP.map((name) => [name, read(name)]));
    if (!withKeys) {
      delete data.oddsSettings.apiKey;
      delete data.oddsSettings.oddspapiKey;
    }
    return { app: "fbref-tools", schema: SCHEMA, version, exportedAt: (/* @__PURE__ */ new Date()).toISOString(), data };
  }
  var itemsIn = (data) => BACKED_UP.flatMap((name) => {
    const value = data[name];
    const good = fitting(name, value);
    const sameKind = !!value && typeof value === "object" && Array.isArray(value) === Array.isArray(good);
    return sameKind ? [[name, good]] : [];
  });
  function checkBackup(backup) {
    if (!backup || backup.app !== "fbref-tools" || !backup.data || typeof backup.data !== "object")
      throw new Error("This is not an FBref Tools backup file.");
    if (backup.schema > SCHEMA) throw new Error("This backup is from a newer version. Update the script first.");
    if (backup.schema !== SCHEMA) throw new Error("This backup was made before version 3.0.0 and can no longer be restored.");
    const items = Object.fromEntries(itemsIn(backup.data));
    const count4 = (name) => Object.keys(items[name] || {}).length;
    return {
      matches: count4("watchlist"),
      selectedOdds: count4("selectedOdds"),
      powerDates: count4("powerDates"),
      leagues: count4("keptOdds"),
      hasKeys: !!items.oddsSettings && !!(items.oddsSettings.apiKey || items.oddsSettings.oddspapiKey),
      exportedAt: typeof backup.exportedAt === "string" ? backup.exportedAt : ""
    };
  }
  function importData(backup) {
    checkBackup(backup);
    for (const [name, value] of itemsIn(backup.data)) {
      if (name === "keptOdds") addKeptOdds(value);
      else if (name === "oddsSettings") {
        const { apiKey, oddspapiKey } = read(name);
        write(name, { ...value, apiKey: value.apiKey || apiKey, oddspapiKey: value.oddspapiKey || oddspapiKey });
      } else write(name, value);
    }
  }

  // src/pages/backup-section.js
  var PURGE = "Purge everything FBref Tools has saved?\n\nDeleted: watchlist, selected odds, power dates, fetched odds (buying them again costs credits), worldfootball lists, team names and venues you corrected, and all settings.\nKept: your API keys.\n\nThis cannot be undone: Export a backup first if you may want something back. The page then reloads.";
  function backupSection({ version, onImported }) {
    const status = el(
      "p",
      { class: "fd-hint" },
      "Saves your watchlist, power dates, selected and fetched odds, and settings (including your API keys) to a file. To share your setup, use “Export without keys”."
    );
    function download(withKeys) {
      const json = JSON.stringify(exportData(version, { withKeys }), null, 2);
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const name = `fbref-tools-backup-${todayISO()}${withKeys ? "" : "-without-keys"}.json`;
      const a = el("a", { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e3);
      status.className = "fd-ok";
      status.textContent = withKeys ? "Backup downloaded. It contains your API keys: keep it private." : "Backup downloaded, without your API keys.";
    }
    function purgeAll() {
      if (!confirm(PURGE)) return;
      try {
        purge();
        location.reload();
      } catch (err) {
        status.className = "fd-err";
        status.textContent = `⚠ The purge stopped: ${err.message}. Your API keys are kept; try again.`;
      }
    }
    const file = el("input", {
      type: "file",
      accept: "application/json,.json",
      class: "fd-file",
      on: {
        change: async (e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = "";
          if (!f) return;
          try {
            const backup = JSON.parse(await f.text());
            const s = checkBackup(backup);
            const when = s.exportedAt ? ` from ${s.exportedAt.slice(0, 10)}` : "";
            const question = `Restore this backup${when}?

${s.matches} saved match(es), ${s.powerDates} power date(s), ${s.selectedOdds} selected odd(s), odds of ${s.leagues} league(s), settings${s.hasKeys ? " and API keys" : ""}.

This replaces what is saved now. Fetched odds are added to yours; the newer prices stay.`;
            if (!confirm(question)) return;
            importData(backup);
            onImported();
          } catch (err) {
            status.className = "fd-err";
            status.textContent = `⚠ ${err instanceof SyntaxError ? "That file is not valid JSON." : err.message}`;
          }
        }
      }
    });
    return [
      el("h4", {}, "Backup"),
      el(
        "div",
        { class: "fd-row" },
        button("Export", () => download(true), { class: "fd-small-btn" }),
        button("Export without keys", () => download(false), { class: "fd-small-btn" }),
        button("Import", () => file.click(), { class: "fd-small-btn" }),
        button("Purge", purgeAll, { class: "fd-small-btn", title: "Delete everything saved except your API keys" }),
        file
      ),
      status
    ];
  }

  // src/pages/page-font.js
  var FONTS = {
    default: { label: "Default" },
    inter: { label: "Inter", name: "Inter", ask: "css2?family=Inter:wght@400..700&display=swap" },
    droid: { label: "Droid Sans", name: "Droid Sans", ask: "css?family=Droid+Sans:400,700&display=swap" }
  };
  var chosen = () => read("pageFont").font;
  function styleOf({ name, ask: ask3 }) {
    if (!name) return "";
    return `@import url("https://fonts.googleapis.com/${ask3}");
    :root { --fd-font: "${name}"; }
    ${FONT_PLACES} { font-family: "${name}", sans-serif !important; }`;
  }
  var apply = () => addStyles("fd-page-font", styleOf(FONTS[chosen()]));
  function usePageFont() {
    apply();
    onChange("pageFont", apply);
  }
  function fontSection() {
    const change = (e) => {
      write("pageFont", { font: e.target.value });
      apply();
    };
    const options = Object.entries(FONTS).map(([key, { label: label2 }]) => el("option", { value: key, selected: key === chosen() }, label2));
    return [
      el("h4", {}, "Page"),
      el(
        "div",
        { class: "fd-row" },
        el("span", { class: "fd-label" }, "Font:"),
        el("select", { class: "fd-font", title: "The font of FBref’s pages and of the script’s boxes", on: { change } }, options)
      ),
      el("p", { class: "fd-hint" }, "Default leaves FBref’s font. The others are loaded from Google Fonts.")
    ];
  }

  // src/pages/settings-view.js
  function settingsView({ version, rerender, applyOdds, applyXg = () => {
  }, applyNames, back, onImported }) {
    return el(
      "div",
      { class: "fd-settings" },
      oddsSection({ rerender, applyOdds }),
      xgSection({ applyXg }),
      hiddenNamesSection({ apply: applyNames }),
      fontSection(),
      placesSection(rerender),
      backupSection({ version, onImported }),
      el("div", { class: "fd-row fd-apart" }, button("← Back to watchlist", back, { class: "fd-small-btn" }))
    );
  }

  // src/pages/daily-stars.js
  var LATE = 250;
  function markWomen(heading2) {
    if (heading2 && !heading2.querySelector(".fbt-women")) heading2.append(womenBadge());
  }
  function createStars({ pageDate, onToggle, onNote }) {
    const infoOfStar = /* @__PURE__ */ new WeakMap();
    const stars = () => (
      /** @type {HTMLButtonElement[]} */
      [...document.querySelectorAll(".fd-save-btn")]
    );
    const infoOf2 = (tr) => infoOfStar.get(tr.querySelector(".fd-save-btn")) || null;
    function addStar(row4, info) {
      const star = starButton(() => onToggle(info));
      infoOfStar.set(star, info);
      starCell(row4).appendChild(star);
    }
    function addMissing() {
      const fresh2 = [];
      scheduleTables().forEach((table2) => {
        const compId = compIdOf(table2);
        const league2 = Odds.leagueForComp(compId);
        const women = isWomenTable(table2, compId);
        if (women) markWomen(headingOf(table2));
        table2.querySelectorAll("tbody tr").forEach((row4) => {
          if (row4.querySelector(".fd-save-btn")) return;
          const read2 = readRow(row4, { pageDate, comp: compNameOf(table2), compId, women });
          if (!read2) return;
          const info = { ...matchOf(read2), leagueKey: league2 ? league2.key : null };
          addStar(row4, info);
          fresh2.push(info);
        });
      });
      return fresh2;
    }
    function show(savedIds) {
      stars().forEach((star) => {
        const info = infoOfStar.get(star);
        if (!info) return;
        const saved = savedIds.has(info.id);
        fillStar(star, saved);
        const row4 = star.closest("tr");
        if (row4) row4.classList.toggle("fd-saved-row", saved);
      });
    }
    function showNotes() {
      const noted = notedIds();
      stars().forEach((star) => {
        const info = infoOfStar.get(star);
        const next = star.nextElementSibling;
        let mark = next && next.classList.contains("fd-note-btn") ? next : null;
        if (!info || !noted.has(info.id)) return mark && mark.remove();
        if (!mark) {
          mark = noteButton(() => onNote(info));
          star.after(mark);
        }
        showNoteButton(mark, info.id);
      });
    }
    const infos = () => stars().map((star) => infoOfStar.get(star)).filter(Boolean);
    return { addMissing, show, showNotes, infoOf: infoOf2, infos };
  }
  function onLateTables(fn) {
    const isTablePart = (node) => node instanceof Element && (/^(TABLE|TBODY|TR)$/.test(node.tagName) || !!node.querySelector("table"));
    let scheduled = false;
    new MutationObserver((mutations) => {
      if (scheduled || !mutations.some((m) => [...m.addedNodes].some(isTablePart))) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        fn();
      }, LATE);
    }).observe(document.body, { childList: true, subtree: true });
  }

  // src/pages/daily-odds.js
  function createOddsBuying({ pageDate, onBusy, onChange: onChange2 }) {
    let busy = "";
    let errors = [];
    const past = () => isPastDate(pageDate);
    const pageKeys = () => oddsTargets(pageDate).map((t) => t.key);
    const fetchMissing = () => buy2(pageKeys());
    const refreshAll = () => buy2(pageKeys(), { force: true });
    const buyLeague = (key) => buy2([key]);
    const refreshLeague = (key) => buy2([key], { force: true });
    function showBusy(text3) {
      busy = text3;
      onBusy();
    }
    async function buy2(keys, { force = false } = {}) {
      if (busy || past() || !keys.length) return;
      errors = [];
      showBusy("Fetching odds…");
      try {
        const bought = await Odds.fetchOdds(pageDate, keys, {
          force,
          onProgress: (i, n2, name) => showBusy(`Fetching odds ${i}/${n2}: ${name}…`)
        });
        errors = bought.errors;
      } catch (err) {
        errors = [err.message];
      }
      busy = "";
      onChange2();
    }
    function fetchOnOpen() {
      const s = Odds.settings();
      if (s.enabled && s.autoFetch && (s.apiKey || s.oddspapiKey))
        fetchMissing().catch((err) => console.warn("[FBref Tools] Fetching odds:", err));
    }
    async function offerToEnable({ leagueKey }) {
      const offer = enableOffer(leagueKey, pageDate, past());
      if (!offer) return;
      const yes = await askEnableLeague({ ...offer, keptAgo: offer.keptAt === null ? null : ago(offer.keptAt) });
      if (!yes) return;
      acceptOffer(offer);
      if (offer.mustBuy) await buyLeague(leagueKey);
      else onChange2();
    }
    return { status: () => ({ busy, errors }), fetchMissing, refreshAll, buyLeague, refreshLeague, fetchOnOpen, offerToEnable };
  }

  // src/domain/day-numbers/numbers.js
  function reduceToRoot(n2) {
    while (n2 > 9) {
      n2 = String(n2).split("").reduce((a, b) => a + Number.parseInt(b, 10), 0);
    }
    return n2;
  }
  function digitSum(day2) {
    const digits = String(day2).replace(/\D/g, "");
    if (digits.length === 0) return null;
    return digits.split("").reduce((a, b) => a + Number.parseInt(b, 10), 0);
  }
  function daysWithRoot(targetRoot) {
    const matches3 = [];
    for (let i = 1; i <= 31; i++) {
      const raw = digitSum(String(i));
      if (reduceToRoot(raw) === targetRoot) matches3.push(i);
    }
    return matches3;
  }
  var powerLabel = (monthIndex, dd) => `${String(monthIndex + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;

  // src/domain/day-numbers/analysis.js
  var exactNumbers = (meetings2, dd) => meetings2.filter((m) => m.day === dd);
  function familyNumbers(meetings2, dd) {
    const root = rootOf(dd);
    return meetings2.filter((m) => rootOf(m.day) === root);
  }
  var powerMeetings = (meetings2, dd, month) => meetings2.filter((m) => m.day === dd && m.month === month);
  var rootOf = (day2) => reduceToRoot(digitSum(day2));
  function dayNumber(dd) {
    const root = rootOf(dd);
    return { dd, sum: digitSum(dd), root, family: daysWithRoot(root) };
  }
  function readDay2(text3) {
    if (!/^\d{1,2}$/.test(text3)) return { error: "not a number" };
    const dd = Number.parseInt(text3, 10);
    return dd < 1 || dd > 31 ? { error: "out of range" } : { dd };
  }
  function powerDate(meetings2, dd, month) {
    const hits = powerMeetings(meetings2, dd, month);
    return { label: powerLabel(month, dd), hits, record: hits.length ? { count: hits.length, dates: hits.map((m) => m.dateStr) } : null };
  }
  function teamRecord(meetings2, team) {
    const rec = { count: 0, wins: [], draws: [], losses: [] };
    for (const m of meetings2) {
      if (m.home !== team && m.away !== team) continue;
      rec.count++;
      const list2 = m.winner === team ? rec.wins : m.winner === "Draw" ? rec.draws : rec.losses;
      list2.push({ date: m.dateStr, opp: m.home === team ? m.away : m.home, score: m.score });
    }
    for (const list2 of [rec.wins, rec.draws, rec.losses]) list2.sort((a, b) => a.date.localeCompare(b.date));
    return rec;
  }
  var MARGIN = 10;
  function verdict(rec) {
    if (!rec.count) return null;
    const win = rec.wins.length / rec.count * 100;
    const loss = rec.losses.length / rec.count * 100;
    if (win > loss + MARGIN) return { kind: "edge", rate: win };
    if (loss > win + MARGIN) return { kind: "struggles", rate: loss };
    return { kind: "mixed", rate: null };
  }
  function analyze(meetings2, teams, dd, mode) {
    const found2 = mode === "exact" ? exactNumbers(meetings2, dd) : familyNumbers(meetings2, dd);
    const records = teams.map((t) => teamRecord(found2, t));
    return { mode, day: dayNumber(dd), meetings: [...found2].sort((a, b) => a.time - b.time), records, verdict: verdict(records[0]) };
  }
  function powerOf(matchDate, dates) {
    const label2 = matchDate.slice(5);
    return { label: label2, dates: dates.filter((d) => d.slice(5) === label2 && d !== matchDate).sort((a, b) => a.localeCompare(b)) };
  }
  function powerNumber(meetings2, dd, teams) {
    const onDay2 = exactNumbers(meetings2, dd);
    const records = teams.map((team) => ({ team, ...teamRecord(onDay2, team) }));
    return records.find(({ wins, losses }) => wins.length > 0 && losses.length === 0) || null;
  }

  // src/domain/past-meetings/history-merge.js
  var MIN_NAME = 0.6;
  var MIN_OVERLAP = 0.6;
  var dayNum = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY2);
  var near = (a, b) => Math.abs(dayNum(a) - dayNum(b)) <= 1;
  function parseScore(s) {
    const m = String(s || "").match(/(?<!\d)(\d+)\s*[–-]\s*(\d+)/);
    return m ? [+m[1], +m[2]] : null;
  }
  function compare(fb, wf, names) {
    let found2 = 0, disagree = 0;
    for (const f of fb) {
      const s = parseScore(f.score);
      const w = wf.matches.find(
        (m) => near(m.date, f.dateStr) && (names[m.home] === f.home && names[m.away] === f.away || names[m.home] === f.away && names[m.away] === f.home)
      );
      if (!w) continue;
      if (s && names[w.home] === f.home && w.hg === s[0] && w.ag === s[1]) found2++;
      else disagree++;
    }
    return { names, found: found2, disagree };
  }
  var olderMeetings = (fb, wf, names) => wf.matches.filter((m) => !fb.some((f) => near(f.dateStr, m.date))).map((m) => ({
    dateStr: m.date,
    home: names[m.home],
    away: names[m.away],
    score: `${m.hg}–${m.ag}`,
    venue: "",
    comp: m.comp || "",
    source: "wf"
  }));
  function mergeHistory(fb, wf, fbTeams, { variants = fbTeams.map((t) => [t]), accepted = null } = {}) {
    const out = { ok: false, byHand: false, reason: "", names: null, added: [], overlap: { checked: 0, found: 0, disagree: 0 } };
    if (!wf || !wf.teams || wf.teams.length !== 2 || !Array.isArray(wf.matches)) {
      out.reason = "The saved worldfootball list is incomplete.";
      return out;
    }
    const [x, y] = wf.teams;
    const [A, B] = fbTeams;
    const first = wf.matches.reduce((d, m) => !d || m.date < d ? m.date : d, null);
    const inRange = first ? fb.filter((m) => m.dateStr >= first) : [];
    const straight = compare(inRange, wf, { [x.id]: A, [y.id]: B });
    const swapped = compare(inRange, wf, { [x.id]: B, [y.id]: A });
    const nameScore2 = (a, b) => Math.min(bestSimilarity(variants[0], a.name), bestSimilarity(variants[1], b.name));
    const [straightNames, swappedNames] = [nameScore2(x, y), nameScore2(y, x)];
    const best = (straight.found - swapped.found || straightNames - swappedNames) >= 0 ? straight : swapped;
    out.names = best.names;
    out.overlap = { checked: inRange.length, found: best.found, disagree: best.disagree };
    if (inRange.length && best.found / inRange.length < MIN_OVERLAP)
      out.reason = `Only ${best.found} of FBref's ${inRange.length} meetings since ${first} are in the worldfootball list.`;
    if (!inRange.length && Math.max(straightNames, swappedNames) < MIN_NAME)
      out.reason = `Team names don't match: worldfootball has ${x.name} and ${y.name}, FBref has ${A} and ${B}.`;
    if (out.reason) {
      const yours = accepted ? [accepted[x.id], accepted[y.id]] : [];
      if (!(yours.includes(A) && yours.includes(B))) return out;
      out.names = accepted;
      out.byHand = true;
    }
    out.added = olderMeetings(fb, wf, out.names);
    out.ok = true;
    return out;
  }

  // src/domain/past-meetings/fbref-meetings.js
  var keptFbref = (pairKey2) => read("fbrefMeetings")[pairKey2] || null;
  var allKeptFbref = () => read("fbrefMeetings");
  function keepFbref(pairKey2, { teams, matches: matches3 }) {
    const kept = matches3.map(({ dateStr, home, away, score }) => ({ dateStr, home, away, score }));
    write("fbrefMeetings", { ...read("fbrefMeetings"), [pairKey2]: { at: Date.now(), teams, matches: kept } });
  }
  async function readFbref(pairKey2, path, teams) {
    const kept = () => keptFbref(pairKey2);
    try {
      await askFBref(kept, async () => {
        const page = await fetchFBref(path, MATCHUP_MARK);
        if (!page.title.includes(MATCHUP_MARK)) throw new FBrefError("failed", "Not a head-to-head page.");
        const table2 = historyTable(page);
        const history2 = table2 ? readHistory(table2) : { matches: [] };
        keepFbref(pairKey2, history2.matches.length ? (
          /** @type {any} */
          history2
        ) : { teams, matches: [] });
      });
      return "";
    } catch (err) {
      console.warn("[FBref Tools] FBref head-to-head:", err);
      const kind = err instanceof FBrefError ? err.kind : "failed";
      if (kind === "check") openTab(FBREF + path, { front: true });
      return { check: "fbref check", paused: "fbref refused", refused: "fbref refused" }[kind] || "fbref failed";
    }
  }

  // src/domain/past-meetings/worldfootball-store.js
  var KEEP_HISTORIES = 300;
  var DETOUR_TTL = 3 * HOUR;
  var wfPairKey = (a, b) => [a, b].sort(ascending).join("/");
  function saveDay(date, games) {
    if (!date || !games.length) return 0;
    const days = read("worldfootballDays");
    const byId = new Map((days[date] && days[date].games || []).map((g) => [g.id, g]));
    games.forEach((g) => byId.set(g.id, g));
    days[date] = { at: Date.now(), games: [...byId.values()] };
    write("worldfootballDays", days);
    return days[date].games.length;
  }
  var savedDays = () => read("worldfootballDays");
  var savedGames = (date) => ((savedDays()[date] || {}).games || []).length;
  var fixtureOf2 = (fx) => ({ utc: fx.utc, date: fx.date, women: fx.women, home: withAliases(fx.homeNames), away: withAliases(fx.awayNames) });
  var candidateOf = (g) => ({
    utc: g.tk ? g.t : null,
    near: g.t,
    home: [g.h, g.hs],
    away: [g.a, g.as],
    women: g.g ? g.g === "female" : void 0,
    game: g
  });
  function findGame(fx, games = null) {
    const list2 = games || Object.values(savedDays()).flatMap((d) => d.games || []);
    const hit = findSameMatch(fixtureOf2(fx), list2.map(candidateOf));
    return hit ? hit.candidate.game : null;
  }
  function namesInFBrefOrder(g, swapped) {
    const { home, away } = candidateOf(g);
    return swapped ? { home: away, away: home } : { home, away };
  }
  function candidateGames(fx, games) {
    const fixture = fixtureOf2(fx);
    const scored = games.map((g) => ({ g, sc: pairTeams(fixture, candidateOf(g)) }));
    let pick;
    if (fx.utc) pick = scored.filter((x) => x.g.t && Math.abs(x.g.t - fx.utc) <= 15 * MINUTE);
    if (!pick || !pick.length) pick = scored.filter((x) => x.sc.hi >= 0.5);
    return pick.sort((a, b) => b.sc.hi + b.sc.lo - a.sc.hi - a.sc.lo).slice(0, 8).map(({ g, sc }) => ({ ...g, names: namesInFBrefOrder(g, sc.swapped) }));
  }
  function saveWorldfootballDetour(p) {
    write("worldfootballDetour", { ...p, at: Date.now() });
  }
  function currentWorldfootballDetour() {
    const p = read("worldfootballDetour");
    return p && Date.now() - p.at < DETOUR_TTL ? p : null;
  }
  function endWorldfootballDetour() {
    write("worldfootballDetour", null);
  }
  var noteVisit = (visit) => write("worldfootballVisit", { at: Date.now(), url: location.pathname, count: 0, problem: "", ...visit });
  var lastVisit = () => read("worldfootballVisit");
  function saveHistory(rec, fbrefPair = null) {
    if (!rec.teams) return null;
    const key = wfPairKey(rec.teams[0].id, rec.teams[1].id);
    const all = read("worldfootballLists");
    const old = all[key] || {};
    const pairs = new Set(old.fbrefPairs || []);
    if (fbrefPair) pairs.add(fbrefPair);
    all[key] = { teams: rec.teams, matches: rec.matches, url: rec.url, at: Date.now(), fbrefPairs: [...pairs] };
    if (old.accepted) all[key].accepted = old.accepted;
    Object.entries(all).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(KEEP_HISTORIES).forEach(([k]) => delete all[k]);
    write("worldfootballLists", all);
    return key;
  }
  function linkHistory(wfKey, fbrefPair) {
    const all = read("worldfootballLists");
    const rec = all[wfKey];
    if (!rec || (rec.fbrefPairs || []).includes(fbrefPair)) return;
    rec.fbrefPairs = [...rec.fbrefPairs || [], fbrefPair];
    write("worldfootballLists", all);
  }
  function listOfGame(game) {
    const hit = Object.entries(read("worldfootballLists")).find(([, rec]) => rec.url.includes(`/ma${game.id}/`));
    return hit ? { key: hit[0], at: hit[1].at } : null;
  }
  var allHistories = () => read("worldfootballLists");
  function acceptHistory(wfKey, fbrefPair, names) {
    const all = read("worldfootballLists");
    const rec = all[wfKey];
    if (!rec) return;
    rec.accepted = { ...rec.accepted || {} };
    if (names) rec.accepted[fbrefPair] = names;
    else delete rec.accepted[fbrefPair];
    rec.fbrefPairs = [.../* @__PURE__ */ new Set([...rec.fbrefPairs || [], fbrefPair])];
    write("worldfootballLists", all);
  }
  function discardHistory(wfKey) {
    const all = read("worldfootballLists");
    if (!all[wfKey]) return;
    delete all[wfKey];
    write("worldfootballLists", all);
  }
  function historyFor(fbrefPair, [teamA, teamB], all = read("worldfootballLists")) {
    for (const [key, rec] of Object.entries(all)) {
      if ((rec.fbrefPairs || []).includes(fbrefPair)) return { key, rec, linked: true };
    }
    let top2 = null;
    const teams = { home: withAliases([teamA]), away: withAliases([teamB]) };
    for (const [key, rec] of Object.entries(all)) {
      if (!rec.teams) continue;
      const [x, y] = rec.teams;
      const score = pairTeams(teams, { home: [x.name], away: [y.name] }).lo;
      if (score >= BOTH_TEAMS && (!top2 || score > top2.score)) top2 = { key, rec, linked: false, score };
    }
    return top2;
  }
  var worldfootballSettings = () => read("worldfootballSettings");
  function saveWorldfootballSettings(patch) {
    write("worldfootballSettings", { ...worldfootballSettings(), ...patch });
  }

  // src/domain/past-meetings/meeting.js
  function goalsOf(score) {
    const [h, a] = String(score || "").replace(/[–—]/g, "-").split("-").map((x) => Number.parseInt(x, 10));
    return Number.isInteger(h) && Number.isInteger(a) ? [h, a] : null;
  }
  function meeting({ dateStr, home, away, score, venue = "", comp = "", source = "fbref" }) {
    const m = dateStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    const day2 = Number.parseInt(m ? m[3] : dateStr.split(/[-/]/).pop().replace(/\D/g, ""), 10);
    if (Number.isNaN(day2)) return null;
    const date = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(dateStr);
    const goals = goalsOf(score);
    return {
      dateStr,
      day: day2,
      month: date.getMonth(),
      time: date.getTime(),
      home,
      away,
      score,
      goals,
      winner: !goals || goals[0] === goals[1] ? "Draw" : goals[0] > goals[1] ? home : away,
      venue,
      comp,
      source
    };
  }

  // src/domain/past-meetings/match-history.js
  var tables = /* @__PURE__ */ new WeakMap();
  function fbrefPart(table2) {
    if (!tables.has(table2)) {
      const { matches: matches3, teams } = readHistory(table2);
      tables.set(table2, { teams, home: null, fbref: matches3.map(meeting).filter(Boolean) });
    }
    return tables.get(table2);
  }
  function putHomeFirst(table2, game) {
    const part = fbrefPart(table2);
    const [a, b] = part.teams.map((team) => bestSimilarity([game.home, ...game.homeNames || []], team));
    if (a === b) return;
    part.home = part.teams[a > b ? 0 : 1];
    part.teams = [part.home, part.teams[a > b ? 1 : 0]];
  }
  function savedPart(fbref, teams, pairKey2, lists = void 0) {
    const hit = pairKey2 ? historyFor(pairKey2, teams, lists) : null;
    if (!hit) return { older: [], saved: null };
    const merge = mergeHistory(fbref, hit.rec, teams, {
      variants: teams.map((t) => withAliases([t])),
      accepted: (hit.rec.accepted || {})[pairKey2] || null
    });
    const older = merge.ok ? merge.added.map(meeting).filter(Boolean) : [];
    return { older, saved: { ok: merge.ok, merge, list: hit.rec, key: hit.key, linked: hit.linked } };
  }
  function matchHistory(table2) {
    const pairKey2 = keyFromHref(location.pathname);
    const { teams, home, fbref } = fbrefPart(table2);
    const { older, saved } = savedPart(fbref, teams, pairKey2);
    const { include } = worldfootballSettings();
    return { pairKey: pairKey2, teams, home, fbref, older, include, meetings: include && older.length ? [...fbref, ...older] : fbref, saved };
  }
  function keepPageMeetings(table2) {
    const pairKey2 = keyFromHref(location.pathname);
    if (pairKey2) keepFbref(pairKey2, readHistory(table2));
  }
  var merged = /* @__PURE__ */ new Map();
  function savedMeetings() {
    const lists = allHistories();
    const kept = allKeptFbref();
    const linked = new Map(Object.values(lists).flatMap((list2) => (list2.fbrefPairs || []).map((pair) => [pair, list2])));
    return (pairKey2) => {
      const [list2, own] = [linked.get(pairKey2), kept[pairKey2]];
      if (!list2 || !own) return null;
      const from = `${list2.at} ${own.at} ${JSON.stringify((list2.accepted || {})[pairKey2] || "")}`;
      const known2 = merged.get(pairKey2);
      if (known2 && known2.from === from) return known2.history;
      const fbref = own.matches.map(meeting).filter(Boolean);
      const { older, saved } = savedPart(fbref, own.teams, pairKey2, lists);
      const history2 = { ok: !!saved && saved.ok, teams: own.teams, meetings: [...fbref, ...older] };
      merged.set(pairKey2, { from, history: history2 });
      return history2;
    };
  }
  function settleWorldfootballDetour({ pairKey: pairKey2, saved }) {
    if (!saved || !saved.ok) return;
    if (!saved.linked) linkHistory(saved.key, pairKey2);
    const detour = currentWorldfootballDetour();
    if (detour && detour.pairKey === pairKey2 && (saved.list.at || 0) >= detour.at) endWorldfootballDetour();
  }
  var CHANGED = "fbref-tools:wf-changed";
  var historyChanged = () => document.dispatchEvent(new Event(CHANGED));
  function onHistoryChange(fn) {
    document.addEventListener(CHANGED, fn);
    onChange("worldfootballSettings", () => fn());
    onChange("worldfootballLists", () => fn());
  }

  // src/domain/past-meetings/worldfootball.js
  var WORLDFOOTBALL = "https://www.worldfootball.net";
  var WORLDFOOTBALL_DAY_PAGES = /^\/matches-today(\/.*)?$/;
  var WORLDFOOTBALL_H2H_PAGES = /^\/match-report\/[^/]+\/[^/]+\/ma\d+\/[^/]+\/head-to-head\/?$/;
  var text2 = (root, sel) => {
    const n2 = root.querySelector(sel);
    return n2 ? clean(n2.textContent) : "";
  };
  var teamId = (a) => {
    const m = a && (a.getAttribute("href") || "").match(/\/teams\/(te\d+)\//);
    return m ? m[1] : null;
  };
  function isoFromDotted(s) {
    const m = String(s || "").match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
  }
  function reportPath(href) {
    const m = String(href || "").match(/(\/match-report\/[^/]+\/[^/]+\/ma\d+\/[^/]+\/)/);
    return m ? m[1] : null;
  }
  function pageProblem(doc = document) {
    if (doc.querySelector('[data-translate="block_headline"]')) return "blocked";
    return [...doc.scripts].some((script) => script.textContent.includes("_cf_chl_opt")) ? "check" : "";
  }
  function dayPageDate(doc = document, path = location.pathname) {
    const m = path.match(/\/dn(\d{4}-\d{2}-\d{2})\/?/);
    if (m) return m[1];
    const cur = doc.querySelector(".jSlider li.current");
    if (cur) {
      const d = text2(cur, ".day"), mo = text2(cur, ".month").replace(".", ""), y = text2(cur, ".year");
      if (d && mo && y) return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
    return null;
  }
  function readDayPage(doc = document, path = location.pathname) {
    const root = doc.querySelector("#hs-content") || doc;
    const games = [];
    let comp = "";
    root.querySelectorAll(".competition-head, div.match[data-match_id]").forEach((n2) => {
      if (n2.classList.contains("competition-head")) {
        comp = text2(n2, ":scope > a") || clean(n2.textContent);
        return;
      }
      const link = n2.querySelector(".match-result a[href]") || n2.querySelector(".match-more a[href]");
      const u = link && reportPath(link.getAttribute("href"));
      const h = text2(n2, ".team-name-home") || text2(n2, ".team-shortname-home");
      const a = text2(n2, ".team-name-away") || text2(n2, ".team-shortname-away");
      const t = Date.parse(n2.getAttribute("data-datetime") || "");
      if (!u || !h || !a) return;
      games.push({
        id: n2.getAttribute("data-match_id"),
        t: Number.isNaN(t) ? null : t,
        tk: !n2.querySelector(".match-time-unknown") && !Number.isNaN(t),
        h,
        a,
        hs: text2(n2, ".team-shortname-home"),
        as: text2(n2, ".team-shortname-away"),
        c: comp,
        g: n2.getAttribute("data-gender") || "",
        u
      });
    });
    return { date: dayPageDate(doc, path), games };
  }
  function readH2HPage(doc = document, path = location.pathname) {
    const board = doc.querySelector(".hs-scoreboard [data-match_id]");
    const side = (root, which) => {
      const a = root && root.querySelector(`.team-shortname-${which} a[href*="/teams/"]`);
      return a ? { id: teamId(a), name: clean(a.textContent) } : null;
    };
    let teams = board ? [side(board, "home"), side(board, "away")] : [null, null];
    const seen = /* @__PURE__ */ new Set();
    const rows = [];
    (doc.querySelector("#hs-content") || doc).querySelectorAll("tr.match[data-match_id]").forEach((r) => {
      const id = r.getAttribute("data-match_id");
      if (seen.has(id)) return;
      seen.add(id);
      if (!r.classList.contains("finished")) return;
      const score = text2(r, ".match-result a").match(/^(\d+):(\d+)$/);
      const home = side(r, "home"), away = side(r, "away");
      const date = isoFromDotted(text2(r, ".match-date"));
      if (!score || !home || !away || !date) return;
      const t = Date.parse(r.getAttribute("data-datetime") || "");
      rows.push({
        id,
        date,
        t: Number.isNaN(t) ? null : t,
        rec: r.hasAttribute("data-datetime_end"),
        home: home.id,
        away: away.id,
        hg: +score[1],
        ag: +score[2],
        comp: text2(r, ".season-name"),
        _names: [home, away]
      });
    });
    if ((!teams[0] || !teams[1]) && rows.length) teams = rows[0]._names;
    const ids = new Set(teams.filter(Boolean).map((x) => x.id));
    const matches3 = rows.filter((m2) => ids.has(m2.home) && ids.has(m2.away)).map(({ _names, ...m2 }) => m2);
    matches3.sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : 0);
    const m = path.match(/\/ma(\d+)\//);
    return {
      matchId: board ? board.getAttribute("data-match_id") : m ? m[1] : null,
      utc: board ? Date.parse(board.getAttribute("data-datetime") || "") || null : null,
      teams: teams.every(Boolean) ? teams : null,
      matches: matches3,
      url: path
    };
  }

  // src/domain/past-meetings/worldfootball-tab.js
  var READY = 30 * MINUTE;
  var WAIT = 4e4;
  var SETTLE2 = 200;
  var LOOKS = 15;
  var dayPath2 = (date) => `/matches-today/dn${date}/`;
  var matchPath = (game) => `${game.u}head-to-head/`;
  var tab = null;
  var asked = null;
  function onVisit(fn) {
    onChange("worldfootballVisit", () => {
      const visit = lastVisit();
      if (visit && asked) asked.seen(visit);
      fn();
    });
  }
  function worldfootballState(date, now = Date.now()) {
    const visit = lastVisit();
    const problem = visit ? visit.problem : "";
    const at = visit && !problem ? visit.at : null;
    const games = savedGames(date);
    return { ready: games > 0 && at !== null && now - at < READY, at, games, problem };
  }
  function closeTab() {
    const old = tab;
    tab = null;
    if (old && old.close) old.close();
  }
  function openPage(path, { front, answers }) {
    giveUp();
    return new Promise((resolve) => {
      const done = (visit) => {
        clearTimeout(timer);
        asked = null;
        closeTab();
        resolve(visit);
      };
      const timer = front ? void 0 : setTimeout(() => done(null), WAIT);
      asked = { seen: (visit) => answers(visit) && done(visit), giveUp: () => done(null) };
      const mine = openTab(WORLDFOOTBALL + path, { front });
      tab = mine;
      if (mine) mine.onclose = () => tab === mine && done(null);
      else done(null);
    });
  }
  function giveUp() {
    if (asked) asked.giveUp();
  }
  var hasList = (game) => {
    const list2 = listOfGame(game);
    return !!list2 && Date.now() - list2.at < DAY2;
  };
  async function warmUp(date) {
    const answers = (v) => !v.problem && v.url.startsWith("/matches-today/");
    return !!await openPage(dayPath2(date), { front: true, answers }) && savedGames(date) > 0;
  }
  async function readMeetings(match) {
    const game = findGame(match);
    if (!game) return "not recognised";
    if (!hasList(game)) {
      const visit = await openPage(matchPath(game), { front: false, answers: (v) => v.url.includes(`/ma${game.id}/`) });
      if (!visit) return "no answer";
      if (visit.problem) {
        openTab(WORLDFOOTBALL + matchPath(game), { front: true });
        return visit.problem;
      }
      for (let n2 = 0; visit.count && n2 < LOOKS && !hasList(game); n2++) await sleep(SETTLE2);
      if (!hasList(game)) return "no meetings";
    }
    linkHistory(listOfGame(game).key, match.pairKey);
    return "";
  }
  function needsNoPage(match) {
    const game = findGame(match);
    return !game || hasList(game);
  }
  function pageByHand(match) {
    const game = findGame(match);
    return { url: WORLDFOOTBALL + (game ? matchPath(game) : dayPath2(match.date)), wfMatchId: game ? game.id : null };
  }

  // src/domain/past-meetings/reading.js
  var GAP6 = 1e4;
  var ENDS_ALL = ["check", "blocked", "fbref check", "fbref refused"];
  async function readOne(job) {
    try {
      return await readMeetings(job) || await readFbref(job.pairKey, job.path, job.teams);
    } catch (err) {
      console.warn("[FBref Tools] Past meetings:", err);
      return "unexpected";
    }
  }
  function createReading({ pageDate, wantsToWarm: wantsToWarm2, onChange: onChange2, onRead, onEnd }) {
    const states = /* @__PURE__ */ new Map();
    const queue = [];
    let busy = false;
    let warming = false;
    const isActive = (id) => ["waiting", "reading"].includes(states.get(id));
    async function warm() {
      warming = true;
      const coming = warmUp(pageDate);
      onChange2();
      try {
        return await coming;
      } finally {
        warming = false;
        onChange2();
      }
    }
    async function isReadyFor(jobs) {
      const { ready, games } = worldfootballState(pageDate);
      if (busy || ready || games && jobs.every(needsNoPage)) return true;
      return await wantsToWarm2() && await warm();
    }
    async function read2(jobs) {
      if (warming || !await isReadyFor(jobs)) return false;
      const fresh2 = jobs.filter((job) => !isActive(job.id));
      fresh2.forEach((job) => states.set(job.id, "waiting"));
      queue.push(...fresh2);
      if (!busy) void work();
      onChange2();
      return true;
    }
    async function work() {
      busy = true;
      while (queue.length) {
        const job = queue.shift();
        const asksNothing = needsNoPage(job) && !!keptFbref(job.pairKey);
        states.set(job.id, "reading");
        onChange2();
        const wrong = await readOne(job);
        if (states.get(job.id) === "reading") settle2(job, wrong);
        onChange2();
        if (queue.length && !asksNothing) await sleep(GAP6);
      }
      busy = false;
      onChange2();
    }
    function settle2(job, wrong) {
      if (wrong && !ENDS_ALL.includes(wrong)) return states.set(job.id, wrong);
      states.delete(job.id);
      if (!wrong) return onRead();
      stop([...states.keys()]);
      return onEnd(wrong);
    }
    function stop(ids) {
      const reading = ids.some((id) => states.get(id) === "reading");
      const left2 = queue.filter((job) => !ids.includes(job.id));
      queue.splice(0, queue.length, ...left2);
      ids.filter(isActive).forEach((id) => states.delete(id));
      if (reading) giveUp();
      onChange2();
    }
    return { read: read2, stop, warm, isActive, stateOf: (id) => states.get(id), isBusy: () => busy, isWarming: () => warming };
  }

  // src/domain/past-meetings/worldfootball-ui/review.js
  function worldfootballReview({ pairKey: pairKey2, saved }, onDecide) {
    const { list: list2, merge, key } = saved;
    const [x, y] = list2.teams;
    const nameOf3 = { [x.id]: x.name, [y.id]: y.name };
    let names = merge.names;
    const n2 = list2.matches.length;
    const done = () => {
      const p = currentWorldfootballDetour();
      if (p && p.pairKey === pairKey2) endWorldfootballDetour();
      onDecide();
    };
    const accept = () => {
      acceptHistory(key, pairKey2, names);
      saveWorldfootballSettings({ include: true });
      done();
    };
    const reject = () => {
      discardHistory(key);
      done();
    };
    const pairing = el("span", { class: "fd-review-pairs" });
    const drawPairing = () => {
      pairing.textContent = `${x.name} = ${names[x.id]} · ${y.name} = ${names[y.id]}`;
    };
    drawPairing();
    const swap = () => {
      names = { [x.id]: names[y.id], [y.id]: names[x.id] };
      drawPairing();
    };
    const rows = [...list2.matches].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).flatMap((m) => [
      el("div", { class: "fd-date" }, m.date),
      el("div", { class: "fd-teams" }, `${nameOf3[m.home]} vs ${nameOf3[m.away]}`),
      el("div", { class: "fd-score" }, `${m.hg}–${m.ag}`),
      el("div", { class: "fd-venue", title: m.comp || "" }, m.comp || "—")
    ]);
    return el(
      "div",
      { class: "fd-review" },
      el("div", { class: "fd-warn" }, "⚠ The saved worldfootball list doesn't match this page. Is it the right one?"),
      el("div", { class: "fd-review-why" }, merge.reason),
      el(
        "div",
        { class: "fd-review-line" },
        el("span", {}, "Teams (worldfootball = FBref): "),
        pairing,
        button("⇄ swap", swap, { class: "fd-link", title: "Pair the teams the other way round" })
      ),
      el(
        "div",
        { class: "fd-hist-scroll" },
        el(
          "div",
          { class: "fd-hist" },
          ...["Date", "Teams", "Score", "Competition"].map(
            (h, i) => el("div", { class: `fd-hhead${i === 2 ? " fd-score" : ""}` }, h)
          ),
          ...rows
        )
      ),
      el(
        "div",
        { class: "fd-review-line" },
        button(`Accept ${n2} meeting${n2 === 1 ? "" : "s"}`, accept, {
          class: "fd-btn fd-primary",
          title: "Merge the list; meetings FBref also has stay as FBref's"
        }),
        button("Reject", reject, { class: "fd-btn fd-secondary", title: "Discard the saved list" })
      )
    );
  }

  // src/domain/past-meetings/worldfootball-ui/line.js
  var RETURN_HASH = "#fbref-tools-dd";
  function detourLink(label2, href, detour, title) {
    return el(
      "a",
      {
        href,
        title,
        on: { click: () => saveWorldfootballDetour({ ...detour, fbrefUrl: location.pathname + location.search + RETURN_HASH }) }
      },
      label2
    );
  }
  var detourOf = (pairKey2, next) => ({
    pairKey: pairKey2,
    teams: next ? [next.home, next.away] : [],
    homeNames: next ? next.homeNames : [],
    awayNames: next ? next.awayNames : [],
    date: next ? next.date : null,
    utc: next ? next.utc : null,
    women: next ? next.women : void 0
  });
  function checkText({ byHand, reason, overlap: overlap2 }) {
    if (byHand) return `Accepted by you. ${reason}`;
    if (!overlap2.checked) return "No meetings in common to check; matched by team names.";
    const differ = overlap2.disagree ? `; ${overlap2.disagree} differ (FBref's kept)` : "";
    return `Checked: ${overlap2.found} of FBref's ${overlap2.checked} meetings in the same period match worldfootball${differ}.`;
  }
  function includeBox({ older, include }, title, onToggle) {
    const n2 = older.length;
    if (!n2) return el("span", { title }, "Worldfootball has no meetings FBref is missing.");
    const change = (e) => {
      saveWorldfootballSettings({ include: e.target.checked });
      onToggle();
    };
    const box2 = el("input", { type: "checkbox", checked: include, on: { change } });
    return el("label", { title }, box2, `Include ${n2} older match${n2 === 1 ? "" : "es"} from worldfootball`);
  }
  function acceptedByYou({ pairKey: pairKey2, saved }, title, onDecide) {
    const click = () => {
      acceptHistory(saved.key, pairKey2, null);
      onDecide();
    };
    const undo = button("undo", click, { class: "fd-link", title: "Review this list again" });
    return el("span", { title }, "accepted by you · ", undo);
  }
  function savedParts(history2, detour, { onToggle, onDecide }) {
    const { list: list2, merge } = history2.saved;
    const tip = checkText(merge);
    const refresh = detourLink(
      "refresh ↗",
      WORLDFOOTBALL + list2.url,
      { ...detour, wfMatchId: null },
      "Open the worldfootball head-to-head page again to update the list"
    );
    return [
      includeBox(history2, tip, onToggle),
      el("span", {}, `saved ${localDay(list2.at)} · `, refresh),
      merge.byHand ? acceptedByYou(history2, tip, onDecide) : null
    ].filter(Boolean);
  }
  function findPart(next, detour) {
    if (!next)
      return el(
        "span",
        {},
        "Older matches: open this game's head-to-head page on worldfootball.net, then come back. ",
        detourLink(
          "worldfootball today ↗",
          WORLDFOOTBALL + "/matches-today/",
          detour,
          "Find the game there and open its Head-to-Head tab"
        )
      );
    const game = findGame(next);
    if (game)
      return detourLink(
        "Older matches on worldfootball →",
        WORLDFOOTBALL + game.u + "head-to-head/",
        { ...detour, wfMatchId: game.id },
        `${game.h} – ${game.a} (${game.c}). The list is saved there; use "← Back to FBref" to return.`
      );
    return detourLink(
      `Find ${next.home} v ${next.away} on worldfootball (${dottedDate(next.date)}) →`,
      `${WORLDFOOTBALL}/matches-today/dn${next.date}/`,
      detour,
      "Opens that day's list on worldfootball.net; the script then points you to the game."
    );
  }
  function worldfootballLine(history2, { upcoming: upcoming2, onToggle, onDecide }) {
    const { pairKey: pairKey2, saved } = history2;
    const yesterday = addDays(todayISO(), -1);
    const next = upcoming2.find((u) => u.date >= yesterday) || null;
    const detour = detourOf(pairKey2, next);
    if (saved && saved.ok) return savedParts(history2, detour, { onToggle, onDecide });
    if (saved) return [worldfootballReview(history2, onDecide)];
    return [findPart(next, detour)];
  }

  // src/domain/past-meetings/worldfootball-ui/styles.js
  var worldfootballStyles = (D, t, g) => `
        /* Older matches from worldfootball.net */
        ${D} .fd-wf { margin: -8px 0 14px; font-size: 12px; color: ${t.muted}; display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; }
        ${D} .fd-wf a { color: ${g.title}; font-weight: bold; }
        ${D} .fd-wf label { display: inline-flex; gap: 5px; align-items: center; cursor: pointer; color: ${t.text}; margin: 0; }
        ${D} .fd-wf .fd-warn { color: ${t.loss}; }
        ${D} .fd-link { font: inherit; font-weight: bold; color: ${g.title}; background: none; border: 0; padding: 0; cursor: pointer; }
        ${D} .fd-link:hover { text-decoration: underline; }
        ${D} .fd-review { flex: 1 1 100%; background: ${t.bg}; color: ${t.text}; border: 1px solid ${t.border}; border-left: 5px solid ${t.loss};
                          border-radius: 4px; padding: 10px 12px; }
        ${D} .fd-review-why { color: ${t.muted}; margin: 2px 0 8px; }
        ${D} .fd-review-line { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; margin: 8px 0; }
        ${D} .fd-review-line:last-child { margin: 10px 0 0; }
        ${D} .fd-review-pairs { font-weight: bold; }
        ${D} .fd-review .fd-btn { padding: 6px 14px; }`;

  // src/domain/day-numbers/match-day.js
  var MATCH_DAY_CSS = `
#fd-day{display:grid;grid-template-columns:repeat(2,max-content);gap:5px 18px;margin-top:8px;padding-top:8px;border-top:1px solid ${COLOR.rowLine};font-size:13px}
#fd-day small{font-size:12px;font-weight:normal;color:${COLOR.quiet}}
#fd-day p{grid-column:1/3;margin:0;${NOTE}}
#fd-day a{color:${COLOR.panelGreen}}
#fd-day .fd-day-holder{font-weight:bold;color:${COLOR.power}}
`;
  var count = (list2) => ` (${list2.length} ${list2.length === 1 ? "match" : "matches"})`;
  var lineOf2 = (m) => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`;
  var label = (name, list2, title) => el("span", { title }, el("b", {}, name), el("small", {}, list2.length ? count(list2) : ""));
  function holderPart(holder, home) {
    if (!holder) return el("span", { title: "Neither team has won without a loss on this day of the month" }, "–");
    const record = `${holder.wins.length}W${holder.draws.length ? ` ${holder.draws.length}D` : ""}`;
    return el(
      "span",
      { title: "Holds the power number: has won on this day of the month, and never lost to the other" },
      el("span", { class: `fd-day-holder ${homeClass(holder.team === home)}` }, holder.team),
      el("small", {}, ` ${record}`)
    );
  }
  function notRead(date) {
    const link = el("a", { href: FBREF + dayPath(date) }, "matches page");
    return el("p", {}, "Power date and power no. not read yet: click ⚡ Power dates on the day’s ", link, ".");
  }
  function found({ meetings: meetings2, teams }, home, date) {
    const day2 = Number(date.slice(8));
    const past = meetings2.filter((m) => m.dateStr !== date).sort((a, b) => b.time - a.time);
    const onDay2 = exactNumbers(past, day2);
    const power = powerOf(
      date,
      past.map((m) => m.dateStr)
    );
    const onDate = past.filter((m) => power.dates.includes(m.dateStr));
    return [
      label(`Exact no. ${day2}`, onDay2, onDay2.map(lineOf2).join("\n")),
      holderPart(powerNumber(past, day2, teams), home),
      label(`Power date ${power.label}`, onDate, onDate.map(lineOf2).join("\n")),
      el("span", {}, onDate.length ? "" : "–")
    ];
  }
  function partsOf2(table2, date) {
    const history2 = savedMeetings()(keyFromHref(location.pathname));
    if (!history2) return [notRead(date)];
    if (!history2.ok)
      return [el("p", {}, "Power date and power no.: worldfootball’s list doesn’t match FBref’s meetings. Click Analyze to decide.")];
    return found(history2, matchHistory(table2).home, date);
  }
  function matchDayPart(table2, date) {
    const part = el("div", { id: "fd-day" });
    const draw = () => part.replaceChildren(...partsOf2(table2, date));
    draw();
    onHistoryChange(draw);
    return part;
  }

  // src/domain/day-numbers/texts.js
  var ERRORS = {
    "not a number": "⚠ Please enter a day number (1–31).",
    "out of range": "⚠ Day must be between 1 and 31."
  };
  var errorText = (error) => ERRORS[error];
  function sourceText({ fbref, meetings: meetings2 }) {
    const older = meetings2.length - fbref.length;
    return older > 0 ? ` (${fbref.length} FBref + ${older} worldfootball)` : "";
  }
  var count2 = (n2, one, many = `${one}s`) => `${n2} ${n2 === 1 ? one : many}`;
  var matches = (n2) => count2(n2, "match", "matches");
  var badgeText = ({ sum: sum2, root }) => sum2 > 9 ? `[DD:${sum2}→${root}]` : `[DD:${root}]`;
  function sumText({ dd, sum: sum2, root }) {
    const digits = String(dd).split("").join("+");
    return sum2 > 9 ? `${digits} = ${sum2} → ${root}` : `${digits} = ${sum2}`;
  }
  var recordsText = ({ mode, day: day2 }) => mode === "exact" ? `Records on exact day ${day2.dd} — ` : `Records with reduced DD sum ${day2.root} — `;
  var historyText = ({ mode, day: day2 }) => `Chronological match history (${mode === "exact" ? `exact DD ${day2.dd}` : `reduced DD sum ${day2.root}`})`;
  function adviceText({ mode, day: day2, verdict: verdict2 }, team) {
    if (!verdict2) return "";
    const when = mode === "exact" ? `on exact day ${day2.dd}` : "on days with this reduced DD sum";
    const rate = verdict2.rate === null ? "" : verdict2.rate.toFixed(1);
    return {
      edge: `${team} has a strong historical edge ${when} (${rate}% win rate).`,
      struggles: `${team} historically struggles ${when} (${rate}% loss rate).`,
      mixed: `${team} has mixed results ${when}.`
    }[verdict2.kind];
  }
  function powerText({ label: label2, hits }, dd) {
    if (!hits.length) return `No matches on ${label2} (current month + DD ${dd})`;
    const games = hits.map((m) => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`).join("\n");
    return `Power date ${label2}:
${games}
Saved: matching watchlist entries get ⚡.`;
  }

  // src/domain/day-numbers/draw.js
  function shellHTML(history2) {
    const [teamA, teamB] = history2.teams;
    const house = homeClass(history2.home === teamA);
    return `
        <h3 class="fd-title">Day Numbers</h3>
        <p class="fd-help">
            <strong>Analyze Exact Date</strong> = only that exact day (5 → only DD 5).<br>
            <strong>Analyze Date</strong> = all days sharing the fully-reduced digit sum
            (5 → 5, 14, 23 | 1 → 1, 10, 19, 28 | 2 → 2, 11, 20, 29).<br>
            Sums reduce fully: <code>28 → 2+8 = 10 → 1</code>, <code>29 → 2+9 = 11 → 2</code>.<br>
            <strong>Click a team</strong> for its Win / Draw / Loss date details.
        </p>
        <p class="fd-parsed">
            Parsed <strong id="fd-count">${matches(history2.meetings.length)}</strong><span id="fd-count-src">${sourceText(history2)}</span>.
            Comparing <span class="fd-team-a ${house}">${esc(teamA)}</span> vs <span class="fd-team-b">${esc(teamB)}</span>.
            <span id="fd-power" title="Enter a DD and analyze: power date = current month + DD">Power dates found <strong>–</strong>.</span>
        </p>
        <div class="fd-wf" id="fd-wf"></div>

        <div class="fd-controls">
            <input type="text" id="fd-input" placeholder="DD (e.g. 23)">
            <button id="fd-analyze-exact-btn" class="fd-btn fd-secondary">Analyze Exact Date</button>
            <button id="fd-analyze-btn" class="fd-btn fd-primary">Analyze Date</button>
        </div>

        <div id="fd-results-area">
            <span class="fd-idle">Awaiting input…</span>
        </div>
    `;
  }
  var errorHTML = (error) => `<span class="fd-error">${errorText(error)}</span>`;
  var powerHTML = ({ label: label2, hits }) => `Power dates found <strong>${hits.length}</strong> <span class="fd-muted">(${label2})</span>.`;
  function modeHTML({ mode, day: day2 }) {
    return mode === "exact" ? `→ exact day <strong>${day2.dd}</strong> <span class="fd-muted fd-tiny">(Only DD: ${day2.dd})</span>` : `→ ${sumText(day2)} → Checking records where reduced DD sum = <strong>${day2.root}</strong> <span class="fd-muted fd-tiny">(Matches DD: ${day2.family.join(", ")})</span>`;
  }
  var teamCard = (key, name, rec, { color, house }) => `
            <div class="fd-team-card" data-teamkey="${key}" style="--team:${color}">
                <span class="fd-team-name ${house}">${esc(name)}</span>
                <span class="fd-muted fd-tiny">(${matches(rec.count)})</span>
                <span class="fd-click-hint">click for dates ▾</span><br>
                <span class="fd-wtext">${count2(rec.wins.length, "Win")}</span> •
                <span class="fd-dtext">${count2(rec.draws.length, "Draw")}</span> •
                <span class="fd-ltext">${count2(rec.losses.length, "Loss", "Losses")}</span>
            </div>`;
  function historyRow(m) {
    const cls = (team) => m.winner === "Draw" ? "fd-drawn" : m.winner === team ? "fd-won" : "fd-lost";
    const fromWf = m.source === "wf";
    const tip = fromWf ? `From worldfootball.net${m.comp ? " · " + m.comp : ""}` : m.venue || "";
    const venue = m.venue ? esc(m.venue) : fromWf ? '<span class="fd-src">WF</span>' : "—";
    return `
                <div class="fd-date">${esc(m.dateStr)}</div>
                <div class="fd-teams"><span class="${cls(m.home)}">${esc(m.home)}</span> <span class="fd-muted">vs</span> <span class="${cls(m.away)}">${esc(m.away)}</span></div>
                <div class="fd-score">${esc(m.score)}</div>
                <div class="fd-venue" title="${esc(tip)}">${venue}</div>`;
  }
  var historyCard = (result) => `
            <div class="fd-box">
                <div class="fd-box-title">${historyText(result)}</div>
                <div class="fd-hist-scroll">
                    <div class="fd-hist">
                        <div class="fd-hhead">Date</div>
                        <div class="fd-hhead">Teams</div>
                        <div class="fd-hhead fd-score">Score</div>
                        <div class="fd-hhead">Venue</div>
                        ${result.meetings.map(historyRow).join("")}
                    </div>
                </div>
            </div>`;
  function resultsHTML(result, { input, teams, colors, home = null }) {
    if (!result.meetings.length)
      return `
                <div class="fd-mode">Input <strong>"${esc(input)}"</strong> ${modeHTML(result)}</div>
                <div class="fd-error">⚠ No records found for this selection. Cannot quote a probability.</div>
            `;
    const advice = adviceText(result, teams[0]);
    return `
            <div class="fd-mode">Input <strong>"${esc(input)}"</strong> ${modeHTML(result)}</div>

            <div class="fd-inner">
                <div class="fd-label">${recordsText(result)}${count2(result.meetings.length, "total match", "total matches")}</div>
                <div class="fd-cards">
                    ${teamCard("A", teams[0], result.records[0], { color: colors[0], house: homeClass(home === teams[0]) })}
                    ${teamCard("B", teams[1], result.records[1], { color: colors[1], house: "" })}
                </div>
                <div id="fd-team-details"></div>
                ${historyCard(result)}
            </div>

            ${advice ? `<div class="fd-advice">${esc(advice)}</div>` : ""}
        `;
  }
  var POWER_MARK = '<span class="fd-power-mark" role="img" aria-label="Power date" title="Power date: this month and this day"></span>';
  var column2 = (title, cls, list2) => `
            <div class="fd-col fd-col-${cls}">
                <div class="fd-col-title">${title} (${list2.length})</div>
                ${list2.length ? list2.map(
    (e) => `
                    <div class="fd-col-item">
                        <strong>${esc(e.date)}</strong>${e.power ? POWER_MARK : ""}<br>
                        <span class="fd-muted">vs ${esc(e.opp)}</span>
                        <span class="fd-col-score">${esc(e.score)}</span>
                    </div>`
  ).join("") : '<div class="fd-muted fd-tiny"><em>None</em></div>'}
            </div>`;
  function detailsHTML(key, name, rec, { powerDates = [], home = null } = {}) {
    const marked = (list2) => list2.map((e) => ({ ...e, power: powerDates.includes(e.date) }));
    return `
            <div class="fd-box">
                <div class="fd-box-title">
                    Date details for <span class="fd-team-${key === "A" ? "a" : "b"} ${homeClass(name === home)}">${esc(name)}</span>
                    <span class="fd-tiny">(click team again to collapse)</span>
                </div>
                <div class="fd-cols">
                    ${column2("Win", "w", marked(rec.wins))}
                    ${column2("Draw", "d", marked(rec.draws))}
                    ${column2("Loss", "l", marked(rec.losses))}
                </div>
            </div>`;
  }

  // src/domain/day-numbers/power-store.js
  var Power = {
    get: (key) => key && read("powerDates")[key] || null,
    set: (key, found2) => write("powerDates", { ...read("powerDates"), [key]: found2 })
  };

  // src/domain/day-numbers/styles.js
  function injectStyles(t) {
    const D = "#fd-dashboard";
    const g = panelGreens(t.dark);
    const button2 = buttonLook(g);
    addStyles(
      "fd-style",
      `${paperPanel(D, t)}
        ${D} { line-height: 1.45; }

        /* Header + help text */
        ${D} .fd-title { margin-bottom: 6px; }
        ${D} .fd-help { margin: 0 0 10px; font-size: 12px; color: ${t.muted}; }
        ${D} .fd-help strong { color: ${t.text}; }
        ${D} .fd-help code { background: ${t.subtle}; color: ${t.text}; padding: 0 3px; border-radius: 2px; font-size: 12px; }
        ${D} .fd-parsed { margin: 0 0 14px; font-size: 12px; color: ${t.muted}; }
        ${D} .fd-parsed strong { color: ${t.text}; }
${worldfootballStyles(D, t, g)}
        ${D} .fd-src { display: inline-block; font-size: 11px; font-weight: bold; line-height: 1.4; padding: 0 4px; border-radius: 2px;
                       background: ${g.soft}; color: ${g.softText}; }
        ${D} .fd-team-a { color: ${t.teamA} !important; font-weight: bold; }
        ${D} .fd-team-b { color: ${t.teamB} !important; font-weight: bold; }

        /* Input row: wide box, two buttons on the right */
        ${D} .fd-controls { display: flex; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
        ${D} #fd-input { flex: 1; min-width: 120px; font: inherit; font-size: 15px; font-weight: bold; padding: 10px 14px;
                         border: 1px solid ${t.border}; border-radius: 4px; background: ${t.bg}; color: ${t.text}; }
        ${D} #fd-input::placeholder { color: ${t.muted}; font-weight: normal; }
        ${D} #fd-input:focus, ${D} button:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 1px; }
        ${D} .fd-btn { font: inherit; padding: 10px 18px; cursor: pointer; white-space: nowrap; }
        ${D} .fd-btn:focus-visible { outline-color: ${g.fill}; }
        ${D} .fd-primary { ${button2.solid} }
        ${D} .fd-primary:hover { background: ${g.fillHover}; border-color: ${g.fillHover}; }
        ${D} .fd-secondary { ${button2.soft} }
        ${D} .fd-secondary:hover { background: ${g.softHover}; }

        /* Results box */
        ${D} #fd-results-area { background: ${t.subtle}; padding: 16px; border-radius: 4px; font-size: 13px;
                                border: 1px solid ${t.border}; border-left: 5px solid ${t.border}; }
        ${D} #fd-results-area.fd-has-results { border-left-color: ${t.accent}; }
        ${D} .fd-idle { color: ${t.muted}; font-style: italic; }
        ${D} .fd-mode { font-size: 14px; margin-bottom: 10px; }
        ${D} .fd-error { color: ${t.loss}; font-size: 12px; }
        ${D} .fd-muted { color: ${t.muted}; }
        ${D} .fd-tiny { font-size: 11px; }

        /* Inner box holding the cards, details and history */
        ${D} .fd-inner { background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; padding: 12px; margin-bottom: 10px; }
        ${D} .fd-label { font-size: 12px; color: ${t.muted}; margin-bottom: 8px; }

        /* Team cards: full width, stacked */
        ${D} .fd-cards { display: grid; gap: 8px; font-size: 13px; }
        ${D} .fd-team-card { cursor: pointer; padding: 8px 10px; background: ${t.subtle}; border: 1px solid ${t.border};
                             border-left: 4px solid var(--team); border-radius: 4px; }
        ${D} .fd-team-card:hover { border-color: ${t.accent}; border-left-color: var(--team); }
        ${D} .fd-team-card.fd-open { background: ${t.headBg}; }
        ${D} .fd-team-name { font-weight: bold; color: var(--team); }
        ${D} .fd-click-hint { float: right; font-size: 11px; color: ${t.muted}; }
        ${D} .fd-wtext { color: ${t.win}; }
        ${D} .fd-dtext { color: ${t.draw}; }
        ${D} .fd-ltext { color: ${t.loss}; }

        /* Sub-boxes: date details and history */
        ${D} .fd-box { margin-top: 10px; background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; padding: 12px; }
        ${D} .fd-box-title { font-size: 12px; color: ${t.muted}; margin-bottom: 8px; }

        ${D} .fd-cols { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
        ${D} .fd-col { background: ${t.subtle}; border: 1px solid ${t.border}; border-top: 3px solid var(--res);
                       border-radius: 4px; padding: 8px; min-height: 60px; }
        ${D} .fd-col-title { font-size: 11px; color: var(--res);
                             margin-bottom: 6px; font-weight: bold; }
        ${D} .fd-col-item { font-size: 12px; padding: 4px 0; border-bottom: 1px dashed ${t.border}; }
        ${D} .fd-col-item:last-child { border-bottom: 0; }
        ${D} .fd-col-item strong { color: ${t.text}; }
        ${D} .fd-power-mark::before { content: '←'; }
        ${D} .fd-power-mark { margin-left: 5px; color: ${t.loss}; font-size: 17px; font-weight: bold; line-height: 1; cursor: help; }
        ${D} .fd-col-score { color: var(--res); font-weight: bold; }
        ${D} .fd-col-w { --res: ${t.win}; }
        ${D} .fd-col-d { --res: ${t.draw}; }
        ${D} .fd-col-l { --res: ${t.loss}; }

        /* Compact history grid: DATE | TEAMS | SCORE */
        ${D} .fd-hist-scroll { max-height: 260px; overflow-y: auto; }
        ${D} .fd-hist { display: grid; grid-template-columns: 90px minmax(0, max-content) 48px minmax(0, 1fr); column-gap: 14px; align-items: center; }
        ${D} .fd-hist > div { font-size: 12px; padding: 4px 0; border-bottom: 1px solid ${t.border}; }
        ${D} .fd-hist .fd-hhead { position: sticky; top: 0; background: ${t.bg}; z-index: 1; font-size: 11px;
                                  font-weight: bold; color: ${t.muted}; }
        ${D} .fd-hist .fd-teams { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        ${D} .fd-hist .fd-score { text-align: right; font-weight: bold; }
        ${D} .fd-hist .fd-date { font-variant-numeric: tabular-nums; }
        ${D} .fd-hist .fd-venue { color: ${t.muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        ${D} .fd-won { color: ${t.win}; font-weight: bold; }
        ${D} .fd-drawn { color: ${t.draw}; }
        ${D} .fd-lost { color: ${t.muted}; }

        /* Advice line */
        ${D} .fd-advice { background: ${t.bg}; padding: 10px; border: 1px solid ${t.border}; border-radius: 4px; font-size: 13px; }

        .fd-badge { display: inline-block; margin-left: 5px; padding: 0 4px; font-size: 11px; font-weight: bold;
                    line-height: 15px; vertical-align: 1px; white-space: nowrap; border-radius: 2px;
                    background: ${t.headBg}; color: ${t.text}; border: 1px solid ${t.border}; }
    `
    );
  }

  // src/domain/day-numbers/panel.js
  function addBadges(table2) {
    for (const { cell, dateStr } of historyDates(table2)) {
      const dd = dateStr.split(/[-/]/).pop();
      const sum2 = digitSum(dd);
      if (sum2 === null || cell.querySelector(".fd-badge")) continue;
      const root = reduceToRoot(sum2);
      const badge = document.createElement("span");
      badge.className = "fd-badge";
      badge.innerText = badgeText({ sum: sum2, root });
      badge.title = `${dateStr} → DD: ${dd} → ${sum2} → root ${root}`;
      cell.appendChild(badge);
    }
  }
  function savePower(pairKey2, { label: label2, record }) {
    if (!pairKey2 || !record) return;
    try {
      Power.set(pairKey2, { url: location.pathname, powerDate: label2, ...record, savedAt: Date.now() });
    } catch (err) {
      console.error("[FBref Tools] Could not save power date:", err);
    }
  }
  function createDashboard(history2, table2) {
    const dashboard = document.createElement("div");
    dashboard.id = "fd-dashboard";
    dashboard.innerHTML = shellHTML(history2);
    if (isWomenMatchup(table2)) dashboard.querySelector(".fd-title")?.append(womenBadge());
    panelSpot(table2).before(dashboard);
    return dashboard;
  }
  function openDayNumbers() {
    if (document.getElementById("fd-dashboard")) return;
    const table2 = historyTable();
    if (!table2) {
      alert("⚠ No match history table found on this page.");
      return;
    }
    const theme = readTheme(table2);
    injectStyles(theme);
    addBadges(table2);
    let history2 = matchHistory(table2);
    const { teams, home } = history2;
    const dashboard = createDashboard(history2, table2);
    const part = (id) => dashboard.querySelector(id);
    const results = part("#fd-results-area");
    let mode = null;
    let result = null;
    let openTeam = null;
    let powerDates = [];
    function run(nextMode) {
      mode = nextMode;
      const input = (
        /** @type {HTMLInputElement} */
        part("#fd-input").value.trim()
      );
      const { dd, error } = readDay2(input);
      if (error) {
        results.classList.remove("fd-has-results");
        results.innerHTML = errorHTML(error);
        return;
      }
      findPower(dd);
      result = analyze(history2.meetings, teams, dd, mode);
      openTeam = null;
      results.classList.add("fd-has-results");
      results.innerHTML = resultsHTML(result, { input, teams, colors: [theme.teamA, theme.teamB], home });
    }
    function findPower(dd) {
      const power = powerDate(history2.meetings, dd, (/* @__PURE__ */ new Date()).getMonth());
      part("#fd-power").innerHTML = powerHTML(power);
      part("#fd-power").title = powerText(power, dd);
      savePower(history2.pairKey, power);
      powerDates = power.hits.map((m) => m.dateStr);
    }
    function toggleTeam(key) {
      openTeam = openTeam === key ? null : key;
      const n2 = key === "A" ? 0 : 1;
      part("#fd-team-details").innerHTML = openTeam ? detailsHTML(key, teams[n2], result.records[n2], { powerDates, home }) : "";
      results.querySelectorAll(".fd-team-card").forEach((c) => c.classList.toggle("fd-open", c.getAttribute("data-teamkey") === openTeam));
    }
    function reload() {
      history2 = matchHistory(table2);
      historyChanged();
      part("#fd-count").textContent = matches(history2.meetings.length);
      part("#fd-count-src").textContent = sourceText(history2);
      if (mode !== null) run(mode);
    }
    function showWorldfootball() {
      settleWorldfootballDetour(history2);
      const onDecide = () => {
        reload();
        showWorldfootball();
      };
      part("#fd-wf").replaceChildren(...worldfootballLine(history2, { upcoming: readUpcoming(table2), onToggle: reload, onDecide }));
    }
    showWorldfootball();
    results.addEventListener("click", (e) => {
      const card2 = e.target instanceof Element && e.target.closest(".fd-team-card");
      if (card2) toggleTeam(card2.getAttribute("data-teamkey"));
    });
    part("#fd-analyze-exact-btn").addEventListener("click", () => run("exact"));
    part("#fd-analyze-btn").addEventListener("click", () => run("family"));
  }

  // src/pages/daily-history.js
  var HISTORY = { label: "History", tip: "All past meetings of the two teams, from worldfootball and FBref" };
  var WRONG2 = {
    "not recognised": "This match was not recognised in worldfootball’s list of the day. Click to find it by hand; your pick is remembered.",
    "fbref failed": "FBref’s head-to-head page could not be read. Click to try again.",
    unexpected: "Something unexpected went wrong. Click to try again.",
    "no answer": "No answer from worldfootball. Click to open the page.",
    "no meetings": "No past meetings found on worldfootball’s page. Click to look at it."
  };
  var AGAIN = ["fbref failed", "unexpected"];
  var STOPPED = {
    "fbref check": {
      title: "FBref asks for a browser check",
      text: "The reading has stopped. The match’s head-to-head page is open in a new tab: confirm the check there, then click ⚡ again. What has been read stays."
    },
    "fbref refused": {
      title: "FBref asks the script to slow down",
      text: "The reading has stopped, and the script asks FBref for nothing for an hour. What has been read stays."
    },
    check: {
      title: "worldfootball asks for a browser check",
      text: "The reading has stopped. The page is open in a new tab: confirm the check there, then click ⚡ again. What has been read stays."
    },
    blocked: {
      title: "worldfootball has blocked you for now",
      text: "The reading has stopped. The page is open in a new tab. Trying again at once can make it last longer, so wait before you warm up again. What has been read stays."
    }
  };
  var HISTORY_CSS = `
    #fd-warm { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 4px 14px; font-size: 13px; color: ${COLOR.quiet}; }
    #fd-warm button { padding: 5px 11px; cursor: pointer; ${buttonLook().soft} }
    #fd-warm b { color: ${COLOR.panelGreen}; }
    #fd-warm .fd-warm-wrong { ${WRONG} }
    /* Inside FBref's own headings, so !important: its styles must not win. */
    .fd-league-history { margin-left: 8px !important; padding: 0 7px !important; cursor: pointer !important;
        font: 13px/18px ${FONT} !important; vertical-align: middle !important; ${buttonLook(void 0, " !important").soft} }
    .fd-league-history:disabled { cursor: default !important; color: ${COLOR.panelGreen} !important; }
    /* Drawn from data attributes, so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-hist-col, td.fd-hist-col { text-align: center !important; white-space: nowrap; }
    th.fd-power-no, td.fd-power-no { padding: 0 8px !important; text-align: left !important; cursor: default; }
    td.fd-power-no b { color: ${COLOR.power}; }
    td.fd-power-no b::before, td.fd-power-no span::before { content: attr(data-v); }
    td.fd-power-no span { color: ${COLOR.quiet}; }
    th.fd-hist-col::after { content: attr(data-label); }
    td.fd-hist-col button { padding: 0 6px; border: 0; background: none; color: ${COLOR.quiet}; font: inherit; vertical-align: baseline; cursor: pointer; }
    td.fd-hist-col button::before { content: attr(data-v); }
    td.fd-hist-col button:hover:not(:disabled) { text-decoration: underline; }
    td.fd-hist-col button:disabled { cursor: default; }
    td.fd-hist-col button[data-look="done"] { color: ${COLOR.panelGreen}; font-weight: 600; }
    td.fd-hist-col button[data-look="power"] { color: ${COLOR.power}; font-weight: 700; }
    td.fd-hist-col button[data-look="wrong"] { color: ${COLOR.red}; font-weight: 600; }
`;
  var pathOf = (info) => matchupPath(info.record.url, info.h2hKey);
  var jobOf = (info) => ({
    id: info.id,
    date: info.record.date,
    utc: info.utc,
    women: info.record.women,
    homeNames: info.homeNames,
    awayNames: info.awayNames,
    pairKey: info.h2hKey,
    path: pathOf(info),
    teams: [info.record.home, info.record.away]
  });
  var wantsToWarm = () => ask({
    title: ["Warm up worldfootball first?"],
    body: [
      el(
        "p",
        { class: "fd-ask-note" },
        "Its list of the day opens in front. If it asks for a browser check, confirm it. The tab then closes, and the reading starts by itself."
      )
    ],
    yes: "Open worldfootball"
  });
  function tellWhyStopped(problem) {
    const { title, text: text3 } = STOPPED[problem];
    const until = problem === "fbref refused" ? ` It can go on at ${localClock(pausedUntil())}.` : "";
    void ask({ title: [title], body: [el("p", { class: "fd-ask-note" }, text3, until)], yes: "OK", no: "" });
  }
  function createHistory({ infoOf: infoOf2, pageDate, onRead }) {
    const POWER_NUMBER = {
      label: `Power no. ${Number(pageDate.slice(8))}`,
      tip: "The team that has won on this day of the month, in any month, and never lost to the other"
    };
    const leagues3 = /* @__PURE__ */ new Map();
    const bar2 = el("div", { id: "fd-warm" });
    const reading = createReading({ pageDate, wantsToWarm, onChange: () => render(), onRead, onEnd: tellWhyStopped });
    function status() {
      const { ready, at, games, problem } = worldfootballState(pageDate);
      const waitsForOwner = reading.isWarming() && problem !== "blocked";
      if (waitsForOwner) return ["waiting for worldfootball’s page: confirm its browser check, if there is one"];
      if (problem) return [el("span", { class: "fd-warm-wrong" }, `⚠ ${STOPPED[problem].title}`)];
      const list2 = games ? ` · list of the day saved, ${games} matches` : "";
      if (ready) return [el("b", {}, "✓ ready"), `last answer ${localClock(at)}${list2}`];
      return [at ? `last answer ${localClock(at)}${list2}` : "not visited yet"];
    }
    function renderBar() {
      const place2 = firstCompetition();
      if (!place2) return;
      if (bar2.nextElementSibling !== place2) place2.before(bar2);
      const title = "Opens worldfootball’s list of this day in front, so that you can pass a browser check";
      bar2.replaceChildren(button("🌐 Warm up worldfootball", reading.warm, { title, disabled: reading.isBusy() }), ...status());
    }
    function toRead(table2, meetingsOf) {
      const infos = [...table2.querySelectorAll("tbody tr")].map((row4) => infoOf2(row4)).filter((info) => info && info.h2hKey);
      const ahead = infos.filter((info) => !info.record.score);
      return (ahead.length ? ahead : infos).filter((info) => !meetingsOf(info.h2hKey) && !reading.stateOf(info.id));
    }
    async function readLeague(table2) {
      const infos = toRead(table2, savedMeetings());
      if (!await reading.read(infos.map(jobOf))) return;
      leagues3.set(
        table2,
        infos.map((info) => info.id)
      );
      render();
    }
    function leagueButtons(table2, meetingsOf) {
      const ids = leagues3.get(table2) || [];
      const left2 = ids.filter(reading.isActive).length;
      const props = { class: "fd-league-history" };
      if (left2)
        return [
          button(`⚡ Power dates · ${ids.length - left2} of ${ids.length}`, () => {
          }, { ...props, disabled: true }),
          button("stop", () => reading.stop(ids), { ...props, title: "What has been read stays" })
        ];
      const n2 = toRead(table2, meetingsOf).length;
      const title = "Reads all past meetings of these matches, from worldfootball in a background tab and from FBref, one match after another";
      return n2 ? [button(`⚡ Power dates · ${n2}`, () => readLeague(table2), { ...props, title })] : [];
    }
    function renderHeading(table2, meetingsOf) {
      const heading2 = headingOf(table2);
      if (!heading2) return;
      heading2.querySelectorAll(".fd-league-history").forEach((old) => old.remove());
      heading2.append(...leagueButtons(table2, meetingsOf));
    }
    function openByHand(info) {
      const job = jobOf(info);
      const { url, wfMatchId } = pageByHand(job);
      saveWorldfootballDetour({ ...job, fbrefUrl: job.path + RETURN_HASH, wfMatchId });
      openTab(url, { front: true });
    }
    function found2(info, { ok, meetings: meetings2 }) {
      if (!ok) {
        const open = () => openTab(FBREF + pathOf(info) + RETURN_HASH, { front: true });
        const title = "worldfootball’s list doesn’t match FBref’s meetings. Click to decide on the match’s head-to-head page.";
        return { v: "⚠", look: "wrong", title, click: open };
      }
      const past = meetings2.filter((m) => m.dateStr !== info.record.date);
      const { dates } = powerOf(
        info.record.date,
        past.map((m) => m.dateStr)
      );
      const [, month, day2] = info.record.date.split("-").map(Number);
      const name = MONTHS[month - 1];
      const when = `${day2} ${name[0].toUpperCase()}${name.slice(1, 3)}`;
      const saved = `${past.length} past ${past.length === 1 ? "meeting" : "meetings"}`;
      if (!dates.length) return { v: `✓ ${past.length}`, look: "done", title: `${saved}, none on ${when}` };
      const years = dates.map((d) => d.slice(0, 4)).join(", ");
      return { v: `⚡ ${dates.length}`, look: "power", title: `Power dates on ${when}: ${years} · ${saved}` };
    }
    function lookOf(info, history2) {
      const now = reading.stateOf(info.id);
      if (now === "waiting") return { v: "waiting", look: now, title: "After the matches before it" };
      if (now === "reading") return { v: "⏳", look: now, title: "Reading worldfootball, in a background tab, and FBref…" };
      if (history2) return found2(info, history2);
      const read2 = () => reading.read([jobOf(info)]);
      if (now) return { v: "⚠", look: "wrong", title: WRONG2[now], click: AGAIN.includes(now) ? read2 : () => openByHand(info) };
      const title = "Read all past meetings, from worldfootball in a background tab and from FBref";
      return { v: "read", look: "none", title, click: read2 };
    }
    function fill2(cell, info, history2) {
      const { v, look: look2, title, click } = lookOf(info, history2);
      const props = { "data-v": v, "data-look": look2, title, "aria-label": `${v}: ${title}`, disabled: !click };
      cell.replaceChildren(button("", () => click && click(), props));
    }
    function fillPowerNumber(cell, info, history2) {
      if (!history2 || !history2.ok) return cell.replaceChildren();
      const { id, record } = info;
      const day2 = Number(record.date.slice(8));
      const past = history2.meetings.filter((m) => m.dateStr !== record.date);
      const holder = powerNumber(past, day2, history2.teams);
      cell.title = holder ? "" : `Neither team has won without a loss on day ${day2}`;
      if (!holder) return cell.replaceChildren(el("span", { "data-v": "–" }));
      const { home, away } = shownNames({ id, ...record });
      const name = holder.team === record.home ? home : away;
      const [won, drawn] = [holder.wins, holder.draws].map((list2) => list2.map((m) => `${m.date} ${m.score}`));
      const text3 = `${won.length}W${drawn.length ? ` ${drawn.length}D` : ""}`;
      cell.title = [`Day ${day2}, no losses`, `Won: ${won.join(", ")}`, drawn.length ? `Drawn: ${drawn.join(", ")}` : ""].filter(Boolean).join("\n");
      return cell.replaceChildren(el("b", { "data-v": `${name} ` }), el("span", { "data-v": text3 }));
    }
    function render() {
      renderBar();
      const meetingsOf = savedMeetings();
      scheduleTables().forEach((table2) => {
        renderHeading(table2, meetingsOf);
        table2.querySelectorAll("tr").forEach((row4) => {
          const heading2 = !!row4.closest("thead");
          const onNew = (cell2, column3) => cell2.classList.toggle("fd-power-no", column3 === POWER_NUMBER);
          const [cell, power] = extraCells(row4, { cls: "fd-hist-col", columns: [HISTORY, POWER_NUMBER], heading: heading2, onNew });
          const info = heading2 ? null : infoOf2(row4);
          if (!info || !info.h2hKey) return;
          const history2 = meetingsOf(info.h2hKey);
          fill2(cell, info, history2);
          fillPowerNumber(power, info, history2);
        });
      });
    }
    onVisit(renderBar);
    onChange("worldfootballLists", render);
    onChange("fbrefMeetings", render);
    onChange("worldfootballDays", renderBar);
    return { render };
  }

  // src/pages/match-look.js
  function datesOf(pairKey2) {
    const history2 = savedMeetings()(pairKey2);
    return history2 && history2.ok ? history2.meetings.map((m) => m.dateStr) : [];
  }
  function powerFor(info) {
    const found2 = Power.get(info.h2hKey);
    const { label: label2, dates } = powerOf(info.record.date, datesOf(info.h2hKey));
    if (dates.length && !(found2 && found2.powerDate === label2 && found2.count >= dates.length))
      return { date: label2, count: dates.length, url: matchupPath(info.record.url, info.h2hKey) };
    return found2 && { date: found2.powerDate, count: found2.count, url: found2.url };
  }
  var look = (info) => ({ power: powerFor(info), odds: oddsForInfo(info) });

  // src/pages/day-filter.js
  var HIDDEN = "fd-filtered";
  var DAY_FILTER_CSS = `
.${HIDDEN} { display: none !important; }
.fd-day-filter { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; margin: 10px 0; padding: 8px 12px; font-size: 13px;
    color: ${COLOR.text}; background: ${COLOR.boxGrey}; border: 1px solid ${COLOR.line}; border-radius: 4px; }
.fd-day-filter.fd-on { background: ${COLOR.panelGreenSoft}; border-color: ${COLOR.panelGreen}; }
.fd-day-filter label { display: inline-flex; gap: 6px; align-items: center; margin: 0; }
.fd-day-filter input { width: 64px; padding: 3px 6px; font: inherit; color: ${COLOR.text}; background: #fff; border: 1px solid ${COLOR.line}; border-radius: 4px; }
.fd-day-filter button { padding: 2px 10px; cursor: pointer; ${buttonLook().soft} }
`;
  function fitsFilter({ diff, odds }, wanted) {
    const needsDiff = wanted.diff !== null;
    const needsOdd = wanted.odd !== null;
    if (needsDiff && diff === null || needsOdd && !(odds && odds.home && odds.away)) return null;
    if (needsDiff && Math.round(Math.abs(diff) * 100) < Math.round(wanted.diff * 100)) return false;
    if (!needsOdd) return true;
    const favourite = Math.min(odds.home, odds.away);
    return (needsDiff && diff ? odds[diff > 0 ? "home" : "away"] : favourite) < wanted.odd;
  }
  var typed = (field) => field.valueAsNumber > 0 ? field.valueAsNumber : null;
  function createDayFilter({ infoOf: infoOf2, diffOf, xgComing }) {
    const wanted = { ...read("dayFilter") };
    const field = (name, step) => {
      const input = (
        /** @type {HTMLInputElement} */
        el("input", {
          type: "number",
          min: 0,
          step,
          value: wanted[name] ?? "",
          placeholder: "any",
          on: { input: () => change({ [name]: typed(input) }) }
        })
      );
      return input;
    };
    const fields = { diff: field("diff", 0.1), odd: field("odd", 0.05) };
    const says = el("span", { role: "status" });
    const clear = button("Clear", () => {
      Object.values(fields).forEach((input) => input.value = "");
      change({ diff: null, odd: null });
    });
    const bar2 = el(
      "div",
      { class: "fd-day-filter" },
      el("strong", {}, "Filter"),
      el(
        "label",
        { title: "The difference between both teams’ xG, whichever is better: HxG − AxG without its sign" },
        "xGdiff from",
        fields.diff
      ),
      el("label", { title: "The favourite’s odds; with an xGdiff, those of the team with the better xG" }, "Odd under", fields.odd),
      clear,
      says
    );
    function change(patch) {
      Object.assign(wanted, patch);
      write("dayFilter", { ...wanted });
      apply2();
    }
    function apply2() {
      const first = firstCompetition();
      if (first && !bar2.isConnected) first.before(bar2);
      const on = wanted.diff !== null || wanted.odd !== null;
      const count4 = { all: 0, shown: 0, unknown: 0 };
      scheduleTables().forEach((table2) => {
        let left2 = 0;
        table2.querySelectorAll("tbody tr").forEach((row4) => {
          const info = infoOf2(row4);
          if (!info) return;
          const fits = !on || fitsFilter({ diff: diffOf(info), odds: oddsForInfo(info)?.h2h || null }, wanted);
          row4.classList.toggle(HIDDEN, !fits);
          count4.all += 1;
          if (fits) left2 += 1;
          if (fits === null) count4.unknown += 1;
        });
        count4.shown += left2;
        competitionOf(table2).classList.toggle(HIDDEN, on && !left2);
      });
      bar2.classList.toggle("fd-on", on);
      clear.hidden = !on;
      says.textContent = on ? summary(count4) : "";
    }
    function summary({ all, shown: shown3, unknown }) {
      const needs = [wanted.diff !== null && "xG", wanted.odd !== null && "odds"].filter(Boolean).join(" or ");
      const without = unknown ? ` · ${unknown} hidden without ${needs}` : "";
      return `${shown3} of ${all} games${without}${wanted.diff !== null && xgComing() ? " · xG is still coming…" : ""}`;
    }
    return { apply: apply2 };
  }

  // src/pages/daily.js
  var LOG2 = "[FBref Watchlist]";
  var AHEAD_CSS = `${SPARE_COLUMNS.map((column3) => `body.fd-day-ahead table ${column3}`).join(", ")} { display: none !important; }`;
  function runDaily({ version }) {
    const pageDate = getPageDate();
    if (!pageDate) return;
    usePageFont();
    addStyles(
      "fd-daily-css",
      WATCHLIST_CSS + DIALOG_CSS + ODDS_CSS + HISTORY_CSS + AHEAD_CSS + XG_COLUMNS_CSS + HIDDEN_NAMES_CSS + MATCH_BROWSER_CSS + DAY_FILTER_CSS
    );
    document.body.classList.toggle("fd-day-ahead", !isPastDate(pageDate));
    const stars = createStars({ pageDate, onToggle: toggle, onNote: openNote });
    const { infoOf: infoOf2 } = stars;
    captureFormLinks({ idOf: (tr) => (infoOf2(tr) || {}).id || null });
    const matchBrowser2 = isViewer() ? null : createMatchBrowser();
    const buying = createOddsBuying({ pageDate, onBusy: showBuying, onChange: applyOdds });
    const oddsColumns = createOddsColumns({ infoOf: infoOf2, onPick: (info, label2) => pick(info.id, label2) });
    const xgColumns = createXgColumns({ infoOf: infoOf2, pageDate, onShown: () => filter?.apply() });
    const filter = isPastDate(pageDate) ? null : createDayFilter({ infoOf: infoOf2, diffOf: xgColumns.diffOf, xgComing: xgColumns.coming });
    const hiddenRows = createHiddenRows({ infoOf: infoOf2, onToggle: showNames });
    const history2 = createHistory({ infoOf: infoOf2, pageDate, onRead: () => updateSaved(stars.infos()) });
    const panel = createWatchlistPanel({
      update: (fn) => save(fn(loadWatchlist())),
      onPick: pick,
      onNames: showNames,
      kickOffOf: (id) => stars.infos().find((info) => info.id === id)?.utc || null,
      onNote: showNotes,
      matchBrowser: matchBrowser2,
      strip: () => oddsStrip({ pageDate, status: buying.status(), fetchMissing: buying.fetchMissing, refreshAll: buying.refreshAll }),
      settings: () => settingsView({
        version,
        rerender: () => panel.render(),
        applyOdds,
        applyXg: () => xgColumns.apply(),
        applyNames: showNames,
        back: () => panel.showList(),
        onImported: () => {
          applyOdds();
          showList();
        }
      })
    });
    function showList(list2 = loadWatchlist()) {
      stars.show(new Set(list2.map((m) => m.id)));
      stars.showNotes();
      panel.setCount(list2.length);
      panel.renderIfOpen(list2);
    }
    function showColumns() {
      history2.render();
      oddsColumns.render();
      xgColumns.render();
      hiddenRows.render();
    }
    function showNotes() {
      stars.showNotes();
      panel.renderIfOpen();
    }
    function showNames() {
      showColumns();
      stars.showNotes();
      panel.renderIfOpen();
    }
    function showHeadings() {
      renderHeadingRefresh({
        pageDate,
        busy: buying.status().busy,
        past: isPastDate(pageDate),
        refresh: buying.refreshLeague,
        buy: buying.buyLeague
      });
    }
    function showBuying() {
      showHeadings();
      panel.renderIfOpen();
    }
    function save(list2) {
      saveWatchlist(list2);
      showList(list2);
    }
    function updateSaved(infos) {
      const saved = loadWatchlist();
      const updated = updateMatches(saved, infos, look);
      if (updated) saveWatchlist(updated);
      showList(updated || saved);
    }
    function applyOdds() {
      showColumns();
      showHeadings();
      updateSaved(stars.infos());
    }
    function toggle(info) {
      const { list: list2, added } = toggleMatch(loadWatchlist(), info, look);
      save(list2);
      if (added) buying.offerToEnable(info).catch((err) => console.warn(`${LOG2} Enable a league:`, err));
    }
    function openNote(info) {
      const { home, away } = shownNames({ id: info.id, ...info.record });
      const note = createNoteBox({ id: info.id, kickOff: info.utc, onSaved: showNotes });
      popup(el("div", { class: "fd-note-popup" }, el("h3", {}, `${home} vs ${away}`), note.element), "Your note");
    }
    function pick(id, label2) {
      toggleSelectedOdd(id, label2);
      showColumns();
      panel.renderIfOpen();
    }
    function addStars() {
      const fresh2 = stars.addMissing();
      if (!fresh2.length) return;
      console.log(`${LOG2} Added stars to ${fresh2.length} rows (page date ${pageDate}).`);
      applyOdds();
    }
    if (matchBrowser2) {
      matchBrowser2.start();
      matchBrowser2.onState(() => panel.renderIfOpen());
    }
    showList();
    addStars();
    xgColumns.load(stars.infos()).catch((err) => console.warn(`${LOG2} xGaura:`, err));
    buying.fetchOnOpen();
    onLateTables(addStars);
    onChange("watchlist", (remote) => remote && showList());
    onChange("matchNotes", (remote) => remote && showNotes());
    onChange("selectedOdds", (remote) => {
      if (!remote) return;
      showColumns();
      panel.renderIfOpen();
    });
    onChange("hiddenNames", (remote) => remote && showNames());
    onChange("revealedNames", (remote) => remote && showNames());
    onChange("powerDates", () => updateSaved(stars.infos()));
    onChange("worldfootballLists", () => updateSaved(stars.infos()));
    onChange("fbrefMeetings", () => updateSaved(stars.infos()));
  }

  // src/pages/tabs.js
  var tabs = [];
  function registerTab(tab2) {
    if (!tabs.some((t) => t.id === tab2.id)) tabs.push(tab2);
  }
  var FLOAT_CSS = `
    .fd-float-tab { position: fixed !important; right: 30px !important; bottom: calc(100px + 50px * var(--nth)) !important;
        z-index: ${LAYER.overPage} !important; background: ${COLOR.panelGreen} !important; color: #fff !important; padding: 10px 15px !important;
        border-radius: 5px !important; font-weight: bold !important; text-decoration: none !important;
        box-shadow: 0 4px 8px rgba(0,0,0,0.3) !important; }
`;
  function makeLink(tab2) {
    const a = document.createElement("a");
    a.id = tab2.id;
    a.href = "javascript:void(0)";
    a.textContent = tab2.label;
    a.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const panel = tab2.panelId && document.getElementById(tab2.panelId);
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
      else tab2.open();
      refreshTabs();
    });
    return a;
  }
  var wrapOf = (tab2) => document.getElementById(tab2.wrapId);
  function refreshTabs() {
    const own = document.querySelector("[data-fd-switcher]");
    if (!own) return;
    for (const t of tabs) {
      const w = wrapOf(t);
      if (w) w.classList.toggle("current", !!(t.panelId && document.getElementById(t.panelId)));
    }
  }
  function mountTabs() {
    const todo = tabs.filter((t) => !document.getElementById(t.id));
    if (!todo.length) return;
    const table2 = historyTable();
    const original = fbrefSwitcher();
    if (original) {
      for (const t of todo) {
        const wrap = document.createElement("div");
        wrap.id = t.wrapId;
        wrap.appendChild(makeLink(t));
        original.appendChild(wrap);
      }
      return;
    }
    const spot = switcherSpot(table2);
    if (spot) {
      let own = document.querySelector("[data-fd-switcher]");
      if (!own) {
        own = makeSwitcher();
        own.setAttribute("data-fd-switcher", "1");
        spot.parent.insertBefore(own, spot.before);
      }
      for (const t of todo) {
        const wrap = document.createElement("div");
        wrap.id = t.wrapId;
        const a = makeLink(t);
        a.className = SWITCHER_LINK;
        wrap.appendChild(a);
        own.appendChild(wrap);
      }
      refreshTabs();
      new MutationObserver(refreshTabs).observe(document.body, { childList: true, subtree: true });
      return;
    }
    addStyles("fd-tabs-css", FLOAT_CSS);
    todo.forEach((t, i) => {
      const a = makeLink(t);
      a.className = "fd-float-tab";
      a.style.setProperty("--nth", String(i));
      document.body.appendChild(a);
    });
  }

  // src/pages/kick-offs.js
  var xGaurasGame = (game) => keptXgGame({ ...game, utc: game.utc || keptKickOff(game)?.utc });
  function kickOffsOf(game) {
    const odds = keptKickOff(game);
    return kickOffTimes([
      // Its age is told: a match moved since then still has the old time.
      { source: odds ? `odds site (fetched ${ago(odds.at)} ago)` : "", utc: odds && odds.utc },
      { source: "FBref", utc: game.utc },
      { source: "xGaura", utc: xGaurasGame(game)?.game.t }
    ]);
  }
  function xgOf(game) {
    const found2 = xGaurasGame(game);
    return found2 && { home: found2.home, away: found2.away };
  }

  // src/domain/meetings-summary/over-under.js
  var ORDINARY = 2.69;
  var PULL = 20;
  var CLEAR2 = 0.55;
  function chanceOver(line2, goals) {
    let chance = Math.exp(-goals);
    let upTo = chance;
    for (let n2 = 1; n2 < line2; n2++) {
      chance *= goals / n2;
      upTo += chance;
    }
    return 1 - upTo;
  }
  function overUnder(meetings2, date) {
    const totals = meetings2.filter((m) => m.goals && m.dateStr < date).map(({ goals: [home, away] }) => home + away);
    const games = totals.length;
    if (!games) return null;
    const sum2 = totals.reduce((a, b) => a + b, 0);
    const expected = (sum2 + PULL * ORDINARY) / (games + PULL);
    const over = Object.fromEntries([1.5, 2.5, 3.5].map((line2) => [line2, chanceOver(line2, expected)]));
    const pick = over[2.5] >= CLEAR2 ? "over" : 1 - over[2.5] >= CLEAR2 ? "under" : null;
    return { games, average: sum2 / games, expected, over, pick };
  }

  // src/domain/meetings-summary/goals-pick.js
  var GOALS_PICK_CSS = `
.fd-goals-pick{border-left:3px solid ${COLOR.panelGreen};border-radius:5px;background:${COLOR.pickTint};padding:4px 8px;font-size:12px;line-height:1.35;cursor:help}
.fd-goals-pick small{display:block;color:${COLOR.quiet};text-transform:uppercase;letter-spacing:.04em;font-size:11px}
#fd-form .fd-goals-pick{width:fit-content;margin-top:8px}
`;
  var percent2 = (chance) => `${Math.round(chance * 100)}%`;
  function hint2({ games, average, expected, over }) {
    return [
      `Average of ${games} earlier ${games === 1 ? "meeting" : "meetings"}: ${average.toFixed(2)} goals`,
      `Pulled towards an ordinary match (2.69): ${expected.toFixed(2)}; the fewer meetings, the more`,
      `Over 1.5: ${percent2(over[1.5])} · over 2.5: ${percent2(over[2.5])} · over 3.5: ${percent2(over[3.5])}`,
      "A second opinion: on past matches such a pick was right about as often as the odds said, not more."
    ].join("\n");
  }
  function goalsPick(table2, date) {
    addStyles("fd-goals-pick-css", GOALS_PICK_CSS);
    const element = el("span", { class: "fd-goals-pick" });
    let final = null;
    function verdict2(pick) {
      if (!final || !pick) return "H2H average";
      const isOver = final[0] + final[1] > 2.5;
      return pick === "over" === isOver ? "H2H correct ✓" : "H2H wrong ×";
    }
    function draw() {
      const found2 = overUnder(matchHistory(table2).meetings, date);
      element.hidden = !found2;
      if (!found2) return;
      const { over, pick } = found2;
      element.title = hint2(found2);
      element.replaceChildren(
        el("small", {}, verdict2(pick)),
        ...pick === "over" ? [el("b", {}, "Over 2.5"), ` ${percent2(over[2.5])}`] : [],
        ...pick === "under" ? [el("b", {}, "Under 2.5"), ` ${percent2(1 - over[2.5])}`] : [],
        ...pick ? [] : [`No clear pick (over 2.5: ${percent2(over[2.5])})`]
      );
    }
    draw();
    onHistoryChange(draw);
    return {
      element,
      grade(score) {
        final = score;
        draw();
      }
    };
  }

  // src/domain/meetings-summary/average.js
  var AVERAGE_CSS = `
#fd-form .fd-h2h-avg{margin-top:10px}
#fd-form .fd-h2h-v{min-width:42px;font-variant-numeric:tabular-nums}
#fd-form .fd-h2h-new{margin-left:auto;padding-left:10px;border-left:3px solid ${COLOR.panelGreen};color:${COLOR.panelGreen};white-space:nowrap}
#fd-form .fd-h2h-new b{margin-right:6px}
#fd-form .fd-h2h-h .fd-h2h-newhead{color:${COLOR.panelGreen};font-weight:bold}
`;
  function goalAverages(meetings2) {
    const played = meetings2.filter((m) => m.goals);
    const goals = /* @__PURE__ */ new Map();
    for (const { home, away, goals: g } of played) {
      goals.set(home, (goals.get(home) || 0) + g[0]);
      goals.set(away, (goals.get(away) || 0) + g[1]);
    }
    const games = played.length;
    return { games, teams: [...goals].map(([name, g]) => ({ name, goals: g, avg: g / games })) };
  }
  function averageBlock(meetings2, { teams: order, home }, older = null) {
    const { games, teams } = goalAverages(meetings2);
    const head = el(
      "div",
      { class: "fd-form-h fd-h2h-h" },
      "Head-to-head average",
      el("small", {}, games ? `FBref table · ${games} meeting${games === 1 ? "" : "s"}` : "FBref table"),
      older ? el("small", { class: "fd-h2h-newhead" }, `with worldfootball · ${games + older.extra.games} meetings`) : null
    );
    if (!games && !older)
      return el(
        "div",
        { class: "fd-h2h-avg" },
        head,
        el("p", { class: "fd-form-note" }, "No past meetings in FBref’s head-to-head table.")
      );
    const shown3 = games ? teams : older.extra.teams.map((t) => ({ name: t.name, goals: 0, avg: 0 }));
    const place2 = ({ name }) => order.includes(name) ? order.indexOf(name) : order.length;
    const inOrder = [...shown3].sort((a, b) => place2(a) - place2(b));
    const both = teams.reduce((s, t) => s + t.goals, 0);
    const more = (name) => older ? older.extra.teams.find((x) => x.name === name) : null;
    const allGames = older ? games + older.extra.games : games;
    const allBoth = older ? both + older.extra.teams.reduce((s, t) => s + t.goals, 0) : both;
    return el(
      "div",
      { class: "fd-h2h-avg" },
      head,
      inOrder.map(
        (t) => el(
          "div",
          { class: "fd-form-row fd-h2h-row" },
          el("span", { class: "fd-form-team" }, el("span", { class: homeClass(t.name === home) }, t.name)),
          el("b", { class: "fd-h2h-v", title: `${t.goals} goals in ${games} meetings` }, games ? t.avg.toFixed(2) : "–"),
          el("span", { class: "fd-form-sum" }, games ? `goals per game (${t.goals} in ${games})` : "no meetings on FBref"),
          more(t.name) ? el(
            "span",
            { class: "fd-h2h-new", title: `FBref's table plus ${older.added} older meetings from worldfootball` },
            el("b", {}, ((t.goals + more(t.name).goals) / allGames).toFixed(2)),
            `(${t.goals + more(t.name).goals} in ${allGames})`
          ) : null
        )
      ),
      el(
        "div",
        { class: "fd-form-note" },
        games ? `Both teams: ${(both / games).toFixed(2)} goals per game.` : "Both teams: no meetings on FBref",
        older ? el("span", { class: "fd-h2h-newhead" }, ` · with worldfootball: ${(allBoth / allGames).toFixed(2)}`) : null
      )
    );
  }

  // src/domain/meetings-summary/scorebox.js
  var SCOREBOX_CSS = `
.fd-sb-line{position:relative}
.fd-sb-new{position:absolute;left:50%;margin-left:64px;white-space:nowrap;text-align:left;font-weight:bold;color:${COLOR.panelGreen};border-left:3px solid ${COLOR.panelGreen};padding-left:8px}
.fd-sb-note{font-size:12px;color:${COLOR.panelGreen};margin-top:4px}
`;
  function sideOf2(name, teams) {
    const i = teams.indexOf(name);
    if (i >= 0) return i;
    return bestSimilarity([name], teams[0]) >= bestSimilarity([name], teams[1]) ? 0 : 1;
  }
  var meetings = (n2) => `${n2} meeting${n2 === 1 ? "" : "s"}`;
  var LABEL2 = { w: ["win", "wins"], d: ["draw", "draws"], l: ["loss", "losses"], goals: ["goal", "goals"] };
  var count3 = (n2, kind) => `${n2} ${LABEL2[kind][n2 === 1 ? 0 : 1]}`;
  var figure = (text3, title) => el("span", { class: "fd-sb-new", title }, text3);
  function besideCounts(counts, extra, added) {
    for (const { line: line2, kind, n: fbref } of counts) {
      const n2 = fbref + extra[kind];
      line2.classList.add("fd-sb-line");
      line2.append(figure(count3(n2, kind), `FBref: ${fbref} · with ${added} older meetings from worldfootball: ${n2}`));
    }
  }
  function besideNothing(box2, extra, added) {
    const title = `From ${meetings(added)} on worldfootball; FBref has none`;
    for (const kind of ["w", "d", "l", "goals"])
      box2.append(el("div", { class: "fd-sb-line fd-sb-own" }, " ", figure(count3(extra[kind], kind), title)));
  }
  function renderScoreboxSide(totals) {
    document.querySelectorAll(".fd-sb-new, .fd-sb-own, .fd-sb-note").forEach((n2) => n2.remove());
    document.querySelectorAll(".fd-sb-line").forEach((n2) => n2.classList.remove("fd-sb-line"));
    if (!totals) return;
    const { boxes, meta } = readScorebox();
    if (!boxes.length) return;
    for (const { box: box2, name, counts } of boxes) {
      const extra = totals.extra.teams[sideOf2(name, totals.teams)];
      if (counts.length) besideCounts(counts, extra, totals.added);
      else besideNothing(box2, extra, totals.added);
    }
    const own = boxes.some((b) => !b.counts.length);
    if (meta)
      meta.append(
        el(
          "div",
          { class: "fd-sb-note" },
          own ? `Green-bar figures: ${meetings(totals.added)} from worldfootball, FBref has none (saved ${localDay(totals.savedAt)}).` : `Green-bar figures: FBref's totals plus ${totals.added} older meeting${totals.added === 1 ? "" : "s"} from worldfootball (saved ${localDay(totals.savedAt)}).`
        )
      );
  }

  // src/domain/meetings-summary/tally.js
  function tally(entries2, names) {
    const t = names.map((name) => ({ name, w: 0, d: 0, l: 0, goals: 0 }));
    const by = new Map(t.map((x) => [x.name, x]));
    let games = 0;
    for (const e of entries2) {
      const H = by.get(e.home);
      const A = by.get(e.away);
      if (!e.goals || !H || !A || H === A) continue;
      const [h, a] = e.goals;
      games++;
      H.goals += h;
      A.goals += a;
      if (h > a) {
        H.w++;
        A.l++;
      } else if (h < a) {
        A.w++;
        H.l++;
      } else {
        H.d++;
        A.d++;
      }
    }
    return { games, teams: t };
  }

  // src/domain/meetings-summary/summary.js
  function olderTotals({ teams, older, include, saved }) {
    if (!include || !older.length) return null;
    return { teams, extra: tally(older, teams), added: older.length, savedAt: saved.list.at };
  }
  function showSummary({ box: box2, table: table2 }) {
    addStyles("fd-h2h-css", AVERAGE_CSS + SCOREBOX_CSS);
    let shown3 = null;
    const draw = () => {
      try {
        const history2 = matchHistory(table2);
        const older = olderTotals(history2);
        const next = averageBlock(history2.fbref, history2, older);
        if (shown3 && shown3.isConnected) shown3.replaceWith(next);
        else box2.append(next);
        shown3 = next;
        renderScoreboxSide(older);
      } catch (err) {
        console.warn("[FBref Tools] Head-to-head average:", err);
      }
    };
    draw();
    onHistoryChange(draw);
  }

  // src/domain/venue-record/draw.js
  var WEIGHTED_HINT = "The same matches in percent, newer ones counting more (weights as in the Form score)";
  var matches2 = (count4) => `${count4} ${count4 === 1 ? "match" : "matches"}`;
  var lastText = (count4) => count4 === 1 ? "last match" : `last ${count4} matches`;
  var sameText = (count4) => count4 ? matches2(count4) : "no matches at this venue";
  var CLASSES = ["fd-team-a", "fd-team-b", "fd-drawn"];
  var three = (texts, first = "") => texts.map((s, i) => `<strong class="${CLASSES[i]} ${i ? "" : first}">${s}</strong>`).join("");
  function row2(name, which, { wins, draws, weighted }) {
    const shares = weighted ? [...weighted.wins, weighted.draws].map((n2) => `${n2}%`) : ["–", "–", "–"];
    return `
                <div class="fd-vr-row">
                    <span><strong>${name}</strong> <span class="fd-muted">(${which})</span></span>
                    ${three([...wins, draws])}
                    ${three(shares, "fd-vr-right")}
                </div>`;
  }
  function recordHTML({ same, all, selected, missing, host }, teams, home = null) {
    const names = [esc(teams[0]), esc(teams[1]), "Draw"];
    const house = homeClass(home === teams[0]);
    return `
            <div class="fd-vr">
                <span></span><span class="fd-vr-head">Count</span>
                <span class="fd-vr-head fd-vr-right" title="${WEIGHTED_HINT}">Weighted (experimental)</span>
                <span></span>${three(names, house)}${three(names, `fd-vr-right ${house}`)}
                ${same ? row2("Same venue", sameText(same.count), same) : ""}
                ${row2("All venues", lastText(all.count), all)}
                ${selected ? row2("Selected venue", matches2(selected.count), selected) : ""}
            </div>
            ${missing ? `<div class="fd-vr-note fd-muted">Not counted: ${matches2(missing)} hosted by ${esc(host)}, for which FBref gives no venue.</div>` : ""}`;
  }

  // src/domain/venue-record/record.js
  var wordsOf2 = (venue) => venue.normalize("NFD").replace(/[\u0300-\u036f.'’`]/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  var SPARE = new Set("the of de do da del stadium stadion stadio stade estadio estadi".split(" "));
  var nameOf2 = (venue) => wordsOf2(venue).join(" ");
  var coreOf = (venue) => wordsOf2(venue).filter((word) => !SPARE.has(word)).join(" ");
  function atVenue(meetings2, venue, host) {
    const [name, core] = [nameOf2(venue), coreOf(venue)];
    const isThere = (m) => nameOf2(m.venue) === name || m.home === host && core !== "" && coreOf(m.venue) === core;
    return meetings2.filter((m) => m.venue && isThere(m));
  }
  var withoutVenue = (meetings2, host) => meetings2.filter((m) => m.home === host && !m.venue);
  var LAST = 5;
  var lastMeetings = (meetings2) => [...meetings2].sort((a, b) => b.time - a.time).slice(0, LAST);
  var NEWEST = 7;
  var OLDEST = 3;
  var weightOf = (i, n2) => n2 === 1 ? NEWEST : NEWEST - (NEWEST - OLDEST) * i / (n2 - 1);
  function recordOf(meetings2, teams) {
    const newestFirst = [...meetings2].sort((a, b) => b.time - a.time);
    const weights = newestFirst.map((_, i) => weightOf(i, newestFirst.length));
    const sum2 = (numbers) => numbers.reduce((a, b) => a + b, 0);
    const wonBy = (winner) => meetings2.filter((m) => m.winner === winner).length;
    const share = (winner) => Math.round(100 * sum2(weights.filter((_, i) => newestFirst[i].winner === winner)) / sum2(weights));
    return {
      count: meetings2.length,
      wins: teams.map(wonBy),
      draws: wonBy("Draw"),
      weighted: meetings2.length ? { wins: teams.map(share), draws: share("Draw") } : null
    };
  }

  // src/domain/venue-record/styles.js
  var BOX = "#fd-venue-record";
  var HIGHLIGHT = { light: "#ff8", dark: "#45431c" };
  function injectStyles2(t) {
    addStyles(
      "fd-venue-record-css",
      `${paperPanel(BOX, t)}
        ${BOX} { margin: 0 0 10px; padding: 10px 12px; line-height: 1.45; }
        ${BOX} .fd-vr-title { margin: 0 0 6px; ${titleLook(panelGreens(t.dark))} }
        ${BOX} .fd-vr-title span { font-size: 13px; font-weight: normal; }
        ${BOX} .fd-vr-paper { overflow-x: auto; padding: 10px; background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; }
        ${BOX} .fd-vr-note { margin-top: 6px; font-size: 12px; }
        ${BOX} .fd-muted { color: ${t.muted}; }
        ${BOX} .fd-team-a { color: ${t.teamA}; }
        ${BOX} .fd-team-b { color: ${t.teamB}; }
        ${BOX} .fd-drawn { color: ${t.draw}; }
        ${BOX} .fd-vr { display: grid; grid-template-columns: repeat(7, max-content); text-align: center; }
        ${BOX} .fd-vr-row { display: contents; }
        ${BOX} .fd-vr > :not(.fd-vr-row), ${BOX} .fd-vr-row > * { padding: 5px 12px; }
        ${BOX} .fd-vr-row > * { border-top: 1px solid ${t.border}; }
        ${BOX} .fd-vr-row > span { padding-left: 6px; text-align: left; }
        ${BOX} .fd-vr-row:hover > * { background: ${t.dark ? HIGHLIGHT.dark : HIGHLIGHT.light}; }
        ${BOX} .fd-vr-head { grid-column: span 3; color: ${t.muted}; font-size: 12px; }
        ${BOX} .fd-vr .fd-vr-right { border-left: 1px solid ${t.border}; }`
    );
  }

  // src/domain/venue-record/box.js
  var HINT = "Who won the matches at the venue of this match (all of them), and the last ones at all venues. Selected venue: the rows left by “Show Only Selected Rows”, e.g. when the ground had another name.";
  function keepWidth(box2) {
    const observer = new ResizeObserver(([{ target }]) => {
      const { width } = target.getBoundingClientRect();
      if (width) box2.style.maxWidth = `${width}px`;
    });
    return (table2) => {
      observer.disconnect();
      observer.observe(table2);
    };
  }
  function showVenueRecord(table2, date) {
    const { fbref, teams, home } = matchHistory(table2);
    if (!fbref.length) return;
    injectStyles2(readTheme(table2));
    const ground = date ? groundOn(table2, date) : null;
    const known2 = {
      same: ground && recordOf(atVenue(fbref, ground.venue, ground.host), teams),
      all: recordOf(lastMeetings(fbref), teams),
      missing: ground ? withoutVenue(fbref, ground.host).length : 0,
      host: ground && ground.host
    };
    const numbers = el("div", { class: "fd-vr-paper" });
    function draw() {
      const picked = (selectedMatches(table2) || []).map(meeting).filter(Boolean);
      numbers.innerHTML = recordHTML({ ...known2, selected: picked.length ? recordOf(picked, teams) : null }, teams, home);
    }
    draw();
    onSelection(table2, draw);
    const venue = ground && el("span", { class: "fd-muted" }, ` · ${ground.venue}`);
    const title = el("div", { class: "fd-vr-title", title: HINT }, "Venue Record", venue);
    const box2 = el("div", { id: "fd-venue-record", class: ON_TABLE }, title, numbers);
    const follow = keepWidth(box2);
    onHistoryTab(table2, (shown3) => {
      shown3.before(box2);
      follow(shown3);
    });
  }

  // src/pages/matchup-names.js
  var HIDDEN2 = "fd-names-hidden";
  var SILENT = ".fd-fm, .fd-xg-n";
  var MUTE = ".fa-place .fa-note";
  function matchOf2(game, table2) {
    if (game) return { id: game.matchId || `${game.date}|${keyFromHref(location.pathname)}`, ...game };
    const [home, away] = matchHistory(table2).teams;
    const date = todayISO();
    return { id: `${date}|${keyFromHref(location.pathname)}`, date, home, away };
  }
  function swapsFor(match, shown3, table2) {
    const own = [
      [match.home, ...match.homeNames || []],
      [match.away, ...match.awayNames || []]
    ].map(withAliases);
    const shorts = shortNames(match.homeNames || [match.home], match.awayNames || [match.away]);
    const { names, venues } = tellingTexts(table2);
    const { saved } = matchHistory(table2);
    const others = [...names, ...saved ? saved.list.teams.map((t) => t.name) : []];
    const codeFor = (name) => bestSimilarity(own[0], name) >= bestSimilarity(own[1], name) ? shown3.home : shown3.away;
    return [
      ...venues.map((venue) => [venue, "–"]),
      ...others.map((name) => [name, codeFor(name)]),
      [shorts[0], shown3.home],
      [shorts[1], shown3.away],
      ...own[0].map((name) => [name, shown3.home]),
      ...own[1].map((name) => [name, shown3.away])
    ];
  }
  function hideMatchupNames({ game, table: table2, eyeBefore, onEye }) {
    const match = matchOf2(game, table2);
    const title = document.title;
    let cover = null;
    let eye = null;
    function hide() {
      const swap = swapper(swapsFor(match, shownNames(match), table2));
      cover = createCover({ swap, silent: SILENT, mute: MUTE, muted: "The place found is hidden with the names." });
      cover.start();
      document.title = swap(title);
    }
    function show() {
      if (cover) cover.stop();
      cover = null;
      document.title = title;
    }
    function update() {
      addStyles("fd-hidden-names-css", `${HIDDEN_NAMES_CSS} .${HIDDEN2} ${TEAM_PICTURES} { visibility: hidden !important; }`);
      const hidden = isHidden(match.id);
      document.documentElement.classList.toggle(HIDDEN2, hidden);
      show();
      if (hidden) hide();
      if (eye) eye.remove();
      eye = isHiding() ? eyeButton(hidden, toggle) : null;
      if (eye) eyeBefore.before(eye);
    }
    function toggle() {
      toggleNames(match.id);
      update();
      onEye();
    }
    if (isHiding()) update();
    onChange("hiddenNames", (remote) => remote && update());
    onChange("revealedNames", (remote) => remote && isHiding() && update());
  }

  // src/pages/matchup-note.js
  function matchupNote(game, star) {
    if (!star) return null;
    const note = createNoteBox({ id: game.matchId, kickOff: game.utc, onSaved: ({ isNew }) => isNew && star.add() });
    onChange("matchNotes", (remote) => remote && note.update());
    onChange("hiddenNames", (remote) => remote && note.update());
    onChange("revealedNames", (remote) => remote && note.update());
    return note;
  }

  // src/pages/matchup-star.js
  function infoOf(game, table2) {
    const { matchId, date, home, away, women } = game;
    const row4 = readUpcoming(table2).find((u) => u.date === date);
    const url = location.origin + location.pathname;
    const record = { date, comp: matchId.split("|")[1] || "", home, away, time: row4 ? row4.localTime : "", score: "", notes: "", url };
    const league2 = Odds.leagueForComp(game.compId);
    return {
      ...game,
      id: matchId,
      record: women ? { ...record, women: true } : record,
      h2hKey: keyFromHref(location.pathname),
      leagueKey: league2 ? league2.key : null
    };
  }
  function matchupStar(game, table2) {
    if (!game || !game.matchId) return null;
    const isSaved = () => loadWatchlist().some((m) => m.id === game.matchId);
    const show = () => fillStar(star, isSaved());
    const toggle = () => {
      saveWatchlist(toggleMatch(loadWatchlist(), infoOf(game, table2), look).list);
      show();
    };
    const star = starButton(toggle);
    show();
    onChange("watchlist", (remote) => remote && show());
    return {
      element: star,
      add: () => {
        if (!isSaved()) toggle();
      }
    };
  }

  // src/pages/matchup-box.js
  var FRAME_CSS = `
#fd-h2h-boxes{position:relative;left:var(--fd-shift,0);display:flex;flex-wrap:wrap;gap:12px;border:1px solid ${COLOR.line};border-top:3px solid var(--fd-accent);border-radius:6px;${LIGHT_PAPER}color:${COLOR.text};padding:6px 12px 8px;margin:10px 0;font-size:13px;max-width:1180px}
#fd-h2h-boxes .fd-note{margin-top:8px;padding-top:7px;border-top:1px solid ${COLOR.rowLine}}
`;
  function gameOfPage(links, table2) {
    const women = isWomenMatchup(table2);
    if (links && (links.utc || links.date)) {
      const side = (t) => [t.name, fullNameOfPath(t.path)].filter(Boolean);
      return {
        utc: links.utc,
        home: links.home.name,
        away: links.away.name,
        homeNames: side(links.home),
        awayNames: side(links.away),
        compId: links.compId || null,
        date: links.date || null,
        matchId: links.matchId || null,
        women
      };
    }
    const up = nextGame(readUpcoming(table2), todayISO());
    return up ? {
      utc: up.utc,
      home: up.home,
      away: up.away,
      homeNames: up.homeNames,
      awayNames: up.awayNames,
      compId: up.compId,
      date: up.date,
      women
    } : null;
  }
  function fixturesLink(game) {
    const date = game && game.date || todayISO();
    const href = FBREF + dayPath(date);
    return el(
      "a",
      {
        class: "fd-form-fixtures",
        href,
        title: `All matches on ${localDate(date)} · last ${FORM_GAMES} results, newest on the right, all competitions`,
        on: {
          click: (e) => {
            if (!isViewer() || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            const to = (
              /** @type {HTMLAnchorElement} */
              e.currentTarget.href
            );
            const goHere = () => location.assign(to);
            askMatchesPageToShow(to).then((shown3) => shown3 || goHere(), goHere);
          }
        }
      },
      "Other fixtures"
    );
  }
  function alignLeft(box2, area) {
    const to = area.getBoundingClientRect();
    if (to.width) box2.style.setProperty("--fd-shift", `${to.left - box2.getBoundingClientRect().left}px`);
  }
  function showMatchupBox() {
    if (document.getElementById("fd-h2h-boxes")) return;
    const table2 = historyTable();
    if (!table2) return;
    keepPageMeetings(table2);
    const links = linksOfPage();
    const game = gameOfPage(links, table2);
    if (game) putHomeFirst(table2, game);
    addStyles("fd-form-css", FRAME_CSS + HOME_TEAM_CSS + MATCH_DAY_CSS + FORM_CSS + STAR_CSS + NOTES_CSS + XG_CARD_CSS);
    const fixtures = fixturesLink(game);
    const form = formPart(links, fixtures);
    const box2 = el("div", { id: "fd-h2h-boxes" }, form);
    blockOf(table2).before(box2);
    alignLeft(box2, table2.parentElement);
    box2.style.setProperty("--fd-accent", readTheme(table2).accent);
    const star = matchupStar(game, table2);
    const note = matchupNote(game, star);
    try {
      hideMatchupNames({ game, table: table2, eyeBefore: fixtures, onEye: () => note && note.update() });
    } catch (err) {
      console.error("[FBref Tools] Hiding the team names failed:", err);
    }
    try {
      showVenueRecord(table2, game && game.date);
    } catch (err) {
      console.error("[FBref Tools] Venue Record failed:", err);
    }
    const day2 = game && game.date ? matchDayPart(table2, game.date) : null;
    const pick = game && game.date ? goalsPick(table2, game.date) : null;
    const below = [day2, note && note.element].filter(Boolean);
    showXgCard(box2, game, { star: star && star.element, pick, below }).catch((err) => console.warn("[FBref Tools] xGaura card:", err));
    showSummary({ box: form, table: table2 });
    if (pick && !pick.element.isConnected) form.append(pick.element);
    form.append(...below.filter((part) => !part.isConnected));
  }

  // src/pages/matchup.js
  function registerTabs() {
    registerTab({ id: "fd-btn", wrapId: "fd-tab-wrap", label: "Analyze", panelId: "fd-dashboard", open: openDayNumbers });
    registerTab({
      id: "fd-astro-btn",
      wrapId: "fd-astro-wrap",
      label: "Astro",
      panelId: "fd-astro",
      open: () => openAstroPanel(kickOffsOf, xgOf)
    });
  }
  function openIfReturning() {
    if (location.hash !== RETURN_HASH) return;
    history.replaceState(null, "", location.pathname + location.search);
    openDayNumbers();
    const dash = document.getElementById("fd-dashboard");
    if (dash) dash.scrollIntoView({ block: "start" });
    refreshTabs();
  }
  function runMatchup() {
    usePageFont();
    const start = () => {
      registerTabs();
      mountTabs();
      try {
        showMatchupBox();
      } catch (err) {
        console.error("[FBref Tools] Recent form failed:", err);
      }
      openIfReturning();
    };
    if (document.readyState === "complete" || document.readyState === "interactive") {
      start();
    } else {
      window.addEventListener("load", start);
    }
  }

  // src/pages/worldfootball.js
  var LOG3 = "[FBref Tools · worldfootball]";
  var BUTTON = buttonLook();
  var CSS = `
    #fd-wf-bar { position: fixed; left: 16px; bottom: 16px; z-index: ${LAYER.overPage}; max-width: min(560px, calc(100vw - 32px));
        background: #fff; color: ${COLOR.text}; border: 1px solid ${COLOR.greenLine}; border-left: 4px solid ${COLOR.panelGreen}; border-radius: 6px;
        box-shadow: 0 6px 18px rgba(0,0,0,.18); padding: 10px 34px 10px 12px; font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    #fd-wf-bar b { color: ${COLOR.panelGreen}; }
    #fd-wf-bar .fd-wf-row { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-top: 6px; }
    #fd-wf-bar .fd-wf-btn { display: inline-block; font: inherit; cursor: pointer; padding: 3px 9px; text-decoration: none;
        ${BUTTON.solid} }
    #fd-wf-bar .fd-wf-btn:hover { background: ${COLOR.panelGreenHover}; }
    #fd-wf-bar .fd-wf-btn.fd-wf-soft { ${BUTTON.soft} }
    #fd-wf-bar .fd-wf-x { position: absolute; top: 4px; right: 6px; border: 0; background: none; font-size: 16px; cursor: pointer; color: ${COLOR.quiet}; }
    #fd-wf-bar .fd-wf-warn { ${WRONG} }
    #fd-wf-bar .fd-wf-picks { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; max-height: 40vh; overflow-y: auto; }
    #fd-wf-bar .fd-wf-pick { text-align: left; font: inherit; padding: 4px 8px; border: 1px solid ${COLOR.greenLine}; border-radius: 4px;
        background: ${COLOR.greenTint}; color: ${COLOR.text}; cursor: pointer; }
    #fd-wf-bar .fd-wf-pick:hover { border-color: ${COLOR.panelGreen}; background: ${COLOR.panelGreenSoft}; }
    #fd-wf-bar .fd-wf-pick small { color: ${COLOR.quiet}; }
    .fd-wf-target { outline: 3px solid ${COLOR.panelGreen} !important; outline-offset: 2px; border-radius: 3px; }
`;
  function bar(...children) {
    addStyles("fd-wf-style", CSS);
    const old = document.getElementById("fd-wf-bar");
    if (old) old.remove();
    const b = el(
      "div",
      { id: "fd-wf-bar", role: "status" },
      button("×", () => b.remove(), { class: "fd-wf-x", title: "Close" }),
      ...children
    );
    document.body.append(b);
    return b;
  }
  var backLink = (p) => el(
    "a",
    { class: "fd-wf-btn fd-wf-soft", href: "https://fbref.com" + p.fbrefUrl },
    `← Back to FBref${p.teams.length ? ` (${p.teams.join(" v ")})` : ""}`
  );
  var row3 = (...content) => el("div", { class: "fd-wf-row" }, ...content);
  var h2hPageOf = (game) => `${game.u}head-to-head/`;
  function runDay() {
    const { date, games } = readDayPage();
    if (!date || !games.length) {
      noteVisit({ problem: pageProblem() });
      console.info(`${LOG3} No games read on this page.`);
      return;
    }
    const total = saveDay(date, games);
    noteVisit({ count: games.length });
    console.info(`${LOG3} Saved ${games.length} games for ${date} (${total} that day).`);
    const detour = currentWorldfootballDetour();
    const lookingFor = detour && detour.teams.length === 2 && detour.date;
    if (!lookingFor) return showSaved(date, games, detour);
    const game = findGame(detour, games);
    if (game) showFound(game, detour);
    else askWhichGame(date, games, detour);
  }
  function showSaved(date, games, detour) {
    const saved = `saved ${games.length} games for ${dottedDate(date)}. FBref head-to-head pages can now link to them.`;
    bar(el("span", {}, el("b", {}, "FBref Tools: "), saved), detour ? row3(backLink(detour)) : null);
  }
  function showFound(game, detour) {
    saveWorldfootballDetour({ ...detour, wfMatchId: game.id });
    const onPage = document.querySelector(`div.match[data-match_id="${game.id}"]`);
    onPage?.classList.add("fd-wf-target");
    onPage?.scrollIntoView({ block: "center" });
    bar(
      el("div", {}, el("b", {}, "FBref Tools: "), `found ${game.h} – ${game.a}.`),
      row3(el("a", { class: "fd-wf-btn", href: h2hPageOf(game) }, "Open head-to-head →"), backLink(detour))
    );
  }
  function askWhichGame(date, games, detour) {
    const picks = candidateGames(detour, games);
    const near2 = [addDays(detour.date, -1), addDays(detour.date, 1)].filter((d) => d !== date);
    bar(
      el("div", { class: "fd-wf-warn" }, `⚠ Couldn't recognise ${detour.teams.join(" v ")} in the ${dottedDate(date)} list.`),
      picks.length ? pickList(picks, detour) : null,
      row3(
        near2.map((d) => el("a", { class: "fd-wf-btn fd-wf-soft", href: `/matches-today/dn${d}/` }, `Try ${dottedDate(d)}`)),
        backLink(detour)
      )
    );
  }
  function pickList(picks, detour) {
    const time = detour.utc && localClock(detour.utc);
    const kickOff = time ? ` (kick-off ${time})` : "";
    const pick = (game) => el(
      "button",
      { class: "fd-wf-pick", type: "button", on: { click: () => choose(game, detour) } },
      `${game.h} – ${game.a} `,
      el("small", {}, game.c)
    );
    return el(
      "div",
      {},
      el("div", {}, `Is it one of these${kickOff}? Your pick is remembered.`),
      el("div", { class: "fd-wf-picks" }, picks.map(pick))
    );
  }
  function choose(game, detour) {
    learnAlias(detour.teams[0], game.names.home);
    learnAlias(detour.teams[1], game.names.away);
    saveWorldfootballDetour({ ...detour, wfMatchId: game.id });
    location.href = h2hPageOf(game);
  }
  function sameTeams([a, b], teams) {
    const [x, y] = teams;
    return pairTeams({ home: withAliases([a]), away: withAliases([b]) }, { home: [x.name], away: [y.name] }).lo >= BOTH_TEAMS;
  }
  function runH2H() {
    const h = readH2HPage();
    if (!h.teams || !h.matches.length) {
      noteVisit({ problem: pageProblem() });
      console.info(`${LOG3} No meetings read on this page.`);
      bar(el("span", { class: "fd-wf-warn" }, "⚠ FBref Tools: no past meetings found on this page."));
      return;
    }
    const p = currentWorldfootballDetour();
    const sameGame = p && (p.wfMatchId && p.wfMatchId === h.matchId || p.teams.length === 2 && sameTeams(p.teams, h.teams));
    saveHistory(h, sameGame ? p.pairKey : null);
    noteVisit({ count: h.matches.length });
    const span = `${h.matches[h.matches.length - 1].date.slice(0, 4)}–${h.matches[0].date.slice(0, 4)}`;
    console.info(`${LOG3} Saved ${h.matches.length} meetings (${span}).`);
    bar(
      el(
        "div",
        {},
        el("b", {}, "FBref Tools: "),
        `saved ${h.matches.length} meetings of ${h.teams[0].name} and ${h.teams[1].name} (${span}).`
      ),
      ...wayBack(p, sameGame, h)
    );
  }
  function wayBack(p, sameGame, h) {
    if (!p) return [el("div", {}, "They'll be used on the FBref head-to-head page for these teams.")];
    if (sameGame) return [row3(Object.assign(backLink(p), { className: "fd-wf-btn" }))];
    const use = () => {
      saveHistory(h, p.pairKey);
      location.href = backLink(p).href;
    };
    const [home, away] = p.teams;
    const question = home ? `Is this ${home} v ${away}, the game you came from?` : "Are these the two teams you came from?";
    return [el("div", {}, question), row3(button("Yes, use them there", use, { class: "fd-wf-btn" }), backLink(p))];
  }
  function runWorldfootball() {
    if (WORLDFOOTBALL_H2H_PAGES.test(location.pathname)) runH2H();
    else runDay();
  }

  // src/main.js
  var VERSION = "3.37.0";
  var WORLDFOOTBALL_PAGES = { test: (p) => WORLDFOOTBALL_DAY_PAGES.test(p) || WORLDFOOTBALL_H2H_PAGES.test(p) };
  var MODULES = [
    { name: "Daily Match Watchlist", host: "fbref.com", pages: DAILY_PAGES, run: () => runDaily({ version: VERSION }) },
    { name: "Day Numbers", host: "fbref.com", pages: MATCHUP_PAGES, run: () => runMatchup() },
    { name: "Worldfootball capture", host: "www.worldfootball.net", pages: WORLDFOOTBALL_PAGES, run: () => runWorldfootball() }
  ];
  console.info(`[FBref Tools] v${VERSION} loaded on ${location.pathname}`);
  try {
    try {
      startStorage(VERSION);
    } catch (err) {
      console.warn("[FBref Tools] Could not record the storage version:", err);
    }
    const path = location.pathname;
    let started = 0;
    let placeholder = false;
    if (location.hostname === "fbref.com") {
      try {
        placeholder = startViewer() && isPlaceholder();
      } catch (err) {
        console.error("[FBref Tools] Match browser tab failed to start:", err);
      }
    }
    for (const mod of MODULES) {
      if (placeholder || location.hostname !== mod.host || !mod.pages.test(path)) continue;
      try {
        mod.run();
        started++;
        console.info(`[FBref Tools] ${mod.name} started`);
      } catch (err) {
        console.error(`[FBref Tools] ${mod.name} failed to start:`, err);
      }
    }
    if (!started && !placeholder) console.info("[FBref Tools] No module runs on this page.");
  } catch (err) {
    console.error("[FBref Tools] Script failed while loading:", err);
  }
})();
