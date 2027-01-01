// Three letters for a team, as on score boards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { shortNames } from '../src/shared/short-names.js';

const short = (home, away) => shortNames([home].flat(), [away].flat()).join(' ');

test('one word: its first letters; three or more: their initials; a club’s kind doesn’t count', () => {
    assert.equal(short('Middlesbrough', 'Preston'), 'MID PRE');
    assert.equal(short('Western Sydney Wanderers', 'Sydney FC'), 'WSW SYD');
    assert.equal(short('Austria Wien', 'Rapid Wien'), 'AUS RAP');
    assert.equal(short('Paris Saint-Germain', 'AC Milan'), 'PSG MIL');
    assert.equal(short('1. FC Köln', 'FC St. Pauli'), 'KOL STP');
    assert.equal(short('RB Leipzig', 'Bodø/Glimt'), 'RBL BOD');
});

test('FBref’s own short name when it is one word, else the name in full', () => {
    assert.equal(short(['Preston', 'Preston North End'], ['QPR', 'Queens Park Rangers']), 'PRE QPR');
    assert.equal(short(['West Ham', 'West Ham United'], ['Paris S-G', 'Paris Saint-Germain']), 'WHU PSG');
});

test('the two of a match are never the same', () => {
    assert.equal(short('Manchester United', 'Manchester City'), 'MAU MAC');
    assert.equal(short('Sheffield United', 'Sheffield Wednesday'), 'SHU SHW');
    assert.equal(short('Dundee', 'Dundee United'), 'DUN DUU');
    assert.equal(short('Barnet', 'Barnsley'), 'BAE BAS');
    assert.equal(short('Bayern Munich', 'Bayer Leverkusen'), 'BAM BAL');
});

test('a name without letters to shorten stays', () => {
    assert.equal(short('鹿島', '浦和'), '鹿島 浦和');
    assert.equal(short('1860', 'Ulm'), '1860 Ulm');
});
