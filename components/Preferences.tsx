import { useMemo, useRef, useState } from "react";
import {
  Languages,
  Volume2,
  Mic,
  ShieldCheck,
  CircleHelp,
  Trash2,
  Smartphone,
  EyeOff,
  HardDriveDownload,
  FolderOpen,
  FileDown,
  LockKeyhole,
  Check,
  Download,
  Pencil,
  ChartNoAxesColumn,
  RefreshCw,
} from "lucide-react";
import { languageNames, displayDay } from "@/lib/languages";
import {
  backup,
  previewRestore,
  emptyLedger,
  type Snapshot,
} from "@/lib/ledger";
import { readLedger, restore, reset } from "@/lib/db";
import { sum } from "@/lib/dates";
import {
  Action,
  Head,
  Sheet,
  Round,
  Notice,
  SelectRow,
  Breakdown,
  Read,
  useUI,
} from "./ui";
export interface InstallEvent extends Event {
  prompt: () => Promise<{ outcome: string }>;
}
export function Settings({
  install,
  offlineReady,
}: {
  install: InstallEvent | null;
  offlineReady: boolean;
}) {
  const {
    l,
    t,
    locale,
    panel,
    go,
    profile,
    busy,
    notify,
    reload,
    rows,
    version,
  } = useUI();
  const [erase, setErase] = useState<string | null>(null),
    [pending, setPending] = useState(false);
  async function confirm() {
    if (pending || !erase) return;
    setPending(true);
    try {
      await reset(profile.epoch, erase);
      await reload();
    } catch (e) {
      if (e instanceof Error && e.message === "CONFLICT") {
        setErase(null);
        notify(l("ledgerChanged"));
        await reload();
      } else notify(l("failed"));
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="page">
      <Head
        main
        title={l("settings")}
        right={
          <Round
            icon={CircleHelp}
            name={t("Help", "मदद")}
            onClick={() => go("help")}
          />
        }
      />
      <SelectRow
        icon={Languages}
        label={l("language")}
        value={languageNames[locale]}
        action={() => panel("language")}
      />
      <SelectRow
        icon={Volume2}
        label={t("Voice & privacy", "आवाज़ और गोपनीयता")}
        action={() => go("privacy")}
      />
      <SelectRow
        icon={HardDriveDownload}
        label={t("Backup & restore", "बैकअप और रीस्टोर")}
        action={() => go("backup")}
      />
      <h3 className="section-label">{t("More options", "अन्य विकल्प")}</h3>
      <SelectRow
        icon={Smartphone}
        label={l("install")}
        action={() => go("install")}
      />
      <SelectRow
        icon={CircleHelp}
        label={t("How to use", "कैसे इस्तेमाल करें")}
        action={() => go("help")}
      />
      <SelectRow
        icon={Trash2}
        label={l("reset")}
        danger
        action={() => setErase(version)}
      />
      <div className="mt-7">
        <Notice>
          <ShieldCheck />
          {l("local")}
        </Notice>
      </div>
      <p className="mt-6 text-sm text-center">
        {l("app")} · {l("version")} 1.1
        {offlineReady && <span className="block mt-1">{l("ready")}</span>}
      </p>
      {erase && (
        <Sheet title={l("reset") + "?"} close={() => setErase(null)}>
          <p>{l("resetWarning")}</p>
          <p className="my-6 text-loss font-bold">
            {t("This permanently deletes", "यहाँ से")} {rows.length}{" "}
            {t("entries on this device.", "हिसाब हमेशा के लिए मिट जाएँगे।")}
          </p>
          <div className="grid gap-3">
            <Action tone="line" icon={FileDown} onClick={() => go("backup")}>
              {t("Back up first", "पहले बैकअप लें")}
            </Action>
            <Action
              disabled={pending || busy}
              tone="danger"
              icon={Trash2}
              onClick={confirm}
            >
              {l("reset")}
            </Action>
            <Action tone="bare" onClick={() => setErase(null)}>
              {l("cancel")}
            </Action>
          </div>
        </Sheet>
      )}
    </main>
  );
}
export function Privacy() {
  const { t, l, panel, go, update, profile, locale, stopAudio } = useUI();
  return (
    <main className="page">
      <Head
        title={t("Voice & privacy", "आवाज़ और गोपनीयता")}
        right={
          <Round
            name={t("Help", "मदद")}
            icon={CircleHelp}
            onClick={() => go("help")}
          />
        }
      />
      <h3 className="section-label">{t("Voice", "आवाज़")}</h3>
      <SelectRow
        icon={Languages}
        label={l("language")}
        value={languageNames[locale]}
        action={() => panel("language")}
      />
      <SelectRow
        icon={Volume2}
        label={t("Read voice results aloud", "जवाब बोलकर सुनाएँ")}
        action={() => {
          stopAudio();
          void update({ readAloud: !profile.readAloud });
        }}
        checked={profile.readAloud}
      />
      <SelectRow
        icon={Mic}
        label={t("Voice input", "बोलकर हिसाब जोड़ें")}
        action={() => {
          if (profile.consent) void update({ consent: false });
          else panel("consent");
        }}
        checked={profile.consent}
      />
      <p className="mt-3 mb-4">
        {t(
          "The browser may send audio to its speech service. Turn voice input off to ask for permission again.",
          "ब्राउज़र आवाज़ को अपनी सेवा पर भेज सकता है। दोबारा अनुमति माँगने के लिए बोलकर हिसाब जोड़ना बंद करें।",
        )}
      </p>
      <Notice>
        {t(
          "Spoken totals use a voice installed on this device. Use this feature in private.",
          "हिसाब सुनाने के लिए फ़ोन में मौजूद आवाज़ का इस्तेमाल होता है। अकेले में ही सुनें।",
        )}
      </Notice>
      <h3 className="section-label">{t("Privacy", "गोपनीयता")}</h3>
      <SelectRow
        icon={EyeOff}
        label={l("hide")}
        checked={profile.hidden}
        action={() => {
          stopAudio();
          void update({ hidden: !profile.hidden });
        }}
      />
      <SelectRow
        icon={ShieldCheck}
        label={t("Hide in background", "ऐप बदलते ही छिपाएँ")}
        checked={profile.background}
        action={() => update({ background: !profile.background })}
      />
      <p className="mt-6">{l("shared")}</p>
    </main>
  );
}
export function Help() {
  const { l, t, say, acceptText, startVoice } = useUI();
  const samples = [
    l("sampleText"),
    t(
      "I earned 500, spent 100 on vegetables and 50 on petrol.",
      "आज 500 रुपये कमाए, 100 रुपये सब्ज़ी और 50 रुपये पेट्रोल में खर्च किए।",
    ),
    t("How much did I spend today?", "आज कितना खर्च हुआ?"),
    t("How much is left today?", "आज कितना बचा?"),
  ];
  return (
    <main className="page">
      <Head
        title={t("How to use", "कैसे इस्तेमाल करें")}
        right={<Read text={samples.join(" ")} />}
      />
      <div className="help-guide">
        <div>
          <Mic />
          <div>
            <h3>{l("add")}</h3>
            <p>
              {t(
                "Tap the mic on Home or choose Income or Expense to use the keypad.",
                "होम पर माइक दबाएँ। खुद भरने के लिए कमाई या खर्च चुनें।",
              )}
            </p>
          </div>
        </div>
        <div>
          <Pencil />
          <div>
            <h3>{l("review")}</h3>
            <p>
              {t(
                "Tap the pencil to correct an amount or category. Nothing is recorded until you tap Save.",
                "रकम या श्रेणी बदलने के लिए पेंसिल दबाएँ। सेव करने पर ही हिसाब जुड़ेगा।",
              )}
            </p>
          </div>
        </div>
        <div>
          <ChartNoAxesColumn />
          <div>
            <h3>{l("reports")}</h3>
            <p>
              {t(
                "Open a day or month. Your balance is income minus expenses for that period.",
                "दिन या महीना चुनें। उस अवधि की कमाई में से खर्च घटाकर बचत दिखाई जाती है।",
              )}
            </p>
          </div>
        </div>
      </div>
      <h2 className="mt-6">{t("Try a phrase", "बोलकर देखें")}</h2>
      <p className="mt-2">
        {t(
          "Tap an example to preview it. Voice input recognises a limited set of phrases.",
          "उदाहरण दबाकर देखें। माइक कुछ गिने-चुने वाक्य समझता है।",
        )}
      </p>
      <div className="my-5 grid gap-3">
        {samples.map((s) => (
          <div className="example" key={s}>
            <button
              className="grow text-left font-semibold"
              onClick={() => acceptText(s, "tap")}
            >
              “{s}”
            </button>
            <Round
              icon={Volume2}
              name={l("sample") + " " + s}
              onClick={() => say(s)}
            />
          </div>
        ))}
      </div>
      <Action icon={Mic} tone="voice" onClick={startVoice}>
        {t("Try speaking", "बोलकर देखें")}
      </Action>
    </main>
  );
}
export function Install({
  install,
  clear,
}: {
  install: InstallEvent | null;
  clear: () => void;
}) {
  const { l, t, go, notify } = useUI();
  const standalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone;
  const ios = /iP(ad|hone|od)/.test(navigator.userAgent);
  return (
    <main className="page centered-page">
      <Head title={l("install")} />
      <img
        className="mt-12 mb-6"
        width={92}
        height={92}
        alt=""
        src="/icons/192.png"
      />
      <h1>
        {standalone
          ? t("Already installed", "ऐप पहले से मौजूद है")
          : t("Open in one tap", "एक बार दबाकर खोलें")}
      </h1>
      <p className="mt-5">{l("local")}</p>
      {!standalone && !install && (
        <div className="mt-8 text-left">
          <Notice>
            {ios
              ? t(
                  "In Safari, tap Share, then Add to Home Screen.",
                  "Safari में शेयर दबाएँ और होम स्क्रीन पर जोड़ें चुनें।",
                )
              : t(
                  "Open your browser menu. Choose Install app or Add to home screen if available. If you don’t see either option, bookmark this page.",
                  "ब्राउज़र का मेन्यू खोलें। ऐप इंस्टॉल करें या होम स्क्रीन पर जोड़ें चुनें। विकल्प न दिखे तो इस पेज को बुकमार्क करें।",
                )}
          </Notice>
        </div>
      )}
      <div className="actions">
        {install && !standalone && (
          <Action
            icon={Smartphone}
            onClick={async () => {
              try {
                const answer = await install.prompt();
                if (answer?.outcome === "accepted") go("home");
              } catch {
                notify(t("Use the browser menu.", "ब्राउज़र का मेन्यू खोलें।"));
              } finally {
                clear();
              }
            }}
          >
            {l("install")}
          </Action>
        )}
        <Action tone="line" onClick={() => go("settings")}>
          {l("back")}
        </Action>
      </div>
    </main>
  );
}

export function Backup() {
  const { t, l, today, profile, money, go, reload, notify, locale, rows } =
    useUI();
  const [panel, setPanel] = useState<
    "export" | "done" | "bad" | "occupied" | "success" | null
  >(null);
  const [preview, setPreview] = useState<Snapshot | null>(null);
  const [pending, setPending] = useState(false),
    fileInput = useRef<HTMLInputElement>(null);
  const { staged, data, dates } = useMemo(() => {
    const staged = Array.from(preview?.entries.values() ?? []);
    let first = staged[0]?.day,
      last = first;
    for (const r of staged) {
      if (r.day < first) first = r.day;
      if (r.day > last) last = r.day;
    }
    return { staged, data: sum(staged), dates: [first, last] };
  }, [preview]);
  const filename = "ledger-" + today + ".json";
  async function download() {
    if (pending) return;
    setPending(true);
    try {
      const { profile: current, rows: list } = await readLedger();
      if (!list.length || current.epoch !== profile.epoch)
        throw Error("STALE_PROFILE");
      const state = emptyLedger(current.epoch);
      for (const r of list) state.entries.set(r.id, r);
      const content = backup(state, new Date().toISOString(), today);
      const url = URL.createObjectURL(
        new Blob([content], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.download = filename;
      a.href = url;
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      setPanel("done");
    } catch {
      notify(l("exportFailed"));
    } finally {
      setPending(false);
    }
  }
  async function selectFile(f?: File) {
    if (!f) return;
    setPanel(null);
    setPending(true);
    try {
      if (f.size > 16 * 1024 * 1024) throw Error("LIMIT");
      const parsed = previewRestore(await f.text(), crypto.randomUUID(), today);
      if (!parsed.entries.size) throw Error("EMPTY");
      if (rows.length) setPanel("occupied");
      else setPreview(parsed);
    } catch {
      setPanel("bad");
    } finally {
      setPending(false);
    }
  }
  async function confirm() {
    if (!preview || pending) return;
    setPending(true);
    try {
      await restore(preview, profile.epoch);
      setPreview(null);
      await reload();
      setPanel("success");
    } catch (err) {
      if (err instanceof Error && err.message === "OCCUPIED") {
        setPreview(null);
        setPanel("occupied");
      } else notify(l("failed"));
    } finally {
      setPending(false);
    }
  }
  if (preview)
    return (
      <main className="page review-page">
        <Head back={() => setPreview(null)} title={l("preview")} />
        <p className="mt-4">
          {displayDay(locale, dates[0])}
          {dates.at(-1) !== dates[0] &&
            " – " + displayDay(locale, dates.at(-1)!)}
        </p>
        <div className="report-net">
          <span>{l("count")}</span>
          <b>{staged.length}</b>
        </div>
        <Breakdown data={data} />
        <div className="report-net">
          <span>{l("net")}</span>
          <b>{money(data.net)}</b>
        </div>
        <p className="mt-6">{l("confirmRestore")}</p>
        <div className="actions">
          <Action icon={RefreshCw} onClick={confirm} disabled={pending}>
            {l("restore")}
          </Action>
          <Action
            tone="bare"
            onClick={() => setPreview(null)}
            disabled={pending}
          >
            {l("cancel")}
          </Action>
        </div>
      </main>
    );
  const title = {
    export: t("Keep this file private", "फ़ाइल सुरक्षित रखें"),
    done: t("File ready", "फ़ाइल तैयार है"),
    bad: t("Can’t open this file", "फ़ाइल नहीं खुल पाई"),
    occupied: t("This ledger has entries", "इस खाते में हिसाब मौजूद है"),
    success: l("restored"),
  };
  return (
    <main className="page">
      <Head title={t("Backup & restore", "बैकअप और रीस्टोर")} />
      <Notice>
        <Smartphone />
        {l("local")}
      </Notice>
      <section className="backup-block">
        <h2>{t("Create a backup", "बैकअप बनाएँ")}</h2>
        <p>
          {t(
            "Save a copy of all your entries in one file.",
            "अपने पूरे हिसाब की एक फ़ाइल सेव करें।",
          )}
        </p>
        <Action
          icon={Download}
          onClick={() => setPanel("export")}
          disabled={pending || !rows.length}
        >
          {t("Download backup", "बैकअप डाउनलोड करें")}
        </Action>
        {!rows.length && (
          <small>
            {t(
              "Add your first entry to create a backup.",
              "बैकअप बनाने के लिए पहले हिसाब जोड़ें।",
            )}
          </small>
        )}
      </section>
      <section className="backup-block">
        <h2>{t("Restore a backup", "हिसाब वापस लाएँ")}</h2>
        <p>{l("nonempty")}</p>
        <input
          ref={fileInput}
          className="hidden"
          type="file"
          accept=".json,application/json"
          aria-label={l("pickFile")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void selectFile(file);
          }}
        />
        <Action
          icon={FolderOpen}
          tone="line"
          disabled={pending}
          onClick={() =>
            rows.length ? setPanel("occupied") : fileInput.current?.click()
          }
        >
          {l("pickFile")}
        </Action>
      </section>
      <Notice>
        <LockKeyhole />
        {l("backupWarning")}
      </Notice>
      {panel && (
        <Sheet title={title[panel]} close={() => setPanel(null)}>
          <p className="mb-5">
            {panel === "export"
              ? t(
                  "This file has no password. Anyone with a copy can read your entries.",
                  "इस फ़ाइल पर पासवर्ड नहीं है। जिसके पास यह फ़ाइल होगी, वह पूरा हिसाब पढ़ सकेगा।",
                )
              : panel === "done"
                ? l("exportReady")
                : panel === "occupied"
                  ? l("nonempty") +
                    " " +
                    t(
                      "Use a separate browser profile to keep your current entries.",
                      "मौजूदा हिसाब सुरक्षित रखने के लिए अलग ब्राउज़र प्रोफ़ाइल इस्तेमाल करें।",
                    )
                  : panel === "success"
                    ? t(
                        "Your entries are available in History.",
                        "आप अपने हिसाब को पुराना हिसाब में देख सकते हैं।",
                      )
                    : l("badFile") + " " + l("backupLimit")}
          </p>
          {(panel === "export" || panel === "done") && (
            <div className="mb-6">
              <Notice>
                <FileDown />
                {filename}
              </Notice>
            </div>
          )}
          {panel === "export" ? (
            <Action icon={Download} disabled={pending} onClick={download}>
              {t("Download file", "फ़ाइल डाउनलोड करें")}
            </Action>
          ) : panel === "bad" ? (
            <Action
              icon={FolderOpen}
              onClick={() => fileInput.current?.click()}
            >
              {l("pickFile")}
            </Action>
          ) : panel === "success" ? (
            <Action onClick={() => go("history")}>{l("history")}</Action>
          ) : (
            <Action icon={Check} onClick={() => setPanel(null)}>
              {t("Done", "हो गया")}
            </Action>
          )}
          {panel !== "done" && panel !== "occupied" && (
            <Action tone="bare" onClick={() => setPanel(null)}>
              {l("cancel")}
            </Action>
          )}
        </Sheet>
      )}
    </main>
  );
}
