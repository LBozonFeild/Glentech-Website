import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../shared/caie-olevel-subjects.json' with { type: 'json' };

const officialSubjectChoices = [
  ['Accounting', '7707'],
  ['Arabic', '3180'],
  ['Art & Design', '6090'],
  ['Bangladesh Studies', '7094'],
  ['Bengali', '3204'],
  ['Biblical Studies', '2035'],
  ['Biology', '5090'],
  ['Business', '7081'],
  ['Business Studies', '7115'],
  ['Chemistry', '5070'],
  ['Commerce', '7100'],
  ['Computer Science', '2210'],
  ['Economics', '2281'],
  ['English Language', '1123'],
  ['Environmental Management', '5014'],
  ['Fashion & Textiles', '6130'],
  ['Food & Nutrition', '6065'],
  ['Geography', '2217'],
  ['Global Perspectives', '2069'],
  ['History', '2147'],
  ['Islamic Studies', '2068'],
  ['Islamiyat', '2058'],
  ['Literature in English', '2010'],
  ['Mathematics - Additional', '4037'],
  ['Mathematics (Syllabus D)', '4024'],
  ['Pakistan Studies', '2059'],
  ['Physics', '5054'],
  ['Sanskrit', '3216'],
  ['Science - Combined', '5129'],
  ['Sinhala', '3205'],
  ['Sociology', '2251'],
  ['Statistics', '4040'],
  ['Tamil', '3226'],
  ['Urdu - First Language', '3247'],
  ['Urdu - Second Language', '3248'],
];

test('the CAIE O Level catalog matches the official subject index and syllabus codes', () => {
  assert.equal(catalog.qualification, 'Cambridge O Level');
  assert.equal(catalog.source, 'https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-o-level/subjects/');
  assert.equal(catalog.supplementarySource, 'https://www.cambridgeinternational.org/Images/663781-syllabus-changes-international-.pdf');
  assert.equal(catalog.verifiedAt, '2026-12-14');
  assert.deepEqual(catalog.subjects.map(({ name, code }) => [name, code]), officialSubjectChoices);
  assert.ok(catalog.subjects.every(({ code }) => /^\d{4}$/.test(code)));
  assert.equal(new Set(catalog.subjects.map(({ name }) => name.toLocaleLowerCase())).size, catalog.subjects.length);
  assert.equal(new Set(catalog.subjects.map(({ code }) => code)).size, catalog.subjects.length);
});
