class ConsonantContrast extends Exercise {
  static title = 'Lateral and Palatal fricatives';
  static endpoint = '/api/tests/consonant-contrast/session';
  static syllablesField = 'syllables_consonant_prompt';
  static profileField = 'consonant_profile';
  static originalField = 'original_consonant_profile';
  static answerLabel = 'syllable';
  static instructions = 'Listen and choose the matching spelling. A question mark hides the consonant you need to identify.';
  static validChoice = value => typeof value === 'string' && value.length > 0 && value !== 'P';
  static choiceLabel = value => value;
  static validateExercise = value => Exercise.validateExercise(value, ConsonantContrast);
  static review = (item, preferences) => Exercise.review(item, preferences, ConsonantContrast);
  static answerGraph = () => '';
  static letters = { l: 'l', barred_l: '\u0142', sh: 'sh', zh: 'zh' };

  sessionSettings() {
    const keys = Object.keys(ConsonantContrast.letters);
    const selected = this.options.contrastLetters ?? keys;
    return Object.fromEntries(keys.map(key => [key, selected.includes(key)]));
  }
}
