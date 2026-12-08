import { translate, useLocale } from "../../lib/i18n";
import type { ReactNode } from "react";

import type { Pipeline } from "../../api/types";
import type { Tone } from "../../lib/classify";
import { relTime } from "../../lib/format";
import { pipelineStages, type Stage } from "../../lib/pipeline";
import { Pill } from "../../ui/Pill";
import { StageCard } from "./StageCard";

/** One line for the whole pipeline: the worst stage decides, an idle stage is not a fault. */
export function pipelineSummary(stages: readonly Stage[]): { tone: Tone; text: string } {
  const count = (tone: Tone) => stages.filter((s) => s.tone === tone).length;
  const bad = count("bad");
  const warn = count("warn");
  const ok = count("ok");
  if (bad > 0) return { tone: "bad", text: bad === 1 ? translate("1 stage blocked") : translate("{0} stages blocked", [String(bad)]) };
  if (warn > 0) return { tone: "warn", text: warn === 1 ? translate("1 stage to check") : translate("{0} stages to check", [String(warn)]) };
  if (ok === 0) return { tone: "off", text: translate("Nothing flowing yet") };
  return { tone: "ok", text: ok === stages.length ? translate("Every stage OK") : translate("{0} {1} OK, the rest idle", [String(ok), translate(ok === 1 ? "stage" : "stages")]) };
}

/**
 * The pipeline as a light card: one tile per stage in the order data flows, each with its state chip.
 * stale: the last refresh failed, so the figures are the last ones that came back, not live ones.
 * foot: one line under the stages (the page puts "Nothing needs you" there when the list is empty).
 */
export function PipelineBand({ pipeline, stale = false, foot }: { pipeline: Pipeline; stale?: boolean; foot?: ReactNode }) {
  useLocale();
  const stages = pipelineStages(pipeline);
  const summary = pipelineSummary(stages);
  const label = stale ? "Pipeline, last known" : "Pipeline, live";
  return (
    <section className="card pipeline" aria-label={translate(label)}>
      <header className="card-h">
        <h2>{translate("Pipeline")}</h2>
        <span className={stale ? "live stale" : "live"}>{stale ? translate("Last known") : translate("Live")}</span>
        <span className="pipeline-updated">{translate("Updated ")}{relTime(pipeline.generated_at)}</span>
        <div className="card-r">
          <Pill tone={summary.tone}>{translate(summary.text)}</Pill>
        </div>
      </header>
      <div className="card-b">
        <ol className="stages" aria-label={translate("Stages, in the order data flows")}>
          {stages.map((stage, i) => (
            <StageCard key={stage.key} stage={stage} step={i + 1} />
          ))}
        </ol>
        {foot ? <div className="pipeline-foot">{foot}</div> : null}
      </div>
    </section>
  );
}
