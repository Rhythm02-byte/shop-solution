import { barWidth, type ChartRow } from "./report-chart-data";

// Two colours that stay apart for colour-blind readers and on white (checked with a validator).
const COLORS = ["#257de0", "#e07020"];

/**
 * Horizontal bars, one row per item (MAR-47). Every bar carries its value as text, so nothing
 * depends on colour or on hovering; hover and focus only add details.
 */
export function ReportChart({
  title,
  note,
  series,
  rows,
}: {
  title: string;
  note: string;
  series: string[];
  rows: ChartRow[];
}) {
  return (
    <figure className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-background)] p-[var(--space-3)]">
      <figcaption>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-[var(--color-muted)]">{note}</span>
      </figcaption>
      {series.length > 1 ? (
        <ul className="mt-[var(--space-2)] flex flex-wrap gap-[var(--space-3)] text-sm">
          {series.map((name, index) => (
            <li className="flex items-center gap-[var(--space-2)]" key={name}>
              <span
                aria-hidden="true"
                className="size-3 rounded-[2px]"
                style={{ background: COLORS[index] }}
              />
              {name}
            </li>
          ))}
        </ul>
      ) : null}
      <ul className="mt-[var(--space-3)] flex flex-col gap-[var(--space-2)]">
        {rows.map((row) => (
          <li
            className="group relative grid gap-x-[var(--space-3)] rounded-[var(--radius)] px-[var(--space-1)] py-[var(--space-1)] hover:bg-[var(--color-surface)] focus-visible:bg-[var(--color-surface)] sm:grid-cols-[11rem_1fr] sm:items-center"
            key={row.key}
            tabIndex={0}
          >
            <span className="truncate text-sm" title={row.name}>
              {row.name}
            </span>
            <span className="flex flex-col gap-[2px] border-l border-[var(--color-border)]">
              {row.bars.map((bar) => (
                <span
                  className="flex items-center gap-[var(--space-2)]"
                  key={bar.series}
                >
                  {/* The track leaves room for the value behind the longest bar. */}
                  <span className="flex min-w-0 flex-1 items-center gap-[var(--space-2)] pr-32">
                    <span
                      aria-hidden="true"
                      className="h-4 shrink-0 rounded-r-[4px]"
                      style={{
                        width: `${barWidth(bar.value, rows)}%`,
                        background: COLORS[bar.series],
                      }}
                    />
                    <span className="text-sm whitespace-nowrap tabular-nums">
                      {series.length > 1 ? (
                        <span className="sr-only">{series[bar.series]}: </span>
                      ) : null}
                      {bar.label}
                    </span>
                  </span>
                </span>
              ))}
            </span>
            <span className="pointer-events-none absolute top-1 right-1 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-background)] px-[var(--space-2)] py-[var(--space-1)] text-sm opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
              {row.details.join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
