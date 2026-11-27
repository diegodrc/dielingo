import { useMemo, useState } from 'react';
import { Lesson } from '../components/shell/Lesson';
import { MASTERED_AFTER, pickReview, recordId, type Mistakes } from '../lib/mistakes';
import type { ExerciseConfig } from '../lib/types';
import styles from './pages.module.css';

interface ReviewProps {
  mistakes: Mistakes;
}

/** A session with the questions the learner got wrong most, from every lesson. */
export function Review({ mistakes }: ReviewProps) {
  const [round, setRound] = useState(0);
  // Picked once per round, so answering doesn't reshuffle the session.
  const [session, setSession] = useState(() => pickReview(mistakes.items));
  const lessonOf = useMemo(
    () => new Map<ExerciseConfig, string>(session.map((item) => [item.config, item.lessonId])),
    [session],
  );

  const nextRound = () => {
    setSession(pickReview(mistakes.items));
    setRound((n) => n + 1);
  };
  const left = mistakes.items.length;

  if (session.length === 0) {
    return (
      <div className={styles.notFound}>
        <span className={styles.reviewEmpty} role="img" aria-label="All done">
          🌟
        </span>
        <h1>Nothing to review</h1>
        <p>
          Questions you get wrong in a lesson show up here. Answer one right {MASTERED_AFTER} times in a row and it
          leaves the list.
        </p>
        <a href="#/">Back to lessons</a>
      </div>
    );
  }

  return (
    <div className={styles.player}>
      <div className={styles.playerBar}>
        <a href="#/" className={styles.quit} aria-label="Quit review" title="Quit review">
          ✕
        </a>
        <span>🔁 Review mistakes</span>
      </div>
      <div className={styles.card}>
        <Lesson
          key={round}
          exercises={session.map((item) => item.config)}
          onAnswer={(config, result) => {
            const lesson = lessonOf.get(config);
            if (lesson !== undefined) mistakes.record(lesson, config, result);
          }}
          completeTitle="Review complete!"
          summaryExtra={() => {
            const mastered = session.filter(
              (item) => !mistakes.map[recordId(item.lessonId, item.record.key)],
            ).length;
            return (
              <p className={styles.reviewSummary}>
                {mastered > 0 && (
                  <strong>
                    ✓ {mastered} {mastered === 1 ? 'question' : 'questions'} mastered and off your list.{' '}
                  </strong>
                )}
                {left > 0
                  ? `${left} ${left === 1 ? 'question' : 'questions'} left to review.`
                  : 'Your review list is empty. Great work!'}
              </p>
            );
          }}
          onRestart={nextRound}
          onExit={() => {
            window.location.hash = '#/';
          }}
        />
      </div>
    </div>
  );
}
