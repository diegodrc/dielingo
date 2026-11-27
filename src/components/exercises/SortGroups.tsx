import { useEffect, useRef, useState } from 'react';
import { tapToSpeakEnabled } from '../../lib/content';
import { TapToSpeakContext, useShuffled } from '../../lib/settings';
import type { ExerciseProps, ExerciseStatus, SortGroupsConfig } from '../../lib/types';
import { ContentView } from '../primitives/ContentView';
import { OptionCard } from '../primitives/OptionCard';
import { ExerciseFrame } from '../shell/ExerciseFrame';
import styles from './exercises.module.css';

/**
 * Cards come one at a time; the learner taps the group each one belongs to.
 * A wrong group shakes and the card stays until it goes in the right one.
 */
export function SortGroups({ config, onResult, onContinue }: ExerciseProps<SortGroupsConfig>) {
  const deck = useShuffled(config.items, config.shuffle);
  const [index, setIndex] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [wrong, setWrong] = useState<string | null>(null);
  const [status, setStatus] = useState<ExerciseStatus>('idle');
  const tapToSpeak = tapToSpeakEnabled(config);
  const mistakes = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const card = deck[index];

  const drop = (group: string) => {
    if (status !== 'idle' || !card) return;
    if (group !== card.group) {
      mistakes.current += 1;
      setWrong(group);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setWrong(null), 500);
      return;
    }
    setWrong(null);
    setCounts({ ...counts, [group]: (counts[group] ?? 0) + 1 });
    if (index + 1 === deck.length) {
      setIndex(index + 1);
      setStatus('correct');
      onResult?.({ correct: true, mistakes: mistakes.current });
    } else setIndex(index + 1);
  };

  // Number keys pick a group.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const group = config.groups[Number(event.key) - 1];
      if (group && !event.ctrlKey && !event.metaKey && !event.altKey) drop(group.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <ExerciseFrame
      instruction={config.instruction}
      status={status}
      hideCheck
      onContinue={onContinue}
      successMessage={mistakes.current === 0 ? 'Perfectly sorted!' : 'All sorted!'}
    >
      <p className={styles.gameMeta}>
        <span>
          🗂️ {Math.min(index, deck.length)} / {deck.length}
        </span>
        <span>{mistakes.current > 0 && `${mistakes.current} miss${mistakes.current > 1 ? 'es' : ''}`}</span>
      </p>
      <div className={styles.sortStage} aria-live="polite">
        {card ? (
          <div key={index} className={styles.sortCard}>
            <TapToSpeakContext.Provider value={tapToSpeak}>
              <ContentView content={card.content} />
            </TapToSpeakContext.Provider>
          </div>
        ) : (
          <div className={styles.sortDone} role="img" aria-label="Done">
            ✨
          </div>
        )}
      </div>
      <div className={styles.sortGroups} role="group" aria-label="Groups">
        {config.groups.map((group, i) => (
          <OptionCard
            key={group.id}
            state={wrong === group.id ? 'wrong' : 'default'}
            badge={String(i + 1)}
            disabled={status !== 'idle'}
            onClick={() => drop(group.id)}
          >
            <span className={styles.sortLabel}>
              {group.emoji && <span aria-hidden="true">{group.emoji}</span>}
              <span>{group.label}</span>
              <span className={styles.sortCount} aria-label={`${counts[group.id] ?? 0} sorted`}>
                {counts[group.id] ?? 0}
              </span>
            </span>
          </OptionCard>
        ))}
      </div>
    </ExerciseFrame>
  );
}
