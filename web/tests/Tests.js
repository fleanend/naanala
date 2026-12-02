// Add exercises here; the catalog groups them automatically by category.
const exercises = [
  { pitchSettings: true, id: 'syllable-pitch', category: 'Vowels', name: 'Syllable Pitch',
    description: 'Listen to a syllable and identify its pitch.',
    details: 'Listen to the recording and choose a pitch contour for each syllable. H means high and L means low. Check your answer to see which syllables were correct. The whole question counts as correct only when every syllable is correct. After answering, review can show the estimated pitch frequency in Hz and the expected pitch contours.',
    review: (answer, preferences) => SyllablePitch.review(answer, preferences),
    create: (root, options) => new SyllablePitch(root, options) },
  { id: 'syllable-nasal', category: 'Vowels', name: 'Syllable Nasality',
    description: 'Listen to a syllable and identify whether it is nasal or oral.',
    details: 'Listen to the recording and choose whether each syllable is nasal or oral. Check your answer to see which syllables were correct. The whole question counts as correct only when every syllable is correct. After answering, review can show the expected nasality of each syllable.',
    review: (answer, preferences) => SyllableNasality.review(answer, preferences),
    create: (root, options) => new SyllableNasality(root, options) },
  { lengthSettings: true, id: 'vowel-length', category: 'Vowels', name: 'Vowel Length',
    description: 'Distinguish short vowels, long vowels, and diphthongs.',
    details: 'Choose the matching spelling from the enabled vowel forms. The choices keep the same consonants, tone contour, and nasality.',
    review: (answer, preferences) => VowelLength.review(answer, preferences),
    create: (root, options) => new VowelLength(root, options) },
  { aspirationSettings: true, id: 'aspiration', category: 'Consonants', name: 'Consonant Aspiration',
    description: 'Distinguish unaspirated, aspirated, and ejective consonants.',
    details: 'Listen to the recording and choose which spelling matches the consonant at the start of each tested syllable.',
    review: (answer, preferences) => ConsonantAspiration.review(answer, preferences),
    create: (root, options) => new ConsonantAspiration(root, options) },
  { contrastSettings: true, id: 'consonant-contrast', category: 'Consonants', name: 'Lateral and Palatal fricatives',
    description: 'Distinguish l, \u0142, sh, and zh.',
    details: 'Listen to the recording and choose the spelling that matches the start of each marked syllable. The rest of the syllable stays the same in all four choices.',
    review: (answer, preferences) => ConsonantContrast.review(answer, preferences),
    create: (root, options) => new ConsonantContrast(root, options) },
  { typedAnswer: true, id: 'dictation', category: 'Writing', name: 'Dictation',
    description: 'Listen to a Navajo recording and type what you hear.',
    details: 'Capitalization, spaces, and apostrophe style do not affect scoring. Keep the vowel marks.',
    review: (answer, preferences) => Dictation.review(answer, preferences),
    create: (root, options) => new Dictation(root, options) }
];

