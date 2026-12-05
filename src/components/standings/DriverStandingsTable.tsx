import type { DriverStanding } from "@/lib/types";
import type { DriverForm } from "@/lib/stats/form";
import type { SprintWinTallies } from "@/lib/stats/sprintWins";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import TeamLogo from "@/components/ui/TeamLogo";
import SprintWinsChip from "@/components/ui/SprintWinsChip";
import FormChip from "@/components/standings/FormChip";
import MedalPositionBadge from "@/components/standings/MedalPositionBadge";
import { getTeamColor } from "@/lib/constants/teams";

/**
 * Drivers' championship table. Rows are keyboard-activatable and open the
 * driver's season dialog via `onSelect`; the parent owns that state.
 */
export default function DriverStandingsTable({
  drivers,
  form,
  sprintWins,
  selectedDriverId,
  onSelect,
}: {
  drivers: DriverStanding[];
  form: Record<string, DriverForm>;
  sprintWins?: SprintWinTallies | null;
  /** Highlighted row (the driver whose dialog is open), or null. */
  selectedDriverId: string | null;
  onSelect: (driver: DriverStanding) => void;
}) {
  return (
        <div className="overflow-x-auto -mx-4 px-4">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-muted-foreground w-12">Pos</TableHead>
                <TableHead className="text-muted-foreground">Driver</TableHead>
                <TableHead className="text-muted-foreground">Team</TableHead>
                <TableHead className="text-muted-foreground">Form</TableHead>
                <TableHead className="text-muted-foreground text-right">Wins</TableHead>
                <TableHead className="text-muted-foreground text-right">Pts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drivers.map((d) => {
                const pos = parseInt(d.position, 10);
                const team = d.Constructors[0]?.name ?? "Unknown";
                const accentColor = getTeamColor(team);
                const isSelected = selectedDriverId === d.Driver.driverId;
                return (
                  <TableRow
                    key={d.Driver.driverId}
                    role="button"
                    tabIndex={0}
                    className={`border-border cursor-pointer transition-colors ${isSelected ? "bg-accent/60" : "hover:bg-accent/40"}`}
                    onClick={() => onSelect(d)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelect(d);
                      }
                    }}
                    aria-label={`View ${d.Driver.givenName} ${d.Driver.familyName} season stats`}
                  >
                    <TableCell className="py-2.5">
                      <MedalPositionBadge pos={pos} />
                    </TableCell>
                    <TableCell className="py-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="shrink-0 w-1 h-5 rounded-sm"
                          style={{ backgroundColor: accentColor }}
                          aria-hidden="true"
                        />
                        <TeamLogo team={team} />
                        <span className="font-mono text-xs text-muted-foreground w-8 shrink-0 tabular-nums">{d.Driver.code}</span>
                        <span className="text-sm font-medium">
                          {d.Driver.givenName} {d.Driver.familyName}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5 text-muted-foreground text-sm">{team}</TableCell>
                    <TableCell className="py-2.5">
                      <FormChip form={form[d.Driver.driverId]} />
                    </TableCell>
                    <TableCell className="py-2.5 text-right text-muted-foreground text-sm font-mono tabular-nums">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <SprintWinsChip count={sprintWins?.drivers[d.Driver.driverId]} />
                        <span>{d.wins}</span>
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5 text-right font-bold font-mono tabular-nums">{d.points}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
  );
}
