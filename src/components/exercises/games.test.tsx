import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { games } from '../../examples/games';
import { parseLesson } from '../../lib/lessons';
import { SettingsProvider } from '../../lib/settings';
import type {
  ConversationConfig,
  MemoryCardsConfig,
  SortGroupsConfig,
  SpeedRoundConfig,
  SpotMistakeConfig,
} from '../../lib/types';
import { Conversation } from './Conversation';
import { MemoryCards } from './MemoryCards';
import { SortGroups } from './SortGroups';
import { SpeedRound } from './SpeedRound';
import { SpotMistake } from './SpotMistake';

vi.mock('../../lib/speech', () => ({ speak: vi.fn() }));

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const problemsOf = (exercise: unknown): string[] => {
  try {
    parseLesson({ title: 'Test', exercises: [exercise] });
    return [];
  } catch (error) {
    return (error as { problems: string[] }).problems;
  }
};
const config = <T,>(code: string) => structuredClone(games.find((g) => g.code === code)!.config) as T;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('MemoryCards', () => {
  const pairs: MemoryCardsConfig = {
    type: 'memoryCards',
    shuffle: false,
    pairs: [
      { id: 'cat', left: { kind: 'text', text: 'cat' }, right: { kind: 'hanzi', hanzi: '猫' } },
      { id: 'dog', left: { kind: 'text', text: 'dog' }, right: { kind: 'hanzi', hanzi: '狗' } },
    ],
  };

  it('keeps matching cards up, turns a miss back over, and finishes', () => {
    const onResult = vi.fn();
    render(<MemoryCards config={pairs} onResult={onResult} />);
    // Order without shuffle: cat, 猫, dog, 狗.
    click('Card 1, face down');
    click('Card 3, face down');
    expect(screen.getByText('cat')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText('cat')).not.toBeInTheDocument();

    click('Card 1, face down');
    click('Card 2, face down');
    click('Card 3, face down');
    click('Card 4, face down');
    expect(onResult).toHaveBeenCalledWith({ correct: true, mistakes: 1 });
    expect(screen.getByText('All pairs found!')).toBeInTheDocument();
  });

  it('checks the pairs', () => {
    expect(problemsOf({ ...pairs, pairs: pairs.pairs.slice(0, 1) })).toEqual(['Exercise 1: needs 2 to 8 "pairs"']);
  });
});

describe('SortGroups', () => {
  it('only accepts a card in its own group', () => {
    const onResult = vi.fn();
    render(<SortGroups config={{ ...config<SortGroupsConfig>('5.2'), shuffle: false }} onResult={onResult} />);
    expect(screen.getByText('米饭')).toBeInTheDocument();
    click(/Drink/);
    expect(screen.getByText('米饭')).toBeInTheDocument();
    for (const group of [/Food/, /Drink/, /Food/, /Drink/, /Food/, /Drink/]) click(group);
    expect(onResult).toHaveBeenCalledWith({ correct: true, mistakes: 1 });
  });

  it('checks that every card has a group', () => {
    const bad = config<SortGroupsConfig>('5.2');
    bad.items[0].group = 'sweets';
    expect(problemsOf(bad)).toEqual(['Exercise 1, item 1: "group" must be the id of one of the groups']);
  });
});

