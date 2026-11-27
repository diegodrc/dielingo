import { useState } from 'react';
import { cx } from '../../lib/cx';
import { isChinese, tapToSpeakEnabled } from '../../lib/content';
import { TapToSpeakContext, useSettings } from '../../lib/settings';
import { speak } from '../../lib/speech';
import type { ExerciseProps, ExerciseStatus, SpotMistakeConfig } from '../../lib/types';
import { ContentView } from '../primitives/ContentView';
import { HanziText } from '../primitives/HanziText';
import { ExerciseFrame } from '../shell/ExerciseFrame';
import styles from './exercises.module.css';

const PUNCTUATION = /^[\p{P}\s]+$/u;

/** A sentence with one wrong word: tap it, then check. */
export function SpotMistake({ config, onResult, onContinue }: ExerciseProps<SpotMistakeConfig>) {
  const { settings } = useSettings();
  const tokens = config.sentence.tokens;
  const wrongIndex = tokens.findIndex((t) => t.hanzi === config.wrong);
  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState<ExerciseStatus>('idle');
  const tapToSpeak = tapToSpeakEnabled(config);

  const choose = (i: number) => {
    if (status !== 'idle') return;
    setSelected(i);
    if (tapToSpeak && isChinese(tokens[i].hanzi)) speak(tokens[i].hanzi, { rate: settings.speechRate });
  };

  const check = () => {
    if (selected === null || status !== 'idle') return;
    const correct = selected === wrongIndex;
    setStatus(correct ? 'correct' : 'incorrect');
    onResult?.({ correct });
  };

  const graded = status !== 'idle';

  return (
    <ExerciseFrame
      instruction={config.instruction ?? 'Tap the wrong word'}
      status={status}
      canCheck={selected !== null}
      onCheck={check}
      onContinue={onContinue}
      correctAnswer={`${config.wrong} → ${config.fix}`}
      successMessage={`Well spotted! ${config.wrong} → ${config.fix}`}
    >
      {config.prompt && (
        <div className={styles.prompt}>
          <TapToSpeakContext.Provider value={tapToSpeak}>
            <ContentView content={config.prompt} />
          </TapToSpeakContext.Provider>
        </div>
      )}
      <div className={styles.spot} role="radiogroup" aria-label="Words in the sentence">
        {tokens.map((token, i) => {
          if (PUNCTUATION.test(token.hanzi)) {
            return (
              <span key={i} className={styles.spotPunct} lang="zh-CN">
                {token.hanzi}
              </span>
            );
          }
          const isWrong = graded && i === wrongIndex;
          return (
            <span key={i} className={styles.spotSlot}>
              <button
                type="button"
                role="radio"
                aria-checked={selected === i}
                disabled={graded}
                className={cx(
                  styles.spotWord,
                  selected === i && !graded && styles.spotSelected,
                  isWrong && styles.spotWrong,
                  graded && selected === i && i !== wrongIndex && styles.spotMissed,
                )}
                onClick={() => choose(i)}
              >
                <HanziText hanzi={token.hanzi} pinyin={token.pinyin} />
              </button>
              {isWrong && (
                <span className={styles.spotFix} lang="zh-CN">
                  {config.fix}
                </span>
              )}
            </span>
          );
        })}
      </div>
      {graded && config.explanation && <p className={styles.spotWhy}>💡 {config.explanation}</p>}
    </ExerciseFrame>
  );
}
