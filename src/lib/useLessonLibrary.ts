import { useCallback, useMemo, useState } from 'react';
import {
  builtInFolders,
  folderLessons,
  LessonFormatError,
  lessonToJson,
  loadProgress,
  loadUploads,
  loadUserFolders,
  parseLessonText,
  saveProgress,
  saveUploads,
  saveUserFolders,
  slugify,
  type FolderEntry,
  type LessonEntry,
  type ProgressMap,
} from './lessons';

const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_FOLDER_TITLE = 60;

export interface ImportResult {
  file: string;
  /** Title of the lesson when it was imported. */
  title?: string;
  /** True when it replaced an earlier upload of the same file name. */
  replaced?: boolean;
  /** Why it was rejected. */
  problems?: string[];
}

/**
 * Lessons and folders from /lessons plus the ones made in this browser, with
 * progress. A lesson whose folder no longer exists counts as outside any folder.
 */
export function useLessonLibrary() {
  const [uploads, setUploads] = useState(loadUploads);
  const [userFolders, setUserFolders] = useState(loadUserFolders);
  const [progress, setProgress] = useState(loadProgress);

  const folders = useMemo(() => [...builtInFolders, ...userFolders], [userFolders]);
  const lessons = useMemo(() => {
    const known = new Set(folders.map((f) => f.id));
    return [...folderLessons, ...uploads].map((lesson) =>
      lesson.folder && !known.has(lesson.folder) ? { ...lesson, folder: undefined } : lesson,
    );
  }, [folders, uploads]);

  const storeUploads = useCallback((next: LessonEntry[]) => {
    const ok = saveUploads(next);
    if (ok) setUploads(next);
    return ok;
  }, []);

  const storeFolders = useCallback((next: FolderEntry[]) => {
    const ok = saveUserFolders(next);
    if (ok) setUserFolders(next);
    return ok;
  }, []);

  /** Adds lesson files, into `folder` when given. */
  const importFiles = useCallback(
    async (files: File[], folder?: string): Promise<ImportResult[]> => {
      let next = uploads;
      const results: ImportResult[] = [];

      for (const file of files) {
        if (file.size > MAX_FILE_BYTES) {
          results.push({ file: file.name, problems: ['The file is larger than 1 MB.'] });
          continue;
        }
        try {
          const lesson = parseLessonText(await file.text());
          const entry: LessonEntry = {
            id: `upload-${slugify(file.name)}`,
            source: 'upload',
            ...(folder ? { folder } : {}),
            ...lesson,
          };
          const replaced = next.some((l) => l.id === entry.id);
          next = [...next.filter((l) => l.id !== entry.id), entry];
          results.push({ file: file.name, title: lesson.title, replaced });
        } catch (error) {
          results.push({
            file: file.name,
            problems: error instanceof LessonFormatError ? error.problems : [String(error)],
          });
        }
      }

      if (next !== uploads && !storeUploads(next)) {
        return files.map((file) => ({
          file: file.name,
          problems: ['The browser could not save the lesson (storage is full or disabled).'],
        }));
      }
      return results;
    },
    [uploads, storeUploads],
  );

  const removeLesson = useCallback(
    (id: string) => {
      storeUploads(uploads.filter((l) => l.id !== id));
      const { [id]: _removed, ...rest } = progress;
      saveProgress(rest);
      setProgress(rest);
    },
    [uploads, progress, storeUploads],
  );

  /** Moves an uploaded lesson into a folder, or out of every folder. */
  const moveLesson = useCallback(
    (id: string, folder: string | undefined) => {
      storeUploads(
        uploads.map((l) => {
          if (l.id !== id) return l;
          const { folder: _old, ...rest } = l;
          return folder ? { ...rest, folder } : rest;
        }),
      );
    },
    [uploads, storeUploads],
  );

  /** Creates a folder and returns its id, or undefined when it could not be saved. */
  const createFolder = useCallback(
    (title: string): string | undefined => {
      const clean = title.trim().slice(0, MAX_FOLDER_TITLE);
      if (!clean) return undefined;
      const base = `my-${slugify(clean)}`;
      let id = base;
      for (let n = 2; folders.some((f) => f.id === id); n++) id = `${base}-${n}`;
      return storeFolders([...userFolders, { id, title: clean, source: 'user' }]) ? id : undefined;
    },
    [folders, userFolders, storeFolders],
  );

  const renameFolder = useCallback(
    (id: string, title: string) => {
      const clean = title.trim().slice(0, MAX_FOLDER_TITLE);
      if (clean) storeFolders(userFolders.map((f) => (f.id === id ? { ...f, title: clean } : f)));
    },
    [userFolders, storeFolders],
  );

  /** Deletes one of the learner's folders; its lessons stay, outside any folder. */
  const deleteFolder = useCallback(
    (id: string) => {
      storeFolders(userFolders.filter((f) => f.id !== id));
      storeUploads(
        uploads.map((l) => {
          if (l.folder !== id) return l;
          const { folder: _old, ...rest } = l;
          return rest;
        }),
      );
    },
    [userFolders, uploads, storeFolders, storeUploads],
  );

  const recordCompletion = useCallback((id: string, accuracy: number) => {
    setProgress((current: ProgressMap) => {
      const before = current[id];
      const next = {
        ...current,
        [id]: {
          completions: (before?.completions ?? 0) + 1,
          bestAccuracy: Math.max(before?.bestAccuracy ?? 0, accuracy),
        },
      };
      saveProgress(next);
      return next;
    });
  }, []);

  return {
    lessons,
    folders,
    progress,
    importFiles,
    removeLesson,
    moveLesson,
    createFolder,
    renameFolder,
    deleteFolder,
    recordCompletion,
  };
}

/** Saves a lesson to the learner's computer as a .json file. */
export function downloadLesson(lesson: LessonEntry): void {
  const url = URL.createObjectURL(new Blob([lessonToJson(lesson)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${lesson.id.replace(/^upload-/, '')}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
