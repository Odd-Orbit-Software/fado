import { useId } from "react";
import { uiStyles as ui } from "./ui.tsx";

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export type DateParts = { day: string; month: string; year: string };

export const toParts = (date: string | null): DateParts => {
  const [year = "", month = "", day = ""] = (date ?? "").split("-");
  return { year, month: month.replace(/^0/, ""), day: day.replace(/^0/, "") };
};

/** Makes "1937", "1937-01" or "1937-01-16" from what the member typed. Throws a sentence for the member. */
export function toDate(parts: DateParts, name: string): string | null {
  const year = parts.year.trim();
  const day = parts.day.trim();
  if (year === "" && parts.month === "" && day === "") {
    return null;
  }
  if (!/^\d{4}$/.test(year)) {
    throw new Error(`Type the year of the ${name} as four figures, for example 1937.`);
  }
  if (day !== "" && parts.month === "") {
    throw new Error(`Choose the month of the ${name}, or remove the day.`);
  }
  if (day !== "" && !/^\d{1,2}$/.test(day)) {
    throw new Error(`Type the day of the ${name} as a number, for example 16.`);
  }
  // The month before a wrong day, for example 31 February.
  const monthName = MONTHS[Number(parts.month) - 1];
  if (day !== "" && monthName !== undefined) {
    const days = new Date(Date.UTC(Number(year), Number(parts.month), 0)).getUTCDate();
    if (Number(day) < 1 || Number(day) > days) {
      throw new Error(`${monthName} ${year} has ${days} days. Correct the day of the ${name}.`);
    }
  }
  return [year, parts.month, day]
    .filter((part) => part !== "")
    .map((part) => part.padStart(2, "0"))
    .join("-");
}

/** A date that can be only a year: the day and the month are optional. */
export function DateFields({
  legend,
  hint = "The year alone is enough.",
  value,
  onChange,
}: {
  legend: string;
  hint?: string;
  value: DateParts;
  onChange(value: DateParts): void;
}) {
  const id = useId();
  return (
    <fieldset className={ui.group}>
      <legend>{legend}</legend>
      <p className={ui.hint}>{hint}</p>
      <div className={ui.dateRow}>
        <div>
          <label className={ui.smallLabel} htmlFor={`${id}-day`}>
            Day
          </label>
          <input
            className={ui.field}
            id={`${id}-day`}
            inputMode="numeric"
            maxLength={2}
            value={value.day}
            onChange={(event) => onChange({ ...value, day: event.target.value })}
          />
        </div>
        <div>
          <label className={ui.smallLabel} htmlFor={`${id}-month`}>
            Month
          </label>
          <select
            className={`${ui.field} ${ui.select}`}
            id={`${id}-month`}
            value={value.month}
            onChange={(event) => onChange({ ...value, month: event.target.value })}
          >
            <option value="">Not known</option>
            {MONTHS.map((month, index) => (
              <option key={month} value={index + 1}>
                {month}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={ui.smallLabel} htmlFor={`${id}-year`}>
            Year
          </label>
          <input
            className={ui.field}
            id={`${id}-year`}
            inputMode="numeric"
            maxLength={4}
            value={value.year}
            onChange={(event) => onChange({ ...value, year: event.target.value })}
          />
        </div>
      </div>
    </fieldset>
  );
}
