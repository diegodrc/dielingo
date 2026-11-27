import { zh } from '../lib/content';
import type { Example } from './types';

const hanzi = (h: string, pinyin?: string) => ({ kind: 'hanzi' as const, hanzi: h, ...(pinyin ? { pinyin } : {}) });
const text = (t: string) => ({ kind: 'text' as const, text: t });
const emoji = (e: string, label: string) => ({ kind: 'image' as const, emoji: e, label });

export const games: Example[] = [
  {
    code: '5.1',
    title: 'Memory cards',
    goal: 'Remember words and their meanings while playing the memory game.',
    config: {
      type: 'memoryCards',
      instruction: 'Find the pairs',
      pairs: [
        { id: 'cat', left: hanzi('猫', 'māo'), right: emoji('🐱', 'cat') },
        { id: 'dog', left: hanzi('狗', 'gǒu'), right: emoji('🐶', 'dog') },
        { id: 'tea', left: hanzi('茶', 'chá'), right: emoji('🍵', 'tea') },
        { id: 'water', left: hanzi('水', 'shuǐ'), right: emoji('💧', 'water') },
        { id: 'rice', left: hanzi('米饭', 'mǐfàn'), right: emoji('🍚', 'rice') },
        { id: 'book', left: hanzi('书', 'shū'), right: emoji('📖', 'book') },
      ],
    },
  },
  {
    code: '5.2',
    title: 'Sort into groups',
    goal: 'Group words by meaning, tone or grammar, one card at a time.',
    config: {
      type: 'sortGroups',
      instruction: 'Food or drink?',
      groups: [
        { id: 'food', label: 'Food', emoji: '🍜' },
        { id: 'drink', label: 'Drink', emoji: '🥤' },
      ],
      items: [
        { content: hanzi('米饭', 'mǐfàn'), group: 'food' },
        { content: hanzi('茶', 'chá'), group: 'drink' },
        { content: hanzi('饺子', 'jiǎozi'), group: 'food' },
        { content: hanzi('咖啡', 'kāfēi'), group: 'drink' },
        { content: hanzi('面条', 'miàntiáo'), group: 'food' },
        { content: hanzi('水', 'shuǐ'), group: 'drink' },
      ],
    },
  },
  {
    code: '5.3',
    title: 'Speed round',
    goal: 'Recognise words fast: match or no match, against the clock.',
    config: {
      type: 'speedRound',
      instruction: 'Match or no match?',
      seconds: 40,
      items: [
        { top: hanzi('你好', 'nǐ hǎo'), bottom: text('hello'), match: true },
        { top: hanzi('谢谢', 'xièxie'), bottom: text('goodbye'), match: false },
        { top: hanzi('猫', 'māo'), bottom: emoji('🐱', 'cat'), match: true },
        { top: hanzi('茶', 'chá'), bottom: emoji('☕', 'coffee'), match: false },
        { top: hanzi('老师', 'lǎoshī'), bottom: text('teacher'), match: true },
        { top: hanzi('再见', 'zàijiàn'), bottom: text('goodbye'), match: true },
        { top: hanzi('水', 'shuǐ'), bottom: text('fire'), match: false },
        { top: hanzi('学生', 'xuésheng'), bottom: text('student'), match: true },
      ],
    },
  },
  {
    code: '5.4',
    title: 'Role-play conversation',
    goal: 'Take part in a real conversation: pick what to say at each turn.',
    config: {
      type: 'conversation',
      instruction: 'Order a drink',
      title: 'At the café',
      partner: { name: 'Waiter', avatar: '🧑‍🍳' },
      steps: [
        { kind: 'line', content: zh('你 好！', 'nǐ hǎo', 'you | good'), translation: 'Hello!' },
        {
          kind: 'reply',
          options: [
            { id: 'hi', content: zh('你 好！', 'nǐ hǎo') },
            { id: 'bye', content: zh('再见！', 'zàijiàn') },
          ],
          answer: 'hi',
        },
        {
          kind: 'line',
          content: zh('你 喝 什么？', 'nǐ hē shénme', 'you | drink | what'),
          translation: 'What will you drink?',
        },
        {
          kind: 'reply',
          prompt: 'Ask for tea',
          options: [
            { id: 'tea', content: zh('我 喝 茶。', 'wǒ hē chá') },
            { id: 'student', content: zh('我 是 学生。', 'wǒ shì xuésheng') },
            { id: 'rice', content: zh('我 吃 米饭。', 'wǒ chī mǐfàn') },
          ],
          answer: 'tea',
        },
        { kind: 'line', content: zh('好 的。', 'hǎo de', 'good | (OK)'), translation: 'OK.' },
        {
          kind: 'reply',
          options: [
            { id: 'thanks', content: zh('谢谢！', 'xièxie') },
            { id: 'sorry', content: zh('对不起！', 'duìbuqǐ') },
          ],
          answer: 'thanks',
        },
      ],
    },
  },
  {
    code: '5.5',
    title: 'Spot the mistake',
    goal: 'Notice grammar mistakes: tap the wrong word and see the fix.',
    config: {
      type: 'spotMistake',
      instruction: 'Tap the wrong word',
      prompt: text('I have two older sisters.'),
      sentence: zh('我 有 二 个 姐姐 。', 'wǒ yǒu èr gè jiějie _', 'I | have | two | (measure word) | older sister'),
      wrong: '二',
      fix: '两',
      explanation: 'Before a measure word like 个, “two” is 两, not 二.',
    },
  },
];
