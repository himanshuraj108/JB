import { useState } from "react";
import {
  ArrowLeft,
  BatteryFull,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  ListOrdered,
  RefreshCw,
  Languages,
  MessageCircle,
  Phone,
  Signal,
  Wifi,
} from "lucide-react";
import { label, type Locale } from "@/lib/languages";
import type { InstallTarget } from "@/lib/installation";
import { Action, Mark } from "./ui";
import type { Installation } from "./useInstallation";

type Props = { installation: Installation; target: InstallTarget };
type GuideProps = { locale: Locale; target: InstallTarget };

function ChromeLink({ target, locale }: GuideProps) {
  if (!target.chromeUrl) return null;
  return (
    <a
      href={target.chromeUrl}
      className={target.chrome ? "action line" : "action primary"}
    >
      <ExternalLink size={21} aria-hidden />
      {locale === "hi-IN" ? "Chrome में खोलें" : "Open in Chrome"}
    </a>
  );
}

function ChromeLinks({ target, locale }: GuideProps) {
  const [copy, setCopy] = useState<"ready" | "copied" | "manual">("ready");
  const t = (en: string, hi: string) => (locale === "hi-IN" ? hi : en);
  const { chromeUrl, root, needsHelp } = target;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(root);
      setCopy("copied");
    } catch {
      setCopy("manual");
    }
  }

  return (
    <div className="install-buttons">
      <ChromeLink target={target} locale={locale} />
      <Action
        tone={chromeUrl ? "line" : "primary"}
        onClick={copyLink}
        icon={copy === "copied" ? Check : Copy}
      >
        {copy === "copied"
          ? t("Link copied", "लिंक कॉपी हो गया")
          : t("Copy link", "लिंक कॉपी करें")}
      </Action>
      <small role="status">
        {copy === "manual"
          ? t(
              "Select this link and paste it in Chrome.",
              "यह लिंक चुनें और Chrome में पेस्ट करें।",
            )
          : copy === "copied" || !chromeUrl
            ? t(
                "Paste the link in Google Chrome.",
                "लिंक Google Chrome में पेस्ट करें।",
              )
            : needsHelp
              ? t(
                  "Check that Chrome is installed. Copy the link and paste it there.",
                  "देखें कि Chrome इंस्टॉल है। लिंक कॉपी करके उसमें पेस्ट करें।",
                )
              : t(
                  "If Chrome doesn’t open, copy the link and paste it in Chrome.",
                  "Chrome नहीं खुला? लिंक कॉपी करके Chrome में पेस्ट करें।",
                )}
        <span className="install-address" dir="ltr">
          {root}
        </span>
      </small>
    </div>
  );
}

function ChromeWelcome({ target, locale }: GuideProps) {
  const t = (en: string, hi: string) => (locale === "hi-IN" ? hi : en);
  return (
    <div className="install-options">
      <h1>
        {t("Open JebBoli in", "जेब बोली को")}
        <span>{t("Google Chrome", "Chrome में खोलें")}</span>
      </h1>
      <p className="install-intro">
        {t(
          "Install JebBoli for free. Tap its icon to start tracking income and expenses.",
          "मुफ़्त में इंस्टॉल करें। फिर जेब बोली का आइकन दबाकर हिसाब लिखें।",
        )}
      </p>
      <ChromeLinks target={target} locale={locale} />
    </div>
  );
}

