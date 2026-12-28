// Reading the past meetings of the day's matches, one after another: the queue, what each match is at, and when it all stops.
// No page elements: what is shown is up to pages/daily-history.js.
//   A job: { id, date, utc, women, homeNames, awayNames, pairKey, path (FBref's head-to-head page), teams: [home, away] }
import { sleep } from '../../infrastructure/http/index.js';
import { keptFbref, readFbref } from './fbref-meetings.js';
import { giveUp, needsNoPage, readMeetings, warmUp, worldfootballState } from './worldfootball-tab.js';

const GAP = 10000; // between two matches: each takes a page of worldfootball and one of FBref, which allows 10 a minute, yours included

// These end the whole reading; anything else that goes wrong is about one match.
const ENDS_ALL = ['check', 'blocked', 'fbref check', 'fbref refused'];

async function readOne(job) {
    try {
        return (await readMeetings(job)) || (await readFbref(job.pairKey, job.path, job.teams));
    } catch (err) {
        console.warn('[FBref Tools] Past meetings:', err);
        return 'unexpected';
    }
}

// wantsToWarm() → Promise<boolean>: asks the owner to warm up first. onChange(): something here changed.
// onRead(): the meetings of a match have been read. onEnd(problem): everything has stopped, one of ENDS_ALL.
export function createReading({ pageDate, wantsToWarm, onChange, onRead, onEnd }) {
    const states = new Map(); // match id → 'waiting' | 'reading' | what went wrong
    const queue = [];
    let busy = false;
    let warming = false;
    const isActive = id => ['waiting', 'reading'].includes(states.get(id));

    // worldfootball's list of the day in front → has it come?
    async function warm() {
        warming = true;
        const coming = warmUp(pageDate);
        onChange();
        try {
            return await coming;
        } finally {
            warming = false;
            onChange();
        }
    }

    async function isReadyFor(jobs) {
        const { ready, games } = worldfootballState(pageDate);
        if (busy || ready || (games && jobs.every(needsNoPage))) return true;
        return (await wantsToWarm()) && (await warm());
    }

    // What is clicked while others are read queues up. → were they taken? Not when worldfootball isn't ready and stays so.
    async function read(jobs) {
        if (warming || !(await isReadyFor(jobs))) return false;
        const fresh = jobs.filter(job => !isActive(job.id));
        fresh.forEach(job => states.set(job.id, 'waiting'));
        queue.push(...fresh);
        if (!busy) void work();
        onChange();
        return true;
    }

    async function work() {
        busy = true;
        while (queue.length) {
            const job = queue.shift();
            const asksNothing = needsNoPage(job) && !!keptFbref(job.pairKey);
            states.set(job.id, 'reading');
            onChange();
            const wrong = await readOne(job);
            if (states.get(job.id) === 'reading') settle(job, wrong); // else it was stopped meanwhile
            onChange();
            if (queue.length && !asksNothing) await sleep(GAP);
        }
        busy = false;
        onChange();
    }

    function settle(job, wrong) {
        if (wrong && !ENDS_ALL.includes(wrong)) return states.set(job.id, wrong);
        states.delete(job.id);
        if (!wrong) return onRead();
        stop([...states.keys()]);
        return onEnd(wrong);
    }

    // Takes these matches out; what has been read stays.
    function stop(ids) {
        const reading = ids.some(id => states.get(id) === 'reading');
        const left = queue.filter(job => !ids.includes(job.id));
        queue.splice(0, queue.length, ...left);
        ids.filter(isActive).forEach(id => states.delete(id));
        if (reading) giveUp();
        onChange();
    }

    return { read, stop, warm, isActive, stateOf: id => states.get(id), isBusy: () => busy, isWarming: () => warming };
}
