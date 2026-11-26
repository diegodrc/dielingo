import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useLessonLibrary } from './useLessonLibrary';

const lessonFile = (name: string) =>
  new File(
    [
      JSON.stringify({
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
      }),
    ],
    name,
    { type: 'application/json' },
  );

describe('useLessonLibrary folders', () => {
  beforeEach(() => window.localStorage.clear());

  it('creates a folder, uploads into it, moves, renames and deletes it', async () => {
    const { result } = renderHook(() => useLessonLibrary());

    let id: string | undefined;
    act(() => {
      id = result.current.createFolder('  My words  ');
    });
    expect(id).toBe('my-my-words');
    expect(result.current.folders.at(-1)).toEqual({ id, title: 'My words', source: 'user' });

    await act(async () => {
      await result.current.importFiles([lessonFile('animals.json')], id);
    });
    const upload = () => result.current.lessons.find((l) => l.id === 'upload-animals')!;
    expect(upload().folder).toBe(id);

    act(() => result.current.moveLesson('upload-animals', undefined));
    expect(upload().folder).toBeUndefined();
    act(() => result.current.moveLesson('upload-animals', id));

    act(() => result.current.renameFolder(id!, 'Animals'));
    expect(result.current.folders.find((f) => f.id === id)?.title).toBe('Animals');

    // Everything survives a reload.
    const reloaded = renderHook(() => useLessonLibrary()).result;
    expect(reloaded.current.folders.find((f) => f.id === id)?.title).toBe('Animals');
    expect(reloaded.current.lessons.find((l) => l.id === 'upload-animals')?.folder).toBe(id);

    act(() => result.current.deleteFolder(id!));
    expect(result.current.folders.some((f) => f.id === id)).toBe(false);
    expect(upload().folder).toBeUndefined();
  });

  it('gives folders with the same name different ids', () => {
    const { result } = renderHook(() => useLessonLibrary());
    let first: string | undefined;
    act(() => {
      first = result.current.createFolder('Food');
    });
    let second: string | undefined;
    act(() => {
      second = result.current.createFolder('Food');
    });
    expect(first).toBe('my-food');
    expect(second).toBe('my-food-2');
    act(() => {
      expect(result.current.createFolder('   ')).toBeUndefined();
    });
  });
});
