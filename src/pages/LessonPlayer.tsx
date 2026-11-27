import { Lesson } from '../components/shell/Lesson';
import type { LessonEntry } from '../lib/lessons';
import type { Mistakes } from '../lib/mistakes';
import styles from './pages.module.css';

interface LessonPlayerProps {
  lesson: LessonEntry | undefined;
  /** Where quitting or finishing the lesson goes: its folder, or the home page. */
  backHref: string;
  onComplete: (id: string, accuracy: number) => void;
  mistakes: Mistakes;
}

export function LessonPlayer({ lesson, backHref, onComplete, mistakes }: LessonPlayerProps) {
  if (!lesson) {
    return (
      <div className={styles.notFound}>
        <h1>Lesson not found</h1>
        <p>It may have been deleted, or it was uploaded in another browser.</p>
        <a href="#/">Back to lessons</a>
      </div>
    );
  }

  return (
    <div className={styles.player}>
      <div className={styles.playerBar}>
        <a href={backHref} className={styles.quit} aria-label="Quit lesson" title="Quit lesson">
          ✕
        </a>
        <span>{lesson.title}</span>
      </div>
      <div className={styles.card}>
        <Lesson
          key={lesson.id}
          exercises={lesson.exercises}
          onComplete={(result) => onComplete(lesson.id, result.accuracy)}
          onAnswer={(config, result) => mistakes.record(lesson.id, config, result)}
          summaryExtra={(result) =>
            result.wrongAnswers > 0 &&
            mistakes.items.length > 0 && (
              <p className={styles.reviewSummary}>
                The questions you missed are saved for later.{' '}
                <a href="#/review">🔁 Review mistakes ({mistakes.items.length})</a>
              </p>
            )
          }
          onExit={() => {
            window.location.hash = backHref;
          }}
        />
      </div>
    </div>
  );
}
