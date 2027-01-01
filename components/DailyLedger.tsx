"use client";
import { useEffect, useState, useRef } from "react";
import {
  ChartNoAxesColumn,
  History as Clock,
  House,
  Settings as Gear,
  Volume2,
  Check,
  ShieldCheck,
} from "lucide-react";
import {
  initialize,
  readLedger,
  commit,
  preferences,
  type State,
  type Preferences,
} from "@/lib/db";
import {
  indiaDay,
  parseFinal,
  type Entry,
  type Line,
  type Command,
  type Source,
} from "@/lib/ledger";
import {
  dailyReply,
  label,
  displayMoney,
  type MessageKey,
  type Locale,
} from "@/lib/languages";
import { sum } from "@/lib/dates";
import { recognize, silence, speak } from "@/lib/speech";
import {
  useUI,
  Context,
  Action,
  Sheet,
  Mark,
  Switcher,
  LanguageList,
  type Screen,
  type Panel,
  type LedgerUI,
} from "./ui";
import { Home, History, Reports, Saved, type BookFilter } from "./Overview";
import { Editor, Review, Details, type Draft, type FormState } from "./Entries";
import {
  VoiceError,
  ChooseAmount,
  ChooseKind,
  Consent,
  Listening,
  Answer,
} from "./Voice";
import { Settings, Privacy, Backup, Help } from "./Preferences";
import { InstallWelcome } from "./Install";
import { useInstallation } from "./useInstallation";

