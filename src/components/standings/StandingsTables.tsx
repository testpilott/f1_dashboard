"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { DriverStanding, ConstructorStanding } from "@/lib/types";
import { fetchJson } from "@/lib/api/clientFetch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DriverForm } from "@/lib/stats/form";
import StandingsSkeleton from "@/components/standings/StandingsSkeleton";
import DriverSeasonDialog from "@/components/standings/DriverSeasonDialog";
import DriverStandingsTable from "@/components/standings/DriverStandingsTable";
import ConstructorStandingsTable from "@/components/standings/ConstructorStandingsTable";
import type { SprintWinTallies } from "@/lib/stats/sprintWins";

// ─── Types ────────────────────────────────────────────────────────────────────

type StandingsData = {
  drivers: DriverStanding[];
  constructors: ConstructorStanding[];
  /** Optional enrichment; absent/null when sprint results are unavailable. */
  sprintWins?: SprintWinTallies | null;
};

// ─── Fetchers ─────────────────────────────────────────────────────────────────

async function fetchStandings(season = "current") {
  return fetchJson<StandingsData>(`/api/standings?season=${season}`);
}

async function fetchForm(season = "current") {
  return fetchJson<{ form: Record<string, DriverForm> }>(`/api/form?season=${season}`);
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function StandingsTables({
  season = "current",
  initialData,
}: {
  season?: string;
  initialData?: StandingsData;
}) {
  const [selectedDriver, setSelectedDriver] = useState<DriverStanding | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["standings", season],
    queryFn: () => fetchStandings(season),
    initialData,
  });

  const { data: formData } = useQuery({
    queryKey: ["driver-form", season],
    queryFn: () => fetchForm(season),
    staleTime: 5 * 60 * 1000,
  });
  const form = formData?.form ?? {};

  function openDriver(d: DriverStanding) {
    setSelectedDriver(d);
    setDialogOpen(true);
  }

  return (
    <>
      <Tabs defaultValue="drivers" className="w-full">
        <TabsList className="mb-4 bg-surface-2">
          <TabsTrigger value="drivers" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Drivers
          </TabsTrigger>
          <TabsTrigger value="constructors" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Constructors
          </TabsTrigger>
        </TabsList>

        <TabsContent value="drivers">
          {isLoading && <StandingsSkeleton />}
          {isError && <p className="text-muted-foreground text-sm">Failed to load standings.</p>}
          {!isLoading && !isError && !data?.drivers.length && (
            <p className="text-muted-foreground text-sm">No standings available yet.</p>
          )}
          {data && (
            <DriverStandingsTable
              drivers={data.drivers}
              form={form}
              sprintWins={data.sprintWins}
              selectedDriverId={dialogOpen ? selectedDriver?.Driver.driverId ?? null : null}
              onSelect={openDriver}
            />
          )}
        </TabsContent>

        <TabsContent value="constructors">
          {isLoading && <StandingsSkeleton />}
          {isError && <p className="text-muted-foreground text-sm">Failed to load standings.</p>}
          {!isLoading && !isError && !data?.constructors.length && (
            <p className="text-muted-foreground text-sm">No constructor standings available yet.</p>
          )}
          {data && (
            <ConstructorStandingsTable constructors={data.constructors} sprintWins={data.sprintWins} />
          )}
        </TabsContent>
      </Tabs>

      <DriverSeasonDialog
        driver={selectedDriver}
        season={season}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setSelectedDriver(null);
        }}
      />
    </>
  );
}
