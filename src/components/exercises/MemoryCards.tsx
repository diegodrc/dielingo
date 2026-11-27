import { useEffect, useMemo, useRef, useState } from 'react';
import { cx } from '../../lib/cx';
import { speakableText, tapText, tapToSpeakEnabled } from '../../lib/content';
import { useSettings, useShuffled } from '../../lib/settings';
import { speak } from '../../lib/speech';
import type { Content, ExerciseProps, ExerciseStatus, MemoryCardsConfig } from '../../lib/types';
import { ContentView } from '../primitives/ContentView';
import { ExerciseFrame } from '../shell/ExerciseFrame';
import styles from './exercises.module.css';

interface Card {
  key: string;
  pair: string;
  content: Content;
}

/**
 * The memory game: every card starts face down. Flip two; if they belong to the
 * same pair they stay up, otherwise they turn back over.
 */
export function MemoryCards({ config, onResult, onContinue }: ExerciseProps<MemoryCardsConfig>) {
  const { settings } = useSettings();
  const all = useMemo<Card[]>(
    () =>
      config.pairs.flatMap((p) => [
        { key: `${p.id}:l`, pair: p.id, content: p.left },
        { key: `${p.id}:r`, pair: p.id, content: p.right },
      ]),
    [config.pairs],
  );
  const cards = useShuffled(all, config.shuffle);
  const [open, setOpen] = useState<string[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [miss, setMiss] = useState(false);
  const [status, setStatus] = useState<ExerciseStatus>('idle');
  const tapToSpeak = tapToSpeakEnabled(config);
  const mistakes = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flip = (card: Card) => {
    if (status !== 'idle' || open.length === 2 || open.includes(card.key) || found.includes(card.pair)) return;
    const audio = speakableText(card.content) ?? (tapToSpeak ? tapText(card.content) : undefined);
    if (audio) speak(audio, { rate: settings.speechRate });

    const next = [...open, card.key];
    setOpen(next);
    if (next.length < 2) return;

    const [a, b] = next.map((key) => cards.find((c) => c.key === key)!);
    if (a.pair === b.pair) {
      const now = [...found, a.pair];
      setFound(now);
      setOpen([]);
      if (now.length === config.pairs.length) {
        setStatus('correct');
        onResult?.({ correct: true, mistakes: mistakes.current });
      }
    } else {
      mistakes.current += 1;
      setMiss(true);
      timer.current = window.setTimeout(() => {
        setOpen([]);
        setMiss(false);
      }, 1000);
    }
  };

  return (
    <ExerciseFrame
      instruction={config.instruction}
      status={status}
      hideCheck
      onContinue={onContinue}
      successMessage={mistakes.current === 0 ? 'Perfect memory!' : 'All pairs found!'}
    >
      <p className={styles.gameMeta} aria-live="polite">
        <span>
          🃏 {found.length} / {config.pairs.length} pairs
        </span>
        <span>{mistakes.current > 0 && `${mistakes.current} miss${mistakes.current > 1 ? 'es' : ''}`}</span>
      </p>
      <div className={cx(styles.memory, cards.length > 12 && styles.memoryWide)}>
        {cards.map((card, i) => {
          const up = open.includes(card.key) || found.includes(card.pair);
          return (
            <button
              key={card.key}
              type="button"
              className={cx(
                styles.memoryCard,
                up && styles.memoryUp,
                found.includes(card.pair) && styles.memoryFound,
                miss && open.includes(card.key) && styles.memoryMiss,
              )}
              aria-label={up ? undefined : `Card ${i + 1}, face down`}
              aria-pressed={up}
              disabled={found.includes(card.pair)}
              onClick={() => flip(card)}
            >
              {up ? (
                <span className={styles.memoryFace}>
                  <ContentView content={card.content} mode="option" />
                </span>
              ) : (
                <span className={styles.memoryBack} aria-hidden="true">
                  ?
                </span>
              )}
            </button>
          );
        })}
      </div>
    </ExerciseFrame>
  );
}
