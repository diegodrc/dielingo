import { describe, expect, it } from 'vitest';
import type { LessonEntry } from './lessons';
import {
  exerciseKey,
  isMistake,
  MASTERED_AFTER,
  pickReview,
  recordAnswer,
  recordId,
  reviewList,
  type MistakeMap,
} from './mistakes';
import type { ExerciseConfig } from './types';

const mc = (text: string): ExerciseConfig => ({
  type: 'multipleChoice',
  prompt: { kind: 'text', text },
  options: [
    { id: 'a', content: { kind: 'text', text: 'yes' } },
    { id: 'b', content: { kind: 'text', text: 'no' } },
  ],
  answer: 'a',
});
const tones = (word: string, pinyin: string): ExerciseConfig => ({ type: 'tones', word, pinyin });
const memory: ExerciseConfig = {
  type: 'memoryCards',
  pairs: [
    { id: '1', left: { kind: 'text', text: 'a' }, right: { kind: 'text', text: 'b' } },
    { id: '2', left: { kind: 'text', text: 'c' }, right: { kind: 'text', text: 'd' } },
  ],
};

const lesson = (id: string, exercises: ExerciseConfig[]): LessonEntry =>
  ({ id, title: id, source: 'folder', exercises }) as LessonEntry;

describe('exerciseKey', () => {
  it('ignores key order and changes with the content', () => {
    const a = mc('Q1');
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as ExerciseConfig;
    expect(exerciseKey(reordered)).toBe(exerciseKey(a));
    expect(exerciseKey(mc('Q2'))).not.toBe(exerciseKey(a));
  });
});

describe('isMistake', () => {
  it('counts wrong answers and sloppy games, but not memory-card flips', () => {
    expect(isMistake(mc('Q'), { correct: false })).toBe(true);
    expect(isMistake(mc('Q'), { correct: true })).toBe(false);
    expect(isMistake({ ...memory, type: 'matchPairs' } as ExerciseConfig, { correct: true, mistakes: 1 })).toBe(false);
    expect(isMistake({ ...memory, type: 'matchPairs' } as ExerciseConfig, { correct: true, mistakes: 2 })).toBe(true);
    expect(isMistake(memory, { correct: true, mistakes: 9 })).toBe(false);
  });
});

describe('recordAnswer', () => {
  const q = mc('Q');
  const id = recordId('l1', exerciseKey(q));

  it('ignores right answers to questions never missed', () => {
    const map: MistakeMap = {};
    expect(recordAnswer(map, 'l1', q, { correct: true })).toBe(map);
  });

  it(`drops a question after ${MASTERED_AFTER} right answers in a row`, () => {
    let map = recordAnswer({}, 'l1', q, { correct: false }, 100);
    expect(map[id]).toEqual({ lesson: 'l1', key: exerciseKey(q), wrong: 1, right: 0, streak: 0, lastWrong: 100 });

    map = recordAnswer(map, 'l1', q, { correct: true });
    map = recordAnswer(map, 'l1', q, { correct: true });
    expect(map[id].streak).toBe(2);
    // A new mistake starts the count again.
    map = recordAnswer(map, 'l1', q, { correct: false }, 200);
    expect(map[id]).toMatchObject({ wrong: 2, right: 2, streak: 0, lastWrong: 200 });

    for (let i = 0; i < MASTERED_AFTER - 1; i++) map = recordAnswer(map, 'l1', q, { correct: true });
    expect(map[id]).toBeDefined();
    map = recordAnswer(map, 'l1', q, { correct: true });
    expect(map[id]).toBeUndefined();
  });
});

describe('reviewList and pickReview', () => {
  const a = mc('A');
  const b = mc('B');
  const t = tones('你好', 'nǐ hǎo');
  const lessons = [lesson('l1', [a, b, t])];

  it('skips questions that no longer exist and puts the hardest first', () => {
    let map: MistakeMap = {};
    map = recordAnswer(map, 'l1', a, { correct: false }, 1);
    map = recordAnswer(map, 'l1', b, { correct: false }, 2);
    map = recordAnswer(map, 'l1', b, { correct: false }, 3);
    map = recordAnswer(map, 'l1', t, { correct: false }, 4);
    map = recordAnswer(map, 'l1', t, { correct: true }); // on its way out
    map = recordAnswer(map, 'gone', a, { correct: false }); // lesson deleted
    map = recordAnswer(map, 'l1', mc('removed'), { correct: false }); // question rewritten

    const list = reviewList(map, lessons);
    expect(list.map((i) => i.config)).toEqual([b, a, t]);
    expect(list[0]).toMatchObject({ lessonId: 'l1', lessonTitle: 'l1' });
  });

  it('avoids the same kind of exercise twice in a row and keeps the size', () => {
    let map: MistakeMap = {};
    for (const [i, q] of [a, b, t].entries()) map = recordAnswer(map, 'l1', q, { correct: false }, 10 - i);
    const picked = pickReview(reviewList(map, lessons));
    expect(picked.map((i) => i.config.type)).toEqual(['multipleChoice', 'tones', 'multipleChoice']);
    expect(pickReview(reviewList(map, lessons), 2)).toHaveLength(2);
  });
});
