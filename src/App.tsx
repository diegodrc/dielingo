import { useEffect, useRef, useState } from 'react';
import { cx } from './lib/cx';
import { useSettings } from './lib/settings';
import { useVoiceStatus } from './lib/speech';
import { useMistakes } from './lib/mistakes';
import { useLessonLibrary } from './lib/useLessonLibrary';
import { useUpdateAvailable } from './lib/version';
import { Gallery } from './pages/Gallery';
import { LessonPlayer } from './pages/LessonPlayer';
import { Lessons } from './pages/Lessons';
import { Review } from './pages/Review';
import { isFirstVisit, Tutorial } from './pages/Tutorial';
import styles from './pages/pages.module.css';

function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export function App() {
  const hash = useHash();
  const { settings, update } = useSettings();
  const voice = useVoiceStatus();
  const library = useLessonLibrary();
  const mistakes = useMistakes(library.lessons);
  // Step of the tutorial that is open, or null. It opens by itself on the first
  // visit, unless the visitor arrived straight into a lesson.
  const [tutorialStep, setTutorialStep] = useState<number | null>(() =>
    isFirstVisit() && !window.location.hash.startsWith('#/lesson/') ? 0 : null,
  );

  // Routes: #/ (folders) · #/folder/<id> (its lessons) · #/lesson/<id> (play)
  // · #/review (mistakes from every lesson) · #/types[/<code>] (exercise catalogue)
  const routeId = (prefix: string) =>
    hash.startsWith(prefix) ? decodeURIComponent(hash.slice(prefix.length)) : undefined;
  const lessonId = routeId('#/lesson/');
  const folderId = routeId('#/folder/');
  const lesson = library.lessons.find((l) => l.id === lessonId);
  const onReview = hash === '#/review';
  // Lessons and reviews: exercises play, and progress would be lost on reload.
  const onLesson = lessonId !== undefined || onReview;
  const onTypes = hash.startsWith('#/types');
  const exampleCode = hash.startsWith('#/types/') ? hash.slice('#/types/'.length) : undefined;

  // In a lesson the prompt audio plays by itself; in the catalogue it waits for a tap.
  useEffect(() => {
    update({ autoPlay: onLesson });
  }, [onLesson, update]);

  // A newer build is live. Outside a lesson, moving to another page loads it
  // quietly; in a lesson the banner waits, so no progress is lost.
  const updateAvailable = useUpdateAvailable();
  const hashWhenFound = useRef<string | null>(null);
  useEffect(() => {
    if (!updateAvailable) return;
    if (hashWhenFound.current === null) hashWhenFound.current = hash;
    else if (hash !== hashWhenFound.current && !onLesson) window.location.reload();
  }, [updateAvailable, hash, onLesson]);

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <a href="#/" className={styles.logo}>
          <span lang="zh-CN">学</span> Dielingo
        </a>
        <nav className={styles.nav}>
          <a href="#/" className={cx(styles.navLink, !onTypes && styles.navActive)}>
            Lessons
          </a>
          <a href="#/types" className={cx(styles.navLink, onTypes && styles.navActive)}>
            Exercise types
          </a>
        </nav>
        <button
          type="button"
          className={styles.help}
          onClick={() => setTutorialStep(0)}
          aria-label="How it works"
          title="How it works"
        >
          ?
        </button>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={settings.showPinyin}
            onChange={(e) => update({ showPinyin: e.target.checked })}
          />
          Pinyin
        </label>
      </header>

      {updateAvailable && (
        <div className={styles.update} role="status">
          <span>A new version of Dielingo is available.</span>
          <button type="button" className={styles.updateButton} onClick={() => window.location.reload()}>
            Refresh
          </button>
        </div>
      )}

      {(voice === 'missing' || voice === 'unsupported') && (
        <p className={styles.warning} role="alert">
          {voice === 'missing'
            ? 'No Chinese voice is installed in this browser, so audio may be silent or wrong. On Windows, add Chinese (Simplified) under Settings → Time & language → Speech.'
            : 'This browser does not support speech synthesis, so audio exercises will be silent.'}
        </p>
      )}

      <main className={styles.main}>
        {onReview ? (
          <Review mistakes={mistakes} />
        ) : onLesson ? (
          <LessonPlayer
            lesson={lesson}
            backHref={lesson?.folder ? `#/folder/${lesson.folder}` : '#/'}
            onComplete={library.recordCompletion}
            mistakes={mistakes}
          />
        ) : onTypes ? (
          <Gallery selectedCode={exampleCode} />
        ) : (
          <Lessons
            key={folderId ?? ''}
            library={library}
            folderId={folderId}
            onCreateWithAi={() => setTutorialStep(2)}
            reviewCount={mistakes.items.length}
          />
        )}
      </main>

      {tutorialStep !== null && (
        <Tutorial
          key={tutorialStep}
          startStep={tutorialStep}
          firstLessonId={onLesson ? undefined : library.lessons[0]?.id}
          onClose={() => setTutorialStep(null)}
        />
      )}
    </div>
  );
}
