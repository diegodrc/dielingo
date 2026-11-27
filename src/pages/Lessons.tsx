import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { cx } from '../lib/cx';
import { folderProblems, type FolderEntry, type LessonEntry } from '../lib/lessons';
import {
  downloadLesson,
  MAX_FOLDER_TITLE,
  type ImportResult,
  type useLessonLibrary,
} from '../lib/useLessonLibrary';
import shell from '../components/shell/shell.module.css';
import styles from './pages.module.css';

type Library = ReturnType<typeof useLessonLibrary>;

interface LessonsProps {
  library: Library;
  /** The folder being shown; the home page (all folders) when undefined. */
  folderId?: string;
  /** Opens the guide on how to have an AI assistant write a lesson. */
  onCreateWithAi: () => void;
  /** Questions waiting in the review list. */
  reviewCount?: number;
}

/**
 * The home page lists the folders and the lessons outside any folder; a folder
 * page lists its lessons. Both can take uploads, which land where you are.
 */
export function Lessons({ library, folderId, onCreateWithAi, reviewCount = 0 }: LessonsProps) {
  const { lessons, folders, importFiles } = library;
  const input = useRef<HTMLInputElement>(null);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [dragging, setDragging] = useState(false);

  const folder = folderId === undefined ? undefined : folders.find((f) => f.id === folderId);
  if (folderId !== undefined && !folder) {
    return (
      <div className={styles.notFound}>
        <h1>Folder not found</h1>
        <p>It may have been deleted, or it was created in another browser.</p>
        <a href="#/">Back to lessons</a>
      </div>
    );
  }

  const shown = lessons.filter((l) => l.folder === folder?.id);

  const add = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setResults(await importFiles([...files], folder?.id));
    if (input.current) input.current.value = '';
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void add(event.dataTransfer.files);
  };

  const browse = () => input.current?.click();

  return (
    <div className={styles.lessons}>
      {folder ? (
        <FolderHeader folder={folder} library={library} onUpload={browse} onCreateWithAi={onCreateWithAi} />
      ) : (
        <div className={styles.lessonsHeader}>
          <div>
            <h1>Lessons</h1>
            <p>Open a folder and pick a lesson, or add your own from a .json file.</p>
          </div>
          <div className={styles.headerActions}>
            <button type="button" className={cx(shell.button, shell.secondary)} onClick={onCreateWithAi}>
              ✨ Create with AI
            </button>
            <button type="button" className={cx(shell.button, shell.primary)} onClick={browse}>
              Upload lesson
            </button>
          </div>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        aria-label="Upload lesson files"
        onChange={(e) => void add(e.target.files)}
      />

      {results.length > 0 && <ImportResults results={results} onDismiss={() => setResults([])} />}

      {!folder &&
        folderProblems.map(({ file, problems }) => (
          <p key={file} className={styles.resultBad} role="alert">
            <strong>lessons/{file}</strong> was skipped: {problems[0]}
            {problems.length > 1 && ` (+${problems.length - 1} more)`}
          </p>
        ))}

      {!folder && reviewCount > 0 && (
        <a href="#/review" className={styles.reviewCard}>
          <span className={styles.reviewIcon} aria-hidden="true">
            🔁
          </span>
          <span className={styles.folderText}>
            <strong>Review mistakes</strong>
            <span className={styles.folderMeta}>
              {reviewCount} {reviewCount === 1 ? 'question' : 'questions'} you got wrong, ready to practise again
            </span>
          </span>
          <span className={styles.reviewGo}>Start</span>
        </a>
      )}

      {!folder && <FolderGrid library={library} />}

      {!folder && shown.length > 0 && <h2 className={styles.sectionHeading}>Not in a folder</h2>}

      <div className={styles.lessonGrid}>
        {shown.map((lesson, index) => (
          <LessonCard key={lesson.id} lesson={lesson} number={index + 1} library={library} />
        ))}

        <div
          className={cx(styles.dropzone, dragging && styles.dropzoneActive)}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span className={styles.dropIcon} aria-hidden="true">
            ＋
          </span>
          <strong>{folder ? `Add a lesson to ${folder.title}` : 'Add a lesson'}</strong>
          <span>
            Drop .json files here or{' '}
            <button type="button" className={styles.linkButton} onClick={browse}>
              browse
            </button>
            . No file yet?{' '}
            <button type="button" className={styles.linkButton} onClick={onCreateWithAi}>
              Create one with AI
            </button>
            .
          </span>
        </div>
      </div>
    </div>
  );
}

// ---- Folders -----------------------------------------------------------------

function FolderGrid({ library }: { library: Library }) {
  const { folders, lessons, progress, createFolder } = library;
  const [creating, setCreating] = useState(false);

  return (
    <section className={styles.folderSection} aria-label="Folders">
      <div className={styles.folderGrid}>
        {folders.map((folder) => {
          const inside = lessons.filter((l) => l.folder === folder.id);
          const done = inside.filter((l) => progress[l.id]).length;
          const percent = inside.length ? Math.round((done / inside.length) * 100) : 0;
          return (
            <a key={folder.id} href={`#/folder/${folder.id}`} className={styles.folderCard}>
              <span className={styles.folderIcon} aria-hidden="true">
                {folder.icon ?? '📁'}
              </span>
              <span className={styles.folderText}>
                <strong>{folder.title}</strong>
                <span className={styles.folderMeta}>
                  {inside.length} {inside.length === 1 ? 'lesson' : 'lessons'}
                  {done > 0 && ` · ${done} done`}
                  {folder.source === 'user' && <span className={styles.tag}>Yours</span>}
                </span>
                <span
                  className={styles.folderBar}
                  role="progressbar"
                  aria-label={`${folder.title} progress`}
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span style={{ width: `${percent}%` }} />
                </span>
              </span>
            </a>
          );
        })}

        {creating ? (
          <FolderNameForm
            label="New folder name"
            submitLabel="Create"
            onSubmit={(title) => {
              const id = createFolder(title);
              setCreating(false);
              if (id) window.location.hash = `#/folder/${id}`;
            }}
            onCancel={() => setCreating(false)}
          />
        ) : (
          <button type="button" className={styles.folderNew} onClick={() => setCreating(true)}>
            <span aria-hidden="true">＋</span> New folder
          </button>
        )}
      </div>
    </section>
  );
}

interface FolderHeaderProps {
  folder: FolderEntry;
  library: Library;
  onUpload: () => void;
  onCreateWithAi: () => void;
}

function FolderHeader({ folder, library, onUpload, onCreateWithAi }: FolderHeaderProps) {
  const [renaming, setRenaming] = useState(false);
  const own = folder.source === 'user';

  const remove = () => {
    const count = library.lessons.filter((l) => l.folder === folder.id).length;
    const note = count ? ` Its ${count} ${count === 1 ? 'lesson stays' : 'lessons stay'}, outside any folder.` : '';
    if (window.confirm(`Delete the folder “${folder.title}”?${note}`)) {
      library.deleteFolder(folder.id);
      window.location.hash = '#/';
    }
  };

  return (
    <div className={styles.folderHeader}>
      <a href="#/" className={styles.back}>
        ← All folders
      </a>
      <div className={styles.lessonsHeader}>
        <div className={styles.folderTitle}>
          <span className={styles.folderIcon} aria-hidden="true">
            {folder.icon ?? '📁'}
          </span>
          {renaming ? (
            <FolderNameForm
              label="Folder name"
              submitLabel="Save"
              initial={folder.title}
              onSubmit={(title) => {
                library.renameFolder(folder.id, title);
                setRenaming(false);
              }}
              onCancel={() => setRenaming(false)}
            />
          ) : (
            <div>
              <h1>{folder.title}</h1>
              {folder.description && <p>{folder.description}</p>}
            </div>
          )}
        </div>
        <div className={styles.headerActions}>
          {own && !renaming && (
            <>
              <button type="button" className={cx(shell.button, shell.secondary)} onClick={() => setRenaming(true)}>
                Rename
              </button>
              <button type="button" className={cx(shell.button, shell.secondary)} onClick={remove}>
                Delete folder
              </button>
            </>
          )}
          <button type="button" className={cx(shell.button, shell.secondary)} onClick={onCreateWithAi}>
            ✨ Create with AI
          </button>
          <button type="button" className={cx(shell.button, shell.primary)} onClick={onUpload}>
            Upload lesson
          </button>
        </div>
      </div>
    </div>
  );
}

interface FolderNameFormProps {
  label: string;
  submitLabel: string;
  initial?: string;
  onSubmit: (title: string) => void;
  onCancel: () => void;
}

function FolderNameForm({ label, submitLabel, initial = '', onSubmit, onCancel }: FolderNameFormProps) {
  const [title, setTitle] = useState(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim()) onSubmit(title);
  };
  return (
    <form className={styles.folderForm} onSubmit={submit}>
      <input
        className={styles.folderInput}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        maxLength={MAX_FOLDER_TITLE}
        placeholder="e.g. My vocabulary"
        aria-label={label}
        autoFocus
      />
      <div className={styles.folderFormActions}>
        <button type="submit" className={cx(shell.button, shell.primary)} disabled={!title.trim()}>
          {submitLabel}
        </button>
        <button type="button" className={cx(shell.button, shell.secondary)} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---- Lessons -----------------------------------------------------------------

function LessonCard({ lesson, number, library }: { lesson: LessonEntry; number: number; library: Library }) {
  const done = library.progress[lesson.id];
  const count = lesson.exercises.length;
  const uploaded = lesson.source === 'upload';

  const remove = () => {
    if (window.confirm(`Delete “${lesson.title}” from this browser? This cannot be undone.`)) {
      library.removeLesson(lesson.id);
    }
  };

  return (
    <article className={cx(styles.lessonCard, done && styles.lessonDone)}>
      <div className={styles.lessonTop}>
        <span className={styles.lessonNumber} aria-hidden="true">
          {done ? '✓' : number}
        </span>
        {uploaded && <span className={styles.tag}>Uploaded</span>}
      </div>
      <h2>{lesson.title}</h2>
      {lesson.description && <p>{lesson.description}</p>}
      <p className={styles.lessonMeta}>
        {count} {count === 1 ? 'exercise' : 'exercises'}
        {done && ` · best ${done.bestAccuracy}% · done ${done.completions}×`}
      </p>
      {uploaded && (
        <label className={styles.moveField}>
          <span>Folder</span>
          <select
            aria-label={`Folder for ${lesson.title}`}
            value={lesson.folder ?? ''}
            onChange={(e) => library.moveLesson(lesson.id, e.target.value || undefined)}
          >
            <option value="">No folder</option>
            {library.folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={styles.lessonActions}>
        <a href={`#/lesson/${lesson.id}`} className={cx(shell.button, shell.primary, styles.start)}>
          {done ? 'Practice' : 'Start'}
        </a>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => downloadLesson(lesson)}
          aria-label={`Download ${lesson.title} as JSON`}
          title="Download .json"
        >
          ⬇
        </button>
        {uploaded && (
          <button
            type="button"
            className={cx(styles.iconButton, styles.iconDanger)}
            onClick={remove}
            aria-label={`Delete ${lesson.title}`}
            title="Delete"
          >
            ✕
          </button>
        )}
      </div>
    </article>
  );
}

function ImportResults({ results, onDismiss }: { results: ImportResult[]; onDismiss: () => void }) {
  return (
    <ul className={styles.results} aria-live="polite">
      {results.map((result) => (
        <li key={result.file} className={result.problems ? styles.resultBad : styles.resultOk}>
          <strong>{result.file}</strong>
          {result.problems ? (
            <>
              <span> could not be added:</span>
              <ul>
                {result.problems.slice(0, 6).map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
                {result.problems.length > 6 && <li>…and {result.problems.length - 6} more.</li>}
              </ul>
            </>
          ) : (
            <span>
              {' '}
              {result.replaced ? 'replaced' : 'added'} “{result.title}”.
            </span>
          )}
        </li>
      ))}
      <li>
        <button type="button" className={styles.dismiss} onClick={onDismiss}>
          Dismiss
        </button>
      </li>
    </ul>
  );
}
