import { useState, useEffect } from "react";
import {
  Mic,
  Delete,
  Minus,
  Plus,
  ChevronDown,
  CalendarDays,
  Check,
  Pencil,
  Trash2,
  X,
  Volume2,
  Eye,
  EyeOff,
} from "lucide-react";
import { displayDay, spokenMoney } from "@/lib/languages";
import { timeLabel, optionsFor, displayDate, sum } from "@/lib/dates";
import {
  toPaise,
  validLedgerDay,
  type Entry,
  type Category,
  type Line,
  type ReviewItem,
  type Source,
} from "@/lib/ledger";
import {
  Action,
  Round,
  Head,
  Sheet,
  Badge,
  Row,
  Read,
  Notice,
  useUI,
} from "./ui";

export type Draft = {
  day: string;
  lines: Line[];
  names?: (ReviewItem | undefined)[];
  source: Source;
  existing?: Entry;
};
export type FormState = { kind: Line["kind"]; index: number; initial?: Draft };
export function Editor({
  form,
  review,
}: {
  form: FormState;
  review: (draft: Draft) => void;
}) {
  const { l, t, today, locale, startVoice } = useUI();
  const original = form.initial?.lines[form.index];
  const [income, setIncome] = useState(form.kind === "income");
  const [day, setDay] = useState(form.initial?.day ?? today);
  const [amount, setAmount] = useState(
    original ? String(original.amountPaise / 100) : "",
  );
  const [category, setCategory] = useState<Category>(
    original?.category ?? (income ? "work" : "food"),
  );
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<"invalidAmount" | "invalidDay" | null>(
    null,
  );
  const kind = income ? "income" : "expense";
  function change(value: boolean) {
    if (income === value) return;
    setIncome(value);
    setCategory(value ? "work" : "food");
  }
  const digit = (s: string) => {
    if (
      (amount.split(".")[0].length >= 6 &&
        !amount.includes(".") &&
        /^[0-9]$/.test(s)) ||
      (amount.split(".")[1]?.length === 2 && /^[0-9]$/.test(s))
    ) {
      setError("invalidAmount");
      return;
    }
    setError(null);
    setAmount((current) => {
      if (s === "del") return current.slice(0, -1);
      if (s === "clear") return "";
      const v = ((s === "." && !current ? "0" : current) + s).replace(
        /^0+(?=[0-9])/,
        "",
      );
      return /^\d{0,6}(?:\.\d{0,2})?$/.test(v) ? v : current;
    });
  };
  function send() {
    if (error === "invalidAmount") return;
    try {
      const n = toPaise(amount);
      if (!validLedgerDay(day, today)) {
        setError("invalidDay");
        return;
      }
      const lines = [...(form.initial?.lines ?? [])];
      const names = form.initial?.names?.slice();
      if (names && (original?.category !== category || original.kind !== kind))
        names[form.index] = undefined;
      lines[form.index] = { kind, category, amountPaise: n };
      review({
        day,
        lines,
        names,
        source: form.initial?.source ?? "tap",
        existing: form.initial?.existing,
      });
    } catch {
      setError("invalidAmount");
    }
  }
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (
        picker ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.target instanceof HTMLInputElement
      )
        return;
      const code = e.key.replace(/[०-९]/g, (c) =>
        String(c.charCodeAt(0) - 2406),
      );
      if (/^[0-9.]$/.test(code) || code === "Backspace" || code === "Delete") {
        e.preventDefault();
        digit(
          code === "Backspace" ? "del" : code === "Delete" ? "clear" : code,
        );
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [picker, amount, locale]);
  return (
    <main className="page entry-page">
      <Head
        title={original ? t("Edit entry", "हिसाब बदलें") : l("add")}
        right={
          !original ? (
            <Round
              name={l("mic")}
              icon={Mic}
              onClick={startVoice}
              className="text-brand"
            />
          ) : (
            <Read
              text={t(
                "Enter an amount. Choose a category and a date, then check the changes.",
                "रकम भरें, श्रेणी और तारीख चुनें और बदलाव जाँचें।",
              )}
            />
          )
        }
      />
      <div className="tabs type-tabs">
        <button
          className="income"
          aria-pressed={income}
          onClick={() => change(true)}
        >
          <Plus size={20} />
          {l("income")}
        </button>
        <button
          className="expense"
          aria-pressed={!income}
          onClick={() => change(false)}
        >
          <Minus size={20} />
          {l("expense")}
        </button>
      </div>
      <div className="amount-box">
        <label htmlFor="money">{t("Amount in rupees", "रकम (रुपये में)")}</label>
        <div
          className={"amount-field " + (amount.length >= 6 ? "smaller" : "")}
        >
          <span aria-hidden>₹</span>
          <input
            type="text"
            id="money"
            role="textbox"
            autoComplete="off"
            inputMode="none"
            value={amount}
            placeholder="0"
            style={{
              width:
                Math.max(1, amount.length - (amount.includes(".") ? 0.5 : 0)) +
                "ch",
            }}
            onChange={(e) => {
              const v = e.target.value
                .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
                .replace(/^₹\s*/, "")
                .replace(/^\./, "0.");
              if (/^\d{0,6}(?:\.\d{0,2})?$/.test(v)) {
                setAmount(v);
                setError(null);
              } else setError("invalidAmount");
            }}
          />
          {amount && (
            <Round
              name={l("clear")}
              icon={X}
              size={18}
              onClick={() => digit("clear")}
            />
          )}
        </div>
        {error && (
          <div role="alert" className="problem">
            {l(error)}
          </div>
        )}
      </div>
      <button className="field" onClick={() => setPicker(true)}>
        <Badge category={category} />
        <span>{l("category")}</span>
        <strong>{l(category)}</strong>
        <ChevronDown size={19} />
      </button>
      <label className="field">
        <span className="grid place-items-center w-10">
          <CalendarDays size={21} />
        </span>
        <span>{l("date")}</span>
        <strong>{day ? displayDate(day, locale) : l("date")}</strong>
        <ChevronDown size={19} />
        <input
          aria-label={l("date")}
          type="date"
          value={day}
          min="0001-01-01"
          max={today}
          onChange={(e) => {
            const value = e.target.value;
            if (!e.target.validity.valid || !validLedgerDay(value, today)) {
              setDay("");
              setError("invalidDay");
              return;
            }
            if (error === "invalidDay") setError(null);
            setDay(value);
          }}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker();
            } catch {}
          }}
        />
      </label>
      {form.initial && form.initial.lines.length > 1 && (
        <p className="text-sm mt-2">
          {t(
            "This date applies to all entries in this group.",
            "यह तारीख इस समूह के सभी हिसाब पर लागू होगी।",
          )}
        </p>
      )}
      <div className="keys">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map(
          (s) => (
            <button
              key={s}
              aria-label={
                s === "del" ? l("backspace") : s === "." ? l("decimal") : s
              }
              onClick={() => digit(s)}
            >
              {s === "del" ? <Delete size={27} /> : s}
            </button>
          ),
        )}
      </div>
      <Action onClick={send}>
        {original
          ? t("Review changes", "बदलाव जाँचें")
          : t("Review entry", "हिसाब जाँचें")}
      </Action>
      {picker && (
        <Sheet
          title={t("Choose category", "श्रेणी चुनें")}
          close={() => setPicker(false)}
        >
          {optionsFor(kind).map((k) => (
            <button
              key={k}
              aria-pressed={category === k}
              className="choice"
              onClick={() => {
                setCategory(k);
                setPicker(false);
              }}
            >
              <Badge category={k} />
              {l(k)}
              {category === k && (
                <Check size={22} className="ml-auto text-brand" />
              )}
            </button>
          ))}
        </Sheet>
      )}
    </main>
  );
}
export function Review({
  draft,
  edit,
  save,
  discard,
  change,
}: {
  draft: Draft;
  edit: (idx: number) => void;
  save: () => void;
  discard: () => void;
  change: (d: Draft) => void;
}) {
  const { l, t, money, busy, locale, profile, say, update, rows } = useUI();
  const { lines, names, day, existing } = draft,
    expensesOnly = lines.every((line) => line.kind === "expense"),
    net = sum(lines).net;
  const text = lines
    .map(
      (r, index) =>
        (names?.[index] ? l(names[index]) + ", " : "") +
        l(r.category) +
        ", " +
        l(r.kind) +
        ", " +
        spokenMoney(locale, r.amountPaise),
    )
    .join(". ");
  const other = existing
    ? rows.filter((row) => row.id !== existing.id && row.day === day)
    : [];
  const [remove, setRemove] = useState<number | null>(null);
  const hide = profile.hidden;
  return (
    <main className="page review-page" aria-busy={busy} inert={busy}>
      <Head
        title={existing ? t("Review changes", "बदलाव जाँचें") : l("review")}
        right={<Round icon={X} name={l("cancel")} onClick={discard} />}
      />
      <div className="review-date">
        <CalendarDays size={20} />
        {displayDate(day, locale)}
        <span className="ml-auto">
          {lines.length} {t(lines.length === 1 ? "entry" : "entries", "हिसाब")}
        </span>
      </div>
      {profile.hidden && (
        <button
          className="link self-center gap-2"
          onClick={() => {
            void update({ hidden: false });
          }}
        >
          <Eye size={18} />
          {l("show")}
        </button>
      )}
      {lines.length === 1 ? (
        <div className="single">
          <Badge category={lines[0].category} />
          <h2>{l(names?.[0] ?? lines[0].category)}</h2>
          {existing && (
            <p>
              {t("Before", "पहले")} {existing.kind === "income" ? "+" : "−"}
              {money(existing.amountPaise)} · {l(existing.category)} ·{" "}
              {displayDate(existing.day, locale)}
            </p>
          )}
          <strong className={lines[0].kind}>
            {lines[0].kind === "income" ? "+" : "−"}
            {money(lines[0].amountPaise)}
          </strong>
          <p>
            {names?.[0] ? l(lines[0].category) + " · " : ""}
            {l(lines[0].kind)}
          </p>
          <button
            className="link gap-2"
            disabled={hide}
            onClick={() => edit(0)}
          >
            <Pencil size={18} />
            {t("Edit entry", "हिसाब बदलें")}
          </button>
        </div>
      ) : (
        <>
          {lines.map((line, i) => (
            <div className="review-line" key={i}>
              <Row
                line={line}
                title={names?.[i] ? l(names[i]) : undefined}
                subtitle={names?.[i] ? l(line.category) : l(line.kind)}
                onClick={hide ? undefined : () => edit(i)}
                extra={
                  hide ? undefined : <Pencil size={19} className="text-brand" />
                }
              />
              <Round
                icon={X}
                name={l("remove") + " " + l(names?.[i] ?? line.category)}
                size={17}
                onClick={() => setRemove(i)}
              />
            </div>
          ))}
          <div className="report-net">
            <span>
              {expensesOnly
                ? t("Total spent", "कुल खर्च")
                : t("Net change", "कुल बदलाव")}
            </span>
            <b>
              {net > 0 ? "+" : ""}
              {money(expensesOnly ? -net : net)}
            </b>
          </div>
          <p className="text-center mt-5">
            {t(
              "Tap a pencil to change an entry.",
              "हिसाब बदलने के लिए पेंसिल दबाएँ।",
            )}
          </p>
        </>
      )}
      {existing && (
        <Notice>
          {t("New balance for the selected date", "चुनी हुई तारीख की नई बचत")}{" "}
          <b>{money(sum(other).net + net)}</b>
        </Notice>
      )}
      <div className="actions">
        {!hide && (
          <Action icon={Volume2} tone="line" onClick={() => say(text)}>
            {t("Listen to entries", "हिसाब सुनें")}
          </Action>
        )}
        <Action icon={Check} disabled={busy || hide} onClick={save}>
          {busy
            ? l("saving")
            : existing
              ? t("Save changes", "बदलाव सेव करें")
              : lines.length > 1
                ? t(
                    "Save all " + lines.length + " entries",
                    "सभी " + lines.length + " हिसाब सेव करें",
                  )
                : t("Save entry", "सेव करें")}
        </Action>
        <Action tone="bare" disabled={busy} onClick={discard}>
          {t("Discard", "रद्द करें")}
        </Action>
      </div>
      {remove !== null && (
        <Sheet
          title={t("Remove from this draft?", "इस सूची से हटाएँ?")}
          close={() => setRemove(null)}
        >
          <Row
            line={lines[remove]}
            title={names?.[remove] ? l(names[remove]) : undefined}
          />
          <Action
            tone="red"
            onClick={() => {
              change({
                ...draft,
                lines: lines.filter((_, idx) => idx !== remove),
                names: names?.filter((_, idx) => idx !== remove),
              });
              setRemove(null);
            }}
          >
            {l("remove")}
          </Action>
        </Sheet>
      )}
    </main>
  );
}
export function Details({
  row,
  edit,
  remove,
}: {
  row: Entry;
  edit: () => void;
  remove: () => void;
}) {
  const { l, t, locale, rows, profile, money, busy, update } = useUI();
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (profile.hidden) setConfirm(false);
  }, [profile.hidden]);
  const net = sum(rows.filter((r) => r.day === row.day && r.id !== row.id)).net;
  return (
    <main className="page detail-page" aria-busy={busy}>
      <Head
        title={t("Entry details", "हिसाब का ब्योरा")}
        right={
          profile.hidden ? (
            <Round
              icon={EyeOff}
              name={l("show")}
              onClick={() => update({ hidden: false })}
            />
          ) : (
            <Read
              text={
                l(row.category) +
                ". " +
                l(row.kind) +
                ". " +
                spokenMoney(locale, row.amountPaise)
              }
            />
          )
        }
      />
      <div className="single">
        <Badge category={row.category} />
        <h2>{l(row.category)}</h2>
        <strong className={row.kind}>
          {row.kind === "income" ? "+" : "−"}
          {money(row.amountPaise)}
        </strong>
      </div>
      <dl className="pairs">
        <div>
          <dt>{t("Type", "प्रकार")}</dt>
          <dd>{l(row.kind)}</dd>
        </div>
        <div>
          <dt>{l("date")}</dt>
          <dd>{displayDay(locale, row.day)}</dd>
        </div>
        <div>
          <dt>{t("Time", "समय")}</dt>
          <dd>{timeLabel(row.createdAt, locale)}</dd>
        </div>
        <div>
          <dt>{t("Entered by", "कैसे जोड़ा")}</dt>
          <dd>
            {row.source === "voice"
              ? t("Voice", "बोलकर")
              : t("Keypad", "खुद भरा")}
          </dd>
        </div>
      </dl>
      <div className="actions">
        {profile.hidden ? (
          <Action icon={Eye} onClick={() => update({ hidden: false })}>
            {l("show")}
          </Action>
        ) : (
          <>
            <Action icon={Pencil} onClick={edit}>
              {t("Edit entry", "हिसाब बदलें")}
            </Action>
            <Action tone="red" icon={Trash2} onClick={() => setConfirm(true)}>
              {t("Delete entry", "हिसाब मिटाएँ")}
            </Action>
          </>
        )}
      </div>
      {confirm && !profile.hidden && (
        <Sheet title={l("removeConfirm")} close={() => setConfirm(false)}>
          <Row line={row} />
          <p>
            {t("Balance after deletion", "मिटाने के बाद बचत")} <b>{money(net)}</b>
          </p>
          <p className="text-loss font-semibold my-6">
            {t("You can’t undo this.", "इसे वापस नहीं ला पाएँगे।")}
          </p>
          <Action disabled={busy} tone="danger" icon={Trash2} onClick={remove}>
            {t("Delete entry", "हिसाब मिटाएँ")}
          </Action>
          <Action tone="bare" onClick={() => setConfirm(false)}>
            {t("Keep entry", "हिसाब रहने दें")}
          </Action>
        </Sheet>
      )}
    </main>
  );
}