class Tests {
  static pitchProfiles = ['monophthongs', 'diphthongs_long_vowels', 'triphthongs_diphthongs_with_long_vowels', 'flat', 'rising', 'descending'];
  static profileLabels = {
    monophthongs: 'Monophthongs',
    diphthongs_long_vowels: 'Diphthongs / long vowels',
    triphthongs_diphthongs_with_long_vowels: 'Triphthongs / diphthongs with long vowels',
    flat: 'Flat', rising: 'Rising', descending: 'Descending'
  };
  constructor(root, { path, user, persist, signIn, savePreferences, saveSession }) {
    this.root = root;
    this.user = user;
    this.persist = persist;
    this.signIn = signIn;
    this.savePreferences = savePreferences;
    this.saveSession = saveSession;
    this.preferences = { pauseAfterCorrect: false, pauseAfterIncorrect: true, showPitchGraph: true };
    this.pitchProfiles = [...Tests.pitchProfiles];
    for (const key of Object.keys(this.preferences)) {
      if (typeof user?.testPreferences?.[key] === 'boolean') this.preferences[key] = user.testPreferences[key];
    }
    this.historyPage = 0;
    this.historyFilter = 'all';
    this.text = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
    const [, , id, action] = path.split('/');
    this.exercise = exercises.find(item => item.id === id);
    const savedProfiles = user?.exerciseSettings?.[id]?.profiles;
    if (Array.isArray(savedProfiles) && savedProfiles.every(profile => Tests.pitchProfiles.includes(profile))) {
      this.pitchProfiles = Tests.pitchProfiles.filter(profile => savedProfiles.includes(profile));
    }
    this.lengthForms = Object.keys(this.exercise?.lengthSettings ? VowelLength.vowelForms : {});
    const savedForms = user?.exerciseSettings?.[id]?.vowelForms;
    if (this.exercise?.lengthSettings && Array.isArray(savedForms)) {
      this.lengthForms = this.lengthForms.filter(key => savedForms.includes(key));
    }
    if (this.exercise?.contrastSettings) {
      const saved = user?.exerciseSettings?.[id]?.contrastLetters;
      this.contrastLetters = Object.keys(ConsonantContrast.letters)
        .filter(key => !Array.isArray(saved) || saved.includes(key));
    }
    if (this.exercise?.aspirationSettings) {
      const saved = user?.exerciseSettings?.[id]?.aspirationCategories;
      this.aspirationCategories = ConsonantAspiration.settingKeys.filter(key => !Array.isArray(saved) || saved.includes(key));
    }
    if (!id) this.catalog();
    else if (!this.exercise || (action && action !== 'history')) root.innerHTML = '<h1>Exercise not found</h1><a href="#/tests">Back to tests</a>';
    else if (action === 'history') this.history();
    else this.setup();
  }

  catalog() {
    this.root.innerHTML = `<h1>Tests</h1>
      ${[...new Set(exercises.map(item => item.category))].map(category => `
        <section class="exercise-category"><h2>${this.text(category)}</h2><div class="exercise-grid">
        ${exercises.filter(item => item.category === category).map(item => `
          <a class="exercise-tile" href="#/tests/${item.id}">
          <h3>${this.text(item.name)}</h3><p>${this.text(item.description)}</p></a>`).join('')}
        </div></section>`).join('')}`;
  }

  heading(active) {
    const base = `#/tests/${this.exercise.id}`;
    return `<div class="exercise-heading"><div><p class="eyebrow">Tests · ${this.text(this.exercise.category)}</p><h1>${this.text(this.exercise.name)}</h1></div>
      <div class="actions"><a class="button secondary" href="#/tests">← Back to tests</a></div></div>
      <nav class="exercise-tabs" aria-label="Exercise pages"><a href="${base}" ${active === 'options' ? 'aria-current="page"' : ''}>Options</a><a href="${base}/history" ${active === 'history' ? 'aria-current="page"' : ''}>History</a></nav>`;
  }

  history() {
    this.root.innerHTML = `${this.heading('history')}<h2 class="history-title">Session history</h2><section id="test-history"></section>`;
    this.renderHistory();
  }

