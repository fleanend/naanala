"""Build listening questions for the l, barred l, sh, and zh contrast."""

from pathlib import Path

import pandas as pd

from ..schemas import ConsonantContrastExercise, ConsonantContrastSettings
from .vowel_length import vowel_parts

CONSONANTS = ("l", "\u0142", "sh", "zh")


def enabled_consonants(settings: ConsonantContrastSettings) -> tuple[str, ...]:
    enabled = (settings.l, settings.barred_l, settings.sh, settings.zh)
    return tuple(letter for letter, selected in zip(CONSONANTS, enabled) if selected)


def make_consonant_contrast(
    row: pd.Series, consonants: tuple[str, ...] = CONSONANTS,
) -> ConsonantContrastExercise | None:
    syllables = row["syllables"]
    prompts, answers, options = [], [], []
    for syllable in syllables:
        try:
            onset = vowel_parts(syllable)[0].lower()
        except ValueError:
            onset = ""
        if onset not in consonants:
            prompts.append(syllable)
            answers.append("P")
            options.append([])
            continue
        suffix = syllable[len(onset):]
        prompts.append("?" + suffix)
        answers.append(onset + suffix)
        options.append([consonant + suffix for consonant in consonants])

    if not any(options):
        return None

    return ConsonantContrastExercise(
        example_id=str(row.name),
        syllables_consonant_prompt=prompts,
        consonant_profile=answers,
        original_consonant_profile=syllables,
        options_profile=options,
        word=row["word"],
        audio_id=Path(row["local_path"].replace("\\", "/")).stem,
    )
