import { useEffect, useState } from "react";
import {
  CircleHelp,
  Mic,
  Keyboard,
  Volume2,
  ShieldCheck,
  CircleStop,
  X,
  Globe2,
} from "lucide-react";
import { dailyReply, languageNames, type MessageKey } from "@/lib/languages";
import { sum, spending } from "@/lib/dates";
import {
  Action,
  Sheet,
  Round,
  Notice,
  Head,
  Read,
  Breakdown,
  Row,
  useUI,
} from "./ui";
export function Listening({ text, stop }: { text: string; stop: () => void }) {
  const { go, l, t, locale, panel, manual } = useUI();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    let timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <main className="page live">
      <header>
        <Round icon={X} name={l("cancel")} onClick={() => go("home")} />
        <button className="link gap-2" onClick={() => panel("language")}>
          <Globe2 size={19} />
          {languageNames[locale]}
        </button>
        <Round
          icon={CircleHelp}
          name={t("Help", "मदद")}
          onClick={() => go("help")}
        />
      </header>
      <div className="flex items-center gap-3 mt-7">
        <span className="red-dot" />
        <b>{l("listening")}</b>
        <span className="ml-auto text-secondary tabular-nums">
          0:{String(seconds).padStart(2, "0")}
        </span>
      </div>
      <div className="transcript" aria-live="polite">
        {text || (
          <span>
            {t(
              "Try saying “I spent 50 rupees on tea.”",
              "बोलकर देखें “आज 50 रुपये चाय में खर्च किए।”",
            )}
          </span>
        )}
      </div>
      <div className="waves" aria-hidden>
        {[
          5, 10, 17, 13, 20, 32, 46, 29, 35, 20, 11, 16, 24, 42, 75, 56, 37, 20,
          16, 23, 40, 53, 76, 91, 65, 48, 25, 32, 28, 16, 12, 20, 37, 32, 24,
          10, 5,
        ].map((h, i) => (
          <i key={i} style={{ height: h, animationDelay: -i * 0.17 + "s" }} />
        ))}
      </div>
      <p className="text-center my-6">
        {t("Check the amounts before saving.", "सेव करने से पहले रकम जाँचें।")}
      </p>
      <div className="actions">
        <Action icon={CircleStop} tone="voice" onClick={stop}>
          {t("Stop and review", "रोकें और जाँचें")}
        </Action>
        <Action tone="bare" onClick={() => manual("expense")}>
          {l("keypad")}
        </Action>
      </div>
    </main>
  );
}
export function Consent({ allow }: { allow: () => void }) {
  const { l, t, panel, manual, busy } = useUI();
  return (
    <Sheet
      title={t("Use the microphone?", "माइक इस्तेमाल करें?")}
      close={() => panel(null)}
    >
      <div className="flex gap-2 items-center">
        <p>{l("micConsent")}</p>
        <Read text={l("micConsent")} />
      </div>
      <div className="my-6">
        <Notice>
          <ShieldCheck />
          {t(
            "This app doesn’t save recordings. You can check every entry before saving it.",
            "यह ऐप आपकी आवाज़ सेव नहीं करता। सेव करने से पहले हर हिसाब जाँच सकते हैं।",
          )}
        </Notice>
      </div>
      <Action disabled={busy} icon={Mic} tone="voice" onClick={allow}>
        {l("allowMic")}
      </Action>
      <Action
        className="mt-3"
        icon={Keyboard}
        tone="line"
        onClick={() => manual("expense")}
      >
        {l("keypad")}
      </Action>
    </Sheet>
  );
}
export function VoiceError({ reason }: { reason: MessageKey }) {
  const { l, t, panel, acceptText, startVoice, manual } = useUI();
  const [typed, setTyped] = useState("");
  const canRetry =
    reason !== "noMic" && reason !== "denied" && reason !== "offline";
  return (
    <Sheet
      title={
        canRetry
          ? t("Please say that again", "फिर से बोलें")
          : t("Voice input is off", "माइक बंद है")
      }
      close={() => panel(null)}
    >
      <p>
        {l(reason)} {t("Nothing was saved.", "कुछ भी सेव नहीं हुआ।")}
      </p>
      {reason === "denied" && (
        <p className="mt-2">
          {t(
            "To use voice, allow microphone access in your browser settings.",
            "बोलकर जोड़ने के लिए ब्राउज़र की सेटिंग्स में माइक की अनुमति दें।",
          )}
        </p>
      )}
      <div className="my-5">
        <Notice>“{l("sampleText")}”</Notice>
      </div>
      {canRetry && (
        <Action className="mb-3" icon={Mic} tone="voice" onClick={startVoice}>
          {l("retry")}
        </Action>
      )}
      <Action
        icon={Keyboard}
        tone={canRetry ? "line" : "primary"}
        onClick={() => manual("expense")}
      >
        {l("keypad")}
      </Action>
      <details className="mt-5">
        <summary className="font-semibold text-brand">
          {t("Type a phrase instead", "वाक्य लिखकर जोड़ें")}
        </summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            acceptText(typed, "tap");
          }}
        >
          <textarea
            maxLength={300}
            autoComplete="off"
            aria-label={t("Type a phrase", "वाक्य लिखें")}
            placeholder={l("sampleText")}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <Action type="submit" disabled={!typed.trim()}>
            {l("review")}
          </Action>
        </form>
      </details>
    </Sheet>
  );
}
export function Answer({ field }: { field: "net" | "expense" }) {
  const { l, t, rows, locale, today, go, profile, say, startVoice, money } =
    useUI();
  const lines = rows.filter((r) => r.day === today),
    data = sum(lines),
    text = dailyReply(locale, data, field);
  return (
    <main className="page">
      <Head title={t("Your question", "आपका सवाल")} />
      <p className="py-6 inline-flex items-center gap-3">
        <Mic size={20} className="text-brand" />
        {field === "expense"
          ? t("How much did I spend today?", "आज कितना खर्च हुआ?")
          : t("How much is left today?", "आज कितना बचा?")}
      </p>
      <section className="single border-y border-rule">
        <p>
          {field === "expense"
            ? t("Today’s expenses", "आज का खर्च")
            : t("Today’s balance", "आज की बचत")}
        </p>
        <strong>{money(data[field])}</strong>
        {!profile.hidden && (
          <button className="link gap-2" onClick={() => say(text)}>
            <Volume2 size={20} />
            {l("listen")}
          </button>
        )}
      </section>
      {field === "expense" ? (
        spending(lines).map((row) => (
          <Row
            key={row.category}
            line={{
              kind: "expense",
              category: row.category,
              amountPaise: row.amount,
            }}
          />
        ))
      ) : (
        <Breakdown data={data} />
      )}
      <p className="text-center my-6">
        {t("No new entries were added.", "कोई नया हिसाब नहीं जोड़ा गया।")}
      </p>
      <Action icon={Mic} tone="voice" onClick={startVoice}>
        {t("Ask another question", "एक और सवाल पूछें")}
      </Action>
      <Action tone="bare" onClick={() => go("reports")}>
        {l("reports")}
      </Action>
    </main>
  );
}
