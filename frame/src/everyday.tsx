// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Components for everyday questions rather than code: what to buy, cook, visit
 * or spend, when something happens, what a word means, a message to send.
 * Each takes plain data from the model; scaling, totals, dates and layout are
 * worked out here.
 */

import { T, Var, msg, part, plural, useGT, useMessages, type Msg } from "gt-react";
import { useState } from "react";
import type { MessageResolver } from "./messages.ts";
import { dedent, type ElementNode } from "./parser.ts";
import { useGenUI } from "./context.tsx";
import { seriesColor, slotter } from "./chartkit.tsx";
import { CopyButton } from "./code.tsx";
import { Inline } from "./prose.tsx";
import { StepTimer } from "./tools.tsx";
import { flag, list, money, num, oneOf, opt, records, safeHref, str, tone } from "./util.ts";

/** Items that are either a bare string or an object: "Stretch" → {title:"Stretch"}. */
const asItems = (v: unknown, key: string): Record<string, unknown>[] =>
  list(v)
    .map((x) =>
      x && typeof x === "object" && !Array.isArray(x)
        ? (x as Record<string, unknown>)
        : x == null || x === ""
          ? null
          : { [key]: x },
    )
    .filter((x): x is Record<string, unknown> => x != null);

/** Five stars filled to `value / max`. */
function Stars({ value, max }: { value: number; max: number }) {
  const gt = useGT();
  const share = Math.min(Math.max(value / max, 0), 1);
  return (
    <span className="g-stars" role="img" aria-label={gt`${{ value }} out of ${{ max }}`}>
      <span aria-hidden>★★★★★</span>
      <span aria-hidden className="g-stars-on" style={{ width: `${share * 100}%` }}>
        ★★★★★
      </span>
    </span>
  );
}

// ── Picks ───────────────────────────────────────────────────────────────────

