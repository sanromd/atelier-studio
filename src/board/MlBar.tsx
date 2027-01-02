// The ML selection switch, its download progress, and the host dialog (plan section 10.5). Shown in the marker
// tool bar. The setting is a device setting (src/vision/ml.ts), not part of the project.
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { reasonText } from "./visionText";
import { answerHosts, askHostsAgain, ensureVision, setVisionEnabled, useVision } from "../vision/ml";

const mb = (bytes: number) => (bytes / 1e6).toFixed(1);

export function MlBar() {
  const { t } = useTranslation();
  const v = useVision();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const usable = v.support === "ok";

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (v.phase === "host" && !d.open) {
      d.showModal?.();
      // "Not now" takes the focus, so Enter never allows another host by accident
      cancel.current?.focus();
    }
    if (v.phase !== "host" && d.open) d.close();
  }, [v.phase]);

  let status: string | null = null;
  if (!v.loaded) status = null;
  else if (!usable) status = t(`vision.${v.support}`);
  else if (!v.enabled) status = v.freed ? t("vision.freed", { mb: mb(v.freed) }) : t("vision.off");
  else if (v.phase === "downloading") status = t("vision.downloading", { done: mb(v.done), total: mb(v.total) });
  else if (v.phase === "ready") status = t("vision.ready");
  else if (v.phase === "declined") status = t("vision.declined");
  else if (v.phase === "error") status = t("vision.error", { reason: reasonText(t, v.error) });

  return (
    <div className="mlbar" data-testid="ml-bar">
      <label className="switch">
        <input
          type="checkbox"
          role="switch"
          checked={usable && v.enabled}
          disabled={!v.loaded || !usable}
          aria-describedby="ml-help ml-status"
          onChange={(e) => void setVisionEnabled(e.target.checked)}
          data-testid="ml-switch"
        />
        {t("vision.switch")}
      </label>
      <span id="ml-help" className="hint">
        {t("vision.help")}
      </span>
      <span id="ml-status" role="status" aria-live="polite" className="ml-status" data-testid="ml-status">
        {status}
      </span>
      {v.enabled && usable && v.phase === "downloading" && (
        <progress value={v.done} max={v.total || 1} aria-label={t("vision.progress")} data-testid="ml-progress" />
      )}
      {v.enabled && usable && v.phase === "error" && (
        <button onClick={() => void ensureVision()} data-testid="ml-retry">
          {t("vision.retry")}
        </button>
      )}
      {v.enabled && usable && v.phase === "declined" && (
        <button onClick={() => void askHostsAgain()} data-testid="ml-ask-again">
          {t("vision.askAgain")}
        </button>
      )}
      {v.enabled && usable && !v.isolated && <span className="hint">{t("vision.slow")}</span>}
      <dialog
        ref={dialog}
        aria-labelledby="ml-host-title"
        aria-describedby="ml-host-text"
        onCancel={() => void answerHosts(false)}
        data-testid="ml-host-dialog"
      >
        <h3 id="ml-host-title">{t("vision.hostTitle")}</h3>
        <p id="ml-host-text">{t("vision.hostText", { hosts: v.hosts.map((h) => new URL(h).host).join(", ") })}</p>
        <div className="row">
          <button onClick={() => void answerHosts(true)} data-testid="ml-host-allow">
            {t("vision.hostAllow")}
          </button>
          <button ref={cancel} onClick={() => void answerHosts(false)} data-testid="ml-host-cancel">
            {t("vision.hostCancel")}
          </button>
        </div>
      </dialog>
    </div>
  );
}
