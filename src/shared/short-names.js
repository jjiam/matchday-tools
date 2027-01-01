// Three letters in place of a team name, as on score boards, where space is short (pure functions): MID, PRE, WSW, QPR.
const CLUB = new Set([
    'FC',
    'AFC',
    'CF',
    'SC',
    'AC',
    'SSC',
    'AS',
    'CD',
    'UD',
    'RCD',
    'SV',
    'VFL',
    'VFB',
    'TSG',
    'FK',
    'SK',
    'BK',
    'NK',
    'SS',
    'US',
    'KV',
    'SD',
    'CA',
]);
const SMALL = new Set(['AND', 'OF', 'THE', 'DE', 'DEL', 'DA', 'DO', 'LADIES', 'WOMEN']);
// Too many teams begin like this: the next word counts too.
const COMMON = new Set([
    'MANCHESTER',
    'SHEFFIELD',
    'BRISTOL',
    'WEST',
    'REAL',
    'SPORTING',
    'RACING',
    'DEPORTIVO',
    'BORUSSIA',
    'UNION',
    'NEW',
    'RED',
    'SAN',
]);
const LETTERS = { Ø: 'O', Ł: 'L', Đ: 'D', Æ: 'AE', Œ: 'OE', Þ: 'TH' }; // those that are not a letter with a mark

// names: [as in FBref's tables, in full] of a team → the one in full
export const fullName = (names, name) => (names && names[1]) || name;

// "FC Köln" → ['KOLN']
function wordsOf(name) {
    const plain = name
        .toUpperCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/[ØŁĐÆŒÞ]/g, letter => LETTERS[letter])
        .replace(/['’.]/g, '');
    const all = plain.split(/[^\p{L}]+/u).filter(Boolean);
    const telling = all.filter(word => !CLUB.has(word) && !SMALL.has(word));
    return telling.length ? telling : all;
}
const firstAndNext = ([first, next = '']) => (first.slice(0, 2) + (next || first.slice(2))).slice(0, 3);
function shortOf(words) {
    if (words.length > 2)
        return words
            .map(word => word[0])
            .join('')
            .slice(0, 3);
    return words[0].length > 2 && !COMMON.has(words[0]) ? words[0].slice(0, 3) : firstAndNext(words);
}
// Two that begin alike: their first two letters, and the first one that differs. BARNET and BARNSLEY → BAE, BAS
function byDifference(all, other) {
    const at = [...all].findIndex((letter, i) => letter !== other[i]);
    return all.slice(0, 2) + (at < 2 ? all[2] || '' : all[at]);
}

// FBref's own name in a table when that is one word (Preston, QPR), else the one in full (Manchester United, not "Utd").
function tellingWords(names) {
    const words = wordsOf(names[0]);
    return words.length === 1 && words[0].length > 2 ? words : wordsOf(fullName(names, names[0]));
}

// The names of the two teams of a match, each [as in FBref's tables, in full] → their short forms, never the same.
export function shortNames(home, away) {
    const teams = [home, away].map(tellingWords);
    if (teams.some(words => !words.length)) return [home[0], away[0]];
    const different = ([a, b]) => a !== b;
    const [first, second] = teams.map(words => words.join(''));
    const ways = [teams.map(shortOf), teams.map(firstAndNext), [byDifference(first, second), byDifference(second, first)]];
    return ways.find(different) || [home[0], away[0]];
}
