import { speechVoice, type Locale, type MessageKey } from "./languages.ts";
type EventResults = ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
type Listener = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  abort(): void;
  stop(): void;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onresult: ((event: { results: EventResults }) => void) | null;
};
type MicWindow = Window & {
  SpeechRecognition?: new () => Listener;
  webkitSpeechRecognition?: new () => Listener;
};
export function browserRecognizer() {
  const win = window as MicWindow;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition;
}
export function silence() {
  try {
    window.speechSynthesis?.cancel();
  } catch {}
}
export function speak(
  text: string,
  locale: Locale,
  onFailure: () => void,
  onFinish: () => void,
) {
  try {
    silence();
    const voices = speechSynthesis.getVoices();
    const voice =
      speechVoice(voices, locale) ??
      voices.find(
        (v) => v.localService && v.lang.split(/[-_]/)[0] === locale.slice(0, 2),
      );
    if (!voice) return onFailure();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.94;
    u.onend = onFinish;
    u.onerror = (e) => {
      if (e.error === "interrupted" || e.error === "canceled") onFinish();
      else onFailure();
    };
    speechSynthesis.speak(u);
  } catch {
    onFailure();
  }
}
export function recognize(
  locale: Locale,
  partial: (value: string) => void,
  final: (value: string) => void,
  failed: (message: MessageKey) => void,
) {
  const Native = browserRecognizer();
  if (!Native) throw new Error("UNSUPPORTED");
  const r = new Native();
  let ended = false,
    answer = "",
    timer: ReturnType<typeof setTimeout>;
  const cancel = () => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    r.onresult = null;
    r.onerror = null;
    r.onend = null;
    try {
      r.abort();
    } catch {}
  };
  const finish = () => {
    if (ended) return;
    cancel();
    if (answer.trim()) final(answer.trim());
    else failed("unclear");
  };
  const stop = () => {
    if (!ended) {
      clearTimeout(timer);
      timer = setTimeout(finish, 1800);
      try {
        r.stop();
      } catch {
        finish();
      }
    }
  };
  r.lang = locale;
  r.continuous = false;
  r.interimResults = true;
  r.maxAlternatives = 1;
  r.onresult = (e) => {
    if (ended) return;
    const out = Array.from(e.results);
    if (
      !out.length ||
      out.some((item) => typeof item?.[0]?.transcript !== "string")
    ) {
      cancel();
      failed("unclear");
      return;
    }
    partial(
      out
        .map((s) => s[0].transcript)
        .join(" ")
        .slice(0, 300),
    );
    if (out.length && out.every((s) => s.isFinal)) {
      answer = out.map((s) => s[0].transcript).join(" ");
      finish();
    }
  };
  r.onend = finish;
  r.onerror = (event) => {
    if (ended) return;
    cancel();
    failed(
      event.error?.includes("not-allowed")
        ? "denied"
        : event.error === "no-speech"
          ? "unclear"
          : "noMic",
    );
  };
  timer = setTimeout(stop, 20000);
  try {
    r.start();
  } catch (e) {
    cancel();
    throw e;
  }
  return { cancel, stop };
}
