import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '../../lib/cx';
import type { ExerciseConfig, ExerciseResult } from '../../lib/types';
import { Exercise } from './Exercise';
import styles from './shell.module.css';

export interface LessonResult {
  /** Number of exercises in the lesson. */
  total: number;
  /** Exercises answered wrong at least once (each wrong try counts). */
  wrongAnswers: number;
  /** 0–100. */
  accuracy: number;
}

interface LessonProps {
  exercises: ExerciseConfig[];
  onComplete?: (result: LessonResult) => void;
  /** Called after every graded answer, retries included. */
  onAnswer?: (exercise: ExerciseConfig, result: ExerciseResult) => void;
  /** Extra content under the summary's stats. */
  summaryExtra?: (result: LessonResult) => ReactNode;
  /** Heading of the summary screen. Default: "Lesson complete!". */
  completeTitle?: string;
  /** Replaces what "Practice again" does (by default it replays the same exercises). */
  onRestart?: () => void;
  /** Adds a "Back to lessons" button to the summary screen. */
  onExit?: () => void;
}

/**
 * Runs a list of exercises in order with a progress bar. Exercises answered
 * wrong come back at the end until they are answered right.
 */
export function Lesson({
  exercises,
  onComplete,
  onAnswer,
  summaryExtra,
  completeTitle = 'Lesson complete!',
  onRestart,
  onExit,
}: LessonProps) {
  const [queue, setQueue] = useState(exercises);
  const [position, setPosition] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [wrongAnswers, setWrongAnswers] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const lastResult = useRef<ExerciseResult | null>(null);

  const finished = position >= queue.length;
  const total = exercises.length;
  const result: LessonResult = {
    total,
    wrongAnswers,
    accuracy: Math.round((total / Math.max(total + wrongAnswers, 1)) * 100),
  };

  const done = useRef(onComplete);
  done.current = onComplete;
  useEffect(() => {
    if (finished) done.current?.(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const handleResult = (r: ExerciseResult) => {
    lastResult.current = r;
    onAnswer?.(queue[position], r);
    if (!r.correct) {
      setWrongAnswers((n) => n + 1);
      setStreak(0);
    } else {
      setStreak((n) => {
        setBestStreak((best) => Math.max(best, n + 1));
        return n + 1;
      });
    }
  };

  const handleContinue = () => {
    if (lastResult.current?.correct) setCompleted((n) => n + 1);
    else setQueue((q) => [...q, q[position]]);
    lastResult.current = null;
    setPosition((p) => p + 1);
  };

  const restart = () => {
    setQueue(exercises);
    setPosition(0);
    setCompleted(0);
    setWrongAnswers(0);
    setStreak(0);
    setBestStreak(0);
  };

  return (
    <div className={styles.lesson}>
      <div className={styles.progressRow}>
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Lesson progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={completed}
        >
          <div className={styles.progressBar} style={{ width: `${(completed / total) * 100}%` }} />
        </div>
        {streak >= 3 && !finished && (
          <span key={streak} className={styles.streak} aria-label={`${streak} in a row`}>
            🔥 {streak}
          </span>
        )}
        <span className={styles.progressCount}>
          {completed} / {total}
        </span>
      </div>

      {finished ? (
        <div className={styles.summary}>
          <span className={styles.summaryEmoji} role="img" aria-label="Celebration">
            🎉
          </span>
          <h2>{completeTitle}</h2>
          <div className={styles.stats}>
            <div className={styles.stat}>
              <b>{result.accuracy}%</b>
              <span>accuracy</span>
            </div>
            <div className={styles.stat}>
              <b>{total}</b>
              <span>exercises</span>
            </div>
            {bestStreak >= 3 && (
              <div className={styles.stat}>
                <b>🔥 {bestStreak}</b>
                <span>best streak</span>
              </div>
            )}
          </div>
          {summaryExtra?.(result)}
          <div className={styles.summaryActions}>
            {onExit && (
              <button type="button" className={cx(styles.button, styles.primary)} onClick={onExit}>
                Back to lessons
              </button>
            )}
            <button
              type="button"
              className={cx(styles.button, onExit ? styles.secondary : styles.primary)}
              onClick={onRestart ?? restart}
            >
              Practice again
            </button>
          </div>
        </div>
      ) : (
        <Exercise
          key={position}
          config={queue[position]}
          onResult={handleResult}
          onContinue={handleContinue}
        />
      )}
    </div>
  );
}
