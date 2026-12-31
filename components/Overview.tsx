import { useEffect, useMemo, useState } from "react";
import {
  Eye,
  EyeOff,
  Minus,
  Plus,
  Mic,
  Volume2,
  VolumeX,
  NotebookPen,
  WifiOff,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Check,
  ChevronDown,
  CalendarDays,
} from "lucide-react";
import { dailyReply, displayDay } from "@/lib/languages";
import {
  categories,
  displayDate,
  groupDays,
  shift,
  spending,
  sum,
  timeLabel,
} from "@/lib/dates";
import { validLedgerDay, type Category, type Entry } from "@/lib/ledger";
import {
  Mark,
  Switcher,
  Round,
  Action,
  Head,
  Sheet,
  Row,
  Read,
  Empty,
  Badge,
  Breakdown,
  Tabs,
  useUI,
} from "./ui";

function dayLabel(
  day: string,
  locale: ReturnType<typeof useUI>["locale"],
  today: string,
) {
  const sameYear = today.slice(0, 4) === day.slice(0, 4);
  return (
    (day === today
      ? locale === "hi-IN"
        ? "आज, "
        : "Today, "
      : day === shift(today, -1)
        ? locale === "hi-IN"
          ? "कल, "
          : "Yesterday, "
        : "") +
    displayDate(day, locale, {
      month: locale === "hi-IN" ? "long" : "short",
      day: "numeric",
      ...(!sameYear ? { year: "numeric" } : {}),
    })
  );
}
export function Home({ installButton }: { installButton: React.ReactNode }) {
  const {
    t,
    l,
    rows,
    profile,
    today,
    locale,
    money,
    update,
    say,
    speaking,
    manual,
    go,
    detail,
    online,
    startVoice,
  } = useUI();
  const entries = useMemo(
      () => rows.filter((r) => r.day === today),
      [rows, today],
    ),
    numbers = useMemo(() => sum(entries), [entries]);
  const net = money(numbers.net);
  const { hidden } = profile;
  return (
    <div className="dashboard" role="main">
      <div className="balance">
        <div className="mobile-brand">
          <Mark light size={44} alt={l("app")} />
          {installButton}
          <Switcher />
        </div>
        <div className="balance-body">
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <h1>{t("Today’s balance", "आज की बचत")}</h1>
              <Round
                size={19}
                icon={hidden ? EyeOff : Eye}
                name={l(hidden ? "show" : "hide")}
                onClick={() => update({ hidden: !hidden })}
              />
            </div>
            <div
              className={
                "balance-amount " +
                (net.length > 10 ? "long" : net.length > 7 ? "medium" : "")
              }
            >
              {net}
            </div>
          </div>
          {!hidden && (
            <button
              className="listen"
              onClick={() => say(dailyReply(locale, numbers))}
            >
              {speaking ? <VolumeX size={26} /> : <Volume2 size={26} />}
              {l(speaking ? "quiet" : "listen")}
            </button>
          )}
        </div>
        <Breakdown data={numbers} />
      </div>
      <section
        className={"recent " + (!entries.length ? "centered" : "")}
        aria-label={l("today")}
      >
        {entries.length ? (
          <>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2>{dayLabel(today, locale, today)}</h2>
              <button className="link" onClick={() => go("history")}>
                {t("View all", "सभी देखें")}
              </button>
            </div>
            {entries.slice(0, 3).map((row) => (
              <Row
                key={row.id}
                line={row}
                subtitle={timeLabel(row.createdAt, locale)}
                onClick={() => detail(row)}
              />
            ))}
          </>
        ) : (
          <div className="starter">
            <span className="book-badge">
              <NotebookPen size={33} />
            </span>
            <h2>
              {rows.length
                ? l("emptyToday")
                : t("Start your first entry", "पहला हिसाब जोड़ें")}
            </h2>
            <p>
              {t(
                "Try “I spent 50 rupees on tea.”",
                "बोलकर देखें “आज 50 रुपये चाय में खर्च किए।”",
              )}
            </p>
            <button className="link gap-2" onClick={() => say(l("sampleText"))}>
              <Volume2 size={20} />
              {t("Play example", "उदाहरण सुनें")}
            </button>
          </div>
        )}
      </section>
      <div className="dock">
        <div className="grid grid-cols-2 gap-3">
          <Action tone="quiet" onClick={() => manual("income")}>
            <Plus size={22} strokeWidth={2.7} className="income" />
            {l("income")}
          </Action>
          <Action tone="quiet" onClick={() => manual("expense")}>
            <Minus size={22} strokeWidth={2.7} className="expense" />
            {l("expense")}
          </Action>
        </div>
        {online ? (
          <Action icon={Mic} tone="voice" onClick={startVoice}>
            {l("mic")}
          </Action>
        ) : (
          <div className="offline">
            <WifiOff size={19} />
            {l("offline")}
          </div>
        )}
      </div>
    </div>
  );
}
type FilterPeriod = "all" | "today" | "week" | "month" | "date";
type Filter = { period: FilterPeriod; cats: Category[]; day: string };
const defaults: Filter = { period: "all", cats: [], day: "" };
export type BookFilter = { day: string; month: boolean; category?: Category };
export function History({ initial }: { initial: BookFilter | null }) {
  const { t, l, rows, today, locale, money, detail } = useUI();
  const [type, setType] = useState(initial?.category ? 2 : 0);
  const [limit, setLimit] = useState(25);
  const [filter, setFilter] = useState<Filter>(
    initial
      ? {
          period: initial.month ? "month" : "date",
          day: initial.day,
          cats: initial.category ? [initial.category] : [],
        }
      : defaults,
  );
  const [pending, setPending] = useState<Filter | null>(null);
  const choices: FilterPeriod[] = ["all", "today", "week", "month"];
  const titles = {
    all: t("All dates", "सभी तारीखें"),
    today: l("today"),
    week: t("Last 7 days", "पिछले 7 दिन"),
    month: l("month"),
    date: "",
  };
  const visible = useMemo(() => {
    const weekStart = shift(today, -6),
      month = (filter.day || today).slice(0, 7);
    return rows.filter((row: Entry) => {
      if (
        (type === 1 && row.kind !== "income") ||
        (type === 2 && row.kind !== "expense") ||
        (filter.cats.length && !filter.cats.includes(row.category))
      )
        return false;
      if (filter.period === "month") return row.day.startsWith(month);
      if (filter.period === "today") return row.day === today;
      if (filter.period === "week")
        return row.day >= weekStart && row.day <= today;
      if (filter.period === "date") return row.day === filter.day;
      return true;
    });
  }, [rows, filter, type, today]);
  const groups = useMemo(() => groupDays(visible, limit), [visible, limit]),
    filtered = filter.period !== "all" || filter.cats.length > 0;
  const reset = () => {
    setFilter(defaults);
    setType(0);
    setLimit(25);
    setPending(null);
  };
  let remaining = limit;
  return (
    <main className="page">
      <Head
        main
        title={l("history")}
        right={
          <Round
            icon={SlidersHorizontal}
            name={t("Filter entries", "हिसाब छाँटें")}
            className={filtered ? "text-brand" : ""}
            onClick={() => setPending(filter)}
          />
        }
      />
      <Tabs
        items={[t("All", "सभी"), l("income"), t("Expenses", "खर्च")]}
        index={type}
        change={(x) => {
          setType(x);
          setLimit(25);
        }}
      />
      {filtered && (
        <div className="flex gap-3 items-center justify-between mt-2">
          <div className="text-secondary text-sm">
            {[
              filter.day
                ? displayDate(
                    filter.day,
                    locale,
                    filter.period === "month"
                      ? { month: "long", year: "numeric" }
                      : undefined,
                  )
                : titles[filter.period],
              ...filter.cats.map((k) => l(k)),
            ].join(" · ")}
          </div>
          <button className="link" onClick={reset}>
            {t("Clear", "हटाएँ")}
          </button>
        </div>
      )}
      {!visible.length && <Empty>{l("empty")}</Empty>}
      {groups.map(([day, list]) => {
        if (remaining <= 0) return null;
        const show = list.slice(0, remaining),
          net = sum(list).net;
        remaining -= show.length;
        return (
          <section className="group" key={day}>
            <div className="date-bar">
              <h2>{dayLabel(day, locale, today)}</h2>
              <b className={net < 0 ? "expense" : "income"}>
                {net > 0 ? "+" : ""}
                {money(net)}
              </b>
            </div>
            {show.map((e) => (
              <Row
                key={e.id}
                line={e}
                onClick={() => detail(e)}
                subtitle={
                  timeLabel(e.createdAt, locale) +
                  " · " +
                  (e.source === "tap"
                    ? t("Keypad", "खुद भरा")
                    : t("Voice", "बोलकर"))
                }
              />
            ))}
          </section>
        );
      })}
      {visible.length > limit && (
        <Action
          tone="bare"
          icon={ChevronDown}
          onClick={() => setLimit(limit + 25)}
        >
          {l("more")}
        </Action>
      )}
      {pending && (
        <Sheet
          title={t("Filter entries", "हिसाब छाँटें")}
          close={() => setPending(null)}
        >
          <h3>{l("period")}</h3>
          <div className="filters">
            {choices.map((opt) => (
              <button
                key={opt}
                aria-pressed={pending.period === opt && !pending.day}
                onClick={() => setPending({ ...pending, period: opt, day: "" })}
              >
                {titles[opt]}
              </button>
            ))}
          </div>
          <label className="date-input">
            <CalendarDays size={19} />
            {l("date")}
            <input
              type="date"
              min="0001-01-01"
              max={today}
              value={pending.day}
              onChange={(e) =>
                (!e.target.value || validLedgerDay(e.target.value, today)) &&
                setPending({
                  ...pending,
                  period: e.target.value ? "date" : "all",
                  day: e.target.value,
                })
              }
            />
          </label>
          <h3 className="mt-6">{t("Categories", "श्रेणियाँ")}</h3>
          <div className="filters">
            {categories.map((k) => {
              let on = pending.cats.includes(k);
              return (
                <button
                  key={k}
                  aria-pressed={on}
                  onClick={() =>
                    setPending({
                      ...pending,
                      cats: on
                        ? pending.cats.filter((c) => c !== k)
                        : [...pending.cats, k],
                    })
                  }
                >
                  <Badge category={k} />
                  {l(k)}
                  {on && <Check size={16} />}
                </button>
              );
            })}
          </div>
          <div className="mt-7 flex gap-3">
            <Action className="flex-1" tone="line" onClick={reset}>
              {t("Clear", "हटाएँ")}
            </Action>
            <Action
              className="flex-[2]"
              onClick={() => {
                setFilter(pending);
                setPending(null);
                setLimit(25);
              }}
            >
              {t("Apply filters", "लागू करें")}
            </Action>
          </div>
        </Sheet>
      )}
    </main>
  );
}
export function Reports({ open }: { open: (f: BookFilter) => void }) {
  const { t, l, locale, rows, today, money, profile } = useUI();
  const [month, setMonth] = useState(false),
    [day, setDay] = useState(today);
  useEffect(() => {
    setDay(today);
  }, [today]);
  const { numbers, bars } = useMemo(() => {
    const prefix = month ? day.slice(0, 7) : day;
    const selected = rows.filter((r) => r.day.startsWith(prefix));
    return { numbers: sum(selected), bars: spending(selected) };
  }, [month, day, rows]);
  const title = month
    ? displayDate(day, locale, { month: "long", year: "numeric" })
    : dayLabel(day, locale, today);
  const query = () => open({ day, month });
  return (
    <main className="page">
      <Head
        main
        title={l("reports")}
        right={
          !profile.hidden && (
            <Read
              text={
                title +
                ". " +
                l("income") +
                " " +
                money(numbers.income) +
                ". " +
                l("expense") +
                " " +
                money(numbers.expense) +
                ". " +
                l("net") +
                " " +
                money(numbers.net)
              }
            />
          )
        }
      />
      <Tabs
        items={[t("Daily", "रोज़ का"), t("Monthly", "महीने का")]}
        index={Number(month)}
        change={(i) => {
          setMonth(i === 1);
          setDay(today);
        }}
      />
      <div className="period-nav">
        <Round
          name={t("Previous period", "पिछली अवधि")}
          icon={ChevronLeft}
          onClick={() => setDay(shift(day, -1, month))}
          disabled={month ? day.slice(0, 7) <= "0001-01" : day <= "0001-01-01"}
        />
        <label className="calendar-target">
          {title}
          <input
            aria-label={l("date")}
            type={month ? "month" : "date"}
            value={month ? day.slice(0, 7) : day}
            min={month ? "0001-01" : "0001-01-01"}
            max={month ? today.slice(0, 7) : today}
            onChange={(e) => {
              const v = e.target.value;
              const next = month ? v + "-01" : v;
              if (e.target.validity.valid && validLedgerDay(next, today))
                setDay(next);
            }}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker();
              } catch {}
            }}
          />
        </label>
        <Round
          name={t("Next period", "अगली अवधि")}
          icon={ChevronRight}
          onClick={() => setDay(shift(day, 1, month))}
          disabled={shift(day, 1, month) > today}
        />
      </div>
      <div className="report-net">
        <span>
          {month
            ? t("Monthly balance", "महीने की बचत")
            : day === today
              ? t("Today’s balance", "आज की बचत")
              : t("Daily balance", "दिन की बचत")}
        </span>
        <b>{money(numbers.net)}</b>
      </div>
      <Breakdown data={numbers} />
      <div className="section-line" />
      <h2>{t("Spending by category", "खर्च का ब्योरा")}</h2>
      <div className="mt-4">
        {!bars.length ? (
          <Empty>
            {numbers.count
              ? t("No expenses in this period.", "इस अवधि में कोई खर्च नहीं हुआ।")
              : l("empty")}
          </Empty>
        ) : (
          bars.map((b) => (
            <button
              className="bar-row"
              key={b.category}
              onClick={() => open({ day, month, category: b.category })}
            >
              <Badge category={b.category} />
              <span className="grow min-w-0">
                <span className="bar-label">
                  <b>{l(b.category)}</b>
                  <span>{!profile.hidden && b.percent + "%"}</span>
                  <strong>{money(b.amount)}</strong>
                </span>
                {!profile.hidden && (
                  <span className="bar-track">
                    <span style={{ width: b.share + "%" }} />
                  </span>
                )}
              </span>
            </button>
          ))
        )}
      </div>
      {numbers.count > 0 && (
        <Action className="mt-5" tone="bare" onClick={query}>
          {t("View entries", "हिसाब देखें")}
        </Action>
      )}
    </main>
  );
}
export function Saved({ day, title }: { day: string; title: string }) {
  const { l, t, locale, money, rows, today, go } = useUI();
  const data = sum(rows.filter((r) => r.day === day));
  return (
    <main className="page centered-page">
      <div className="success-icon">
        <Check size={52} />
      </div>
      <h1>{title}</h1>
      <p className="my-3">{displayDay(locale, day)}</p>
      <div className="w-full my-7">
        <div className="report-net">
          <span>
            {day === today
              ? t("Today’s balance", "आज की बचत")
              : t("Daily balance", "दिन की बचत")}
          </span>
          <b>{money(data.net)}</b>
        </div>
        <Breakdown data={data} />
      </div>
      <div className="actions">
        <Action tone="line" onClick={() => go("history")}>
          {t("View history", "पुराना हिसाब देखें")}
        </Action>
        <Action onClick={() => go("home")}>
          {t("Back to home", "होम पर जाएँ")}
        </Action>
      </div>
    </main>
  );
}
