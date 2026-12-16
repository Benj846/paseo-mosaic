// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Small tools the reader works with inside the reply: a calculator that
 * recomputes as inputs change, a quiz, flashcards, and a timer. They keep their
 * own state; only the buttons that say so send anything back to the agent.
 */

import { T, useGT } from "gt-react";
import { useEffect, useState } from "react";
import type { ElementNode } from "./parser.ts";
import { useGenUI } from "./context.tsx";
import { compile, type Vars } from "./formula.ts";
import { Inline } from "./prose.tsx";
import { asRecord, idOf, usePersisted } from "./persist.ts";
import { flag, list, num, opt, quantity, records, str } from "./util.ts";

// ── Calculator ──────────────────────────────────────────────────────────────

export function Calculator({ node }: { node: ElementNode }) {
  const gt = useGT();
  const { send, disabled } = useGenUI();
  const inputs = records(node.props.inputs).filter((f) => opt(f.name));
  const outputs = records(node.props.outputs);
  const defaultOf = (f: Record<string, unknown>) =>
    num(f.value) ?? num(f.default) ?? num(list(f.options)[0]) ?? num(f.min) ?? 0;
  const [edited, setEdited] = usePersisted<Vars>(
    idOf(node.props),
    "Calculator",
    {},
    (raw) => asRecord(raw) as Vars | undefined,
    (v) =>
      `${str(node.props.title) || "calculator"}: ${inputs.map((f) => `${str(f.label, str(f.name))}=${quantity(v[str(f.name)] ?? defaultOf(f), opt(f.unit))}`).join(", ")}`,
  );
  const [sent, setSent] = useState(false);

  const valueOf = (f: Record<string, unknown>) => edited[str(f.name)] ?? defaultOf(f);
  const set = (name: string, v: number) => setEdited({ ...edited, [name]: v });

  const compiled = outputs.map((o) => compile(str(o.formula)));

  const vars: Vars = {};
  for (const f of inputs) vars[str(f.name)] = valueOf(f);
  const results = outputs.map((o, i) => {
    const value = compiled[i] ? compiled[i](vars) : NaN;
    // A named output can be used by the ones after it.
    const name = opt(o.name);
    if (name && Number.isFinite(value)) vars[name] = value;
    return value;
  });

  const message = opt(node.props.send);
  const changed = Object.keys(edited).length > 0;
  const shown = (o: Record<string, unknown>, value: number) =>
    quantity(value, opt(o.unit), num(o.decimals) ?? undefined);

  return (
    <div className="g-card g-calc">
      {node.props.title != null && (
        <div className="g-card-title">
          <Inline text={node.props.title} />
        </div>
      )}
      <div className="g-calc-body">
        <div className="g-calc-inputs">
          {inputs.map((f) => {
            const name = str(f.name);
            const unit = opt(f.unit);
            const value = valueOf(f);
            const options = list(f.options)
              .map(num)
              .filter((n): n is number => n != null);
            const min = num(f.min);
            const max = num(f.max);
            const step = num(f.step) ?? 1;
            const id = `calc-${name}`;
            return (
              <div key={name} className="g-calc-input">
                <div className="g-calc-label">
                  <label htmlFor={id}>
                    <Inline text={f.label ?? name} />
                  </label>
                  {options.length === 0 && <output>{quantity(value, unit)}</output>}
                </div>
                {options.length > 0 ? (
                  <div className="g-segmented" role="radiogroup" aria-label={str(f.label, name)}>
                    {options.map((o) => (
                      <button
                        key={o}
                        type="button"
                        role="radio"
                        aria-checked={value === o}
                        className={value === o ? "is-on" : ""}
                        onClick={() => set(name, o)}
                      >
                        {quantity(o, unit)}
                      </button>
                    ))}
                  </div>
                ) : min != null && max != null && max > min ? (
                  <input
                    id={id}
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onChange={(e) => set(name, Number(e.target.value))}
                  />
                ) : (
                  <input
                    id={id}
                    type="number"
                    step={step}
                    value={value}
                    onChange={(e) => set(name, e.target.value === "" ? 0 : Number(e.target.value))}
                  />
                )}
                {f.hint != null && (
                  <div className="g-field-hint">
                    <Inline text={f.hint} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="g-calc-outputs" aria-live="polite">
          {outputs.map((o, i) => (
            <div
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              key={i}
              className={`g-calc-output${flag(o.primary) || (i === 0 && !outputs.some((x) => flag(x.primary))) ? " is-primary" : ""}`}
            >
              <div className="g-calc-out-label">
                <Inline text={o.label ?? o.name} />
              </div>
              <div className="g-calc-out-value">{shown(o, results[i])}</div>
              {o.hint != null && (
                <div className="g-field-hint">
                  <Inline text={o.hint} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      {(message || changed) && (
        <div className="g-actions">
          {message && (
            <button
              type="button"
              className={`g-btn g-btn-primary${sent ? " is-sent" : ""}`}
              disabled={disabled || node.streaming || sent}
              onClick={() => {
                setSent(true);
                const lines = [
                  ...inputs.map(
                    (f) => `- ${str(f.label, str(f.name))}: ${quantity(valueOf(f), opt(f.unit))}`,
                  ),
                  ...outputs.map(
                    (o, i) => `- ${str(o.label, str(o.name))}: ${shown(o, results[i])}`,
                  ),
                ];
                send(`${message}\n\n${lines.join("\n")}`);
              }}
            >
              {sent ? gt`Sent` : str(node.props.submit, gt`Use these numbers`)}
            </button>
          )}
          {changed && !sent && (
            <button type="button" className="g-btn g-btn-ghost" onClick={() => setEdited({})}>
              <T context="verb, back to the starting values">Reset</T>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Quiz ────────────────────────────────────────────────────────────────────

interface Question {
  text: string;
  options: string[];
  answer: number;
  explain: unknown;
}

function questionsOf(v: unknown): Question[] {
  const out: Question[] = [];
  for (const q of records(v)) {
    const options = list(q.options).map((o) => str(o));
    if (options.length < 2 || q.answer == null) continue; // still arriving
    // The answer is an index from 0, or the text of the right option.
    const byText = options.findIndex((o) => o === String(q.answer));
    const answer =
      typeof q.answer === "number" ? q.answer : byText !== -1 ? byText : Number(q.answer);
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) continue;
    out.push({
      text: str(q.q ?? q.question ?? q.text),
      options,
      answer,
      explain: q.explain ?? q.explanation,
    });
  }
  return out;
}

export function Quiz({ node }: { node: ElementNode }) {
  const gt = useGT();
  const { send, disabled } = useGenUI();
  const questions = questionsOf(node.props.questions);
  const [picks, setPicks] = useState<number[]>([]);
  const [at, setAt] = useState(0);
  const [sent, setSent] = useState(false);
  const title = opt(node.props.title);

  if (!questions.length) return <div className="g-skeleton" style={{ height: 150 }} />;

  const finished = at >= questions.length && !node.streaming;
  const score = questions.reduce((n, q, i) => n + Number(picks[i] === q.answer), 0);
  const head = (right: string) => (
    <div className="g-quiz-head">
      <span className="g-card-title">{title ? <Inline text={title} /> : gt`Quiz`}</span>
      <span className="g-quiz-count">{right}</span>
    </div>
  );

  if (finished) {
    const missed = questions
      .map((q, i) => ({ q, pick: picks[i] }))
      .filter((m) => m.pick !== m.q.answer);
    return (
      <div className="g-card g-quiz">
        {head(gt({ context: "the quiz is over" })`Finished`)}
        <div className="g-quiz-score">
          <b>{gt`${{ score }} of ${{ total: questions.length }}`}</b>
          <span>
            {score === questions.length
              ? gt`All correct.`
              : gt({
                  context: "questions answered wrong",
                })`${{ count: missed.length }} to go over.`}
          </span>
        </div>
        {missed.length > 0 && (
          <ul className="g-quiz-missed">
            {missed.map((m, i) => (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <li key={i}>
                <div>
                  <Inline text={m.q.text} />
                </div>
                <div className="g-quiz-right">
                  <span aria-hidden>✓</span> <Inline text={m.q.options[m.q.answer]} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="g-actions">
          {missed.length > 0 && (
            <button
              type="button"
              className={`g-btn g-btn-primary${sent ? " is-sent" : ""}`}
              disabled={disabled || sent}
              onClick={() => {
                setSent(true);
                const lines = missed.map(
                  (m) =>
                    `- ${m.q.text} (I answered: ${m.q.options[m.pick] ?? "nothing"}; correct: ${m.q.options[m.q.answer]})`,
                );
                send(
                  `${opt(node.props.send) ?? "Help me with the questions I got wrong."}\n\nI scored ${score} of ${questions.length}${title ? ` on "${title}"` : ""}. I missed:\n${lines.join("\n")}`,
                );
              }}
            >
              {sent ? gt`Sent` : gt`Go over what I missed`}
            </button>
          )}
          <button
            type="button"
            className="g-btn g-btn-secondary"
            onClick={() => {
              setPicks([]);
              setAt(0);
            }}
          >
            <T>Try again</T>
          </button>
        </div>
      </div>
    );
  }

  const i = Math.min(at, questions.length - 1);
  const q = questions[i];
  const pick = picks[i];
  const answered = pick != null;
  return (
    <div className="g-card g-quiz">
      {head(gt`Question ${{ number: i + 1 }} of ${{ total: questions.length }}`)}
      <div className="g-quiz-track" aria-hidden>
        {questions.map((x, k) => (
          <i
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            key={k}
            className={
              picks[k] == null
                ? k === i
                  ? "is-now"
                  : ""
                : picks[k] === x.answer
                  ? "is-right"
                  : "is-wrong"
            }
          />
        ))}
      </div>
      <div className="g-quiz-q">
        <Inline text={q.text} />
      </div>
      <div className="g-quiz-options">
        {q.options.map((o, k) => {
          const state = !answered
            ? ""
            : k === q.answer
              ? " is-right"
              : k === pick
                ? " is-wrong"
                : " is-dim";
          return (
            <button
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              key={k}
              type="button"
              className={`g-choice${state}`}
              disabled={answered}
              onClick={() =>
                setPicks((prev) => {
                  const next = [...prev];
                  next[i] = k;
                  return next;
                })
              }
            >
              <span className="g-choice-mark">
                {answered && k === q.answer ? "✓" : answered && k === pick ? "×" : ""}
              </span>
              <span className="g-choice-body">
                <Inline text={o} />
              </span>
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={`g-quiz-verdict ${pick === q.answer ? "is-right" : "is-wrong"}`}>
          <b>{pick === q.answer ? gt`Correct.` : gt`Not quite.`}</b> <Inline text={q.explain} />
        </div>
      )}
      <div className="g-actions g-actions-end">
        <button
          type="button"
          className="g-btn g-btn-primary"
          disabled={!answered || (node.streaming && i === questions.length - 1)}
          onClick={() => setAt(i + 1)}
        >
          {i === questions.length - 1 && !node.streaming
            ? gt`See my score`
            : gt({ context: "next question" })`Next`}
        </button>
      </div>
    </div>
  );
}

// ── Flashcards ──────────────────────────────────────────────────────────────

export function Flashcards({ node }: { node: ElementNode }) {
  const gt = useGT();
  const cards = records(node.props.cards).filter((c) => c.front != null && c.back != null);
  const [order, setOrder] = useState<number[]>([]);
  const [known, setKnown] = useState<Set<number>>(new Set());
  const [flipped, setFlipped] = useState(false);

  if (!cards.length) return <div className="g-skeleton" style={{ height: 170 }} />;

  // Cards in the reader's order first, then any that have arrived since.
  const queue = [
    ...order.filter((i) => i < cards.length && !known.has(i)),
    ...cards.map((_, i) => i).filter((i) => !order.includes(i) && !known.has(i)),
  ];
  const current = queue[0];
  const title = opt(node.props.title);
  const learned = Math.min(known.size, cards.length);
  const go = (next: number[], markKnown?: number) => {
    setFlipped(false);
    setOrder(next);
    if (markKnown != null) setKnown((prev) => new Set(prev).add(markKnown));
  };

  return (
    <div className="g-card g-cards">
      <div className="g-quiz-head">
        <span className="g-card-title">{title ? <Inline text={title} /> : gt`Flashcards`}</span>
        <span className="g-quiz-count">
          {gt`${{ learned }} of ${{ total: cards.length }} learned`}
        </span>
      </div>
      <div
        className="g-progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={cards.length}
        aria-valuenow={learned}
        aria-label={gt`Cards learned`}
      >
        <div style={{ width: `${(learned / cards.length) * 100}%` }} />
      </div>
      {current == null ? (
        <div className="g-cards-done">
          <b>{gt({ context: "flashcards" })`All ${{ count: cards.length }} learned.`}</b>
          <button
            type="button"
            className="g-btn g-btn-secondary"
            onClick={() => {
              setKnown(new Set());
              go([]);
            }}
          >
            <T>Start over</T>
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            className={`g-cards-card${flipped ? " is-back" : ""}`}
            aria-live="polite"
            onClick={() => setFlipped((f) => !f)}
          >
            <span className="g-cards-side">
              {flipped
                ? gt({ context: "back of a flashcard" })`Answer`
                : gt({ context: "front of a flashcard" })`Question`}
            </span>
            <span className="g-cards-text">
              <Inline text={flipped ? cards[current].back : cards[current].front} />
            </span>
            {!flipped && cards[current].hint != null && (
              <span className="g-cards-hint">
                <T>Hint:</T> <Inline text={cards[current].hint} />
              </span>
            )}
            <span className="g-cards-tap">
              {flipped ? gt`Click to see the question again` : gt`Click to show the answer`}
            </span>
          </button>
          <div className="g-actions g-actions-between">
            <button
              type="button"
              className="g-btn g-btn-ghost"
              disabled={queue.length < 2}
              onClick={() => {
                const mixed = [...queue];
                for (let i = mixed.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
                }
                go(mixed);
              }}
            >
              <T>Shuffle</T>
            </button>
            <span className="g-actions">
              <button
                type="button"
                className="g-btn g-btn-secondary"
                disabled={queue.length < 2}
                onClick={() => go([...queue.slice(1), current])}
              >
                <T context="put this flashcard back in the pile">Again later</T>
              </button>
              <button
                type="button"
                className="g-btn g-btn-primary"
                onClick={() => go(queue.slice(1), current)}
              >
                <T context="I know this flashcard">Got it</T>
              </button>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

// ── Timer ───────────────────────────────────────────────────────────────────

/** Three short tones. Browsers allow it because starting a timer is a user gesture. */
function chime() {
  try {
    const ctx = new AudioContext();
    for (let i = 0; i < 3; i++) {
      const start = ctx.currentTime + i * 0.32;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    }
    setTimeout(() => void ctx.close(), 1400);
  } catch {
    /* no audio: the timer still shows that it is done */
  }
}

export const clock = (seconds: number) => {
  const s = Math.max(Math.ceil(seconds), 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
};

/** A countdown from `total` seconds. `left` is null until the reader starts it. */
export function useCountdown(total: number) {
  const [left, setLeft] = useState<number | null>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pairs with something outside React: a listener, a timer or the start of a turn
  useEffect(() => {
    if (endsAt == null) return;
    // Counted from the clock, so a throttled background tab does not run slow.
    const tick = () => {
      const remaining = (endsAt - Date.now()) / 1000;
      if (remaining > 0) return setLeft(remaining);
      setLeft(0);
      setEndsAt(null);
      chime();
    };
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [endsAt]);

  const remaining = left ?? total;
  return {
    left: remaining,
    running: endsAt != null,
    done: left === 0,
    started: left != null,
    start: () => setEndsAt(Date.now() + (remaining > 0 ? remaining : total) * 1000),
    pause: () => setEndsAt(null),
    reset: () => {
      setEndsAt(null);
      setLeft(null);
    },
  };
}

/** Seconds from minutes / seconds props (or a "4:30" string). */
export function secondsOf(minutes: unknown, seconds?: unknown): number {
  const clockText = /^\s*(\d+):(\d{1,2})(?::(\d{1,2}))?\s*$/.exec(String(minutes ?? ""));
  if (clockText)
    return clockText[3] != null
      ? +clockText[1] * 3600 + +clockText[2] * 60 + +clockText[3]
      : +clockText[1] * 60 + +clockText[2];
  return Math.min(
    Math.max(Math.round((num(minutes) ?? 0) * 60 + (num(seconds) ?? 0)), 0),
    24 * 3600,
  );
}

export function Timer({ node }: { node: ElementNode }) {
  const gt = useGT();
  const total = secondsOf(node.props.minutes, node.props.seconds);
  const t = useCountdown(total);
  const R = 30;
  const C = 2 * Math.PI * R;
  const share = total > 0 ? t.left / total : 0;
  return (
    <div className={`g-timer${t.done ? " is-done" : ""}`}>
      <svg viewBox="0 0 72 72" width={72} height={72} aria-hidden>
        <circle cx={36} cy={36} r={R} className="g-ring-track" />
        <circle
          cx={36}
          cy={36}
          r={R}
          className="g-ring-fill"
          strokeDasharray={`${share * C} ${C}`}
          transform="rotate(-90 36 36)"
        />
      </svg>
      <div className="g-timer-main">
        {node.props.label != null && (
          <div className="g-timer-label">
            <Inline text={node.props.label} />
          </div>
        )}
        <div className="g-timer-time" role="timer" aria-live="off">
          {t.done ? gt`Time’s up` : clock(t.left)}
        </div>
      </div>
      <div className="g-actions">
        {!t.done && (
          <button
            type="button"
            className="g-btn g-btn-primary"
            disabled={total <= 0}
            onClick={t.running ? t.pause : t.start}
          >
            {t.running
              ? gt({ context: "verb, pauses a timer" })`Pause`
              : t.started
                ? gt({ context: "verb, resumes a timer" })`Resume`
                : gt({ context: "verb, starts a timer" })`Start`}
          </button>
        )}
        {t.started && (
          <button type="button" className="g-btn g-btn-secondary" onClick={t.reset}>
            <T context="verb, resets a timer">Reset</T>
          </button>
        )}
      </div>
    </div>
  );
}

/** The compact timer inside a recipe step. */
export function StepTimer({ minutes }: { minutes: unknown }) {
  const gt = useGT();
  const total = secondsOf(minutes);
  const t = useCountdown(total);
  if (total <= 0) return null;
  return (
    <span className={`g-steptimer${t.done ? " is-done" : t.running ? " is-running" : ""}`}>
      <button
        type="button"
        onClick={t.done ? t.reset : t.running ? t.pause : t.start}
        aria-label={t.done ? gt`Reset timer` : t.running ? gt`Pause timer` : gt`Start timer`}
      >
        <span aria-hidden>{t.done ? "✓" : t.running ? "❚❚" : "▶"}</span>
        <span role="timer">
          {t.done ? gt({ context: "a timer has run out" })`Done` : clock(t.left)}
        </span>
      </button>
    </span>
  );
}
