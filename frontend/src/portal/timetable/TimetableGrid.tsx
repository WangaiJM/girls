// A week grid: one row per period (breaks span the whole row), one column per day.
// The page decides what goes in each lesson cell, so the same grid is used for viewing and editing.
import type { ReactNode } from "react";
import type { Period } from "../../api/types";
import { days } from "./timetableOptions";

type Props = {
  periods: Period[];
  renderLesson: (day: number, period: Period) => ReactNode;
};

const TimetableGrid = ({ periods, renderLesson }: Props) => (
  <div className="portal-table-wrap">
    <table className="portal-table timetable">
      <thead>
        <tr>
          <th>Time</th>
          {days.map((d) => (
            <th key={d.value}>{d.name}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {periods.map((p) => (
          <tr key={p.id} className={p.isBreak ? "timetable__break" : undefined}>
            <th scope="row">
              {p.name}
              <br />
              <small>{p.start}–{p.end}</small>
            </th>
            {p.isBreak ? (
              <td colSpan={days.length}>{p.name}</td>
            ) : (
              days.map((d) => <td key={d.value}>{renderLesson(d.value, p)}</td>)
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default TimetableGrid;
