import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTranslationMessages,
  modelSamplingParams,
  stripWrappingCodeFence,
  translateWithChatGPT,
  TranslateWithChatGPTParams,
} from './translation.service';

test('stripWrappingCodeFence removes a fence wrapping the whole content', () => {
  assert.equal(stripWrappingCodeFence('```yaml\ntitle: Ahoj\n```'), 'title: Ahoj');
  assert.equal(stripWrappingCodeFence('```\nplain\n```'), 'plain');
  // tolerant of surrounding whitespace
  assert.equal(stripWrappingCodeFence('\n```yaml\ntitle: Ahoj\n```\n'), 'title: Ahoj');
});

test('stripWrappingCodeFence leaves unwrapped content and inline blocks intact', () => {
  assert.equal(stripWrappingCodeFence('title: Ahoj'), 'title: Ahoj');
  const md = '# Heading\n\n```js\ncode\n```\n\nmore text';
  assert.equal(stripWrappingCodeFence(md), md);
});

test('buildTranslationMessages includes system and user context', () => {
  const messages = buildTranslationMessages({
    documentTitle: 'Sample Doc',
    sourceLanguageName: 'English',
    targetLanguageName: 'French',
    targetLanguageCode: 'fr',
    sourceContent: 'Hello **world**',
    languageInstructions: 'Keep tone formal.',
  });

  assert.equal(messages.length, 2);
  assert.ok(messages[0].content.includes('Target language: French'));
  assert.ok(messages[0].content.includes('Keep tone formal'));
  assert.ok(messages[1].content.includes('Sample Doc'));
  assert.ok(messages[1].content.includes('Hello **world**'));
});

const promptBase = {
  documentTitle: 'Sample Doc',
  sourceLanguageName: 'English',
  targetLanguageName: 'French',
  targetLanguageCode: 'fr',
  sourceContent: 'title: Hello',
};

test('an excerpt keeps the language instructions and adds guidance for just the selected text', () => {
  const [system, user] = buildTranslationMessages({
    ...promptBase,
    sourceContent: 'Walk with me.',
    languageInstructions: 'Keep the liturgical register.',
    excerpt: { guidance: 'Keep the sentence short' },
  });
  assert.match(system.content, /Keep the liturgical register/);
  assert.match(user.content, /Translate only the selection/);
  assert.match(user.content, /Reviewer guidance for this selection: Keep the sentence short/);
  assert.match(user.content, /Selected source passage:\n\nWalk with me\.$/);
});

test('buildTranslationMessages uses the Markdown prompt by default', () => {
  const messages = buildTranslationMessages({ ...promptBase, originalFilename: 'description.md' });
  assert.ok(messages[0].content.includes('Markdown'));
  assert.ok(messages[1].content.includes('Return only the translated Markdown'));
});

test('Markdown system prompt injects the resolved target language with no leftover placeholders', () => {
  const [system] = buildTranslationMessages({ ...promptBase, originalFilename: 'reflection.md' });
  // resolved name AND code are injected
  assert.ok(system.content.includes('Target language: French (fr).'), 'target language name and code');
  // the [target language] placeholder was actually substituted
  assert.ok(!system.content.includes('[target language]'), 'no unresolved placeholders');
});

test('Markdown system prompt requires HTML comments to be kept verbatim so pause markers survive', () => {
  const [system] = buildTranslationMessages({ ...promptBase, originalFilename: 'reflection.md' });
  assert.ok(system.content.includes('HTML comments (<!-- ... -->) reproduced verbatim'));
});

test('Markdown system prompt appends custom language instructions when provided', () => {
  const [system] = buildTranslationMessages({
    ...promptBase,
    originalFilename: 'reflection.md',
    languageInstructions: 'Prefer the liturgical register.',
  });
  assert.ok(system.content.includes('Custom instructions:'), 'custom instructions section');
  assert.ok(system.content.includes('Prefer the liturgical register.'), 'custom instructions content');
});

test('Markdown system prompt omits the custom instructions section when none provided', () => {
  const [system] = buildTranslationMessages({ ...promptBase, originalFilename: 'reflection.md' });
  assert.ok(!system.content.includes('Custom instructions:'), 'no empty custom instructions section');
});

