import { useTranslation } from "react-i18next";
import type { EngineMeta } from "../engine/types";
import type { DraftState } from "./draft";
import { useStudio } from "./store";

/** Engine status and the "measurement not confirmed" flag, shown above every view. */
export function StatusFlags({ meta, ds }: { meta: EngineMeta; ds: DraftState }) {
  const { t } = useTranslation();
  const size = useStudio((s) => s.size);
  const label = (k: string) => meta.measurements.find((f) => f.key === k)?.label ?? k;
  return (
    <div className="flags">
      {ds.busy === "drafting" && <p className="status">{t("engine.loading")}</p>}
      {ds.error?.startsWith("missing:") ? (
        <p className="flag warn">
          {t("engine.missingRequired", { keys: ds.error.slice(8).split(",").map(label).join(", ") })}
        </p>
      ) : ds.error === "noSpec" ? (
        <p className="flag warn" data-testid="no-spec">
          {t("engine.noSpec")}
        </p>
      ) : (
        ds.error && (
          <p className="flag err">{t("engine.error", { message: ds.error.trim().split("\n").slice(-1)[0] })}</p>
        )
      )}
      {size.kind === "chart" && <p className="flag info">{t("flag.standardSize", { size: size.size })}</p>}
      {ds.unconfirmed.length > 0 && (
        <p className="flag warn" data-testid="not-confirmed">
          {t("flag.notConfirmed", { keys: ds.unconfirmed.map(label).join(", ") })}
        </p>
      )}
    </div>
  );
}
