import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePracticeFromNotes } from './gemini-practice.js';

const generated = {
  questions: [
    { topic: 'Fractions', prompt: 'Which equals one half?', options: ['2/4', '2/3', '1/3'], answer: '2/4', explanation: 'The note says 2/4 simplifies to one half.' },
    { topic: 'Fractions', prompt: 'What is 1/2 of 8?', options: ['4', '2', '8'], answer: '4', explanation: 'Half of eight is four.' },
    { topic: 'Fractions', prompt: 'Which denominator matches 1/2?', options: ['4', '3', '5'], answer: '4', explanation: 'One half is equivalent to two quarters.' },
  ],
};

test('generates note-grounded practice, limits source material, and sends the key in a header', async () => {
  const previousFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedOptions;
  globalThis.fetch = async (url, options) => {
    capturedUrl = String(url);
    capturedOptions = options;
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(generated) }] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const notes = Array.from({ length: 7 }, (_, index) => ({ title: `Note ${index}`, body: 'x'.repeat(2500) }));
    const result = await generatePracticeFromNotes('AIza-private', {
      subjectName: 'Mathematics', notes, reviewTopic: 'Equivalent fractions',
    });
    assert.equal(result.questions.length, 3);
    assert.equal(result.reviewTopic, 'Equivalent fractions');
    assert.deepEqual(result.noteTitles, ['Note 0', 'Note 1', 'Note 2', 'Note 3', 'Note 4']);
    assert.doesNotMatch(capturedUrl, /AIza-private/);
    assert.equal(capturedOptions.headers['x-goog-api-key'], 'AIza-private');
    const requestBody = JSON.parse(capturedOptions.body);
    const source = JSON.parse(requestBody.contents[0].parts[0].text);
    assert.equal(source.notes.length, 5);
    assert.equal(source.notes[0].excerpt.length, 1800);
    assert.equal(source.reviewTopic, 'Equivalent fractions');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('rejects malformed generated questions before they reach the quiz UI', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify({ questions: [
      { ...generated.questions[0], answer: 'Not an option' },
      generated.questions[1], generated.questions[2],
    ] }) }] } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });
  try {
    await assert.rejects(
      generatePracticeFromNotes('AIza-private', { subjectName: 'Mathematics', notes: [{ title: 'Fractions', body: 'One half' }] }),
      /malformed question/i,
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});
