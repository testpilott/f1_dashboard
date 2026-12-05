"use client";

import type { DriverProjection, ConstructorProjection } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { ProjectedPointsBar, ProbabilityGrid, useRevealOnMount } from "@/components/projections/ProjectionBars";

/** One driver's championship projection card (points band + probability bars). */
export function DriverProjectionRow({ driver, maxWinProb }: { driver: DriverProjection; maxWinProb: number }) {
  const ready = useRevealOnMount();

  return (
    <div className="rounded-lg bg-surface-2 border border-border p-4 space-y-3 hover:bg-accent/10 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span
            className="inline-block w-3 h-3 rounded-full"
            style={{ backgroundColor: driver.teamColour }}
          />
          <span className="font-mono text-xs text-muted-foreground w-8 tabular-nums">{driver.driverCode}</span>
          <span className="font-semibold text-sm min-w-0 truncate">{driver.fullName}</span>
          <span className="text-xs text-muted-foreground shrink-0">{driver.teamName}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground text-sm font-mono tabular-nums">{Math.round(driver.currentPoints)} pts</span>
          <Badge className="bg-surface-3 border-border text-foreground/80 text-xs font-mono px-2">
            P50: {Math.round(driver.projectedPoints.p50)}
          </Badge>
        </div>
      </div>

      <ProjectedPointsBar
        p10={driver.projectedPoints.p10}
        p50={driver.projectedPoints.p50}
        p90={driver.projectedPoints.p90}
        color={driver.teamColour}
      />

      <ProbabilityGrid
        color={driver.teamColour}
        ready={ready}
        items={[
          { label: "Win title", value: Math.min((driver.winProbability / maxWinProb) * 100, 100), display: `${driver.winProbability.toFixed(1)}%` },
          { label: "Podium finish", value: Math.min(driver.podiumProbability, 100), display: `${driver.podiumProbability.toFixed(1)}%` },
          { label: "Top 5", value: Math.min(driver.top5Probability, 100), display: `${driver.top5Probability.toFixed(1)}%` },
        ]}
      />
    </div>
  );
}

/** One constructor's championship projection card. */
export function ConstructorProjectionRow({
  constructor,
  maxChampionProb,
}: {
  constructor: ConstructorProjection;
  maxChampionProb: number;
}) {
  const ready = useRevealOnMount();

  return (
    <div className="rounded-lg bg-surface-2 border border-border p-4 space-y-3 hover:bg-accent/10 transition-colors">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span
            className="inline-block w-3 h-3 rounded-full"
            style={{ backgroundColor: constructor.teamColour }}
          />
          <span className="font-semibold text-sm min-w-0 truncate">{constructor.constructorName}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground text-sm font-mono tabular-nums">{Math.round(constructor.currentPoints)} pts</span>
          <Badge className="bg-surface-3 border-border text-foreground/80 text-xs font-mono px-2">
            P50: {Math.round(constructor.projectedPoints.p50)}
          </Badge>
        </div>
      </div>

      <ProjectedPointsBar
        p10={constructor.projectedPoints.p10}
        p50={constructor.projectedPoints.p50}
        p90={constructor.projectedPoints.p90}
        color={constructor.teamColour}
      />

      <ProbabilityGrid
        color={constructor.teamColour}
        ready={ready}
        items={[
          {
            label: "Win title",
            value: Math.min((constructor.championProbability / maxChampionProb) * 100, 100),
            display: `${constructor.championProbability.toFixed(1)}%`,
          },
          {
            label: "Top 3",
            value: Math.min(constructor.top3Probability, 100),
            display: `${constructor.top3Probability.toFixed(1)}%`,
          },
          {
            label: "Top 5",
            value: Math.min(constructor.top5Probability, 100),
            display: `${constructor.top5Probability.toFixed(1)}%`,
          },
        ]}
      />
    </div>
  );
}
