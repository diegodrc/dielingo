import { useCallback, useMemo, useState } from 'react';
import type { LessonEntry } from './lessons';
import type { ExerciseConfig, ExerciseResult } from './types';

/*
 * Questions the learner got wrong, kept in this browser so they can be
 * reviewed later. A question leaves the list after MASTERED_AFTER right
 * answers in a row; a new mistake starts the count again.
 */

const STORAGE_KEY = 'dielingo.mistakes.v1';
/** Right answers in a row that take a question off the review list. */
export const MASTERED_AFTER = 3;
/** Questions in one review session. */
export const REVIEW_SIZE = 15;

export interface MistakeRecord {
  /** Lesson the question belongs to. */
  lesson: string;
  /** Fingerprint of the question's content (see exerciseKey). */
  key: string;
  wrong: number;
  right: number;
  /** Right answers in a row since the last mistake. */
  streak: number;
  /** Time of the last mistake, in ms. */
  lastWrong: number;
}

/** Records by recordId(lesson, key). */
export type MistakeMap = Record<string, MistakeRecord>;

export interface ReviewItem {
  lessonId: string;
  lessonTitle: string;
  config: ExerciseConfig;
  record: MistakeRecord;
}

export const recordId = (lesson: string, key: string) => `${lesson}#${key}`;

// ---- Fingerprint ---------------------------------------------------------------

/** JSON with sorted object keys, so the same content always gives the same text. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .filter((k) => object[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(object[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** 53-bit string hash (cyrb53). */
function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Identifies a question by its content, not its place in the lesson: when a
 * lesson is rewritten, unchanged questions keep their history and removed
 * ones drop off the list.
 */
export function exerciseKey(config: ExerciseConfig): string {
  return hash(stableJson(config));
}

// ---- Recording -----------------------------------------------------------------

/**
 * Whether an answer shows the question is hard. Games that let the learner
 * retry end as "correct", so their slips count too, except in memory cards,
 * where turning over the wrong card is how the game is played.
 */
export function isMistake(config: ExerciseConfig, result: ExerciseResult): boolean {
  if (!result.correct) return true;
  if (config.type === 'memoryCards') return false;
  const allowed = config.type === 'strokeDraw' ? 3 : 2;
  return (result.mistakes ?? 0) >= allowed;
}

/** Returns the map after one answer. Does not change `map`. */
export function recordAnswer(
  map: MistakeMap,
  lesson: string,
  config: ExerciseConfig,
  result: ExerciseResult,
  now = Date.now(),
): MistakeMap {
  const key = exerciseKey(config);
  const id = recordId(lesson, key);
  const before = map[id];

  if (isMistake(config, result)) {
    return {
      ...map,
      [id]: {
        lesson,
        key,
        wrong: (before?.wrong ?? 0) + 1,
        right: before?.right ?? 0,
        streak: 0,
        lastWrong: now,
      },
    };
  }

  if (!before) return map;
  const next = { ...map };
  if (before.streak + 1 >= MASTERED_AFTER) delete next[id];
  else next[id] = { ...before, right: before.right + 1, streak: before.streak + 1 };
  return next;
}

// ---- Review list ---------------------------------------------------------------

/** The recorded questions that still exist in a lesson, hardest first. */
export function reviewList(map: MistakeMap, lessons: LessonEntry[]): ReviewItem[] {
  const byLesson = new Map(lessons.map((l) => [l.id, l]));
  const keysOf = new Map<string, Map<string, ExerciseConfig>>();
  const items: ReviewItem[] = [];

  for (const record of Object.values(map)) {
    const lesson = byLesson.get(record.lesson);
    if (!lesson) continue;
    let keys = keysOf.get(lesson.id);
    if (!keys) {
      keys = new Map(lesson.exercises.map((e) => [exerciseKey(e), e]));
      keysOf.set(lesson.id, keys);
    }
    const config = keys.get(record.key);
    if (config) items.push({ lessonId: lesson.id, lessonTitle: lesson.title, config, record });
  }

  return items.sort(
    (a, b) =>
      a.record.streak - b.record.streak ||
      b.record.wrong - a.record.wrong ||
      b.record.lastWrong - a.record.lastWrong,
  );
}

/**
 * Picks the questions for one review session: the hardest ones, reordered so
 * the same kind of exercise doesn't come twice in a row when it can be avoided.
 */
export function pickReview(items: ReviewItem[], size = REVIEW_SIZE): ReviewItem[] {
  const left = items.slice(0, size);
  const picked: ReviewItem[] = [];
  while (left.length > 0) {
    const previous = picked[picked.length - 1]?.config.type;
    const index = Math.max(
      left.findIndex((item) => item.config.type !== previous),
      0,
    );
    picked.push(left.splice(index, 1)[0]);
  }
  return picked;
}

// ---- Storage -------------------------------------------------------------------

function isRecord(value: unknown): value is MistakeRecord {
  if (value === null || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.lesson === 'string' &&
    typeof r.key === 'string' &&
    ['wrong', 'right', 'streak', 'lastWrong'].every((k) => typeof r[k] === 'number')
  );
}

export function loadMistakes(): MistakeMap {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) return {};
    return Object.fromEntries(Object.entries(stored).filter(([, value]) => isRecord(value)));
  } catch {
    return {};
  }
}

function saveMistakes(map: MistakeMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Private mode or full storage: the review list just isn't kept.
  }
}

/** The learner's review list, kept in this browser. */
export function useMistakes(lessons: LessonEntry[]) {
  const [map, setMap] = useState(loadMistakes);

  const record = useCallback((lesson: string, config: ExerciseConfig, result: ExerciseResult) => {
    setMap((current) => {
      const next = recordAnswer(current, lesson, config, result);
      if (next !== current) saveMistakes(next);
      return next;
    });
  }, []);

  const items = useMemo(() => reviewList(map, lessons), [map, lessons]);

  return { map, items, record };
}

export type Mistakes = ReturnType<typeof useMistakes>;