function Choose() {
  const { update, busy, say } = useUI();
  return (
    <main className="welcome">
      <div className="cover">
        <div className="cover-content">
          <h1>
            <Mark light size={144} alt="JebBoli · जेब बोली" />
          </h1>
        </div>
      </div>
      <section className="language-choice">
        <div className="choice-inner">
          <h2>Choose your language</h2>
          <h2 lang="hi-IN">अपनी भाषा चुनें</h2>
          <LanguageList
            onSpeak={(lang) => say(label(lang, "sampleText"), lang)}
            busy={busy}
            onChoose={(locale) => update({ locale })}
          />
          <div className="language-note">
            <Volume2 size={24} />
            <div>
              Tap the speaker to hear an example.
              <div lang="hi-IN">उदाहरण सुनने के लिए स्पीकर दबाएँ।</div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
function Navigation({ active }: { active: Screen }) {
  const { l, go } = useUI();
  const tabs = [
    ["home", House],
    ["history", Clock],
    ["reports", ChartNoAxesColumn],
    ["settings", Gear],
  ] as const;
  return (
    <nav className="main-nav">
      {tabs.map(([name, Icon]) => (
        <button
          key={name}
          aria-current={active === name ? "page" : undefined}
          onClick={() => go(name)}
        >
          <Icon
            aria-hidden
            size={22}
            strokeWidth={name === active ? 2.4 : 1.9}
          />
          {l(name)}
        </button>
      ))}
    </nav>
  );
}
// The installed PWA already has a system splash. Don't replay the logo
// while checking the display mode or opening the local database.
function Opening({ locale }: { locale: Locale }) {
  return (
    <main className="opening" aria-busy="true" lang={locale}>
      <span role="status">{label(locale, "loading")}</span>
    </main>
  );
}

export default function DailyLedger() {
  const installation = useInstallation();
  if (installation.view === "checking")
    return <Opening locale={installation.welcomeLocale} />;
  if (installation.view !== "standalone")
    return (
      <InstallWelcome installation={installation} target={installation.view} />
    );
  return (
    <Ledger
      offlineReady={installation.offlineReady}
      defaultLocale={installation.welcomeLocale}
    />
  );
}

function Ledger({
  offlineReady,
  defaultLocale,
}: {
  offlineReady: boolean;
  defaultLocale: Locale;
}) {
  const [data, setData] = useState<State | null>(null),
    [failure, setFailure] = useState("");
  const [screen, setScreen] = useState<Screen>("home"),
    [panel, setPanel] = useState<Panel>(null);
  const [today, setToday] = useState(""),
    [online, setOnline] = useState(true),
    [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null),
    [form, setForm] = useState<FormState>({ kind: "expense", index: 0 });
  const [sourceScreen, setSource] = useState<Screen>("history"),
    [entry, setEntry] = useState<Entry | null>(null);
  const [filter, setFilter] = useState<BookFilter | null>(null),
    [success, setSuccess] = useState({ count: 0, day: "" });
  const [transcript, setTranscript] = useState(""),
    [query, setQuery] = useState<"net" | "expense">("expense");
  const [note, setNote] = useState(""),
    [speaking, setSpeaking] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null),
    noteTimer = useRef<number>(0),
    listener = useRef<ReturnType<typeof recognize> | null>(null);
  const submission = useRef(false),
    last = useRef<Command | null>(null),
    readId = useRef(0),
    voiceGeneration = useRef(0);
  const stateRef = useRef<State | null>(null),
    viewRef = useRef(screen),
    backFn = useRef(() => {}),
    audioId = useRef(0);
  const reviewDay = useRef("");
  const refreshQueued = useRef(false);
  const locale = data?.profile.locale ?? defaultLocale,
    hi = locale === "hi-IN";
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const l = (key: MessageKey) => label(locale, key);
  const money = (n: number) =>
    data?.profile.hidden ? "••••" : displayMoney(locale, n);
  function notify(text: string) {
    window.clearTimeout(noteTimer.current);
    setNote(text);
    noteTimer.current = window.setTimeout(() => setNote(""), 4400);
  }
  function stopAudio() {
    ++audioId.current;
    silence();
    setSpeaking(false);
  }
  function say(text: string, lang = locale) {
    const wasSpeaking = speaking;
    stopAudio();
    if (wasSpeaking) return;
    const id = audioId.current;
    setSpeaking(true);
    speak(
      text,
      lang,
      () => {
        if (audioId.current === id) {
          setSpeaking(false);
          notify(
            label(lang, "noVoice") +
              " " +
              (data?.profile.locale ? "" : label(lang, "sampleText")),
          );
        }
      },
      () => {
        if (audioId.current === id) setSpeaking(false);
      },
    );
  }
  function halt() {
    voiceGeneration.current++;
    listener.current?.cancel();
    listener.current = null;
    setTranscript("");
    // Drop any unsaved voice response on privacy changes and backgrounding.
    setPanel((current) => (typeof current === "object" ? null : current));
    stopAudio();
  }
  function go(s: Screen) {
    halt();
    setPanel(null);
    setScreen(s);
    viewRef.current = s;
    if (s === "home") {
      setEntry(null);
      setDraft(null);
      setForm({ kind: "expense", index: 0 });
      setFilter(null);
      last.current = null;
    }
    if (s === "history" && screen !== "detail") setFilter(null);
    if (s !== "home" && window.history.state?.ledgerPanel !== true)
      window.history.pushState({ ledgerPanel: true }, "", "");
  }
  function openPanel(p: Panel) {
    if (p === "language" && screen === "voice") go("home");
    if (!p && panel === "consent") voiceGeneration.current++;
    if (p || (panel && typeof panel === "object")) stopAudio();
    setPanel(p);
  }
  function back() {
    if (submission.current) return;
    if (panel) {
      setPanel(null);
      return;
    }
    switch (screen) {
      case "detail":
        go(sourceScreen);
        break;
      case "edit":
        go(
          form.initial && draft && draft.lines.length > 1
            ? "review"
            : form.initial?.existing
              ? "detail"
              : "home",
        );
        break;
      case "review":
        if (draft && draft.lines.length === 1 && !data?.profile.hidden)
          editDraft(0);
        else go(draft?.existing ? "detail" : "home");
        break;
      case "privacy":
      case "help":
      case "backup":
        go("settings");
        break;
      default:
        go("home");
    }
  }
  backFn.current = back;
  async function load(first = false, ownChange = false, force = false) {
    const id = ++readId.current;
    try {
      const state = await (first
        ? initialize()
        : readLedger(force ? undefined : (stateRef.current ?? undefined)));
      if (readId.current !== id) return false;
      const old = stateRef.current;
      if (old?.profile.epoch && old.profile.epoch !== state.profile.epoch) {
        if (!ownChange || !state.profile.locale) {
          go("home");
          if (!ownChange)
            notify(label(state.profile.locale ?? "en-IN", "stale"));
        }
        setEntry(null);
        setDraft(null);
        last.current = null;
      }
      if (
        old?.profile.locale !== state.profile.locale ||
        (state.profile.hidden && !old?.profile.hidden) ||
        (old?.profile.consent && !state.profile.consent) ||
        (old?.profile.readAloud && !state.profile.readAloud)
      ) {
        if (
          viewRef.current === "voice" ||
          (state.profile.hidden && viewRef.current === "edit")
        )
          go("home");
        halt();
      }
      stateRef.current = state;
      // A new snapshot and the success screen must show the same balance.
      if (
        !old ||
        old.rows !== state.rows ||
        Object.keys(state.profile).some(
          (key) =>
            old.profile[key as keyof State["profile"]] !==
            state.profile[key as keyof State["profile"]],
        )
      )
        setData(state);
      setFailure("");
      setToday(indiaDay(new Date()));
      document.documentElement.lang = state.profile.locale ?? "en-IN";
      document.title =
        state.profile.locale === "hi-IN"
          ? "जेब बोली"
          : state.profile.locale
            ? "JebBoli"
            : "JebBoli · जेब बोली";
      document.body.classList.toggle("auto-hide", state.profile.background);
      return true;
    } catch (e) {
      if (id === readId.current)
        setFailure(
          e instanceof Error && e.message === "BLOCKED"
            ? "blocked"
            : "noStorage",
        );
      return false;
    }
  }
  async function reload() {
    // The database commit has already succeeded. A closed tab channel cannot undo it.
    try {
      channel.current?.postMessage("changed");
    } catch {}
    return load(false, true);
  }
  function endSubmission() {
    submission.current = false;
    setBusy(false);
    if (refreshQueued.current) {
      refreshQueued.current = false;
      void load(false, false, true);
    }
  }
  useEffect(() => {
    setOnline(navigator.onLine);
    void load(true);
    const refresh = (event?: Event) => {
      if (submission.current) {
        refreshQueued.current = true;
        return;
      }
      // Old installed versions only send "reload", without an incremental marker.
      if (stateRef.current)
        void load(
          false,
          false,
          event instanceof MessageEvent && event.data === "reload",
        );
    };
    try {
      channel.current = new BroadcastChannel("daily-ledger-updates");
      channel.current.onmessage = refresh;
    } catch {}
    const visible = () => {
      if (document.hidden) {
        halt();
        if (viewRef.current === "voice") go("home");
        document.body.classList.add("away");
      } else {
        document.body.classList.remove("away");
        refresh();
      }
    };
    const network = () => {
      setOnline(navigator.onLine);
      if (!navigator.onLine && viewRef.current === "voice")
        voiceFailure("offline");
    };
    const pop = () => {
      if (
        viewRef.current !== "home" ||
        document.querySelector("dialog[open]")
      ) {
        const dialog = document.querySelector("dialog[open]");
        if (dialog) {
          dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
          if (viewRef.current !== "home")
            history.pushState({ ledgerPanel: true }, "", "");
        } else backFn.current();
      }
    };
    const midnight = window.setInterval(() => {
      const now = indiaDay(new Date());
      setToday(now);
    }, 30000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    window.addEventListener("popstate", pop);
    try {
      window.speechSynthesis?.getVoices();
    } catch {}
    return () => {
      ++readId.current;
      channel.current?.close();
      channel.current = null;
      halt();
      window.clearInterval(midnight);
      window.clearTimeout(noteTimer.current);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      window.removeEventListener("popstate", pop);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    const heading = document.querySelector<HTMLElement>("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [screen, !!data?.profile.locale]);
  async function update(changes: Partial<Preferences>) {
    if (!data || submission.current) return false;
    if (changes.locale || changes.hidden || changes.consent === false) halt();
    submission.current = true;
    setBusy(true);
    try {
      await preferences(data.profile.epoch, changes);
      if (!(await reload())) return false;
      if (changes.locale) {
        setPanel(null);
        setNote("");
      }
      return true;
    } catch {
      notify(l("failed"));
      return false;
    } finally {
      endSubmission();
    }
  }
  function detail(row: Entry) {
    last.current = null;
    setDraft(null);
    setEntry(row);
    setSource(screen);
    go("detail");
  }
  function manual(kind: Line["kind"]) {
    last.current = null;
    setForm({ kind, index: 0 });
    setDraft(null);
    go("edit");
  }
  function review(d: Draft, startedOn = indiaDay(new Date())) {
    last.current = null;
    reviewDay.current = startedOn;
    setDraft(d);
    go("review");
  }
  function editDraft(index: number) {
    if (!draft || data?.profile.hidden) return;
    setForm({ kind: draft.lines[index].kind, index, initial: draft });
    go("edit");
  }
  function editSaved() {
    if (!entry || data?.profile.hidden || submission.current) return;
    const { kind, category, amountPaise, day } = entry;
    setDraft(null);
    last.current = null;
    setForm({
      kind,
      index: 0,
      initial: {
        day,
        source: "tap",
        lines: [{ kind, category, amountPaise }],
        existing: entry,
      },
    });
    go("edit");
  }
  async function write(remove = false) {
    if (
      !data ||
      submission.current ||
      data.profile.hidden ||
      (!remove && !draft) ||
      (remove && !entry)
    )
      return;
    if (
      !remove &&
      !last.current &&
      reviewDay.current !== indiaDay(new Date())
    ) {
      reviewDay.current = indiaDay(new Date());
      notify(l("dayChanged"));
      return;
    }
    submission.current = true;
    setBusy(true);
    try {
      const base = {
        epoch: data.profile.epoch,
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
      };
      const old = draft?.existing;
      const cmd: Command =
        last.current ??
        (remove
          ? {
              ...base,
              type: "remove",
              target: entry!.id,
              expectedRevision: entry!.revision,
            }
          : old
            ? {
                ...base,
                type: "edit",
                target: old.id,
                expectedRevision: old.revision,
                day: draft!.day,
                source: "tap",
                line: draft!.lines[0],
              }
            : {
                ...base,
                type: "add",
                source: draft!.source,
                day: draft!.day,
                lines: draft!.lines,
              });
      last.current = cmd;
      const status = await commit(cmd);
      // If the write succeeds but storage becomes unreadable, retry only the read.
      // Never leave a committed draft on screen with a fresh command ID.
      if (!(await reload()) || stateRef.current?.profile.epoch !== cmd.epoch) {
        go("home");
        return;
      }
      last.current = null;
      setDraft(null);
      setEntry(null);
      setForm({ kind: "expense", index: 0 });
      if (status === "replayed" || cmd.type === "remove") {
        go("history");
        notify(l(status === "replayed" ? "replayed" : "removed"));
      } else {
        setSuccess({
          day: cmd.day,
          count: cmd.type === "edit" ? 0 : cmd.lines.length,
        });
        go("saved");
      }
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      if (["CONFLICT", "MISSING", "STALE_PROFILE"].includes(code)) {
        last.current = null;
        go("history");
        notify(
          l(
            code === "MISSING"
              ? "missing"
              : code === "CONFLICT"
                ? "conflict"
                : "stale",
          ),
        );
        await load();
      } else
        notify(
          l(
            e instanceof DOMException && e.name === "QuotaExceededError"
              ? "full"
              : code === "BACKUP_LIMIT"
                ? "backupLimit"
                : "failed",
          ),
        );
    } finally {
      endSubmission();
    }
  }
  function voiceFailure(reason: MessageKey, heard?: string) {
    if (viewRef.current === "voice") go("home");
    setPanel({
      type: "voiceError",
      reason,
      heard:
        heard && heard.length <= 300 && !stateRef.current?.profile.hidden
          ? heard.trim()
          : undefined,
    });
  }
  function acceptText(text: string, source: Source) {
    const actualDay = indiaDay(new Date());
    setToday(actualDay);
    const result = parseFinal(text, locale);
    if (result.type !== "clarify") setNote("");
    if (result.type === "draft") {
      setEntry(null);
      review({
        day: actualDay,
        source,
        lines: result.lines,
        names: result.names,
      });
    } else if (result.type === "chooseAmount") {
      go("home");
      setPanel({
        ...result,
        day: actualDay,
        source,
        heard: stateRef.current?.profile.hidden ? undefined : text.trim(),
      });
    } else if (result.type === "chooseKind") {
      go("home");
      setPanel({ ...result, day: actualDay, source });
    } else if (result.type === "query") {
      go("answer");
      setQuery(result.field);
      if (data?.profile.readAloud && !data.profile.hidden)
        say(
          dailyReply(
            locale,
            sum(data.rows.filter((r) => r.day === actualDay)),
            result.field,
          ),
        );
    } else {
      const reason =
        result.reason === "limit"
          ? "limit"
          : result.reason === "amount"
            ? "invalidAmount"
            : /[\d०-९][^\d०-९.,]+[\d०-९]/u.test(text)
              ? "checkItems"
              : "unclear";
      if (
        source === "tap" &&
        typeof panel === "object" &&
        panel?.type === "voiceError"
      ) {
        notify(l(reason));
      } else voiceFailure(reason, source === "voice" ? text : undefined);
    }
  }
  function startVoice(allowed = false) {
    if (!online) {
      voiceFailure("offline");
      return;
    }
    if (!allowed && !data?.profile.consent) {
      setPanel("consent");
      return;
    }
    go("voice");
    const token = voiceGeneration.current;
    try {
      listener.current = recognize(
        locale,
        (text) => {
          if (voiceGeneration.current === token) setTranscript(text);
        },
        (text) => {
          if (voiceGeneration.current === token) acceptText(text, "voice");
        },
        (code, heard) => {
          if (voiceGeneration.current === token) voiceFailure(code, heard);
        },
      );
    } catch {
      voiceFailure("noMic");
    }
  }
  if (failure) {
    const message = failure === "blocked" ? "blocked" : "noStorage";
    return (
      <main className="loading-page">
        <div role="alert" className="space-y-3">
          <h1>{label("en-IN", message)}</h1>
          <p lang="hi-IN">{label("hi-IN", message)}</p>
        </div>
        <Action onClick={() => load(true)}>Retry · फिर कोशिश करें</Action>
      </main>
    );
  }
  if (!data) return <Opening locale={defaultLocale} />;
  const ui: LedgerUI = {
    ...data,
    locale,
    hi,
    today,
    online,
    busy,
    speaking,
    t,
    l,
    money,
    go,
    back,
    note,
    notify,
    update,
    reload: async () => {
      await reload();
    },
    say,
    stopAudio,
    panel: openPanel,
    startVoice: () => startVoice(),
    manual,
    detail,
    acceptText,
  };
  const mainTabs = ["home", "history", "reports", "settings"].includes(screen);
  const activeTab = mainTabs
    ? screen
    : screen === "detail"
      ? sourceScreen
      : ["help", "privacy", "backup"].includes(screen)
        ? "settings"
        : "home";
  function render() {
    switch (screen) {
      case "history":
        return <History initial={filter} />;
      case "reports":
        return (
          <Reports
            open={(v) => {
              go("history");
              setFilter(v);
            }}
          />
        );
      case "settings":
        return <Settings offlineReady={offlineReady} />;
      case "help":
        return <Help />;
      case "privacy":
        return <Privacy />;
      case "backup":
        return <Backup />;
      case "edit":
        return <Editor form={form} review={review} />;
      case "review":
        return (
          draft && (
            <Review
              draft={draft}
              edit={editDraft}
              save={() => write()}
              discard={() => {
                last.current = null;
                go(draft.existing ? "detail" : "home");
              }}
              change={review}
            />
          )
        );
      case "detail":
        return (
          entry && (
            <Details row={entry} edit={editSaved} remove={() => write(true)} />
          )
        );
      case "saved":
        return (
          <Saved
            day={success.day}
            title={
              success.count === 0
                ? t("Changes saved", "बदलाव सेव हो गए")
                : success.count === 1
                  ? t("Entry saved", "हिसाब सेव हो गया")
                  : t(
                      success.count + " entries saved",
                      success.count + " हिसाब सेव हो गए",
                    )
            }
          />
        );
      case "voice":
        return (
          <Listening
            text={ui.profile.hidden && transcript ? "••••" : transcript}
            stop={() => listener.current?.stop()}
          />
        );
      case "answer":
        return <Answer field={query} />;
      default:
        return <Home />;
    }
  }
  return (
    <Context.Provider value={ui}>
      {!data.profile.locale ? (
        <Choose />
      ) : (
        <div className={"shell " + (mainTabs ? "has-tabs" : "")}>
          <header className="desktop-header" inert={busy}>
            <div>
              <button onClick={() => go("home")}>
                <Mark size={52} alt={l("app")} />
              </button>
              <Navigation active={activeTab} />
              <Switcher />
            </div>
          </header>
          {render()}
          {mainTabs && (
            <div className="mobile-nav" inert={busy}>
              <Navigation active={activeTab} />
            </div>
          )}
        </div>
      )}
      {panel === "language" && (
        <Sheet title={l("language")} close={() => openPanel(null)}>
          <p>
            {t(
              "Choose a language for the app, voice and reports.",
              "ऐप, आवाज़ और रिपोर्ट के लिए अपनी भाषा चुनें।",
            )}
          </p>
          <LanguageList
            selected={locale}
            busy={busy}
            onChoose={(locale) => update({ locale })}
            onSpeak={(lang) => say(label(lang, "sampleText"), lang)}
          />
          <p className="text-center mb-6">
            {t("Your entries will stay the same.", "आपका हिसाब नहीं बदलेगा।")}
          </p>
          <Action icon={Check} onClick={() => openPanel(null)}>
            {t("Done", "हो गया")}
          </Action>
        </Sheet>
      )}
      {panel === "consent" && (
        <Consent
          allow={() => {
            const currentScreen = viewRef.current;
            const generation = voiceGeneration.current;
            void update({ consent: true }).then((ok) => {
              if (
                !ok ||
                generation !== voiceGeneration.current ||
                currentScreen !== viewRef.current ||
                !stateRef.current?.profile.consent ||
                document.hidden
              )
                return;
              setPanel(null);
              if (currentScreen !== "privacy") startVoice(true);
            });
          }}
        />
      )}
      {typeof panel === "object" && panel?.type === "voiceError" && (
        <VoiceError reason={panel.reason} heard={panel.heard} />
      )}
      {typeof panel === "object" && panel?.type === "chooseAmount" && (
        <ChooseAmount
          choice={panel}
          edit={
            panel.heard ? () => voiceFailure("unclear", panel.heard) : undefined
          }
          choose={(amountPaise) => {
            review(
              {
                day: panel.day,
                source: panel.source,
                lines: [
                  { kind: "expense", category: panel.category, amountPaise },
                ],
              },
              panel.day,
            );
          }}
        />
      )}
      {typeof panel === "object" && panel?.type === "chooseKind" && (
        <ChooseKind
          amountPaise={panel.amountPaise}
          choose={(kind) => {
            review(
              {
                day: panel.day,
                source: panel.source,
                lines: [
                  { kind, category: "other", amountPaise: panel.amountPaise },
                ],
              },
              panel.day,
            );
          }}
        />
      )}
      <div className="toast-layer" aria-live="polite">
        {note && (
          <button className="toast" onClick={() => setNote("")}>
            {note}
          </button>
        )}
      </div>
    </Context.Provider>
  );
}
