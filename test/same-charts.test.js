// Which whole-sign charts are the same as which Sripati charts: WS(T) = SP(T60).
import test from 'node:test';
import assert from 'node:assert/strict';
import { sameCharts } from '../src/astro/same-charts.js';

// "1 Jupiter,Mars Sun6": house, planets, ruler and its house.
const rows = (text, sripati) =>
    text.split(' / ').map(row => {
        const [house, planets, ruler, at] = row.split(' ');
        const names = planets === '-' ? [] : planets.split(',');
        return {
            house: Number(house),
            planets: sripati ? names.map(name => ({ name, text: `${name} (49%)` })) : names,
            ruler: { name: ruler, house: Number(at), text: sripati ? 'with 60%' : 'without' },
        };
    });
const moment = (label, ws, sp) => ({ label, rows: rows(ws, false), sripati: { rows: rows(sp, true) } });
const textsOf = charts => sameCharts(charts).map(same => same.text);

const A = '1 Jupiter Sun 6 / 2 Moon,Mars Mercury 6';
const B = '1 Moon,Mars Mercury 5 / 2 - Venus 3';
const C = '1 Mars,Jupiter Mercury 5 / 2 Moon Venus 4';

test('every whole-sign chart is compared with every Sripati chart', () => {
    assert.deepEqual(textsOf([moment('T', A, A), moment('T60', B, C), moment('T90', B, C)]), ['WS(T) = SP(T)']);
    assert.deepEqual(textsOf([moment('T', A, B), moment('T60', B, A), moment('T90', C, B)]), [
        'WS(T) = SP(T60)',
        'WS(T60) = SP(T)',
        'WS(T60) = SP(T90)',
    ]);
    assert.deepEqual(textsOf([moment('T', A, B), moment('T60', A, C)]), []);
});

test('one other planet, ruler or house of a ruler is another chart; the order of the planets is not', () => {
    const against = sp => textsOf([moment('T', A, sp)]).length;
    assert.equal(against('1 Jupiter Sun 6 / 2 Mars,Moon Mercury 6'), 1);
    assert.equal(against('1 Jupiter Sun 6 / 2 Moon Mercury 6'), 0);
    assert.equal(against('1 Jupiter Moon 6 / 2 Moon,Mars Mercury 6'), 0);
    assert.equal(against('1 Jupiter Sun 7 / 2 Moon,Mars Mercury 6'), 0);
});
