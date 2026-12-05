"use client";

import { useQuery } from "@tanstack/react-query";
import type { ChampionshipProjection } from "@/lib/types";
import { fetchJson } from "@/lib/api/clientFetch";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DriverProjectionRow, ConstructorProjectionRow } from "@/components/projections/ProjectionRows";
import { useUrlTab } from "@/hooks/useUrlTab";

type ProjectionsUnavailable = { available: false; reason?: string };
type ProjectionsResponse = ChampionshipProjection | ProjectionsUnavailable;

const PROJECTION_VIEWS = ["drivers", "constructors"] as const;

function isAvailable(data: ProjectionsResponse | undefined): data is ChampionshipProjection {
  return !!data && Array.isArray((data as ChampionshipProjection).drivers);
}

async function fetchProjections(): Promise<ProjectionsResponse> {
  return fetchJson<ProjectionsResponse>("/api/projections");
}

export default function ProjectionsPage() {
  const [activeView, onViewChange] = useUrlTab("view", PROJECTION_VIEWS, "drivers");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["projections"],
    queryFn: fetchProjections,
    staleTime: 24 * 60 * 60 * 1000, // 24 hours — matches the server-side daily cache
  });

  const available = isAvailable(data);
  const projection = available ? data : undefined;
  const unavailableReason =
    !available && data && "reason" in data ? data.reason : undefined;

  // Guard against division-by-zero: if every driver has 0% win probability
  // (e.g. season not started), use 1 so bars render at 0% rather than NaN.
  const maxWinProb = Math.max(projection?.drivers[0]?.winProbability ?? 0, 1);
  const maxChampionProb = Math.max(projection?.constructors[0]?.championProbability ?? 0, 1);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Championship Projections</h1>
        {projection && (
          <p className="text-muted-foreground text-sm mt-1">
            {projection.totalSimulations.toLocaleString()} Monte Carlo simulations ·{" "}
            {projection.remainingRaces} race weekends remaining
            {typeof projection.remainingSprintWeekends === "number"
              ? ` (${projection.remainingSprintWeekends} sprint weekends)`
              : ""} · generated{" "}
            {new Date(projection.generatedAt).toLocaleTimeString()}
          </p>
        )}
      </div>

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <div className="flex items-center gap-3 py-8">
          <p className="text-muted-foreground text-sm">Failed to compute projections.</p>
          <button onClick={() => refetch()} className="text-xs text-primary hover:underline">
            Retry
          </button>
        </div>
      )}

      {!isLoading && !isError && !available && data && (
        <div className="flex items-center gap-3 py-8">
          <p className="text-muted-foreground text-sm">
            {unavailableReason ?? "Projections are warming up — check back shortly."}
          </p>
          <button onClick={() => refetch()} className="text-xs text-primary hover:underline">
            Retry
          </button>
        </div>
      )}

      {projection && (
        <Tabs value={activeView} onValueChange={onViewChange} className="w-full">
          <TabsList className="mb-4 bg-surface-2">
            <TabsTrigger value="drivers" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              Drivers
            </TabsTrigger>
            <TabsTrigger value="constructors" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              Constructors
            </TabsTrigger>
          </TabsList>

          <TabsContent value="drivers">
            <div className="space-y-3">
              {projection.drivers.map((driver) => (
                <DriverProjectionRow key={driver.driverId} driver={driver} maxWinProb={maxWinProb} />
              ))}
            </div>
          </TabsContent>

          <TabsContent value="constructors">
            {projection.constructors.length === 0 ? (
              <p className="text-muted-foreground text-sm py-2">No constructor projections available yet.</p>
            ) : (
              <div className="space-y-3">
                {projection.constructors.map((constructor) => (
                  <ConstructorProjectionRow
                    key={constructor.constructorId}
                    constructor={constructor}
                    maxChampionProb={maxChampionProb}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}

      <div className="mt-6 p-4 rounded-lg bg-surface-2 border border-border">
        <h3 className="text-sm font-semibold mb-2">About the model</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Projections use a Monte Carlo simulation that runs {(10_000).toLocaleString()} race simulations
          for each remaining round. Each driver&apos;s expected finish is drawn from a normal
          distribution centred on their season average, with realistic variance. Points are awarded
          per the current scoring system (25-18-15…, sprints 8-7-6…). There is no fastest-lap bonus
          point (abolished from 2025).
          Sprint weekends run both a sprint and main race simulation. Percentile bands (P10–P90)
          show the range of plausible final championship points.
        </p>
      </div>
    </div>
  );
}