function InstallGuide({ target, locale }: GuideProps) {
  const t = (en: string, hi: string) => (locale === "hi-IN" ? hi : en);
  const steps =
    target.device === "ios"
      ? [
          t(
            "In Chrome, tap Share next to the address bar.",
            "Chrome में एड्रेस बार के पास शेयर दबाएँ।",
          ),
          t("Choose Add to Home Screen.", "होम स्क्रीन पर जोड़ें चुनें।"),
          t(
            "Turn on Open as Web App if shown. Tap Add, then open the JebBoli icon.",
            "अगर ‘वेब ऐप के रूप में खोलें’ दिखे तो इसे चालू करें। जोड़ें दबाएँ और जेब बोली का आइकन खोलें।",
          ),
        ]
      : target.device === "android"
        ? [
            t(
              "In Chrome, tap ⋮ and look for Install and create shortcut.",
              "Chrome में ⋮ दबाएँ और ‘इंस्टॉल करें और शॉर्टकट बनाएँ’ मेन्यू खोलें।",
            ),
            t(
              "Choose Install. If you only see Create shortcut, cancel and return here.",
              "इंस्टॉल करें चुनें। सिर्फ़ शॉर्टकट बनाएँ दिखे तो रद्द करके यहाँ लौटें।",
            ),
            t(
              "Check Android Settings → Apps for JebBoli.",
              "फ़ोन की सेटिंग्स → ऐप्स में JebBoli खोजें।",
            ),
          ]
        : [
            t(
              "Select the install icon in Chrome’s address bar.",
              "Chrome के एड्रेस बार में इंस्टॉल का निशान चुनें।",
            ),
            t("Confirm by clicking Install.", "इंस्टॉल करें पर क्लिक करें।"),
            t("Open JebBoli from your apps list.", "ऐप्स की सूची से जेब बोली खोलें।"),
          ];
  return (
    <ol className="install-steps">
      {steps.map((step, i) => (
        <li key={i}>
          <span aria-hidden>{i + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  );
}

function InstallOptions({ installation, target }: Props) {
  const {
    welcomeLocale: locale,
    pending,
    install,
    canPrompt,
    installState,
  } = installation;
  const [result, setResult] = useState<
    "dismissed" | "manual" | "guide" | undefined
  >();
  const [retry, setRetry] = useState(false);
  const t = (en: string, hi: string) => (locale === "hi-IN" ? hi : en);
  const android = target.device === "android";
  const launch = installState !== "idle";
  const verifying = android && installState === "requested";
  // If the offer arrives while the user reads the guide, give the native
  // action priority immediately. Calling the prompt still requires a tap.
  const manual =
    (launch && retry) ||
    result === "manual" ||
    (result === "guide" && !canPrompt && !pending);
  const open =
    target.device === "ios"
      ? t(
          "Tap the JebBoli icon on your home screen.",
          "होम स्क्रीन पर जेब बोली का आइकन दबाएँ।",
        )
      : t("Open JebBoli from your apps list.", "ऐप्स की सूची से जेब बोली खोलें।");

  if (launch && !retry)
    return (
      <div className="install-options" role="status">
        <h1>
          {verifying
            ? t("Check your apps", "अपने ऐप्स देखें")
            : android && installState === "detected"
              ? t("JebBoli is installed", "जेब बोली इंस्टॉल हो गई है")
              : t("Open JebBoli", "जेब बोली खोलें")}
        </h1>
        <p className="install-intro">
          {verifying
            ? t(
                "Chrome may need a moment. Look for JebBoli in Android Settings → Apps. A shortcut alone won’t appear there.",
                "Chrome को थोड़ा समय लग सकता है। फ़ोन की सेटिंग्स → ऐप्स में JebBoli खोजें। सिर्फ़ शॉर्टकट वहाँ नहीं दिखेगा।",
              )
            : open}
        </p>
        {verifying && (
          <p className="install-status">
            {t(
              "Once it appears, open JebBoli from your apps list.",
              "सूची में आने पर वहीं से जेब बोली खोलें।",
            )}
          </p>
        )}
        <div className="install-buttons">
          <Action tone="line" onClick={() => setRetry(true)}>
            {t("Installation help", "इंस्टॉल करने में मदद")}
          </Action>
        </div>
      </div>
    );

  return (
    <div className="install-options">
      <div aria-live="polite">
        <h1>
          {manual ? (
            t("Install JebBoli", "जेब बोली इंस्टॉल करें")
          ) : (
            <>
              {t("Your daily ledger,", "रोज़ का हिसाब,")}
              <span>{t("one tap away.", "बस एक टैप में।")}</span>
            </>
          )}
        </h1>
        {result === "dismissed" && !pending && (
          <p className="install-status">
            {t("Installation cancelled.", "इंस्टॉलेशन रद्द हो गया।")}
          </p>
        )}
        {manual ? (
          <InstallGuide locale={locale} target={target} />
        ) : (
          <p className="install-intro">
            {t(
              "Install JebBoli for free to track income and expenses by voice or keypad.",
              "बोलकर या टाइप करके कमाई और खर्च लिखने के लिए जेब बोली मुफ़्त में इंस्टॉल करें।",
            )}
          </p>
        )}
        {android && !canPrompt && !pending && !launch && (
          <p className="install-status">
            {t(
              "Chrome may take a moment to offer installation.",
              "Chrome में इंस्टॉल का विकल्प दिखने में थोड़ा समय लग सकता है।",
            )}
          </p>
        )}
      </div>
      <div className="install-buttons">
        {canPrompt || pending ? (
          <Action
            icon={Download}
            disabled={pending}
            onClick={async () => {
              setRetry(false);
              setResult(undefined);
              setResult(await install());
            }}
          >
            {pending
              ? t("Check Chrome…", "Chrome में देखें…")
              : label(locale, "install")}
          </Action>
        ) : (
          !manual && (
            <Action icon={ListOrdered} onClick={() => setResult("guide")}>
              {t("How to install", "इंस्टॉल कैसे करें")}
            </Action>
          )
        )}
        {!manual && target.fromApp && !canPrompt && (
          <ChromeLink target={target} locale={locale} />
        )}
        {!manual && result === "dismissed" && canPrompt && (
          <button
            className="link"
            type="button"
            onClick={() => setResult("manual")}
          >
            {t("Show installation steps", "इंस्टॉल करने का तरीका देखें")}
          </button>
        )}
        {android && manual && !canPrompt && (
          <Action icon={RefreshCw} onClick={() => window.location.reload()}>
            {t("Reload and check again", "पेज फिर से लोड करके जाँचें")}
          </Action>
        )}
        {manual ? (
          <button
            type="button"
            className="link gap-2"
            onClick={() => {
              setRetry(false);
              setResult(undefined);
            }}
          >
            <ArrowLeft size={18} aria-hidden />
            {label(locale, "back")}
          </button>
        ) : (
          <small>
            {t("Already installed?", "पहले ही इंस्टॉल कर लिया है?")} {open}
          </small>
        )}
      </div>
      {manual && android && !launch && (
        <details className="install-help">
          <summary>
            {t(
              "Inside Instagram, YouTube or another app?",
              "Instagram, YouTube या किसी और ऐप में हैं?",
            )}
          </summary>
          <ChromeLinks target={target} locale={locale} />
        </details>
      )}
    </div>
  );
}

function HomeScreen() {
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
          <Mark size={108} />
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

export function InstallWelcome({ installation, target }: Props) {
  const locale = installation.welcomeLocale;
  const hi = locale === "hi-IN";
  const name = label(locale, "app");
  return (
    <main className="install-start" lang={locale}>
      <div className="install-cover">
        <header>
          <Mark light size={52} alt={name} />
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
        <HomeScreen />
      </div>
      <div className="install-sheet">
        {target.chrome ? (
          <InstallOptions
            key={installation.installState}
            installation={installation}
            target={target}
          />
        ) : (
          <ChromeWelcome target={target} locale={locale} />
        )}
      </div>
    </main>
  );
}
