const assert = require('node:assert/strict');
const { test } = require('node:test');
const { addressPhrases, searchLocalLocations } = require('../dist/registration/location-search');

test('local location lookup normalizes address phrases without dropping Sri Lankan scripts', () => {
  const phrases = addressPhrases('17 / A, Main Rd., මාතර, யாழ்ப்பாணம்');
  assert.ok(phrases.includes('main road'));
  assert.ok(phrases.includes('මාතර'));
  assert.ok(phrases.includes('யாழ்ப்பாணம்'));
  assert.ok(!phrases.includes('17'));
});

test('local lookup prioritizes the road in the specified area and collapses nearby aliases', async () => {
  const row = { name:'main road', label:'Main Road', kind:'street' };
  const db = { execute: async (_query, parameters) => {
    assert.ok(parameters.includes('main road'));
    return [[{ ...row, locality:'Galle', lat:'6.046', lng:'80.22' },
      { ...row, locality:'Matara', lat:'5.95', lng:'80.54' },
      { ...row, locality:'Matara', lat:'5.951', lng:'80.54' }]];
  } };
  const result = await searchLocalLocations(db,'17 Main Road, Matara');
  assert.equal(result.candidates.length,2);
  assert.deepEqual(result.candidates[0],{ lat:5.95,lng:80.54,label:'Main Road · Matara' });
});

test('an unimported index falls back to manual placement', async () => {
  const db = { execute: async () => [[]], query: async () => [[{ enabled:0 }]] };
  assert.deepEqual(await searchLocalLocations(db,'Example Road'),{enabled:false,candidates:[]});
});
