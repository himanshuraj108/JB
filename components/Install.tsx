import { useState } from "react";
import {
  ArrowLeft,
  BatteryFull,
  Camera,
  CheckCircle2,
  Download,
  Globe2,
  Languages,
  MessageCircle,
  Phone,
  Signal,
  Wifi,
} from "lucide-react";
import { label, type Locale } from "@/lib/languages";
import { Action, Head, useUI } from "./ui";
import type { Installation } from "./useInstallation";

export function InstallGuide({ locale }: { locale: Locale }) {
  const t = (en: string, hi: string) => (locale === "hi-IN" ? hi : en);
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  const macSafari =
    /Macintosh/.test(navigator.userAgent) &&
    /Version\/.*Safari/.test(navigator.userAgent);
  const steps = ios
    ? [
        t(
          "Open this page in Safari and tap Share.",
          "इस पेज को Safari में खोलें और शेयर दबाएँ।",
        ),
        t("Choose Add to Home Screen.", "होम स्क्रीन पर जोड़ें चुनें।"),
        t(
          "Turn on Open as Web App if shown, tap Add, then open JebBoli from its icon.",
          "अगर ‘वेब ऐप के रूप में खोलें’ दिखे तो इसे चालू करें। जोड़ें दबाएँ और होम स्क्रीन से जेब बोली खोलें।",
        ),
      ]
    : macSafari
      ? [
          t("Open this page in Safari.", "इस पेज को Safari में खोलें।"),
          t(
            "From the File menu, choose Add to Dock.",
            "फ़ाइल मेन्यू से डॉक में जोड़ें चुनें।",
          ),
          t(
            "Click Add, then open JebBoli from the Dock.",
            "जोड़ें पर क्लिक करें और डॉक से जेब बोली खोलें।",
          ),
        ]
      : [
          android
            ? t(
                "Open this page in Chrome and tap the ⋮ menu.",
                "इस पेज को Chrome में खोलें और ⋮ मेन्यू दबाएँ।",
              )
            : t(
                "Open the browser menu or select the install icon in the address bar.",
                "ब्राउज़र का मेन्यू खोलें या एड्रेस बार में इंस्टॉल का निशान चुनें।",
              ),
          t(
            "Choose Install app or Add to Home screen, then confirm.",
            "ऐप इंस्टॉल करें या होम स्क्रीन पर जोड़ें चुनें और पुष्टि करें।",
          ),
          t("Open JebBoli from its new icon.", "नए आइकन से जेब बोली खोलें।"),
        ];
  return (
    <>
      <ol className="install-steps">
        {steps.map((step, i) => (
          <li key={i}>
            <span aria-hidden>{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <small className="mt-4 text-left">
        {t(
          "No install option? You can still use JebBoli in your browser.",
          "इंस्टॉल का विकल्प नहीं दिखा? आप ब्राउज़र में भी जेब बोली चला सकते हैं।",
        )}
      </small>
    </>
  );
}

type Props = { installation: Installation };

export function BrowserInstallButton({ installation }: Props) {
  const { busy, l, t, locale, notify, panel, stopAudio } = useUI();
  if (installation.entry !== "browser") return null;

  async function requestInstall() {
    stopAudio();
    const result = await installation.install();
    if (result === "manual") panel("installHelp");
    if (result === "dismissed")
      notify(t("Installation cancelled.", "इंस्टॉलेशन रद्द हो गया।"));
  }

  return (
    <button
      type="button"
      className="browser-install"
      lang={locale}
      disabled={busy || installation.pending}
      aria-busy={installation.pending}
      onClick={requestInstall}
    >
      <Download size={17} aria-hidden />
      {l("install")}
    </button>
  );
}

function InstallOptions({
  installation,
  locale,
  welcome = false,
}: Props & {
  locale: Locale;
  welcome?: boolean;
}) {
  const { pending, install, canPrompt, continueInBrowser } = installation;
  const [result, setResult] = useState<"dismissed" | "manual" | undefined>();
  const t = (en: string, hi: string) => (locale === "hi-IN" ? hi : en);
  const manual = result === "manual" || (!welcome && !canPrompt && !pending);
  const title = t("Install JebBoli", "जेब बोली इंस्टॉल करें");
  return (
    <div className="install-options">
      <div aria-live="polite">
        {welcome ? (
          <h1>
            {manual ? (
              title
            ) : (
              <>
                {t("Your daily ledger,", "रोज़ का हिसाब,")}
                <span>{t("one tap away.", "बस एक टैप में।")}</span>
              </>
            )}
          </h1>
        ) : (
          <h2>{title}</h2>
        )}
        {result === "dismissed" && !pending && (
          <p className="install-status">
            {t("Installation cancelled.", "इंस्टॉलेशन रद्द हो गया।")}
          </p>
        )}
        {manual ? (
          <InstallGuide locale={locale} />
        ) : (
          <p className="install-intro">
            {t(
              "Open JebBoli from your home screen. Log income and expenses by voice or keypad.",
              "होम स्क्रीन से जेब बोली खोलें। बोलकर या टाइप करके कमाई और खर्च लिखें।",
            )}
          </p>
        )}
      </div>
      <div className="install-buttons">
        {(!manual || canPrompt || pending) && (
          <Action
            icon={Download}
            disabled={pending}
            onClick={async () => {
              setResult(undefined);
              setResult(await install());
            }}
          >
            {pending
              ? t("Check your browser…", "ब्राउज़र में देखें…")
              : label(locale, "install")}
          </Action>
        )}
        {welcome && (
          <Action icon={Globe2} tone="line" onClick={continueInBrowser}>
            {label(locale, "browser")}
          </Action>
        )}
        {welcome &&
          (manual ? (
            <button
              type="button"
              className="link gap-2"
              onClick={() => setResult(undefined)}
            >
              <ArrowLeft size={18} aria-hidden />
              {label(locale, "back")}
            </button>
          ) : (
            <small>
              {t(
                "You can install later from Home or Settings.",
                "बाद में होम या सेटिंग्स से भी इंस्टॉल कर सकते हैं।",
              )}
            </small>
          ))}
      </div>
    </div>
  );
}

function HomeScreen({ name }: { name: string }) {
  return (
    <div className="install-art" aria-hidden="true">
      <div className="install-phone">
        <div className="phone-status">
          <b>9:41</b>
          <Signal />
          <Wifi />
          <BatteryFull />
        </div>
        <div className="phone-app">
          <img src="/icons/192.png" width="96" height="96" alt="" />
          <b>{name}</b>
        </div>
        <div className="phone-dock">
          <Phone />
          <MessageCircle />
          <Camera />
        </div>
      </div>
    </div>
  );
}

export function InstallWelcome({ installation }: Props) {
  const locale = installation.welcomeLocale;
  const hi = locale === "hi-IN";
  const name = label(locale, "app");
  return (
    <main className="install-start" lang={locale}>
      <div className="install-cover">
        <header>
          <img
            src={hi ? "/icons/hi-light.svg" : "/icons/en-light.svg"}
            width="152"
            height="39"
            alt={name}
          />
          <button
            type="button"
            lang={hi ? "en-IN" : "hi-IN"}
            onClick={() =>
              installation.setWelcomeLocale(hi ? "en-IN" : "hi-IN")
            }
          >
            <Languages size={18} aria-hidden />
            {hi ? "English" : "हिंदी"}
          </button>
        </header>
        <HomeScreen name={name} />
      </div>
      <div className="install-sheet">
        <InstallOptions installation={installation} locale={locale} welcome />
      </div>
    </main>
  );
}

export function InstallPage({ installation }: Props) {
  const { l, t, locale, back } = useUI();
  return (
    <main className="page centered-page">
      <Head title={l("install")} />
      <img
        className="mt-10 mb-6 rounded-2xl"
        width={84}
        height={84}
        alt=""
        src="/icons/192.png"
      />
      {installation.entry === "installed" ? (
        <div role="status" className="flex items-center gap-2 text-brand">
          <CheckCircle2 aria-hidden />
          <h2>{t("JebBoli is installed", "जेब बोली इंस्टॉल हो गया है")}</h2>
        </div>
      ) : (
        <InstallOptions installation={installation} locale={locale} />
      )}
      <div className="actions">
        <Action tone="line" onClick={back}>
          {t("Back to settings", "सेटिंग्स पर लौटें")}
        </Action>
      </div>
    </main>
  );
}
