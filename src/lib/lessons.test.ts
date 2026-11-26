import { describe, expect, it } from 'vitest';
import { isPinyinPrompt } from './content';
import {
  builtInFolders,
  folderLessons,
  parseFolder,
  folderProblems,
  LessonFormatError,
  lessonToJson,
  parseLesson,
  parseLessonText,
  slugify,
} from './lessons';

const valid = {
  title: 'Animals',
  exercises: [
    {
      type: 'multipleChoice',
      prompt: { kind: 'hanzi', hanzi: '猫' },
      options: [
        { id: 'cat', content: { kind: 'text', text: 'cat' } },
        { id: 'dog', content: { kind: 'text', text: 'dog' } },
      ],
      answer: 'cat',
    },
  ],
};

const problemsOf = (data: unknown): string[] => {
  try {
    parseLesson(data);
    return [];
  } catch (error) {
    return (error as LessonFormatError).problems;
  }
};

describe('parseLesson', () => {
  it('accepts a valid lesson and survives a JSON round trip', () => {
    const lesson = parseLesson(valid);
    expect(lesson.title).toBe('Animals');
    expect(parseLessonText(lessonToJson(lesson))).toEqual(lesson);
  });

  it('rejects files that are not lessons', () => {
    expect(problemsOf([])).toEqual(['The file must contain a JSON object.']);
    expect(problemsOf({})).toEqual(['Missing "title".', '"exercises" must be a non-empty list.']);
    expect(() => parseLessonText('{ not json')).toThrow(LessonFormatError);
  });

  it('says which exercise is wrong and why', () => {
    const lesson = {
      title: 'Broken',
      exercises: [
        { ...valid.exercises[0], answer: 'bird' },
        { type: 'quiz' },
        { type: 'strokeDraw', character: '你好' },
        {
          type: 'wordBank',
          prompt: { kind: 'text', text: 'I drink tea' },
          answer: ['我', '喝', '茶'],
          acceptedAnswers: [['我', '喝', '水']],
        },
        { type: 'matchPairs', pairs: [{ id: 'a', left: { kind: 'text' }, right: { kind: 'video' } }] },
      ],
    };
    const problems = problemsOf(lesson);
    expect(problems).toContain('Exercise 1: "answer" must be the id of one of the options');
    expect(problems.some((p) => p.startsWith('Exercise 2: unknown type "quiz"'))).toBe(true);
    expect(problems).toContain('Exercise 3: "character" must be exactly one character');
    expect(problems).toContain(
      'Exercise 4: accepted answer 1 uses the tile "水", which is not in the bank',
    );
    expect(problems).toContain('Exercise 5: needs at least 2 "pairs"');
  });
});

describe('slugify', () => {
  it('turns a file name into an id', () => {
    expect(slugify('My Lesson (2).JSON')).toBe('my-lesson-2');
    expect(slugify('课.json')).toBe('lesson');
  });
});

describe('lessons folder', () => {
  it('loads every file in /lessons without problems', () => {
    expect(folderProblems).toEqual([]);
    // Listed in folder order, then file-name order.
    expect(folderLessons[0].id).toBe('pron-1-pinyin-and-tones');
    expect(new Set(folderLessons.map((l) => l.id)).size).toBe(folderLessons.length);
  });

  it('puts every lesson in a folder with a title and an icon', () => {
    const ids = builtInFolders.map((f) => f.id);
    expect(ids[0]).toBe('01-pronunciation');
    expect(ids).toContain('npcr-1');
    for (const folder of builtInFolders) {
      expect(folder.title, folder.id).not.toMatch(/^\d/);
      expect(folder.icon, folder.id).toBeTruthy();
      expect(folderLessons.some((l) => l.folder === folder.id), folder.id).toBe(true);
    }
    expect(folderLessons.every((l) => l.folder && ids.includes(l.folder))).toBe(true);
  });

  it('checks folder.json', () => {
    expect(parseFolder({ title: 'Food', icon: '🥟' }, '11-food')).toEqual({
      id: '11-food',
      title: 'Food',
      icon: '🥟',
      source: 'folder',
    });
    expect(() => parseFolder({ icon: 3 }, 'x')).toThrow(LessonFormatError);
  });

  it('has no tile pinyin in pinyin → characters exercises', () => {
    const offenders = folderLessons.flatMap((lesson) =>
      lesson.exercises
        .map((exercise, i) => ({ exercise, at: `${lesson.id} #${i + 1}` }))
        .filter(({ exercise }) => exercise.type === 'wordBank' && isPinyinPrompt(exercise.prompt) && exercise.pinyin)
        .map(({ at }) => at),
    );
    expect(offenders).toEqual([]);
  });
});
