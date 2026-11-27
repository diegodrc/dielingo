import { useCallback, useEffect, useRef, useState } from 'react';
import { cx } from '../../lib/cx';
import { plainText, tapToSpeakEnabled } from '../../lib/content';
import { TapToSpeakContext, useShuffled } from '../../lib/settings';
import type { ExerciseProps, ExerciseStatus, SpeedItem, SpeedRoundConfig } from '../../lib/types';
import { ContentView } from '../primitives/ContentView';
import { ExerciseFrame } from '../shell/ExerciseFrame';
import styles from './exercises.module.css';

/** Share of right answers needed to pass the round. */
export const SPEED_PASS = 0.8;

type Phase = 'ready' | 'playing' | 'over';

/**
 * A timed round of yes/no cards: does the top card match the bottom one?
 * Answer fast; the round ends when the cards or the time run out.
 */
export function SpeedRound({ config, onResult, onContinue }: ExerciseProps<SpeedRoundConfig>) {
  const items = useShuffled(config.items, config.shuffle);
  const total = items.length;
  const seconds = config.seconds ?? total * 6;
  const need = Math.ceil(total * SPEED_PASS);

  const [phase, setPhase] = useState<Phase>('ready');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [flash, setFlash] = useState<'right' | 'wrong' | null>(null);
  const [left, setLeft] = useState(seconds * 1000);
  const [status, setStatus] = useState<ExerciseStatus>('idle');
  const [streak, setStreak] = useState(0);
  const tapToSpeak = tapToSpeakEnabled(config);
  const deadline = useRef(0);
  const flashTimer = useRef<number | undefined>(undefined);
  const latest = useRef<boolean[]>([]);
  const ended = useRef(false);

  const right = answers.filter(Boolean).length;

  const finish = useCallback(
    (final: boolean[]) => {
      if (ended.current) return;
      ended.current = true;
      window.clearTimeout(flashTimer.current);
      setFlash(null);
      const score = final.filter(Boolean).length;
      const passed = score >= need;
      setPhase('over');
      setStatus(passed ? 'correct' : 'incorrect');
      onResult?.({ correct: passed, mistakes: total - score });
    },
    [need, onResult, total],
  );

  // The clock.
  useEffect(() => {
    if (phase !== 'playing') return;
    const tick = window.setInterval(() => {
      const remaining = Math.max(0, deadline.current - Date.now());
      setLeft(remaining);
      if (remaining === 0) {
        window.clearInterval(tick);
        finish(latest.current);
      }
    }, 100);
    return () => window.clearInterval(tick);
  }, [phase, finish]);

  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const start = () => {
    deadline.current = Date.now() + seconds * 1000;
    setLeft(seconds * 1000);
    setPhase('playing');
  };

  const answer = (saysMatch: boolean) => {
    if (phase !== 'playing' || flash) return;
    const ok = items[index].match === saysMatch;
    const next = [...answers, ok];
    latest.current = next;
    setAnswers(next);
    setStreak(ok ? streak + 1 : 0);
    setFlash(ok ? 'right' : 'wrong');
    flashTimer.current = window.setTimeout(() => {
      setFlash(null);
      if (index + 1 >= total) finish(next);
      else setIndex(index + 1);
    }, ok ? 250 : 650);
  };

  // ← no match, → match (also N / Y).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'n') answer(false);
      if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'y') answer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const item: SpeedItem | undefined = items[index];
  const missed = items.filter((_, i) => i < answers.length && !answers[i]);
  const unanswered = total - answers.length;

  return (
    <ExerciseFrame
      instruction={config.instruction}
      status={status}
      hideCheck
      onContinue={onContinue}
      successMessage={right === total ? `Flawless! ${right} / ${total} ⚡` : `${right} / ${total} — fast work!`}
    >
      {phase === 'ready' && (
        <div className={styles.speedReady}>
          <span className={styles.speedIcon} aria-hidden="true">
            ⏱️
          </span>
          <p>
            <b>{total} cards</b> in <b>{seconds} seconds</b>. Does the top match the bottom?
            <br />
            Get {need} right to pass.
          </p>
          <button type="button" className={styles.speedStart} onClick={start} autoFocus>
            Start!
          </button>
        </div>
      )}

      {phase === 'playing' && item && (
        <TapToSpeakContext.Provider value={tapToSpeak}>
          <div className={styles.gameMeta}>
            <span>
              ⚡ {index + 1} / {total}
            </span>
            {streak >= 3 && <span className={styles.streak}>🔥 {streak}</span>}
            <span className={cx(left < 5000 && styles.hurry)}>{Math.ceil(left / 1000)}s</span>
          </div>
          <div
            className={styles.timer}
            role="progressbar"
            aria-label="Time left"
            aria-valuemin={0}
            aria-valuemax={seconds}
            aria-valuenow={Math.ceil(left / 1000)}
          >
            <div style={{ width: `${(left / (seconds * 1000)) * 100}%` }} />
          </div>
          <div
            key={index}
            className={cx(styles.speedPair, flash === 'right' && styles.speedRight, flash === 'wrong' && styles.speedWrong)}
          >
            <div className={styles.speedCard}>
              <ContentView content={item.top} />
            </div>
            <span className={styles.speedEquals} aria-hidden="true">
              {flash === 'right' ? '✓' : flash === 'wrong' ? '✕' : '='}
            </span>
            <div className={styles.speedCard}>
              <ContentView content={item.bottom} />
            </div>
          </div>
          <div className={styles.speedButtons}>
            <button type="button" className={cx(styles.speedNo)} onClick={() => answer(false)}>
              ✕ No match
            </button>
            <button type="button" className={cx(styles.speedYes)} onClick={() => answer(true)}>
              ✓ Match
            </button>
          </div>
        </TapToSpeakContext.Provider>
      )}

      {phase === 'over' && (
        <div className={styles.speedOver}>
          <span className={styles.speedScore}>
            {right} / {total}
          </span>
          {unanswered > 0 && <p className={styles.muted}>⏰ Time's up! {unanswered} not answered.</p>}
          {missed.length > 0 && (
            <ul className={styles.speedMissed} aria-label="Missed cards">
              {missed.map((m, i) => (
                <li key={i}>
                  <span lang="zh-CN">{plainText(m.top)}</span>
                  <span>{m.match ? '=' : '≠'}</span>
                  <span lang="zh-CN">{plainText(m.bottom)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </ExerciseFrame>
  );
}