export function Picks({ node }: { node: ElementNode }) {
  const gt = useGT();
  const { send, disabled } = useGenUI();
  const [sent, setSent] = useState<number | null>(null);
  const items = records(node.props.items);
  const layout = oneOf(node.props.layout, ["cards", "list"] as const);
  return (
    <div className={`g-picks g-picks-${layout}`}>
      {node.props.title != null && (
        <div className="g-picks-title">
          <Inline text={node.props.title} />
        </div>
      )}
      <div
        className="g-picks-items"
        style={{ ["--cols" as string]: Math.min(Math.max(items.length, 1), 3) }}
      >
        {items.map((it, i) => {
          const rating = num(it.rating);
          const href = safeHref(it.url);
          const message = opt(it.send);
          const badge = opt(it.badge);
          const price =
            typeof it.price === "number"
              ? money(it.price, opt(node.props.currency))
              : opt(it.price);
          return (
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            <article key={i} className={`g-pick${badge ? " is-featured" : ""}`}>
              {badge && <span className="g-badge g-tone-info g-pick-badge">{badge}</span>}
              <div className="g-pick-top">
                {opt(it.icon) && (
                  <span className="g-pick-icon" aria-hidden>
                    {str(it.icon).slice(0, 16)}
                  </span>
                )}
                <div className="g-pick-head">
                  <div className="g-pick-name">
                    <Inline text={it.title ?? it.name} />
                  </div>
                  {it.subtitle != null && (
                    <div className="g-pick-sub">
                      <Inline text={it.subtitle} />
                    </div>
                  )}
                </div>
                {price && <div className="g-pick-price">{price}</div>}
              </div>
              {rating != null && (
                <div className="g-pick-rating">
                  <Stars value={rating} max={5} />
                  <b>{rating.toFixed(1)}</b>
                  {it.reviews != null && <span>({str(it.reviews)})</span>}
                </div>
              )}
              {it.note != null && (
                <p className="g-pick-note">
                  <Inline text={it.note} />
                </p>
              )}
              {list(it.tags).length > 0 && (
                <div className="g-pick-tags">
                  {list(it.tags).map((t, k) => (
                    // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                    <span key={k}>{str(t)}</span>
                  ))}
                </div>
              )}
              {(href || message) && (
                <div className="g-pick-foot">
                  {message && (
                    <button
                      type="button"
                      className={`g-btn ${badge ? "g-btn-primary" : "g-btn-secondary"}${sent === i ? " is-sent" : ""}`}
                      disabled={disabled || node.streaming || sent != null}
                      onClick={() => {
                        setSent(i);
                        send(message);
                      }}
                    >
                      {str(it.action, gt`Choose this`)}
                    </button>
                  )}
                  {href && (
                    <a href={href} target="_blank" rel="noreferrer">
                      {href.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]} ↗
                    </a>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ── Rating ──────────────────────────────────────────────────────────────────

export function Rating({ node }: { node: ElementNode }) {
  const max = Math.max(num(node.props.max) ?? 5, 1);
  const score = num(node.props.score);
  const rows = records(node.props.breakdown)
    .map((r) => ({ label: str(r.label ?? r.name), value: num(r.value) }))
    .filter((r): r is { label: string; value: number } => r.value != null);
  // Criteria are scored on the same scale as the total; a count per star level is scaled to the largest count.
  const top = rows.every((r) => r.value <= max) ? max : Math.max(...rows.map((r) => r.value), 1);
  const decimals = max <= 10 ? 1 : 0;
  return (
    <figure className="g-chart g-rating">
      {node.props.title != null && (
        <figcaption className="g-chart-title">{str(node.props.title)}</figcaption>
      )}
      <div className="g-rating-body">
        {score != null && (
          <div className="g-rating-score">
            <div className="g-rating-figure">
              {score.toFixed(decimals)}
              <span> / {max}</span>
            </div>
            <Stars value={score} max={max} />
            {node.props.count != null && (
              <div className="g-rating-count">{str(node.props.count)}</div>
            )}
          </div>
        )}
        {rows.length > 0 && (
          <div className="g-rating-rows">
            {rows.map((r, i) => (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <div key={i} className="g-rating-row">
                <span>{r.label}</span>
                <span className="g-rating-track">
                  <i style={{ width: `${Math.min(Math.max(r.value / top, 0), 1) * 100}%` }} />
                </span>
                <b>{top === max ? r.value.toFixed(decimals) : r.value.toLocaleString("en-US")}</b>
              </div>
            ))}
          </div>
        )}
      </div>
      {node.props.summary != null && (
        <p className="g-rating-summary">
          <Inline text={node.props.summary} />
        </p>
      )}
    </figure>
  );
}

// ── Recipe ──────────────────────────────────────────────────────────────────

/** 2, "2", "1/2" or "1 1/2" → a number. Anything else ("a pinch") is not a quantity to scale. */
function parseQty(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = str(v).trim();
  const frac = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (frac && +frac[3] > 0) return +(frac[1] ?? 0) + +frac[2] / +frac[3];
  return num(s);
}

const WEIGHED = /^(g|kg|mg|ml|l|cl|dl|oz|lb|lbs)$/i;
const FRACTIONS: [number, string][] = [
  [0, ""],
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [1 / 2, "½"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [1, ""],
];

/** A scaled quantity the way a cook would write it: 1 ½ cups, 375 g. */
export function qtyText(n: number, unit = ""): string {
  if (!Number.isFinite(n) || n <= 0) return "";
  if (WEIGHED.test(unit) || n >= 20)
    return String(n >= 100 ? Math.round(n / 5) * 5 : n >= 10 ? Math.round(n) : +n.toFixed(1));
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  let best = 0;
  FRACTIONS.forEach(([value], i) => {
    if (Math.abs(value - rest) < Math.abs(FRACTIONS[best][0] - rest)) best = i;
  });
  const [value, sign] = FRACTIONS[best];
  if (value === 1) return String(whole + 1);
  if (!sign) return whole ? String(whole) : String(+n.toFixed(2));
  return whole ? `${whole} ${sign}` : sign;
}

export function Recipe({ node }: { node: ElementNode }) {
  const gt = useGT();
  const base = Math.max(num(node.props.servings) ?? 0, 0);
  const [servings, setServings] = useState<number | null>(null);
  const [have, setHave] = useState<Set<number>>(new Set());
  const [done, setDone] = useState<Set<number>>(new Set());
  const count = servings ?? base;
  const scale = base > 0 ? count / base : 1;
  const ingredients = asItems(node.props.ingredients, "item");
  const steps = asItems(node.props.steps, "text");
  const nutrition = records(node.props.nutrition);
  const difficulty = opt(node.props.difficulty);
  const flip = (set: Set<number>, i: number) => {
    const next = new Set(set);
    if (!next.delete(i)) next.add(i);
    return next;
  };

  return (
    <article className="g-card g-recipe">
      <header className="g-recipe-head">
        <div className="g-card-headings">
          {node.props.title != null && (
            <span className="g-card-title">
              <Inline text={node.props.title} />
            </span>
          )}
          <span className="g-recipe-meta">
            {opt(node.props.time) && <span>{str(node.props.time)}</span>}
            {difficulty && <span>{difficulty}</span>}
          </span>
        </div>
        {base > 0 && (
          <div className="g-stepper" role="group" aria-label={gt`Servings`}>
            <button
              type="button"
              aria-label={gt`Fewer servings`}
              disabled={count <= 1}
              onClick={() => setServings(count - 1)}
            >
              −
            </button>
            <span>
              {gt`${plural(
                { count },
                { one: part`${{ count }} serving`, other: part`${{ count }} servings` },
              )}`}
            </span>
            <button
              type="button"
              aria-label={gt`More servings`}
              disabled={count >= 99}
              onClick={() => setServings(count + 1)}
            >
              +
            </button>
          </div>
        )}
      </header>
      <div className="g-recipe-body">
        <div className="g-recipe-col">
          <div className="g-recipe-label">
            <T>Ingredients</T>
          </div>
          <ul className="g-recipe-ings">
            {ingredients.map((it, i) => {
              const group = opt(it.group);
              const heading = group && group !== opt(ingredients[i - 1]?.group) ? group : null;
              const qty = parseQty(it.qty ?? it.amount);
              const unit = str(it.unit);
              const amount =
                qty != null
                  ? `${qtyText(qty * scale, unit)}${unit ? ` ${unit}` : ""}`
                  : str(it.qty ?? it.amount);
              const on = have.has(i);
              return (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <li key={i}>
                  {heading && <div className="g-recipe-group">{heading}</div>}
                  <button
                    type="button"
                    className={`g-tick${on ? " is-on" : ""}`}
                    aria-pressed={on}
                    onClick={() => setHave((s) => flip(s, i))}
                  >
                    <span className="g-check">{on ? "✓" : ""}</span>
                    <span>
                      {amount && <b>{amount} </b>}
                      <Inline text={it.item ?? it.name} />
                      {it.note != null && (
                        <span className="g-check-note">
                          <Inline text={it.note} />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="g-recipe-col">
          <div className="g-recipe-label">
            <T context="the steps of a recipe">Method</T>
          </div>
          <ol className="g-recipe-steps">
            {steps.map((s, i) => {
              const on = done.has(i);
              return (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <li key={i} className={on ? "is-done" : ""}>
                  <button
                    type="button"
                    className="g-recipe-num"
                    aria-pressed={on}
                    aria-label={
                      on ? gt`Step ${{ number: i + 1 }}, done` : gt`Step ${{ number: i + 1 }}`
                    }
                    onClick={() => setDone((d) => flip(d, i))}
                  >
                    {on ? "✓" : i + 1}
                  </button>
                  <div>
                    {s.title != null && (
                      <b>
                        <Inline text={s.title} />{" "}
                      </b>
                    )}
                    <Inline text={s.text ?? s.step} />
                    {s.minutes != null && <StepTimer minutes={s.minutes} />}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      {nutrition.length > 0 && (
        <footer className="g-recipe-nutrition">
          <span>
            <T>Per serving</T>
          </span>
          {nutrition.map((n, i) => (
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            <span key={i}>
              <b>{str(n.value)}</b> {str(n.label ?? n.key)}
            </span>
          ))}
        </footer>
      )}
    </article>
  );
}

// ── Itinerary ───────────────────────────────────────────────────────────────

const STOP_ICON: Record<string, string> = {
  food: "🍽️",
  sight: "🏛️",
  activity: "🎟️",
  transit: "🚆",
  stay: "🛏️",
  shop: "🛍️",
  nature: "🌿",
  other: "📍",
};

const dayText = (v: unknown) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(v));
  if (!m) return str(v);
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

export function Itinerary({ node }: { node: ElementNode }) {
  const gt = useGT();
  const days = records(node.props.days);
  const currency = opt(node.props.currency) ?? "$";
  const [closed, setClosed] = useState<Set<number>>(new Set());
  const costOf = (stops: Record<string, unknown>[]) =>
    stops.reduce((sum, s) => sum + (num(s.cost) ?? 0), 0);
  const total = days.reduce((sum, d) => sum + costOf(records(d.stops)), 0);
  return (
    <div className="g-itin">
      {(node.props.title != null || total > 0) && (
        <div className="g-itin-head">
          <span className="g-card-title">
            <Inline text={node.props.title} />
          </span>
          {total > 0 && (
            <span className="g-itin-total">
              <T>
                About{" "}
                <b>
                  <Var>{money(total, currency)}</Var>
                </b>{" "}
                in all
              </T>
            </span>
          )}
        </div>
      )}
      {days.map((d, i) => {
        const stops = records(d.stops);
        const open = !closed.has(i);
        const cost = costOf(stops);
        return (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <section key={i} className="g-itin-day">
            <button
              type="button"
              className="g-itin-dayhead"
              aria-expanded={open}
              onClick={() =>
                setClosed((prev) => {
                  const next = new Set(prev);
                  if (!next.delete(i)) next.add(i);
                  return next;
                })
              }
            >
              <span className="g-itin-daylabel">
                {str(d.label ?? d.day, gt`Day ${{ number: i + 1 }}`)}
              </span>
              <span className="g-itin-daytitle">
                {d.title != null && <Inline text={d.title} />}
                {d.date != null && <span className="g-itin-date">{dayText(d.date)}</span>}
              </span>
              {cost > 0 && <span className="g-itin-daycost">{money(cost, currency)}</span>}
              <span className={`g-fold-mark${open ? " is-open" : ""}`} aria-hidden />
            </button>
            {open && (
              <ol className="g-itin-stops">
                {stops.map((s, k) => {
                  const kind = oneOf(s.kind, Object.keys(STOP_ICON), "other");
                  const facts = [opt(s.place), opt(s.duration)].filter(Boolean);
                  const stopCost = num(s.cost);
                  return (
                    // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                    <li key={k} className={`g-itin-stop is-${kind}`}>
                      <span className="g-itin-time">{str(s.time)}</span>
                      <span className="g-itin-icon" aria-hidden>
                        {STOP_ICON[kind]}
                      </span>
                      <div className="g-itin-body">
                        <div className="g-itin-title">
                          <Inline text={s.title ?? s.name} />
                        </div>
                        {facts.length > 0 && (
                          <div className="g-itin-facts">{facts.join(" · ")}</div>
                        )}
                        {s.note != null && (
                          <div className="g-itin-note">
                            <Inline text={s.note} />
                          </div>
                        )}
                      </div>
                      {(stopCost != null || opt(s.cost)) && (
                        <span className="g-itin-cost">
                          {stopCost != null
                            ? stopCost === 0
                              ? gt({ context: "costs nothing" })`Free`
                              : money(stopCost, currency)
                            : str(s.cost)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}

// ── Planner ─────────────────────────────────────────────────────────────────

export function Planner({ node }: { node: ElementNode }) {
  const gt = useGT();
  const days = records(node.props.days);
  const layout = oneOf(node.props.layout, ["columns", "rows"] as const);
  return (
    <div className="g-planner-wrap">
      {node.props.title != null && (
        <div className="g-card-title">
          <Inline text={node.props.title} />
        </div>
      )}
      <div className={`g-planner g-planner-${layout}`}>
        {days.map((d, i) => {
          const items = asItems(d.items, "title");
          return (
            <section
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              key={i}
              className={`g-plan-day${flag(d.today) ? " is-today" : ""}${items.length ? "" : " is-empty"}`}
            >
              <header>
                <span className="g-plan-name">
                  {str(d.day ?? d.label, gt`Day ${{ number: i + 1 }}`)}
                </span>
                {d.title != null && (
                  <span className="g-plan-title">
                    <Inline text={d.title} />
                  </span>
                )}
              </header>
              <ul>
                {items.map((it, k) => {
                  const t = tone(it.tone);
                  return (
                    // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                    <li key={k} className={t !== "neutral" ? `g-plan-${t}` : ""}>
                      {opt(it.time) && <span className="g-plan-time">{str(it.time)}</span>}
                      <span className="g-plan-text">
                        <Inline text={it.title ?? it.label} />
                      </span>
                      {it.note != null && (
                        <span className="g-plan-note">
                          <Inline text={it.note} />
                        </span>
                      )}
                      {opt(it.tag) && <span className={`g-badge g-tone-${t}`}>{str(it.tag)}</span>}
                    </li>
                  );
                })}
                {items.length === 0 && (
                  <li className="g-plan-rest">{str(d.empty, gt`Nothing planned`)}</li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ── Event ───────────────────────────────────────────────────────────────────

interface When {
  date: Date;
  allDay: boolean;
}

/** "2026-12-24" and "2026-12-24T18:30" are the reader's own wall-clock time; a value with a zone goes through Date. */
function parseWhen(v: unknown): When | null {
  const s = str(v).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (m) {
    const date = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
    return Number.isNaN(date.getTime()) ? null : { date, allDay: m[4] == null };
  }
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? { date: new Date(t), allDay: false } : null;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

const inDays = (count: number) =>
  msg`${plural({ count }, { one: part`In ${{ count }} day`, other: part`In ${{ count }} days` })}`;
const daysAgo = (count: number) =>
  msg`${plural({ count }, { one: part`${{ count }} day ago`, other: part`${{ count }} days ago` })}`;
const inWeeks = (count: number) =>
  msg`${plural({ count }, { one: part`In ${{ count }} week`, other: part`In ${{ count }} weeks` })}`;
const weeksAgo = (count: number) =>
  msg`${plural({ count }, { one: part`${{ count }} week ago`, other: part`${{ count }} weeks ago` })}`;
const inMonths = (count: number) =>
  msg`${plural({ count }, { one: part`In ${{ count }} month`, other: part`In ${{ count }} months` })}`;
const monthsAgo = (count: number) =>
  msg`${plural({ count }, { one: part`${{ count }} month ago`, other: part`${{ count }} months ago` })}`;
const inYears = (count: number) =>
  msg`${plural({ count }, { one: part`In ${{ count }} year`, other: part`In ${{ count }} years` })}`;
const yearsAgo = (count: number) =>
  msg`${plural({ count }, { one: part`${{ count }} year ago`, other: part`${{ count }} years ago` })}`;

/** "Today", "In 3 days", "2 weeks ago". */
export function relativeDay(target: Date, resolve: MessageResolver, now = new Date()): string {
  const days = Math.round((startOfDay(target) - startOfDay(now)) / 864e5);
  if (days === 0) return resolve(msg("Today"));
  if (days === 1) return resolve(msg("Tomorrow"));
  if (days === -1) return resolve(msg("Yesterday"));
  const n = Math.abs(days);
  const ahead = days > 0;
  if (n < 14) return resolve(ahead ? inDays(n) : daysAgo(n));
  if (n < 60) return resolve(ahead ? inWeeks(Math.round(n / 7)) : weeksAgo(Math.round(n / 7)));
  if (n < 365)
    return resolve(ahead ? inMonths(Math.round(n / 30.4)) : monthsAgo(Math.round(n / 30.4)));
  if (n < 548) return resolve(ahead ? msg("In a year") : msg("a year ago"));
  return resolve(ahead ? inYears(Math.round(n / 365)) : yearsAgo(Math.round(n / 365)));
}

/** An .ics file for one event, with floating local times (no zone) so it lands where the reader is. */
export function icsFor(e: {
  title: string;
  start: When;
  end: When | null;
  location?: string;
  note?: string;
  url?: string;
}): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const stamp = (d: Date, allDay: boolean) => {
    const day = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;
    return allDay ? day : `${day}T${two(d.getHours())}${two(d.getMinutes())}00`;
  };
  const text = (s: string) =>
    s
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/([,;])/g, "\\$1");
  const allDay = e.start.allDay;
  // An all-day end is exclusive: an event "through the 26th" ends on the 27th.
  const end = allDay
    ? new Date(startOfDay(e.end?.date ?? e.start.date) + 26 * 36e5)
    : (e.end?.date ?? new Date(e.start.date.getTime() + 36e5));
  const kind = allDay ? ";VALUE=DATE" : "";
  const now = new Date();
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mosaic//Event//EN",
    "BEGIN:VEVENT",
    `UID:${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}@mosaic.local`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART${kind}:${stamp(e.start.date, allDay)}`,
    `DTEND${kind}:${stamp(end, allDay)}`,
    `SUMMARY:${text(e.title)}`,
    ...(e.location ? [`LOCATION:${text(e.location)}`] : []),
    ...(e.note ? [`DESCRIPTION:${text(e.note)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function Event({ node }: { node: ElementNode }) {
  const gt = useGT();
  const resolve = useMessages();
  const start = parseWhen(node.props.start ?? node.props.date);
  const end = parseWhen(node.props.end);
  const title = str(node.props.title, gt`Event`);
  const location = opt(node.props.location);
  const href = safeHref(node.props.url);
  if (!start) return <div className="g-skeleton" style={{ height: 92 }} />;

  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  // The year is only worth showing when it is not this one.
  const longDay = (d: Date) =>
    d.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    });
  const sameDay = !end || startOfDay(end.date) === startOfDay(start.date);
  const when = start.allDay
    ? sameDay
      ? gt`${{ day: longDay(start.date) }} · all day`
      : gt`${{ from: longDay(start.date) }} to ${{ to: longDay(end.date) }}`
    : sameDay
      ? end
        ? gt`${{ day: longDay(start.date) }} · ${{ from: time(start.date) }} to ${{ to: time(end.date) }}`
        : `${longDay(start.date)} · ${time(start.date)}`
      : gt`${{ from: `${longDay(start.date)}, ${time(start.date)}` }} to ${{ to: `${longDay(end.date)}, ${time(end.date)}` }}`;

  const download = () => {
    const note = typeof node.props.note === "string" ? node.props.note : undefined;
    const blob = new Blob([icsFor({ title, start, end, location, note, url: href })], {
      type: "text/calendar",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${
      title
        .replace(/[^\w\- ]+/g, "")
        .trim()
        .slice(0, 60) || "event"
    }.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  return (
    <article className="g-event">
      <div className="g-event-date" aria-hidden>
        <span>{start.date.toLocaleDateString(undefined, { month: "short" })}</span>
        <b>{start.date.getDate()}</b>
      </div>
      <div className="g-event-body">
        <div className="g-event-title">
          <Inline text={title} />
          <span className="g-badge g-tone-neutral">{relativeDay(start.date, resolve)}</span>
        </div>
        <div className="g-event-when">{when}</div>
        {location && <div className="g-event-where">{location}</div>}
        {node.props.note != null && (
          <div className="g-event-note">
            <Inline text={node.props.note} />
          </div>
        )}
        <div className="g-event-foot">
          <button type="button" className="g-btn g-btn-secondary" onClick={download}>
            <T>Add to calendar</T>
          </button>
          {href && (
            <a href={href} target="_blank" rel="noreferrer">
              <T>Details</T> ↗
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

// ── Weather ─────────────────────────────────────────────────────────────────

const SKY: Record<string, [icon: string, label: string | Msg]> = {
  sunny: ["☀️", msg("Sunny")],
  "clear-night": ["🌙", msg({ context: "weather, a night without clouds" })`Clear`],
  partly: ["⛅", msg("Partly cloudy")],
  cloudy: ["☁️", msg("Cloudy")],
  rain: ["🌧️", msg({ context: "weather" })`Rain`],
  showers: ["🌦️", msg({ context: "weather, short spells of rain" })`Showers`],
  storm: ["⛈️", msg("Thunderstorms")],
  snow: ["❄️", msg({ context: "weather" })`Snow`],
  fog: ["🌫️", msg({ context: "weather" })`Fog`],
  wind: ["💨", msg("Windy")],
};
/** Free-text conditions ("light drizzle", "overcast") mapped to the nearest icon. */
const SKY_WORDS: [RegExp, string][] = [
  [/thunder|storm|lightning/, "storm"],
  [/snow|sleet|blizzard|flurr/, "snow"],
  [/shower/, "showers"],
  [/rain|drizzle|wet/, "rain"],
  [/fog|mist|haz/, "fog"],
  [/wind|gust|breez/, "wind"],
  [/night|moon/, "clear-night"],
  [/part|mostly sunny|interval|scatter/, "partly"],
  [/cloud|overcast|grey|gray/, "cloudy"],
  [/sun|clear|fair|bright/, "sunny"],
];

function sky(v: unknown, resolve: MessageResolver): { icon: string; label: string } {
  const text = str(v).trim();
  const key = Object.hasOwn(SKY, text)
    ? text
    : SKY_WORDS.find(([re]) => re.test(text.toLowerCase()))?.[1];
  if (!key) return { icon: "", label: text };
  return {
    icon: SKY[key][0],
    label: Object.hasOwn(SKY, text)
      ? resolve(SKY[key][1])
      : text.charAt(0).toUpperCase() + text.slice(1),
  };
}

export function Weather({ node }: { node: ElementNode }) {
  const gt = useGT();
  const resolve = useMessages();
  const unit = str(node.props.unit, "°");
  const now =
    node.props.now && typeof node.props.now === "object" && !Array.isArray(node.props.now)
      ? (node.props.now as Record<string, unknown>)
      : null;
  const days = records(node.props.days)
    .map((d) => ({
      day: str(d.day ?? d.label ?? d.date),
      high: num(d.high ?? d.max),
      low: num(d.low ?? d.min),
      sky: sky(d.condition, resolve),
      rain: num(d.rain ?? d.precipitation),
    }))
    .filter((d): d is typeof d & { high: number; low: number } => d.high != null && d.low != null);
  const lo = Math.min(...days.map((d) => d.low));
  const hi = Math.max(...days.map((d) => d.high));
  const span = Math.max(hi - lo, 1);
  const deg = (n: number) => `${Math.round(n)}°`;
  const current = now ? sky(now.condition, resolve) : null;
  const temp = now ? num(now.temp ?? now.temperature) : null;
  if (!now && !days.length) return <div className="g-skeleton" style={{ height: 120 }} />;

  return (
    <div className="g-card g-weather">
      <div className="g-weather-now">
        {current?.icon && (
          <span className="g-weather-icon" aria-hidden>
            {current.icon}
          </span>
        )}
        <div className="g-weather-main">
          <div className="g-weather-place">{str(node.props.place, gt`Weather`)}</div>
          {temp != null && (
            <div className="g-weather-temp">
              {Math.round(temp)}
              <span>{unit}</span>
            </div>
          )}
        </div>
        {now && (
          <div className="g-weather-facts">
            {current?.label && <b>{current.label}</b>}
            {num(now.feels) != null && (
              <span>{gt`Feels like ${{ temperature: deg(num(now.feels) as number) }}`}</span>
            )}
            {now.note != null && (
              <span>
                <Inline text={now.note} />
              </span>
            )}
          </div>
        )}
      </div>
      {days.length > 0 && (
        <div className="g-weather-days">
          {days.map((d, i) => (
            // oxlint-disable-next-line react/no-array-index-key, t3code/no-native-title-tooltip -- rows of a reply have no id and keep their order; full text of a clipped label; a chart has too many for a tooltip each
            <div key={i} className="g-weather-day" title={d.sky.label}>
              <span className="g-weather-dayname">{d.day}</span>
              <span className="g-weather-daysky" role="img" aria-label={d.sky.label}>
                {d.sky.icon}
              </span>
              <span className="g-weather-rain">
                {d.rain != null && d.rain > 0
                  ? gt({ context: "chance of rain" })`${{ percent: Math.round(d.rain) }}% rain`
                  : ""}
              </span>
              <span className="g-weather-low">{deg(d.low)}</span>
              <span className="g-weather-range" aria-hidden>
                <i
                  style={{
                    left: `${((d.low - lo) / span) * 100}%`,
                    width: `${Math.max(((d.high - d.low) / span) * 100, 4)}%`,
                  }}
                />
              </span>
              <span className="g-weather-high">{deg(d.high)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Budget ──────────────────────────────────────────────────────────────────

export function Budget({ node }: { node: ElementNode }) {
  const gt = useGT();
  const currency = opt(node.props.currency) ?? "$";
  const [hover, setHover] = useState<number | null>(null);
  const rows = records(node.props.items)
    .map((it) => ({
      label: str(it.label ?? it.name),
      amount: num(it.amount ?? it.value),
      limit: num(it.limit ?? it.budget),
      group: opt(it.group),
      note: it.note,
    }))
    .filter((r): r is typeof r & { amount: number } => r.amount != null);
  if (!rows.length) return <div className="g-skeleton" style={{ height: 140 }} />;

  const grouped = rows.some((r) => r.group);
  const other = gt({ context: "everything else in a list or chart" })`Other`;
  const slots = slotter(other);
  const slotOf = rows.map((r) => slots.of(grouped ? (r.group ?? other) : r.label));
  const total = rows.reduce((sum, r) => sum + r.amount, 0);
  const income = num(node.props.income);
  const left = income != null ? income - total : null;
  const period = opt(node.props.period);
  const parts = slots.names.map((name, slot) => ({
    name,
    slot,
    amount: rows.reduce((sum, r, i) => sum + (slotOf[i] === slot ? r.amount : 0), 0),
  }));
  const widest = Math.max(...rows.map((r) => Math.max(r.amount, r.limit ?? 0)), 1);
  const share = (n: number) => `${total > 0 ? Math.round((n / total) * 100) : 0}%`;

  return (
    <figure className="g-chart g-budget">
      {node.props.title != null && (
        <figcaption className="g-chart-title">{str(node.props.title)}</figcaption>
      )}
      <div className="g-budget-stats">
        <div>
          <span>
            {period
              ? gt({ context: "sum of a budget, such as Total per month" })`Total per ${{ period }}`
              : gt({ context: "sum of a budget" })`Total`}
          </span>
          <b>{money(total, currency)}</b>
        </div>
        {income != null && (
          <div>
            <span>
              <T>Income</T>
            </span>
            <b>{money(income, currency)}</b>
          </div>
        )}
        {left != null && (
          <div className={left < 0 ? "g-tone-danger" : "g-tone-success"}>
            <span>
              {left < 0
                ? gt({ context: "label above the amount a budget is short" })`Short by`
                : gt({ context: "label above the money that remains" })`Left over`}
            </span>
            <b>{money(Math.abs(left), currency)}</b>
          </div>
        )}
      </div>
      <div className="g-budget-bar" onMouseLeave={() => setHover(null)}>
        {parts.map((p) => (
          <i
            key={p.slot}
            className={hover != null && hover !== p.slot ? "is-dim" : ""}
            style={{ flexGrow: Math.max(p.amount, 0), background: seriesColor(p.slot) }}
            // oxlint-disable-next-line t3code/no-native-title-tooltip -- full text of a clipped label; a chart has too many for a tooltip each
            title={`${p.name}: ${money(p.amount, currency)} (${share(p.amount)})`}
            onMouseEnter={() => setHover(p.slot)}
          />
        ))}
      </div>
      {grouped && (
        <div className="g-legend">
          {parts.map((p) => (
            <span key={p.slot} className="g-legend-item">
              <i style={{ background: seriesColor(p.slot) }} />
              {p.name} <span className="g-faint">{share(p.amount)}</span>
            </span>
          ))}
        </div>
      )}
      <div className="g-budget-rows" onMouseLeave={() => setHover(null)}>
        {rows.map((r, i) => {
          const over = r.limit != null && r.amount > r.limit;
          return (
            <div
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              key={i}
              className={`g-budget-row${hover != null && hover !== slotOf[i] ? " is-dim" : ""}`}
              onMouseEnter={() => setHover(slotOf[i])}
            >
              <span className="g-budget-label">
                <i style={{ background: seriesColor(slotOf[i]) }} />
                {r.label}
              </span>
              <span className="g-budget-track">
                <i
                  className={over ? "is-over" : ""}
                  style={{
                    width: `${(Math.max(r.amount, 0) / widest) * 100}%`,
                    background: over ? undefined : seriesColor(slotOf[i]),
                  }}
                />
                {r.limit != null && <em style={{ left: `${(r.limit / widest) * 100}%` }} />}
              </span>
              <span className="g-budget-amount">
                <b>{money(r.amount, currency)}</b>
                {r.limit != null ? (
                  <span className={over ? "g-tone-danger" : ""}>
                    {over
                      ? gt({
                          context: "over the budget limit",
                        })`${{ amount: money(r.amount - r.limit, currency) }} over`
                      : gt({
                          context: "spent, of a budget limit",
                        })`of ${{ amount: money(r.limit, currency) }}`}
                  </span>
                ) : (
                  <span>{share(r.amount)}</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

// ── Draft ───────────────────────────────────────────────────────────────────

const DRAFT_LABEL = {
  email: msg("Email draft"),
  message: msg("Message draft"),
  post: msg("Post draft"),
  letter: msg("Letter draft"),
};

export function Draft({ node }: { node: ElementNode }) {
  const resolve = useMessages();
  const { send, disabled } = useGenUI();
  const [sent, setSent] = useState<number | null>(null);
  const kind = oneOf(node.props.kind, ["email", "message", "post", "letter"] as const);
  const body = dedent(node.raw ?? "").trim();
  const to = opt(node.props.to);
  const subject = opt(node.props.subject);
  const revise = list(node.props.revise)
    .map((r) => str(r))
    .filter(Boolean);
  // Mail apps cut long links off, so only short drafts get the shortcut.
  const address = to && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to) ? to : "";
  const mailto =
    kind === "email" && !node.streaming && body.length < 1600
      ? `mailto:${address}?subject=${encodeURIComponent(subject ?? "")}&body=${encodeURIComponent(body)}`
      : null;
  return (
    <div className={`g-draft g-draft-${kind}`}>
      <div className="g-draft-bar">
        <span>{resolve(DRAFT_LABEL[kind])}</span>
        <span className="g-panel-actions">
          {mailto && (
            <a className="g-copy" href={mailto}>
              <T>Open in mail</T>
            </a>
          )}
          <CopyButton text={body} />
        </span>
      </div>
      {(to || subject) && (
        <dl className="g-draft-fields">
          {to && (
            <div>
              <dt>
                <T context="who a message is for">To</T>
              </dt>
              <dd>{to}</dd>
            </div>
          )}
          {subject && (
            <div>
              <dt>
                <T context="subject line of an email">Subject</T>
              </dt>
              <dd>
                <b>{subject}</b>
              </dd>
            </div>
          )}
        </dl>
      )}
      <div className="g-draft-body">
        {body}
        {node.streaming && <span className="g-stream-dot" />}
      </div>
      {revise.length > 0 && (
        <div className="g-draft-revise">
          <span>
            <T>Change it:</T>
          </span>
          {revise.map((r, i) => (
            <button
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              key={i}
              type="button"
              className={`g-chip${sent === i ? " is-on" : ""}`}
              disabled={(disabled || node.streaming || sent != null) && sent !== i}
              onClick={() => {
                if (sent != null) return;
                setSent(i);
                send(
                  `Revise the ${kind === "email" && subject ? `"${subject}" email` : kind} draft: ${r}`,
                );
              }}
            >
              {r}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Define ──────────────────────────────────────────────────────────────────

export function Define({ node }: { node: ElementNode }) {
  const meanings = asItems(node.props.meanings, "text");
  const synonyms = list(node.props.synonyms)
    .map((s) => str(s))
    .filter(Boolean);
  return (
    <article className="g-card g-define">
      <header>
        <span className="g-define-term">{str(node.props.term ?? node.props.word)}</span>
        {opt(node.props.say) && <span className="g-define-say">/{str(node.props.say)}/</span>}
        {opt(node.props.kind) && <span className="g-define-kind">{str(node.props.kind)}</span>}
      </header>
      <ol className={meanings.length === 1 ? "is-single" : ""}>
        {meanings.map((m, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <li key={i}>
            {opt(m.kind) && <span className="g-define-kind">{str(m.kind)} </span>}
            <Inline text={m.text ?? m.meaning} />
            {m.example != null && (
              <div className="g-define-example">
                “<Inline text={m.example} />”
              </div>
            )}
          </li>
        ))}
      </ol>
      {synonyms.length > 0 && (
        <div className="g-define-row">
          <span>
            <T context="label before a list of synonyms">Similar</T>
          </span>
          <span>{synonyms.join(", ")}</span>
        </div>
      )}
      {node.props.origin != null && (
        <div className="g-define-row">
          <span>
            <T context="where a word comes from">Origin</T>
          </span>
          <span>
            <Inline text={node.props.origin} />
          </span>
        </div>
      )}
    </article>
  );
}
