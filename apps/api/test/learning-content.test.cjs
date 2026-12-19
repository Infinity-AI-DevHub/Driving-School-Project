const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { examMinutes, media, passMark, questionCount } = require('../dist/learning/content');

const seed = readFileSync(join(__dirname,'../migrations/032_import_existing_learning.sql'),'utf8');
const entries = [...seed.matchAll(/\(\d+,'(theory|exam|practical)','(en|si|ta)',CONVERT\(X'([a-f0-9]+)' USING utf8mb4\),TRUE,CONVERT\(X'([a-f0-9]+)' USING utf8mb4\)\)/g)]
  .map(([,kind,medium,title,payload]) => ({ kind,medium,title:Buffer.from(title,'hex').toString('utf8'),
    ...JSON.parse(Buffer.from(payload,'hex').toString('utf8')) }));
const lectures = (medium) => entries.filter((entry) => entry.kind==='theory' && entry.medium===medium)
  .map((entry) => ({ ...entry,category:entry.layout }));
const paperCount = 5;
const paper = (number,medium) => entries.find((entry) => entry.kind==='exam' && entry.medium===medium && entry.legacyNumber===number).questions;

test('five distinct 40-question papers and complete lectures in every medium', () => {
  assert.deepEqual([paperCount, questionCount, examMinutes, passMark], [5, 40, 60, 30]);
  for (const medium of media) {
    assert.equal(lectures(medium).length, 18);
    assert.equal(lectures(medium).filter(({ category }) => category === 'instructions').length, 4);
    const signs = lectures(medium).filter(({ category }) => category === 'signs').flatMap(({ cards }) => cards);
    assert.equal(new Set(signs.map(({ sign }) => sign)).size, 132);
    assert.ok(lectures(medium).every(({ title, category, cards }) => title && cards.every(({ title, explanation }) => title && (category === 'signs' || explanation))));
    const sets = new Set();
    for (let number = 1; number <= paperCount; number++) {
      const entries = paper(number, medium);
      assert.equal(entries.length, questionCount);
      assert.equal(new Set(entries.map(({ question }) => question)).size, questionCount);
      sets.add(entries.map(({ question }) => question).sort().join('\n'));
      entries.forEach(({ options, correct, explanation }) => {
        assert.equal(options.length, 4);
        assert.equal(new Set(options).size, 4);
        assert.equal(options[correct], explanation);
      });
    }
    assert.equal(sets.size, 5);
  }
  assert.match(paper(1, 'si')[0].question, /[\u0D80-\u0DFF]/u);
  assert.match(paper(1, 'ta')[0].question, /[\u0B80-\u0BFF]/u);
});

test('every catalogue sign and mock illustration references a bundled WebP', () => {
  const directory = join(__dirname, '../../web/public/road-signs');
  const credits = readFileSync(join(directory, 'credits.html'), 'utf8');
  const signs = new Set(lectures('en').flatMap(({ cards }) => cards).flatMap(({ sign }) => sign ? [sign] : []));
  for (let number = 1; number <= paperCount; number++) {
    for (const { sign } of paper(number, 'en')) {
      if (sign) assert.ok(signs.has(sign));
    }
  }
  assert.equal(signs.size, 132);
  for (const sign of signs) {
    const asset = readFileSync(join(directory, 'library', sign));
    assert.equal(asset.subarray(0, 4).toString(), 'RIFF');
    assert.equal(asset.subarray(8, 12).toString(), 'WEBP');
  }
  assert.equal((credits.match(/commons.wikimedia.org\/wiki\/File:/g) ?? []).length, 132);
});