  setup() {
    this.session?.destroy();
    this.session = null;
    const exercise = this.exercise;
    const options = this.user?.exerciseSettings?.[exercise.id] || { tracked: !!this.user, mode: 'limited', count: 20 };
    this.root.innerHTML = `${this.heading('options')}
      <section class="exercise-description panel"><h2>Description</h2><p>${this.text(exercise.description)}</p><details><summary>More about this test</summary><p>${this.text(exercise.details)}</p></details></section>
      <div class="exercise-setup"><section class="panel"><h2>Session</h2>
      <form id="session-settings">
        <label for="tracking">Tracking</label><select id="tracking">
          <option value="untracked">Untracked — practice without saving</option>
          <option value="tracked" ${!this.user ? 'disabled' : ''}>Tracked — save to my local history</option>
        </select>
        <p>${this.user ? 'Tracked sessions are saved to your profile in this browser only.' : 'Sign in to track sessions and view your history. You can practice without signing in.'}</p>
        ${!this.user ? '<button type="button" class="secondary" data-sign-in>Sign in</button>' : ''}
        <label for="session-mode">Session length</label><select id="session-mode"><option value="limited">Limited</option><option value="unlimited">Unlimited</option></select>
        <div id="question-count"><label for="session-count">Number of questions</label><input id="session-count" type="number" min="1" max="1000" step="1" required value="${Number.isInteger(options.count) ? options.count : 20}"></div>
        <p id="session-description" aria-live="polite"></p>
        <p>One question is one recording. ${exercise.typedAnswer ? 'Type what you hear, then check your answer.' : 'Choose an answer for every tested syllable, then check your answer. All selected answers must be right for the question to count as correct.'}</p>
      </form></section>
      <section class="preferences panel"><h2>Preferences</h2><p>${this.user ? 'These preferences follow your account.' : 'These preferences apply to your current visit. Sign in to save them to your account.'}</p>
      ${Object.entries({ pauseAfterCorrect: 'Pause After Correct Answers', pauseAfterIncorrect: 'Pause After Incorrect Answers', ...(exercise.pitchSettings ? { showPitchGraph: 'Show Pitch Graph During Review' } : {}) }).map(([key, label]) => `<label class="checkbox"><input type="checkbox" data-preference="${key}" ${this.preferences[key] ? 'checked' : ''}>${label}</label>`).join('')}
      <p id="preference-status" role="status"></p></section>
      ${exercise.pitchSettings ? `<section class="test-settings panel"><h2>Test settings</h2><p>Vowel and pitch categories</p>
      ${Tests.pitchProfiles.map(profile => `<label class="checkbox"><input type="checkbox" data-pitch-profile="${profile}" ${this.pitchProfiles.includes(profile) ? 'checked' : ''}>${Tests.profileLabels[profile]}</label>`).join('')}
      <p data-profile-status role="status"></p></section>` : ''}
      ${exercise.lengthSettings ? `<section class="test-settings panel"><h2>Vowel forms</h2>
      ${Object.entries(VowelLength.vowelForms).map(([key, label]) => `<label class="checkbox"><input type="checkbox" data-length-form="${key}" ${this.lengthForms.includes(key) ? 'checked' : ''}>${this.text(label)}</label>`).join('')}
      <p data-length-status role="status"></p></section>` : ''}
      ${exercise.contrastSettings ? `<section class="test-settings panel"><h2>Consonants</h2>
      ${Object.entries(ConsonantContrast.letters).map(([key, label]) => `<label class="checkbox"><input type="checkbox" data-contrast-letter="${key}" ${this.contrastLetters.includes(key) ? 'checked' : ''}>${this.text(label)}</label>`).join('')}
      <p data-contrast-status role="status"></p></section>` : ''}
      ${exercise.aspirationSettings ? `<section class="test-settings panel"><h2>Test settings</h2>
      ${Object.entries(ConsonantAspiration.settingGroups).map(([group, labels]) => `<fieldset><legend>${this.text(group)}</legend>
      ${Object.entries(labels).map(([key, label]) => `<label class="checkbox"><input type="checkbox" data-aspiration-category="${key}" ${this.aspirationCategories.includes(key) ? 'checked' : ''}>${this.text(label)}</label>`).join('')}</fieldset>`).join('')}
      <p data-aspiration-status role="status"></p></section>` : ''}</div>
      <div class="actions"><button data-start-session type="submit" form="session-settings" aria-describedby="category-validation">Start session</button></div>
      <p id="category-validation" role="status"></p>`;
    const query = selector => this.root.querySelector(selector);
    const validCategories = () => {
      if (exercise.contrastSettings) return this.contrastLetters.length >= 2;
      if (exercise.aspirationSettings) {
        const { settingGroups } = ConsonantAspiration;
        const enabled = group => Object.keys(settingGroups[group]).filter(key => this.aspirationCategories.includes(key)).length;
        return enabled('Consonant groups') >= 1 && enabled('Aspiration types') >= 2;
      }
      return exercise.lengthSettings ? this.lengthForms.length >= 2 : !exercise.pitchSettings ||
      ['flat', 'rising', 'descending'].filter(profile => this.pitchProfiles.includes(profile)).length >= 2 &&
      ['monophthongs', 'diphthongs_long_vowels', 'triphthongs_diphthongs_with_long_vowels'].some(profile => this.pitchProfiles.includes(profile));
    };
    const updateStart = () => {
      if (exercise.lengthSettings || exercise.aspirationSettings || exercise.contrastSettings) {
        const valid = validCategories();
        query('[data-start-session]').disabled = !valid;
        query('#category-validation').textContent = valid ? '' : exercise.aspirationSettings
          ? 'Select at least one consonant group and two aspiration types.'
          : exercise.contrastSettings ? 'Select at least two consonants.' : 'Select at least two vowel forms.';
        return;
      }
      if (!exercise.pitchSettings) return;
      const flatEnabled = this.pitchProfiles.includes('flat');
      if (!flatEnabled) this.pitchProfiles = this.pitchProfiles.filter(profile => profile !== 'monophthongs');
      const monophthongs = query('[data-pitch-profile="monophthongs"]');
      monophthongs.disabled = !flatEnabled;
      monophthongs.checked = this.pitchProfiles.includes('monophthongs');
      const valid = validCategories();
      query('[data-start-session]').disabled = !valid;
      query('#category-validation').textContent = valid ? '' : 'Select at least one vowel category and at least two of Flat, Rising, and Descending.';
    };
    updateStart();
    this.root.querySelectorAll('[data-aspiration-category]').forEach(input => input.addEventListener('change', () => {
      const selected = new Set(this.aspirationCategories);
      if (input.checked) selected.add(input.dataset.aspirationCategory);
      else selected.delete(input.dataset.aspirationCategory);
      this.aspirationCategories = ConsonantAspiration.settingKeys.filter(key => selected.has(key));
      updateStart();
      if (this.user) {
        this.user.exerciseSettings ||= {};
        this.user.exerciseSettings[exercise.id] = { ...options, ...this.user.exerciseSettings[exercise.id], aspirationCategories: [...this.aspirationCategories] };
        const saved = this.persist();
        query('[data-aspiration-status]').textContent = saved === false ? 'Storage unavailable; settings apply for this visit.' : 'Test settings saved.';
      }
    }));
    this.root.querySelectorAll('[data-contrast-letter]').forEach(input => input.addEventListener('change', () => {
      const key = input.dataset.contrastLetter;
      const selected = new Set(this.contrastLetters);
      if (input.checked) selected.add(key);
      else selected.delete(key);
      this.contrastLetters = Object.keys(ConsonantContrast.letters).filter(letter => selected.has(letter));
      updateStart();
      if (this.user) {
        this.user.exerciseSettings ||= {};
        this.user.exerciseSettings[exercise.id] = { ...options, ...this.user.exerciseSettings[exercise.id], contrastLetters: [...this.contrastLetters] };
        const saved = this.persist();
        query('[data-contrast-status]').textContent = saved === false ? 'Storage unavailable; settings apply for this visit.' : 'Test settings saved.';
      }
    }));
    this.root.querySelectorAll('[data-length-form]').forEach(input => input.addEventListener('change', () => {
      const selected = new Set(this.lengthForms);
      if (input.checked) selected.add(input.dataset.lengthForm);
      else selected.delete(input.dataset.lengthForm);
      this.lengthForms = Object.keys(VowelLength.vowelForms).filter(key => selected.has(key));
      updateStart();
      if (this.user) {
        this.user.exerciseSettings ||= {};
        this.user.exerciseSettings[exercise.id] = { ...options, ...this.user.exerciseSettings[exercise.id], vowelForms: [...this.lengthForms] };
        const saved = this.persist();
        query('[data-length-status]').textContent = saved === false ? 'Storage unavailable; settings apply for this visit.' : 'Test settings saved.';
      }
    }));
    this.root.querySelectorAll('[data-pitch-profile]').forEach(input => input.addEventListener('change', () => {
      const selected = new Set(this.pitchProfiles);
      if (input.checked) selected.add(input.dataset.pitchProfile);
      else selected.delete(input.dataset.pitchProfile);
      this.pitchProfiles = Tests.pitchProfiles.filter(profile => selected.has(profile));
      updateStart();
      if (this.user) {
        this.user.exerciseSettings ||= {};
        this.user.exerciseSettings[exercise.id] = { ...options, ...this.user.exerciseSettings[exercise.id], profiles: [...this.pitchProfiles] };
        const saved = this.persist();
        query('[data-profile-status]').textContent = saved === false ? 'Storage unavailable; settings apply for this visit.' : 'Test settings saved.';
      }
    }));
    this.root.querySelectorAll('[data-preference]').forEach(input => input.addEventListener('change', async () => {
      const key = input.dataset.preference;
      const value = input.checked;
      this.preferences[key] = value;
      if (this.user) {
        this.user.testPreferences = { ...this.preferences };
        const status = query('#preference-status');
        const saved = this.persist();
        if (this.savePreferences) {
          status.textContent = 'Saving preferences…';
          try {
            await this.savePreferences({ [key]: value });
            status.textContent = 'Preferences saved.';
          } catch {
            status.textContent = 'Could not sync this change. It applies to this visit.';
          }
        } else {
          status.textContent = saved === false ? 'Storage unavailable; preferences apply for this visit.' : 'Preferences saved.';
        }
      }
    }));
    query('#tracking').value = this.user && options.tracked ? 'tracked' : 'untracked';
    query('#session-mode').value = options.mode === 'unlimited' ? 'unlimited' : 'limited';
    const describe = () => {
      const unlimited = query('#session-mode').value === 'unlimited';
      query('#question-count').hidden = unlimited;
      query('#session-count').disabled = unlimited;
      query('#session-description').textContent = `${query('#tracking').value === 'tracked' ? 'Tracked' : 'Untracked'} session · ${unlimited ? 'Continue until you end the session.' : 'Finish after the selected number of questions.'}`;
    };
    query('#session-mode').addEventListener('change', describe);
    query('#tracking').addEventListener('change', describe);
    query('[data-sign-in]')?.addEventListener('click', this.signIn);
    describe();
    query('#session-settings').addEventListener('submit', event => {
      event.preventDefault();
      if (!validCategories()) return;
      const mode = query('#session-mode').value;
      const count = Number(query('#session-count').value);
      if (mode === 'limited' && (!Number.isInteger(count) || count < 1 || count > 1000)) return;
      const tracked = !!this.user && query('#tracking').value === 'tracked';
      if (this.user) {
        this.user.exerciseSettings ||= {};
        this.user.exerciseSettings[exercise.id] = {
          tracked, mode, count: Number.isInteger(count) ? count : 20, profiles: [...this.pitchProfiles],
          ...(exercise.lengthSettings ? { vowelForms: [...this.lengthForms] } : {}),
          ...(exercise.contrastSettings ? { contrastLetters: [...this.contrastLetters] } : {}),
          ...(exercise.aspirationSettings ? { aspirationCategories: [...this.aspirationCategories] } : {})
        };
        this.persist();
      }
      this.startSession({ tracked, limit: mode === 'limited' ? count : null });
    });
  }

