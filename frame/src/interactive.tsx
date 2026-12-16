// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Components that talk back. Each one turns a user gesture into the user's
 * next message to the agent — the reply is no longer a dead end.
 */

import { T, useGT } from "gt-react";
import { useState, type FormEvent } from "react";
import type { ElementNode } from "./parser.ts";
import { useGenUI } from "./context.tsx";
import { Inline } from "./prose.tsx";
import { asRecord, idOf, usePersisted } from "./persist.ts";
import { renderNodes } from "./render.tsx";
import { elements as childrenNamed, flag, oneOf, str } from "./util.ts";

export function Choices({ node }: { node: ElementNode }) {
  const gt = useGT();
  const { send, disabled } = useGenUI();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [sent, setSent] = useState(false);
  const choices = childrenNamed(node, "Choice");
  const multi = flag(node.props.multi);
  const variant = oneOf(node.props.variant, ["list", "cards", "chips"] as const);
  const prompt = str(node.props.prompt);
  const locked = disabled || sent || node.streaming;

  const messageFor = (c: ElementNode) => str(c.props.send) || str(c.props.label);

  const choose = (i: number) => {
    if (locked) return;
    if (multi) {
      // Functional update, so two quick clicks never overwrite each other.
      setPicked((prev) => {
        const next = new Set(prev);
        if (!next.delete(i)) next.add(i);
        return next;
      });
      return;
    }
    setPicked(new Set([i]));
    setSent(true);
    send(messageFor(choices[i]));
  };

  const confirm = () => {
    if (locked || !picked.size) return;
    setSent(true);
    const chosen = [...picked].sort((a, b) => a - b).map((i) => messageFor(choices[i]));
    send(prompt ? `${prompt}\n${chosen.map((c) => `- ${c}`).join("\n")}` : chosen.join("\n"));
  };

  return (
    <div className="g-choices">
      {prompt && (
        <div className="g-choices-prompt">
          <Inline text={prompt} />
        </div>
      )}
      <div
        className={`g-choice-list g-choices-${variant}`}
        style={
          variant === "cards"
            ? { ["--cols" as string]: Math.min(Math.max(choices.length, 1), 4) }
            : undefined
        }
      >
        {choices.map((c, i) => {
          const on = picked.has(i);
          if (variant === "chips") {
            return (
              <button
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                key={i}
                type="button"
                className={`g-chip${on ? " is-on" : ""}`}
                disabled={locked && !on}
                aria-pressed={on}
                onClick={() => choose(i)}
              >
                {on && multi ? "✓ " : ""}
                <Inline text={c.props.label} />
              </button>
            );
          }
          return (
            <button
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              key={i}
              type="button"
              className={`g-choice${on ? " is-on" : ""}`}
              disabled={locked && !on}
              aria-pressed={on}
              onClick={() => choose(i)}
            >
              <span className={`g-choice-mark${multi ? " is-multi" : ""}`}>{on ? "✓" : ""}</span>
              <span className="g-choice-body">
                <span className="g-choice-label">
                  <Inline text={c.props.label} />
                  {c.props.recommended === true && (
                    <span className="g-badge g-tone-info">
                      <T>Recommended</T>
                    </span>
                  )}
                </span>
                {c.props.description != null && (
                  <span className="g-choice-desc">
                    <Inline text={c.props.description} />
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {multi && (
        <div className="g-actions">
          <button
            type="button"
            className="g-btn g-btn-primary"
            disabled={locked || !picked.size}
            onClick={confirm}
          >
            {sent ? gt`Sent` : picked.size ? gt`Confirm (${{ count: picked.size }})` : gt`Confirm`}
          </button>
        </div>
      )}
    </div>
  );
}

export function Actions({ node }: { node: ElementNode }) {
  const { send, disabled } = useGenUI();
  const [sent, setSent] = useState<number | null>(null);
  const buttons = childrenNamed(node, "Button");
  const align = oneOf(node.props.align, ["start", "end", "between"] as const);
  const layout = oneOf(node.props.layout, ["row", "stack"] as const);
  return (
    <div className={`g-actions g-actions-${align} g-actions-${layout}`}>
      {buttons.map((b, i) => {
        const variant = oneOf(
          b.props.variant,
          ["secondary", "primary", "danger", "ghost"] as const,
          i === 0 && buttons.length === 1 ? "primary" : "secondary",
        );
        return (
          <button
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            key={i}
            type="button"
            className={`g-btn g-btn-${variant}${sent === i ? " is-sent" : ""}`}
            disabled={disabled || node.streaming || sent != null}
            onClick={() => {
              setSent(i);
              send(str(b.props.send) || str(b.props.label));
            }}
          >
            <Inline text={b.props.label} />
          </button>
        );
      })}
    </div>
  );
}

/** A yes/no gate. Both answers are sent back as complete instructions. */
export function Confirm({ node }: { node: ElementNode }) {
  const gt = useGT();
  const { send, disabled } = useGenUI();
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const t = oneOf(node.props.tone, ["warning", "danger", "info"] as const);
  const locked = disabled || node.streaming || answer != null;
  const yes = str(node.props.confirm, gt`Confirm`);
  const no = str(node.props.cancel, gt`Cancel`);
  const title = str(node.props.title);
  const body = renderNodes(node.children);
  return (
    <div className={`g-confirm g-callout-${t}`} role="group" aria-label={title || gt`Confirmation`}>
      {title && (
        <div className="g-confirm-title">
          <Inline text={title} />
        </div>
      )}
      {body.length > 0 && <div className="g-flow g-confirm-body">{body}</div>}
      <div className="g-actions">
        <button
          type="button"
          className={`g-btn ${t === "danger" ? "g-btn-danger-solid" : "g-btn-primary"}${answer === "yes" ? " is-sent" : ""}`}
          disabled={locked}
          onClick={() => {
            setAnswer("yes");
            send(str(node.props.send) || `Yes: ${title || str(node.props.confirm, "Confirm")}`);
          }}
        >
          {yes}
        </button>
        <button
          type="button"
          className={`g-btn g-btn-secondary${answer === "no" ? " is-sent" : ""}`}
          disabled={locked}
          onClick={() => {
            setAnswer("no");
            send(str(node.props.cancelSend) || `No, don't do that${title ? ` (${title})` : ""}.`);
          }}
        >
          {no}
        </button>
      </div>
    </div>
  );
}

type FieldValue = string | number | boolean | string[];

function initialValue(f: ElementNode): FieldValue {
  const type = str(f.props.type, "text");
  const def = f.props.default;
  if (type === "toggle") return def === true || def === "true";
  if (type === "slider" || type === "number")
    return def != null && def !== true
      ? Number(def)
      : type === "slider"
        ? Number(f.props.min ?? 0)
        : "";
  if (type === "checkboxes")
    return Array.isArray(def) ? def.map(String) : def != null && def !== true ? [String(def)] : [];
  if (type === "select" || type === "radio") {
    const options = Array.isArray(f.props.options) ? f.props.options.map(String) : [];
    return def != null && def !== true ? String(def) : type === "select" ? (options[0] ?? "") : "";
  }
  return str(def);
}

const describeValue = (v: FieldValue) =>
  typeof v === "boolean"
    ? v
      ? "yes"
      : "no"
    : Array.isArray(v)
      ? v.join("/") || "none"
      : v === ""
        ? "blank"
        : String(v);

export function Form({ node }: { node: ElementNode }) {
  const gt = useGT();
  const { send, disabled } = useGenUI();
  const fields = childrenNamed(node, "Field");
  const nameOf = (f: ElementNode, i: number) => str(f.props.name, `field${i + 1}`);
  const [values, setValues] = usePersisted<Record<string, FieldValue>>(
    idOf(node.props),
    "Form",
    {},
    (raw) => asRecord(raw) as Record<string, FieldValue> | undefined,
    (v) =>
      `${str(node.props.title) || "form"}: ${fields.map((f, i) => `${str(f.props.label) || nameOf(f, i)}=${describeValue(v[nameOf(f, i)] ?? initialValue(f))}`).join(", ")}`,
  );
  const [sent, setSent] = useState(false);
  const locked = disabled || sent || node.streaming;

  const valueOf = (f: ElementNode, i: number) => values[nameOf(f, i)] ?? initialValue(f);
  const update = (name: string, v: FieldValue) => setValues({ ...values, [name]: v });
  const isEmpty = (v: FieldValue) => v === "" || (Array.isArray(v) && v.length === 0);
  const missing = fields.some((f, i) => flag(f.props.required) && isEmpty(valueOf(f, i)));
  const columns = Number(node.props.columns) === 2 ? 2 : 1;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (locked) return;
    if (missing) return;
    const lines = fields.map((f, i) => {
      const v = valueOf(f, i);
      const shown =
        typeof v === "boolean"
          ? v
            ? "yes"
            : "no"
          : Array.isArray(v)
            ? v.join(", ") || "(none)"
            : v === ""
              ? "(left blank)"
              : v;
      return `- ${str(f.props.label) || nameOf(f, i)}: ${shown}`;
    });
    setSent(true);
    send(
      `${str(node.props.send) || str(node.props.title) || "Here are my answers:"}\n\n${lines.join("\n")}`,
    );
  };

  return (
    <form className="g-card g-form" onSubmit={submit}>
      {node.props.title != null && (
        <div className="g-card-title">
          <Inline text={node.props.title} />
        </div>
      )}
      <div className={`g-form-fields${columns === 2 ? " is-two" : ""}`}>
        {fields.map((f, i) => {
          const name = nameOf(f, i);
          const type = str(f.props.type, "text");
          const label = str(f.props.label) || name;
          const v = valueOf(f, i);
          const placeholder = str(f.props.placeholder);
          const options = Array.isArray(f.props.options) ? f.props.options.map(String) : [];
          const common = { id: `f-${name}`, disabled: locked };
          return (
            <div key={name} className={`g-field g-field-${type}`}>
              <label htmlFor={common.id}>
                {label}
                {flag(f.props.required) && <span className="g-field-req"> *</span>}
              </label>
              {type === "radio" || type === "checkboxes" ? (
                <div
                  className="g-options"
                  role={type === "radio" ? "radiogroup" : "group"}
                  aria-label={label}
                >
                  {options.map((o) => {
                    const on = Array.isArray(v) ? v.includes(o) : v === o;
                    return (
                      <button
                        key={o}
                        type="button"
                        role={type === "radio" ? "radio" : "checkbox"}
                        aria-checked={on}
                        className={`g-option${on ? " is-on" : ""}`}
                        disabled={locked}
                        onClick={() =>
                          update(
                            name,
                            Array.isArray(v) ? (on ? v.filter((x) => x !== o) : [...v, o]) : o,
                          )
                        }
                      >
                        <span
                          className={`g-choice-mark${type === "checkboxes" ? " is-multi" : ""}`}
                        >
                          {on ? "✓" : ""}
                        </span>
                        {o}
                      </button>
                    );
                  })}
                </div>
              ) : type === "textarea" ? (
                <textarea
                  {...common}
                  rows={3}
                  placeholder={placeholder}
                  value={String(v)}
                  onChange={(e) => update(name, e.target.value)}
                />
              ) : type === "select" ? (
                options.length <= 4 ? (
                  <div className="g-segmented" role="radiogroup" aria-label={label}>
                    {options.map((o) => (
                      <button
                        key={o}
                        type="button"
                        role="radio"
                        aria-checked={v === o}
                        className={v === o ? "is-on" : ""}
                        disabled={locked}
                        onClick={() => update(name, o)}
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                ) : (
                  <select
                    {...common}
                    value={String(v)}
                    onChange={(e) => update(name, e.target.value)}
                  >
                    {options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                )
              ) : type === "toggle" ? (
                <button
                  {...common}
                  type="button"
                  role="switch"
                  aria-checked={v === true}
                  className={`g-toggle${v === true ? " is-on" : ""}`}
                  onClick={() => update(name, v !== true)}
                >
                  <i />
                </button>
              ) : type === "slider" ? (
                <div className="g-slider">
                  <input
                    {...common}
                    type="range"
                    min={Number(f.props.min ?? 0)}
                    max={Number(f.props.max ?? 100)}
                    step={Number(f.props.step ?? 1)}
                    value={Number(v)}
                    onChange={(e) => update(name, Number(e.target.value))}
                  />
                  <output>{String(v)}</output>
                </div>
              ) : (
                <input
                  {...common}
                  type={type === "number" ? "number" : type === "date" ? "date" : "text"}
                  placeholder={placeholder}
                  value={String(v)}
                  onChange={(e) =>
                    update(
                      name,
                      type === "number" && e.target.value !== ""
                        ? Number(e.target.value)
                        : e.target.value,
                    )
                  }
                />
              )}
              {f.props.hint != null && (
                <div className="g-field-hint">
                  <Inline text={f.props.hint} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="g-actions">
        <button type="submit" className="g-btn g-btn-primary" disabled={locked || missing}>
          {sent ? gt`Sent` : str(node.props.submit, gt`Submit`)}
        </button>
      </div>
    </form>
  );
}