describe('SpeedRound', () => {
  const round: SpeedRoundConfig = {
    type: 'speedRound',
    shuffle: false,
    seconds: 10,
    items: [
      { top: { kind: 'hanzi', hanzi: '猫' }, bottom: { kind: 'text', text: 'cat' }, match: true },
      { top: { kind: 'hanzi', hanzi: '狗' }, bottom: { kind: 'text', text: 'cat' }, match: false },
      { top: { kind: 'hanzi', hanzi: '茶' }, bottom: { kind: 'text', text: 'tea' }, match: true },
      { top: { kind: 'hanzi', hanzi: '水' }, bottom: { kind: 'text', text: 'fire' }, match: false },
      { top: { kind: 'hanzi', hanzi: '书' }, bottom: { kind: 'text', text: 'book' }, match: true },
    ],
  };

  it('passes with 80% right', () => {
    const onResult = vi.fn();
    render(<SpeedRound config={round} onResult={onResult} />);
    expect(screen.getByText(/Get 4 right/)).toBeInTheDocument();
    click('Start!');
    for (const answer of ['✓ Match', '✓ Match', '✓ Match', '✕ No match', '✓ Match']) {
      click(answer);
      act(() => vi.advanceTimersByTime(700));
    }
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith({ correct: true, mistakes: 1 });
    expect(screen.getByText('4 / 5')).toBeInTheDocument();
  });

  it('fails when the time runs out', () => {
    const onResult = vi.fn();
    render(<SpeedRound config={round} onResult={onResult} />);
    click('Start!');
    click('✓ Match');
    act(() => vi.advanceTimersByTime(11_000));
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith({ correct: false, mistakes: 4 });
    expect(screen.getByText(/Time's up! 4 not answered/)).toBeInTheDocument();
  });

  it('needs both kinds of items', () => {
    const same = { ...round, items: round.items.map((i) => ({ ...i, match: true })) };
    expect(problemsOf(same)).toEqual(["Exercise 1: mix items that match and items that don't"]);
  });
});

describe('Conversation', () => {
  it('waits for the right reply, then the partner answers', () => {
    const onResult = vi.fn();
    render(
      <SettingsProvider showPinyin={false}>
        <Conversation config={{ ...config<ConversationConfig>('5.4'), shuffle: false }} onResult={onResult} />
      </SettingsProvider>,
    );
    expect(screen.getByText('Hello!')).toBeInTheDocument();
    expect(screen.queryByText('What will you drink?')).not.toBeInTheDocument();

    click(/再见/);
    expect(screen.getByRole('button', { name: /再见/ })).toBeDisabled();
    click(/你好/);
    expect(screen.getByLabelText('Waiter is typing')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2500));
    expect(screen.getByText('What will you drink?')).toBeInTheDocument();

    click(/我喝茶/);
    act(() => vi.advanceTimersByTime(2500));
    click(/谢谢/);
    expect(onResult).toHaveBeenCalledWith({ correct: true, mistakes: 1 });
  });

  it('needs a partner and at least one reply', () => {
    expect(
      problemsOf({ type: 'conversation', partner: { name: 'Li' }, steps: [{ kind: 'line', content: { kind: 'text', text: 'Hi' } }] }),
    ).toEqual([
      'Exercise 1: "partner" needs a "name" and an "avatar"',
      'Exercise 1: needs at least one "reply" step',
    ]);
  });
});

describe('SpotMistake', () => {
  it('grades the tapped word and shows the fix', () => {
    const onResult = vi.fn();
    render(<SpotMistake config={config<SpotMistakeConfig>('5.5')} onResult={onResult} />);
    fireEvent.click(screen.getByRole('radio', { name: /二/ }));
    click('Check');
    expect(onResult).toHaveBeenCalledWith({ correct: true });
    expect(screen.getByText(/Well spotted/)).toBeInTheDocument();
    expect(screen.getByText(/Before a measure word/)).toBeInTheDocument();
  });

  it('marks another word as wrong', () => {
    const onResult = vi.fn();
    render(<SpotMistake config={config<SpotMistakeConfig>('5.5')} onResult={onResult} />);
    fireEvent.click(screen.getByRole('radio', { name: /姐姐/ }));
    click('Check');
    expect(onResult).toHaveBeenCalledWith({ correct: false });
  });

  it('needs the wrong word to be in the sentence once', () => {
    expect(problemsOf({ ...config<SpotMistakeConfig>('5.5'), wrong: '三' })).toEqual([
      'Exercise 1: "wrong" must be exactly one token of the sentence (found 0)',
    ]);
  });
});
