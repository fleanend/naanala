class Dictation extends Exercise {
  static title = 'Dictation';
  static endpoint = '/api/tests/dictation/session';
  static instructions = 'Listen and type what you hear. Keep the vowel marks and spaces. A regular apostrophe is accepted.';

  static normalizeAnswer(value) {
    return value.trim().normalize('NFC').toLowerCase().replace(/[\u02BB\u02BC\u2018\u2019]/g, "'");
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
      <audio controls preload="metadata" src="${this.audioUrl(item.audio_id)}" aria-label="Replay recording"></audio>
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
      <input id="dictation-answer" data-dictation-answer type="text" lang="nv" required
        autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
        value="${this.constructor.text(value)}" ${submitted ? 'disabled' : ''}></p>`;
  }

  bindAnswerFields() {
    if (this.state.submitted) return;
    const input = this.root.querySelector('[data-dictation-answer]');
    input?.addEventListener('input', () => {
      this.state.choices[0] = input.value;
      this.root.querySelector('[data-submit]').disabled = !input.value.trim();
    });
  }
}
