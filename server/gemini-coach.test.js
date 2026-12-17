import test from 'node:test';
import assert from 'node:assert/strict';
import { generateGeminiCoachingNote, GeminiCoachError } from './gemini-coach.js';

const plan = {
  kind: 'recommendation',
  task: { title: 'Review equations', subjectName: 'Mathematics' },
  suggestedMinutes: 25,
  practiceTopic: 'Equivalent fractions',
  rationale: ['Your latest quiz marked this topic for review.'],
};

test('uses the provided Gemini key in a header and returns a structured coaching note', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = String(url);
    requestOptions = options;
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ coachingNote: 'Review equations, then practise equivalent fractions.' }) }] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  try {
    const note = await generateGeminiCoachingNote('AIza-test-secret', plan);
    assert.equal(note, 'Review equations, then practise equivalent fractions.');
    assert.match(requestUrl, /generativelanguage\.googleapis\.com/);
    assert.doesNotMatch(requestUrl, /AIza-test-secret/);
    assert.equal(requestOptions.headers['x-goog-api-key'], 'AIza-test-secret');
    const requestBody = JSON.parse(requestOptions.body);
    assert.match(requestBody.contents[0].parts[0].text, /Equivalent fractions/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('reports invalid API keys without exposing provider details', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('provider response', { status: 403 });
  try {
    await assert.rejects(
      generateGeminiCoachingNote('bad-key', plan),
      (error) => error instanceof GeminiCoachError && /rejected this API key/i.test(error.message),
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});