test('buildTranslationMessages uses the Markdown prompt when no filename is given', () => {
  const messages = buildTranslationMessages(promptBase);
  assert.ok(messages[0].content.includes('Markdown'));
});

test('buildTranslationMessages switches to a YAML-aware prompt for .yml/.yaml files', () => {
  for (const originalFilename of ['disciplines.yml', 'metadata.yaml', 'CONFIG.YML']) {
    const messages = buildTranslationMessages({ ...promptBase, originalFilename });
    assert.ok(messages[0].content.includes('YAML'), `system prompt for ${originalFilename}`);
    assert.ok(messages[0].content.includes('Translate only the human-readable string values'));
    assert.ok(messages[1].content.includes('Return only the raw translated YAML'));
    assert.ok(messages[1].content.includes('Do not wrap it in Markdown code fences'));
    assert.ok(!messages[1].content.includes('Return only the translated Markdown'));
  }
});

test('translateWithChatGPT returns API content and forwards instructions', async () => {
  const originalFetch = global.fetch;
  const originalApiKey = process.env.CHATGPT_API;
  process.env.CHATGPT_API = 'test-key';
  let capturedBody: any = null;

  global.fetch = (async (_input: RequestInfo, init?: RequestInit) => {
    capturedBody = JSON.parse((init?.body as string) || '{}');
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Bonjour le monde' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const params: TranslateWithChatGPTParams = {
    documentTitle: 'Sample Doc',
    sourceLanguageName: 'English',
    targetLanguageName: 'French',
    targetLanguageCode: 'fr',
    sourceContent: 'Hello world',
    languageInstructions: 'Use friendly tone.',
  };

  const output = await translateWithChatGPT(params);
  assert.equal(output, 'Bonjour le monde');

  assert.ok(capturedBody);
  assert.equal(capturedBody.model, process.env.CHATGPT_MODEL || 'gpt-4o-mini');
  assert.equal(Array.isArray(capturedBody.messages), true);
  assert.ok(
    capturedBody.messages[0].content.includes('Use friendly tone'),
    'custom instructions forwarded to system prompt',
  );
  assert.ok(
    capturedBody.messages[0].content.includes('Catholic spiritual and formational texts'),
    'Catholic spiritual formation guidance forwarded to the API',
  );

  global.fetch = originalFetch;
  process.env.CHATGPT_API = originalApiKey;
});

async function captureRequestBodyForModel(model: string): Promise<any> {
  const originalFetch = global.fetch;
  const originalApiKey = process.env.CHATGPT_API;
  const originalModel = process.env.CHATGPT_MODEL;
  process.env.CHATGPT_API = 'test-key';
  process.env.CHATGPT_MODEL = model;
  let capturedBody: any = null;

  global.fetch = (async (_input: RequestInfo, init?: RequestInit) => {
    capturedBody = JSON.parse((init?.body as string) || '{}');
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    await translateWithChatGPT({
      documentTitle: 'Sample Doc',
      sourceLanguageName: 'English',
      targetLanguageName: 'French',
      targetLanguageCode: 'fr',
      sourceContent: 'Hello world',
    });
    return capturedBody;
  } finally {
    global.fetch = originalFetch;
    process.env.CHATGPT_API = originalApiKey;
    if (originalModel === undefined) {
      delete process.env.CHATGPT_MODEL;
    } else {
      process.env.CHATGPT_MODEL = originalModel;
    }
  }
}

test('translateWithChatGPT sends temperature for models that support it', async () => {
  const body = await captureRequestBodyForModel('gpt-4o-mini');
  assert.equal(body.temperature, 0.2);
  assert.equal('reasoning_effort' in body, false, 'reasoning_effort omitted for gpt-4 family models');
});

test('translateWithChatGPT swaps temperature for reasoning_effort on gpt-5 models', async () => {
  const body = await captureRequestBodyForModel('gpt-5.5');
  assert.equal(body.reasoning_effort, 'low');
  assert.equal('temperature' in body, false, 'temperature omitted for gpt-5 family models');
});

test('translateWithChatGPT sends reasoning_effort, not temperature, to gpt-6 models', async () => {
  for (const model of ['gpt-6.1-sol', 'gpt-6-luna', 'gpt-6-astra']) {
    const body = await captureRequestBodyForModel(model);
    assert.equal(body.reasoning_effort, 'low', model);
    assert.equal('temperature' in body, false, `${model} rejects temperature`);
  }
});

test('modelSamplingParams keeps temperature only for the gpt-4 and gpt-3.5 families', () => {
  assert.deepEqual(modelSamplingParams('gpt-4o-mini'), { temperature: 0.2 });
  assert.deepEqual(modelSamplingParams('gpt-4.1'), { temperature: 0.2 });
  assert.deepEqual(modelSamplingParams('gpt-3.5-turbo'), { temperature: 0.2 });
  assert.deepEqual(modelSamplingParams('o4-mini'), { reasoning_effort: 'low' });
  assert.deepEqual(modelSamplingParams('gpt-7-nova'), { reasoning_effort: 'low' });
});

test('modelSamplingParams uses a valid configured effort and ignores an invalid one', () => {
  assert.deepEqual(modelSamplingParams('gpt-6.1-sol', 'medium'), { reasoning_effort: 'medium' });
  assert.deepEqual(modelSamplingParams('gpt-6.1-sol', ' HIGH '), { reasoning_effort: 'high' });
  assert.deepEqual(modelSamplingParams('gpt-6.1-sol', 'turbo'), { reasoning_effort: 'low' });
  assert.deepEqual(modelSamplingParams('gpt-4o-mini', 'medium'), { temperature: 0.2 });
});

async function translateReturning(content: string, originalFilename?: string): Promise<string> {
  const originalFetch = global.fetch;
  const originalApiKey = process.env.CHATGPT_API;
  process.env.CHATGPT_API = 'test-key';

  global.fetch = (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  try {
    return await translateWithChatGPT({
      documentTitle: 'Sample Doc',
      sourceLanguageName: 'English',
      targetLanguageName: 'French',
      targetLanguageCode: 'fr',
      sourceContent: 'irrelevant',
      originalFilename,
    });
  } finally {
    global.fetch = originalFetch;
    process.env.CHATGPT_API = originalApiKey;
  }
}

test('translateWithChatGPT strips a wrapping fence for YAML output', async () => {
  const output = await translateReturning('```yaml\ntitle: Ahoj\n```', 'disciplines.yml');
  assert.equal(output, 'title: Ahoj');
});

test('translateWithChatGPT leaves a fully-fenced Markdown response intact', async () => {
  const fenced = '```js\nconst x = 1;\n```';
  assert.equal(await translateReturning(fenced, 'snippet.md'), fenced);
  // also when no filename is provided (defaults to Markdown handling)
  assert.equal(await translateReturning(fenced), fenced);
});

test('buildTranslationMessages puts the Scripture instructions just before the source', () => {
  const [, user] = buildTranslationMessages({
    ...promptBase,
    sourceContent: 'Read {{bible:1}}.',
    scripturePrompt: 'Scripture: keep {{bible:1}}.',
  });
  assert.ok(user.content.endsWith('Scripture: keep {{bible:1}}.\n\nSource content:\n\nRead {{bible:1}}.'));
});

test('parseRetryAfter reads seconds and HTTP dates', async () => {
  const { parseRetryAfter } = await import('./translation.service');
  assert.equal(parseRetryAfter('12'), 12_000);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter('Mon, 23 Nov 2026 10:00:30 GMT', Date.parse('2026-11-23T10:00:00Z')), 30_000);
  assert.equal(parseRetryAfter('soon'), null);
});

test('translateWithChatGPT throws a TranslationApiError carrying the status and Retry-After', async () => {
  const { TranslationApiError } = await import('./translation.service');
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.CHATGPT_API;
  process.env.CHATGPT_API = 'test-key';
  globalThis.fetch = async () =>
    new Response('slow down', { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '7' } });
  try {
    await assert.rejects(
      translateWithChatGPT({
        documentTitle: 'Doc',
        sourceLanguageName: 'English',
        targetLanguageName: 'Czech',
        targetLanguageCode: 'cs',
        sourceContent: 'Hello',
      }),
      (error: unknown) => {
        assert.ok(error instanceof TranslationApiError);
        assert.equal(error.status, 429);
        assert.equal(error.retryAfterMs, 7000);
        assert.equal(error.message, 'ChatGPT API request failed: 429 Too Many Requests - slow down');
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
    process.env.CHATGPT_API = originalKey;
  }
});
