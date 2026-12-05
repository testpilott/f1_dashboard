import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DriverStandingsTable from "@/components/standings/DriverStandingsTable";
import ConstructorStandingsTable from "@/components/standings/ConstructorStandingsTable";
import {
  makeConstructor,
  makeConstructorStanding,
  makeDriver,
  makeDriverStanding,
} from "@/test/fixtures";

const verstappen = makeDriverStanding({
  position: "1",
  points: "250",
  wins: "4",
  Driver: makeDriver({ driverId: "max_verstappen", code: "VER", givenName: "Max", familyName: "Verstappen" }),
  Constructors: [makeConstructor({ constructorId: "red_bull", name: "Red Bull Racing" })],
});
const norris = makeDriverStanding({
  position: "2",
  points: "200",
  wins: "2",
  Driver: makeDriver({ driverId: "norris", code: "NOR", givenName: "Lando", familyName: "Norris" }),
  Constructors: [makeConstructor({ constructorId: "mclaren", name: "McLaren" })],
});

describe("<DriverStandingsTable />", () => {
  it("calls onSelect with the clicked driver", () => {
    const onSelect = vi.fn();
    render(
      <DriverStandingsTable drivers={[verstappen, norris]} form={{}} selectedDriverId={null} onSelect={onSelect} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /view lando norris season stats/i }));
    expect(onSelect).toHaveBeenCalledWith(norris);
  });

  it("activates a row from the keyboard (Enter and Space)", () => {
    const onSelect = vi.fn();
    render(
      <DriverStandingsTable drivers={[verstappen]} form={{}} selectedDriverId={null} onSelect={onSelect} />,
    );
    const row = screen.getByRole("button", { name: /view max verstappen season stats/i });
    fireEvent.keyDown(row, { key: "Enter" });
    fireEvent.keyDown(row, { key: " " });
    fireEvent.keyDown(row, { key: "a" });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("highlights only the selected driver's row", () => {
    render(
      <DriverStandingsTable
        drivers={[verstappen, norris]}
        form={{}}
        selectedDriverId="norris"
        onSelect={() => undefined}
      />,
    );
    expect(screen.getByRole("button", { name: /lando norris/i })).toHaveClass("bg-accent/60");
    expect(screen.getByRole("button", { name: /max verstappen/i })).not.toHaveClass("bg-accent/60");
  });

  it("shows sprint wins as a chip beside the untouched race-win count", () => {
    render(
      <DriverStandingsTable
        drivers={[verstappen]}
        form={{}}
        sprintWins={{ drivers: { max_verstappen: 3 }, constructors: {} }}
        selectedDriverId={null}
        onSelect={() => undefined}
      />,
    );
    expect(screen.getByLabelText("3 sprint wins")).toHaveTextContent("3S");
    expect(screen.getByText("4")).toBeInTheDocument();
  });
});

describe("<ConstructorStandingsTable />", () => {
  it("renders each constructor with its points and wins", () => {
    render(
      <ConstructorStandingsTable
        constructors={[
          makeConstructorStanding({
            position: "1",
            points: "500",
            wins: "6",
            Constructor: makeConstructor({ constructorId: "mercedes", name: "Mercedes" }),
          }),
        ]}
      />,
    );
    expect(screen.getByText("Mercedes")).toBeInTheDocument();
    expect(screen.getByText("500")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
    expect(screen.queryByLabelText(/sprint win/i)).not.toBeInTheDocument();
  });
});
