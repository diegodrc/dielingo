import { useEffect, useRef, useState } from 'react';
import { cx } from '../../lib/cx';
import { tapText } from '../../lib/content';
import { useSettings } from '../../lib/settings';
import { seededRandom, shuffle } from '../../lib/shuffle';
import { speak } from '../../lib/speech';
import type {
  ConversationConfig,
  ConversationReply,
  ExerciseProps,
  ExerciseStatus,
} from '../../lib/types';
import { ContentView } from '../primitives/ContentView';
import { OptionCard, type OptionState } from '../primitives/OptionCard';
import { ExerciseFrame } from '../shell/ExerciseFrame';
import styles from './exercises.module.css';

/** Index of the first reply step at or after `from`, or the number of steps. */
function nextReply(config: ConversationConfig, from: number): number {
  const i = config.steps.findIndex((s, j) => j >= from && s.kind === 'reply');
  return i === -1 ? config.steps.length : i;
}

/** What the partner says in steps [from, to), read aloud as one text. */
function linesText(config: ConversationConfig, from: number, to: number): string {
  return config.steps
    .slice(from, to)
    .map((s) => (s.kind === 'line' ? tapText(s.content) : undefined))
    .filter(Boolean)
    .join('，');
}

/**
 * A role-play chat. The partner's lines appear as bubbles and are read aloud;
 * at each of the learner's turns they pick what to say. A wrong pick shakes and
 * can be tried again.
 */
export function Conversation({ config, onResult, onContinue }: ExerciseProps<ConversationConfig>) {
  const { settings } = useSettings();
  const { steps, partner } = config;
  const me = { name: config.me?.name ?? 'You', avatar: config.me?.avatar ?? '🙂' };

  /** Steps before `shown` are on screen; steps[shown] is the current reply (if any). */
  const [shown, setShown] = useState(() => nextReply(config, 0));
  const [typing, setTyping] = useState(false);
  const [wrong, setWrong] = useState<string[]>([]);
  const [status, setStatus] = useState<ExerciseStatus>('idle');
  const [order] = useState(() =>
    steps.map((s, i) => {
      if (s.kind !== 'reply') return [];
      if (config.shuffle === false || !settings.shuffle) return s.options;
      return shuffle(s.options, settings.seed === undefined ? Math.random : seededRandom(settings.seed + i));
    }),
  );
  const mistakes = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [shown, typing]);

  // The opening lines only play by themselves when autoplay is on.
  useEffect(() => {
    const opening = linesText(config, 0, shown);
    if (opening && settings.autoPlay) speak(opening, { rate: settings.speechRate });
    if (shown >= steps.length) complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const complete = () => {
    setStatus('correct');
    onResult?.({ correct: true, mistakes: mistakes.current });
  };

  const current = steps[shown] as ConversationReply | undefined;

  const pick = (id: string) => {
    if (!current || typing || status !== 'idle' || wrong.includes(id)) return;
    const option = current.options.find((o) => o.id === id)!;
    const said = tapText(option.content);
    if (id !== current.answer) {
      mistakes.current += 1;
      setWrong([...wrong, id]);
      if (said) speak(said, { rate: settings.speechRate });
      return;
    }
    setWrong([]);
    if (said) speak(said, { rate: settings.speechRate });

    const from = shown + 1;
    const to = nextReply(config, from);
    if (from >= steps.length) {
      setShown(from);
      complete();
      return;
    }
    // The partner "types" for a moment before answering.
    setShown(from);
    setTyping(true);
    const wait = Math.min(2200, 700 + (said?.length ?? 0) * 110);
    timer.current = window.setTimeout(() => {
      setTyping(false);
      setShown(to);
      const reply = linesText(config, from, to);
      if (reply) speak(reply, { rate: settings.speechRate });
      if (to >= steps.length) complete();
    }, wait);
  };

  // While the partner types, only the learner's newest bubble is visible.
  const visible = typing ? shown : Math.min(shown, steps.length);

  const optionState = (id: string): OptionState => (wrong.includes(id) ? 'wrong' : 'default');

  return (
    <ExerciseFrame
      instruction={config.instruction}
      status={status}
      hideCheck
      onContinue={onContinue}
      successMessage={mistakes.current === 0 ? 'Great conversation!' : 'Conversation complete!'}
    >
      {config.title && <h3 className={styles.storyTitle}>{config.title}</h3>}
      <div className={styles.convo}>
        {steps.slice(0, visible).map((step, i) => {
          const mine = step.kind === 'reply';
          const content =
            step.kind === 'line' ? step.content : step.options.find((o) => o.id === step.answer)!.content;
          return (
            <div key={i} className={cx(styles.convoLine, mine && styles.convoMine)}>
              <span className={styles.storyAvatar} role="img" aria-label={mine ? me.name : partner.name}>
                {mine ? me.avatar : partner.avatar}
              </span>
              <div className={cx(styles.convoBubble, mine && styles.convoBubbleMine)}>
                <span className={styles.speaker}>{mine ? me.name : partner.name}</span>
                <ContentView audioSize="sm" content={content.kind === 'text' ? content : { ...content, speak: !mine }} />
                {step.kind === 'line' && step.translation && (
                  <span className={styles.muted}>{step.translation}</span>
                )}
              </div>
            </div>
          );
        })}
        {typing && (
          <div className={styles.convoLine}>
            <span className={styles.storyAvatar} role="img" aria-label={partner.name}>
              {partner.avatar}
            </span>
            <div className={cx(styles.convoBubble, styles.typing)} aria-label={`${partner.name} is typing`}>
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        <div ref={end} />
      </div>

      {current && !typing && status === 'idle' && (
        <div className={styles.convoTurn}>
          <p className={styles.storyPrompt}>{current.prompt ?? 'Your turn: what do you say?'}</p>
          <div className={styles.choices} role="group" aria-label={current.prompt ?? 'Your reply'}>
            {order[shown].map((option) => (
              <OptionCard
                key={option.id}
                state={optionState(option.id)}
                disabled={wrong.includes(option.id)}
                onClick={() => pick(option.id)}
              >
                <ContentView content={option.content} mode="option" />
              </OptionCard>
            ))}
          </div>
        </div>
      )}
    </ExerciseFrame>
  );
}
