// Asking FBref for a page: one at a time, spaced out, and not at all for an hour after it refused.
import { inTurn, sleep } from '../../infrastructure/http/index.js';
import { read, write } from '../../infrastructure/storage/index.js';
import { HOUR } from '../../shared/index.js';

const GAP = 3000; // at least 3 s between our requests to FBref (FBref allows 10 a minute, your own pages included)
const TIMEOUT = 20000; // no answer to a request by then: given up
const PAUSE = HOUR; // after FBref refuses a request, ask nothing for an hour

// ── Requests to FBref, of all tabs ──
const requests = () => read('fbrefRequests');
export const lastRequest = () => Number(requests().lastAt) || 0;
export const pausedUntil = () => Math.max(0, Number(requests().pausedUntil) || 0);
export const noteRequest = () => write('fbrefRequests', { ...requests(), lastAt: Date.now() });
export const pauseUntil = time => write('fbrefRequests', { ...requests(), pausedUntil: time });

// FBref answered with a browser check or a "too many requests" page instead of the one asked for.
const isChallenge = (html, mark) => !html.includes(mark) && /challenge-platform|cf-chl|Just a moment|rate limit/i.test(html);

export class FBrefError extends Error {
    /** @param {'paused'|'refused'|'failed'} kind */
    constructor(kind, message) {
        super(message);
        this.kind = kind;
    }
}

// One request at a time, at least GAP apart, in this tab and across tabs. Everything is decided when the turn comes:
// how long to wait since the last request of any tab, whether FBref refused one meanwhile, and whether another tab
// has already fetched the same thing (`ready()` returns it, else null).
let chain = Promise.resolve();
export function askFBref(ready, fn) {
    const turn = async () => {
        const wait = ready() ? 0 : lastRequest() + GAP - Date.now();
        if (wait > 0) await sleep(Math.min(wait, GAP));
        const got = ready();
        if (got) return got;
        if (pausedUntil() > Date.now()) throw new FBrefError('paused', 'FBref asked us to slow down; trying again later.');
        noteRequest();
        return fn();
    };
    const run = chain.then(() => inTurn('fbref-tools:team-pages', turn));
    chain = run.catch(() => {});
    return run;
}

// → { status, ok, html }. No answer in time counts as failed: other tabs are waiting for their turn.
async function fetchPage(path) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT);
    try {
        const res = await fetch(path, { credentials: 'same-origin', signal: stop.signal });
        return { status: res.status, ok: res.ok, html: await res.text() };
    } catch (err) {
        throw new FBrefError('failed', 'Could not reach FBref.');
    } finally {
        clearTimeout(timer);
    }
}

// A page of FBref → its document. mark: a text every such page has; without it, it may be a browser check or "too many
// requests": then nothing is asked for an hour.
export async function fetchFBref(path, mark) {
    const { html, status, ok } = await fetchPage(path);
    if ([403, 429, 503].includes(status) || isChallenge(html, mark)) {
        pauseUntil(Date.now() + PAUSE);
        throw new FBrefError('refused', 'FBref refused the request (too many requests or a browser check). Paused for an hour.');
    }
    if (!ok) throw new FBrefError('failed', `FBref answered ${status}.`);
    return new DOMParser().parseFromString(html, 'text/html');
}
