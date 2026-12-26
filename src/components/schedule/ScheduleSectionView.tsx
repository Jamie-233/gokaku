import { OfficialSourceLink } from "@/components/OfficialSourceLink";
import { hasStarted, isOver, type JstMoment, type ScheduleSection, type ScheduleValue } from "@/domain/examDates";
import type { ScheduleText } from "./scheduleText";

type ViewProps<S> = { section: S; now: JstMoment; schedule: ScheduleText };

const labelledCell =
  "max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-3 max-sm:before:max-w-1/2 max-sm:before:shrink-0 max-sm:before:text-start max-sm:before:text-xs max-sm:before:text-[var(--text-muted)] max-sm:before:content-[attr(data-label)]";

function signUpStyle(item: ScheduleValue, now: JstMoment): string | undefined {
  if (item.kind !== "signUp" || !hasStarted(item.from, now)) return undefined;
  if (isOver(item.until, now)) return "text-[var(--text-muted)]";
  return "box-decoration-clone rounded-lg bg-[var(--highlight-bg)] px-2 py-0.5 font-bold text-[var(--highlight-text)]";
}

function ScheduleTable({
  section,
  now,
  schedule,
  labelledBy,
}: ViewProps<Extract<ScheduleSection, { rows: unknown }>> & { labelledBy: string }) {
  const columns = section.columns.map((key, index) => ({
    key,
    label: schedule.text(`columns.${key}`),
    align: section.rows.some(({ cells }) => cells[index].kind === "yen") ? "sm:text-end" : "sm:text-start",
  }));
  const fitsOneLine = section.rows.every(({ cells }) => cells.length === 2 && cells[1].kind !== "signUp");

  return (
    <div className="card">
      <table role="table" aria-labelledby={labelledBy} className="w-full text-sm max-sm:block">
        <thead role="rowgroup" className="max-sm:sr-only">
          <tr role="row" className="text-xs text-[var(--text-muted)]">
            {columns.map(({ key, label, align }) => (
              <th key={key} scope="col" role="columnheader" className={`px-2 py-2.5 font-bold first:ps-4 last:pe-4 ${align}`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          role="rowgroup"
          className="divide-y divide-[var(--border-nav)] border-[var(--border-nav)] break-keep wrap-anywhere max-sm:block sm:border-t"
        >
          {section.rows.map(({ id, cells: [head, ...cells] }) => (
            <tr
              key={id}
              role="row"
              className={`max-sm:flex max-sm:p-4 ${fitsOneLine ? "max-sm:items-center max-sm:justify-between max-sm:gap-4" : "max-sm:flex-col max-sm:gap-1.5"}`}
            >
              <th scope="row" role="rowheader" className="text-start font-bold sm:py-3 sm:ps-4 sm:pe-2">
                {schedule.cell(head, section.year)}
              </th>
              {cells.map((item, index) => {
                const { key, label, align } = columns[index + 1];
                return (
                  <td
                    key={key}
                    role="cell"
                    data-label={label}
                    className={`tabular-nums text-[var(--text-secondary)] max-sm:text-end sm:px-2 sm:py-3 sm:last:pe-4 ${align} ${fitsOneLine ? "max-sm:whitespace-nowrap" : labelledCell}`}
                  >
                    <span>
                      <span className={signUpStyle(item, now)}>{schedule.cell(item, section.year)}</span>
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ScheduleSectionView({ section, now, schedule }: ViewProps<ScheduleSection>) {
  const titleId = `${section.key}-title`;
  const intro = schedule.optional(`sections.${section.key}.intro`);
  const note = schedule.optional(`sections.${section.key}.note`);

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className="text-lg font-bold tracking-tight text-balance">
        {schedule.text(`sections.${section.key}.title`)}
      </h2>
      {intro && <p className="text-sm leading-relaxed text-pretty text-[var(--text-secondary)]">{intro}</p>}
      {"rows" in section ? (
        <ScheduleTable section={section} now={now} schedule={schedule} labelledBy={titleId} />
      ) : (
        <ul className="card flex flex-wrap gap-2 p-4 text-sm font-semibold tabular-nums">
          {section.dates.map((day) => (
            <li key={day} className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1.5">
              {schedule.cell({ kind: "date", at: day }, section.year)}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-0.5">
        {note && <p className="text-sm leading-relaxed text-pretty text-[var(--text-secondary)]">{note}</p>}
        {section.link && (
          <span>
            <OfficialSourceLink {...section.link} compact />
          </span>
        )}
      </div>
    </section>
  );
}
