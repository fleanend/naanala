class Dictation extends Exercise {
  static title = 'Dictation';
  static endpoint = '/api/tests/dictation/session';
  static instructions = 'Listen and type what you hear. Keep the vowel marks. Spaces are ignored, and a regular apostrophe is accepted.';

  static keys = [
    '\u00e1', '\u00e9', '\u00ed', '\u00f3',
    '\u0105', 'e\u0328', '\u012f', '\u01eb',
    '\u0105\u0301', '\u00e9\u0328', '\u012f\u0301', '\u01eb\u0301',
    '\u0142', '\u0144', '\u02bc'
  ];

  static normalizeAnswer(value) {
    return value.replace(/\s/g, '').normalize('NFC').toLowerCase().replace(/[\u02BB\u02BC\u2018\u2019]/g, "'");
  }

  static validateExercise(value) {
    if (!value || typeof value.example_id !== 'string' || !value.example_id ||
        typeof value.word !== 'string' || !value.word.trim() ||
        typeof value.audio_id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(value.audio_id)) {
      throw new Error('Invalid dictation exercise.');
    }
    return { example_id: value.example_id, word: value.word, audio_id: value.audio_id };
  }

  static review(item) {
    const text = this.text;
    return `<div class="answer-review dictation-review"><strong>${item.correct ? 'Correct' : 'Incorrect'}</strong>
      <p>Your answer: <span lang="nv">${text(item.selected?.label)}</span></p>
      <p>Correct answer: <span lang="nv">${text(item.word)}</span></p>
      <audio controls preload="metadata" aria-label="Replay recording">${this.audioSources(item.audio_id)}</audio>
      ${Number.isFinite(item.responseTimeMs) ? `<small>${(item.responseTimeMs / 1000).toFixed(1)} seconds</small>` : ''}</div>`;
  }

  initialChoices() { return ['']; }

  scoreAnswer(exercise, [value]) {
    const normalized = Dictation.normalizeAnswer(value);
    if (!normalized) return null;
    return {
      correct: normalized === Dictation.normalizeAnswer(exercise.word),
      selected: { label: value },
      type: 'Dictation'
    };
  }

  renderPrompt() { return ''; }

  renderAnswerFields(exercise, [value], submitted) {
    return `<p><label for="dictation-answer">Your answer</label>
      <input id="dictation-answer" data-dictation-answer type="text" lang="nv" inputmode="text" required
        autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
        value="${this.constructor.text(value)}" ${submitted ? 'disabled' : ''}></p>
      ${submitted ? '' : this.renderKeyboard()}`;
  }

  renderKeyboard() {
    return `<div class="dictation-keys" role="group" aria-label="Navajo characters">
      ${Dictation.keys.map(key => `<button type="button" class="secondary" data-dictation-key="${key}"
        aria-label="Insert ${key === '\u02bc' ? 'glottal stop' : key}"><span lang="nv">${key}</span></button>`).join('')}
      </div>
      <details class="dictation-keyboard-help">
        <summary>Use a Navajo keyboard on your phone</summary>
        <p><strong>Android</strong> Open Gboard settings, choose <b>Languages</b>, then <b>Add keyboard</b> and select <b>Navajo</b>.
          Hold the space bar to switch. <a href="https://support.google.com/gboard/answer/7068494?platform=Android" target="_blank" rel="noopener noreferrer">Gboard instructions</a></p>
        <p><strong>iPhone and iPad</strong> Install <a href="https://keyman.com/keyboards/dine_bizaad" target="_blank" rel="noopener noreferrer">Diné Bizaad for Keyman</a>.
          Add Keyman in <b>Settings → General → Keyboard → Keyboards</b>, then use the globe key to switch.</p>
      </details>`;
  }

  bindAnswerFields() {
    if (this.state.submitted) return;
    const input = this.root.querySelector('[data-dictation-answer]');
    if (!input) return;
    const submit = this.root.querySelector('[data-submit]');
    const updateAnswer = () => {
      this.state.choices[0] = input.value;
      submit.disabled = !input.value.trim();
    };
    input.addEventListener('input', updateAnswer);
    for (const button of this.root.querySelectorAll('[data-dictation-key]')) {
      button.addEventListener('pointerdown', event => event.preventDefault());
      button.addEventListener('click', event => {
        input.setRangeText(button.dataset.dictationKey, input.selectionStart, input.selectionEnd, 'end');
        updateAnswer();
        if (event.detail > 0) input.focus();
      });
    }
  }
}