  startSession({ tracked, limit }) {
    const record = { exerciseId: this.exercise.id, startedAt: new Date().toISOString(), limit, answered: 0, correct: 0, status: 'In progress', answers: [], preferences: { ...this.preferences } };
    if (tracked) {
      record.id = crypto.randomUUID();
      if (!Array.isArray(this.user.testSessions)) this.user.testSessions = [];
      this.user.testSessions.push(record);
      this.saveSession(record);
    }
    this.session = this.exercise.create(this.root, {
      limit, tracked, profiles: [...this.pitchProfiles], vowelForms: [...this.lengthForms], preferences: { ...this.preferences },
      aspirationCategories: this.aspirationCategories,
      contrastLetters: this.contrastLetters,
      onSessionReady: ({ limit }) => {
        record.limit = limit;
        if (tracked) this.saveSession(record);
      },
      onProgress: ({ answered, correct, answer }) => {
        Object.assign(record, { answered, correct });
        if (answer) record.answers.push(answer);
        if (tracked) this.saveSession(record);
      },
      onFinish: status => {
        record.status = status;
        record.endedAt = new Date().toISOString();
        if (tracked) this.saveSession(record);
      },
      onBack: () => this.setup()
    });
    this.session.start();
  }

  plots(sessions) {
    const text = this.text;
    const scored = sessions.filter(item => item.answered > 0).slice(-30);
    if (!scored.length) return '<p>Plots will appear after you answer questions in a tracked session.</p>';
    const x = (index, length) => length === 1 ? 280 : 48 + index * 464 / (length - 1);
    const accuracy = item => Math.round(item.correct / item.answered * 100);
    const points = scored.map((item, index) => `${x(index, scored.length)},${170 - accuracy(item) * 1.4}`).join(' ');
    const days = new Map();
    for (const item of sessions) {
      const date = new Date(item.startedAt);
      if (!Number.isFinite(date.getTime())) continue;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const day = days.get(key) || { label: date.toLocaleDateString(), count: 0 };
      day.count += Number(item.answered) || 0;
      days.set(key, day);
    }
    const activity = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([, day]) => day);
    const maximum = Math.max(1, ...activity.map(day => day.count));
    return `<div class="history-plots">
      <figure class="panel"><figcaption><h3>Accuracy by session</h3><p>Latest ${scored.length} sessions with answers, oldest to newest.</p></figcaption>
      <svg viewBox="0 0 560 220" role="img" aria-label="Accuracy by session, from zero to one hundred percent">
        ${[0, 50, 100].map(value => `<path class="plot-grid" d="M48 ${170 - value * 1.4} H520"/><text x="2" y="${175 - value * 1.4}">${value}%</text>`).join('')}
        <polyline points="${points}" fill="none" stroke="currentColor" stroke-width="3"/>
        ${scored.map((item, index) => `<circle tabindex="0" cx="${x(index, scored.length)}" cy="${170 - accuracy(item) * 1.4}" r="5"><title>${text(new Date(item.startedAt).toLocaleString())}: ${accuracy(item)}% (${item.correct}/${item.answered})</title></circle>`).join('')}
        <text x="48" y="205">${text(new Date(scored[0].startedAt).toLocaleDateString())}</text><text x="512" y="205" text-anchor="end">${text(new Date(scored.at(-1).startedAt).toLocaleDateString())}</text>
      </svg><details><summary>View accuracy data</summary><ul>${scored.map(item => `<li>${text(new Date(item.startedAt).toLocaleString())}: ${accuracy(item)}%</li>`).join('')}</ul></details></figure>
      <figure class="panel"><figcaption><h3>Practice activity</h3><p>Questions answered on the latest ${activity.length} practice days.</p></figcaption>
      <svg viewBox="0 0 560 220" role="img" aria-label="Questions answered by practice day">
        <path class="plot-grid" d="M48 30 V170 H520"/><text x="4" y="35">${maximum}</text><text x="20" y="175">0</text>
        ${activity.map((day, index) => { const width = 464 / activity.length; const height = day.count / maximum * 140;
          return `<rect tabindex="0" x="${48 + index * width + width * .15}" y="${170 - height}" width="${width * .7}" height="${height}"><title>${text(day.label)}: ${day.count} questions</title></rect>`;
        }).join('')}
        <text x="48" y="205">${text(activity[0]?.label)}</text><text x="512" y="205" text-anchor="end">${text(activity.at(-1)?.label)}</text>
      </svg><details><summary>View activity data</summary><ul>${activity.map(day => `<li>${text(day.label)}: ${day.count} questions</li>`).join('')}</ul></details></figure></div>`;
  }

  renderHistory() {
    this.cleanupReviewMedia?.();
    this.root.querySelectorAll('audio').forEach(audio => audio.pause());
    const target = this.root.querySelector('#test-history');
    const text = this.text;
    const all = (Array.isArray(this.user?.testSessions) ? this.user.testSessions : []).filter(item => item.exerciseId === this.exercise.id);
    const answered = all.reduce((sum, item) => sum + (item.answered || 0), 0);
    const correct = all.reduce((sum, item) => sum + (item.correct || 0), 0);
    const filtered = all.filter(item => this.historyFilter === 'all' || (this.historyFilter === 'Completed' ? item.status === 'Completed' : item.status !== 'Completed')).slice().reverse();
    const pages = Math.max(1, Math.ceil(filtered.length / 10));
    this.historyPage = Math.min(this.historyPage, pages - 1);
    const duration = item => {
      if (!item.endedAt) return '—';
      const seconds = Math.max(0, Math.round((new Date(item.endedAt) - new Date(item.startedAt)) / 1000));
      return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
    };
    target.innerHTML = `<h2>Previous tests</h2>${!this.user ? '<p>Sign in to see your tracked sessions.</p>' : !all.length ? '<p>No tracked sessions yet.</p>' : `
      <p>${all.length} sessions · ${answered} answers · ${answered ? Math.round(correct / answered * 100) : 0}% overall accuracy</p>
      <label for="history-filter">Show sessions</label><select id="history-filter"><option value="all">All sessions</option><option value="Completed">Completed</option><option value="other">Ended / interrupted / in progress</option></select>
      ${this.plots(filtered.slice().reverse())}
      <div class="history-scroll"><table><thead><tr><th>Started</th><th>Length</th><th>Score</th><th>Accuracy</th><th>Duration</th><th>Status</th></tr></thead><tbody>
      ${filtered.slice(this.historyPage * 10, (this.historyPage + 1) * 10).map(item => `<tr><td><details><summary>${text(new Date(item.startedAt).toLocaleString())}</summary>
        <p>Length: ${item.limit === null ? 'Unlimited' : text(item.limit)} · Score: ${text(item.correct)} / ${text(item.answered)} · Accuracy: ${item.answered ? Math.round(item.correct / item.answered * 100) : 0}% · Duration: ${duration(item)}</p>
        ${Array.isArray(item.answers) && item.answers.length ? `<h3>Category statistics</h3>${[...new Set(item.answers.map(answer => answer.type))].map(type => {
          const group = item.answers.filter(answer => answer.type === type);
          return `<p>${text(type)}: ${group.filter(answer => answer.correct).length} / ${group.length}</p>`;
        }).join('')}<h3>Answer review</h3>${item.answers.map((answer, i) => `<details><summary>Question ${i + 1}: ${answer.correct ? 'Correct' : 'Incorrect'}</summary>${this.exercise.review(answer, this.preferences)}</details>`).join('')}` : '<p>Detailed answers were not recorded for this session.</p>'}
      </details></td><td>${item.limit === null ? 'Unlimited' : text(item.limit)}</td><td>${text(item.correct)} / ${text(item.answered)}</td><td>${item.answered ? Math.round(item.correct / item.answered * 100) : 0}%</td><td>${duration(item)}</td><td>${text(item.status)}</td></tr>`).join('')}
      </tbody></table></div>${!filtered.length ? '<p>No matching sessions.</p>' : ''}
      <div class="actions"><button data-history-prev ${this.historyPage === 0 ? 'disabled' : ''}>Previous</button><span>Page ${this.historyPage + 1} of ${pages}</span><button data-history-next ${this.historyPage >= pages - 1 ? 'disabled' : ''}>Next</button></div><audio data-history-player hidden></audio>`}`;
    const filter = this.root.querySelector('#history-filter');
    if (filter) {
      filter.value = this.historyFilter;
      filter.addEventListener('change', () => { this.historyFilter = filter.value; this.historyPage = 0; this.renderHistory(); });
    }
    this.root.querySelector('[data-history-prev]')?.addEventListener('click', () => { this.historyPage = Math.max(0, this.historyPage - 1); this.renderHistory(); });
    this.root.querySelector('[data-history-next]')?.addEventListener('click', () => { this.historyPage = Math.min(pages - 1, this.historyPage + 1); this.renderHistory(); });
    this.root.querySelectorAll('[data-replay]').forEach(button => button.addEventListener('click', () => {
      const audio = this.root.querySelector('[data-history-player]');
      audio.src = button.dataset.replay;
      audio.play().catch(() => {});
    }));
    this.cleanupReviewMedia = Exercise.bindReviewMedia(this.root);
  }

  destroy() {
    this.cleanupReviewMedia?.();
    this.session?.destroy();
    this.root.querySelectorAll('audio').forEach(audio => audio.pause());
  }
}
