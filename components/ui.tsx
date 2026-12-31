import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Volume2,
  VolumeX,
  ChevronRight,
  X,
  Check,
  BriefcaseBusiness,
  Fuel,
  Utensils,
  BusFront,
  Ellipsis,
  type LucideIcon,
  Globe2,
} from "lucide-react";
import type { MessageKey, Locale } from "@/lib/languages";
import { languageNames, label, locales } from "@/lib/languages";
import type { Category, Entry, Line } from "@/lib/ledger";
import type { State, Preferences } from "@/lib/db";
export type Screen =
  | "home"
  | "history"
  | "reports"
  | "settings"
  | "edit"
  | "review"
  | "detail"
  | "saved"
  | "voice"
  | "answer"
  | "help"
  | "privacy"
  | "backup"
  | "install";
export type Panel =
  "installHelp" | "language" | "consent" | "voiceError" | null;
export type LedgerUI = State & {
  locale: Locale;
  hi: boolean;
  today: string;
  online: boolean;
  busy: boolean;
  speaking: boolean;
  t: (en: string, hi: string) => string;
  l: (key: MessageKey) => string;
  money: (value: number) => string;
  go: (s: Screen) => void;
  back: () => void;
  note: string;
  notify: (s: string) => void;
  update: (changes: Partial<Preferences>) => Promise<boolean>;
  reload: () => Promise<void>;
  say: (text: string, locale?: Locale) => void;
  stopAudio: () => void;
  panel: (p: Panel) => void;
  startVoice: () => void;
  manual: (kind: Line["kind"]) => void;
  detail: (row: Entry) => void;
  acceptText: (text: string, source: "tap" | "voice") => void;
};
export const Context = createContext<LedgerUI | null>(null);
export function useUI() {
  const c = useContext(Context);
  if (!c) throw Error("missing context");
  return c;
}
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <img
      src="/icons/ledger.svg"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
    />
  );
}
export function Brand() {
  const { hi, l } = useUI();
  const name = hi ? "hi" : "en";
  return (
    <span className="wordmark">
      <picture>
        <source media="(min-width: 820px)" srcSet={"/icons/" + name + ".svg"} />
        <img
          src={"/icons/" + name + "-light.svg"}
          alt={l("app")}
          width={152}
          height={39}
        />
      </picture>
    </span>
  );
}
export function Action({
  icon: Icon,
  tone = "primary",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon;
  tone?: "primary" | "quiet" | "line" | "danger" | "red" | "voice" | "bare";
}) {
  return (
    <button
      type="button"
      {...rest}
      className={["action", tone, className].join(" ")}
    >
      {Icon && <Icon size={tone === "voice" ? 24 : 21} aria-hidden />}
      {children}
    </button>
  );
}
export function Round({
  icon: Icon,
  name,
  className = "",
  size = 23,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  name: string;
  size?: number;
}) {
  return (
    <button
      type="button"
      className={"round " + className}
      aria-label={name}
      title={name}
      {...props}
    >
      <Icon size={size} aria-hidden />
    </button>
  );
}
export function Read({ text, name }: { text: string; name?: string }) {
  const { speaking, say, l } = useUI();
  return (
    <Round
      name={speaking ? l("quiet") : (name ?? l("listen"))}
      icon={speaking ? VolumeX : Volume2}
      onClick={() => say(text)}
      className="text-brand"
    />
  );
}
export function Head({
  title,
  right,
  main = false,
  back,
}: {
  title: string;
  right?: ReactNode;
  main?: boolean;
  back?: () => void;
}) {
  const ui = useUI();
  return (
    <header className={"page-title " + (main ? "main-title" : "")}>
      {!main && (
        <Round name={ui.l("back")} icon={ArrowLeft} onClick={back ?? ui.back} />
      )}
      <h1>{title}</h1>
      {right}
    </header>
  );
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const { l, note } = useUI(),
    dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => {
      d.close();
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section className="sheet">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2>{title}</h2>
          <Round icon={X} name={l("cancel")} onClick={close} />
        </div>
        {note && (
          <p className="problem mb-3" role="alert">
            {note}
          </p>
        )}
        {children}
      </section>
    </dialog>
  );
}
export function Switcher() {
  const { hi, panel, l } = useUI();
  return (
    <button
      className="flex gap-2 items-center font-semibold min-h-11"
      aria-label={l("changeLanguage")}
      onClick={() => panel("language")}
    >
      <Globe2 size={19} />
      <span lang={hi ? "en-IN" : "hi-IN"}>{hi ? "English" : "हिंदी"}</span>
    </button>
  );
}
export function LanguageList({
  selected,
  onChoose,
  busy,
  onSpeak,
}: {
  selected?: Locale;
  onChoose: (lang: Locale) => void;
  busy: boolean;
  onSpeak: (locale: Locale) => void;
}) {
  return (
    <div className="language-list">
      {locales.map((lang) => (
        <div
          lang={lang}
          key={lang}
          className={"language-item " + (lang === selected ? "chosen" : "")}
        >
          <button
            className="play-language"
            aria-label={label(lang, "sample") + " · " + languageNames[lang]}
            onClick={() => onSpeak(lang)}
          >
            <Volume2 size={25} />
          </button>
          <button
            disabled={busy}
            className="language-pick"
            onClick={() => onChoose(lang)}
          >
            {languageNames[lang]}
            {lang === selected ? (
              <Check size={22} />
            ) : (
              <ChevronRight size={24} />
            )}
          </button>
        </div>
      ))}
    </div>
  );
}
export function Badge({ category }: { category: Category }) {
  const Icon = {
    work: BriefcaseBusiness,
    food: Utensils,
    fuel: Fuel,
    travel: BusFront,
    other: Ellipsis,
  }[category];
  return (
    <span className={"badge " + category}>
      <Icon size={22} aria-hidden />
    </span>
  );
}
export function Row({
  line,
  onClick,
  subtitle,
  extra,
}: {
  line: Line;
  onClick?: () => void;
  subtitle?: string;
  extra?: ReactNode;
}) {
  const { money, l } = useUI();
  const content = (
    <>
      <Badge category={line.category} />
      <span className="row-copy">
        <b>{l(line.category)}</b>
        {subtitle && <small>{subtitle}</small>}
      </span>
      <strong className={"cash " + line.kind}>
        {subtitle !== l(line.kind) && (
          <span className="sr-only">{l(line.kind)} </span>
        )}
        {line.kind === "income" ? "+" : "−"}
        {money(line.amountPaise)}
      </strong>
      {extra}
    </>
  );
  return onClick ? (
    <button className="ledger-row" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="ledger-row">{content}</div>
  );
}
export function Breakdown({
  data,
}: {
  data: { income: number; expense: number };
}) {
  const { money, l, t } = useUI();
  return (
    <div className="breakdown">
      <div>
        <span>
          <ArrowDownLeft size={19} strokeWidth={2.5} className="income" />
          {l("income")}
        </span>
        <b className="income">{money(data.income)}</b>
      </div>
      <div>
        <span>
          <ArrowUpRight size={19} strokeWidth={2.5} className="expense" />
          {t("Expenses", "खर्च")}
        </span>
        <b className="expense">{money(data.expense)}</b>
      </div>
    </div>
  );
}
export function Tabs({
  items,
  index,
  change,
}: {
  items: string[];
  index: number;
  change: (index: number) => void;
}) {
  return (
    <div className="tabs">
      {items.map((s, i) => (
        <button key={s} aria-pressed={index === i} onClick={() => change(i)}>
          {s}
        </button>
      ))}
    </div>
  );
}
export function SelectRow({
  icon: Icon,
  label: content,
  action,
  value,
  danger = false,
  checked,
}: {
  icon: LucideIcon;
  label: string;
  action: () => void;
  value?: string;
  danger?: boolean;
  checked?: boolean;
}) {
  return (
    <button
      className={"choice " + (danger ? "text-loss" : "")}
      onClick={action}
      role={checked !== undefined ? "switch" : undefined}
      aria-checked={checked}
    >
      <Icon size={22} />
      <span className="mr-auto text-left">{content}</span>
      {value && <span className="text-secondary font-normal">{value}</span>}
      {checked === undefined ? (
        <ChevronRight size={20} className="text-secondary" />
      ) : (
        <span className="toggle" />
      )}
    </button>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  return <div className="notice">{children}</div>;
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
