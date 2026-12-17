const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

export class GeminiCoachError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GeminiCoachError';
  }
}

/** Calls Gemini with only the task-plan context needed to produce a short coaching note. */
export async function generateGeminiCoachingNote(apiKey, plan) {
  const task = plan.task;
  if (!task) return null;

  const context = {
    task: task.title,
    subject: task.subjectName,
    suggestedMinutes: plan.suggestedMinutes,
    reasons: plan.rationale,
    practiceTopic: plan.practiceTopic,
  };

  let response;
  try {
    response = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: 'You are a careful study coach. Write a warm, concise plan in one or two sentences using only the supplied facts. Do not invent school times, deadlines, quiz results, or study materials. If a practice topic is supplied, connect the task to reviewing that topic. Return JSON only.' }],
        },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(context) }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: { coachingNote: { type: 'STRING' } },
            required: ['coachingNote'],
          },
        },
      }),
    });
  } catch {
    throw new GeminiCoachError('Gemini could not be reached. Check your connection or remove the key to use the built-in Study Helper.');
  }

  if (response.status === 401 || response.status === 403) {
    throw new GeminiCoachError('Gemini rejected this API key. Check the key and try again.');
  }
  if (response.status === 429) {
    throw new GeminiCoachError('Gemini rate limit reached. Try again later or remove the key to use the built-in Study Helper.');
  }
  if (!response.ok) {
    throw new GeminiCoachError('Gemini is temporarily unavailable. The built-in Study Helper is still available without an API key.');
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new GeminiCoachError('Gemini returned an unreadable response. The built-in Study Helper is still available.');
  }
  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('');
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed.coachingNote !== 'string' || !parsed.coachingNote.trim()) throw new Error('Missing coaching note.');
    return parsed.coachingNote.trim().slice(0, 600);
  } catch {
    throw new GeminiCoachError('Gemini returned an unreadable response. The built-in Study Helper is still available.');
  }
}
