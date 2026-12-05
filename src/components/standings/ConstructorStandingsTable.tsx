import type { ConstructorStanding } from "@/lib/types";
import type { SprintWinTallies } from "@/lib/stats/sprintWins";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import TeamLogo from "@/components/ui/TeamLogo";
import SprintWinsChip from "@/components/ui/SprintWinsChip";
import MedalPositionBadge from "@/components/standings/MedalPositionBadge";
import { getTeamColor } from "@/lib/constants/teams";

/** Constructors' championship table. */
export default function ConstructorStandingsTable({
  constructors,
  sprintWins,
}: {
  constructors: ConstructorStanding[];
  sprintWins?: SprintWinTallies | null;
}) {
  return (
        <div className="overflow-x-auto -mx-4 px-4">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-muted-foreground w-12">Pos</TableHead>
                <TableHead className="text-muted-foreground">Constructor</TableHead>
                <TableHead className="text-muted-foreground text-right">Wins</TableHead>
                <TableHead className="text-muted-foreground text-right">Pts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {constructors.map((c) => {
                const pos = parseInt(c.position, 10);
                const accentColor = getTeamColor(c.Constructor.name);
                return (
                  <TableRow key={c.Constructor.constructorId} className="border-border hover:bg-accent/40">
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
                        <TeamLogo team={c.Constructor.name} />
                        <span className="text-sm font-medium">{c.Constructor.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5 text-right text-muted-foreground text-sm font-mono tabular-nums">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <SprintWinsChip count={sprintWins?.constructors[c.Constructor.constructorId]} />
                        <span>{c.wins}</span>
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5 text-right font-bold font-mono tabular-nums">{c.points}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
  );
}
