import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../web/tests/Exercise.js', import.meta.url), 'utf8') + '\n'
  + await readFile(new URL('../web/tests/Dictation.js', import.meta.url), 'utf8');
const example = { example_id: '1', audio_id: 'abc123', word: 'T\u02BC\u00e1\u00e1 \u0142a\u02BC' };
const Type = runInNewContext(source + '\nDictation', {});

test('dictation ignores case, apostrophe variants, and whitespace while checking accents', () => {
  const score = answer => Type.prototype.scoreAnswer(example, [answer])?.correct;
  assert.equal(score("t'A\u0301A\u0301 \u0141A'"), true);
  assert.equal(score('t\u02BB\u00e1\u00e1 \u0142a\u2019'), true);
  assert.equal(score("t'\u00e1\u00e1  \u0142a'"), true);
  assert.equal(score("t'\u00e1\u00e1\u0142a'"), true);
  assert.equal(score("t'aa \u0142a'"), false);
  assert.equal(score("t'\u00e1\u00e1 la'"), false);
  assert.equal(score(' \t\n '), undefined);
});

test('dictation loads audio, hides the spelling, and reviews typed answers', async () => {
  const root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  const progress = [];
  const ui = runInNewContext(source + '\nnew Dictation(root, options)', {
    root,
    options: { limit: 2, onProgress: result => progress.push(result) },
    AbortController, setTimeout, clearTimeout,
    fetch: async () => ({
      ok: true, json: async () => ({ exercises: [example, { ...example, example_id: '2' }] })
    })
  });
  await ui.start();
  assert.match(root.innerHTML, /src="\/api\/audio\/abc123"/);
  assert.match(root.innerHTML, /data-dictation-answer/);
  assert.ok(!root.innerHTML.includes(example.word));
  ui.submit();
  assert.equal(progress.length, 0);
  ui.state.choices[0] = '<wrong>';
  ui.submit();
  assert.equal(progress[0].correct, 0);
  assert.match(root.innerHTML, /Incorrect/);
  assert.match(root.innerHTML, /&lt;wrong&gt;/);
  assert.ok(root.innerHTML.includes(example.word));
  await ui.load();
  assert.equal(ui.state.choices[0], '');
  ui.state.choices[0] = "t'\u00e1\u00e1 \u0142a'";
  ui.submit();
  assert.equal(progress[1].correct, 1);
  assert.equal(ui.finishStatus, 'Completed');
  ui.destroy();
});

test('dictation keys replace the selection, preserve the caret, and enable scoring', () => {
  const makeControl = props => ({
    ...props,
    listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; }
  });
  let focused = false;
  const input = makeControl({
    value: 'aa',
    selectionStart: 0,
    selectionEnd: 1,
    setRangeText(character, start, end, mode) {
      assert.equal(mode, 'end');
      this.value = this.value.slice(0, start) + character + this.value.slice(end);
      this.selectionStart = this.selectionEnd = start + character.length;
    },
    focus() { focused = true; }
  });
  const submit = { disabled: true };
  const key = '\u0105\u0301';
  const button = makeControl({ dataset: { dictationKey: key } });
  const root = {
    querySelector(selector) { return selector === '[data-dictation-answer]' ? input : submit; },
    querySelectorAll: () => [button]
  };
  const exercise = { state: { choices: [''] }, root };
  Type.prototype.bindAnswerFields.call(exercise);
  let prevented = false;
  button.listeners.pointerdown({ preventDefault() { prevented = true; } });
  button.listeners.click({ detail: 1 });
  assert.equal(prevented, true);
  assert.equal(input.value, key + 'a');
  assert.equal(input.selectionStart, key.length);
  assert.equal(exercise.state.choices[0], input.value);
  assert.equal(submit.disabled, false);
  assert.equal(focused, true);
  assert.equal(Type.prototype.scoreAnswer({ word: key + 'a' }, exercise.state.choices).correct, true);
  assert.match(Type.prototype.renderKeyboard(), /type="button"/);
  assert.match(Type.prototype.renderKeyboard(), /Gboard/);
  assert.match(Type.prototype.renderKeyboard(), /keyman\.com\/keyboards\/dine_bizaad/);
});
