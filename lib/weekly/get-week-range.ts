export type WeekMode = "current" | "previous";

export type WeekRange = {
  week_start: string;
  week_end: string;
  label: string;
  start: Date;
  end: Date;
};

function toDateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatShort(date: Date) {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function getWeekRange(mode: WeekMode = "current", now = new Date()): WeekRange {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const day = start.getDay() || 7;
  start.setDate(start.getDate() - day + 1);

  if (mode === "previous") {
    start.setDate(start.getDate() - 7);
  }

  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  return {
    week_start: toDateOnly(start),
    week_end: toDateOnly(end),
    label: `${formatShort(start)} – ${formatShort(end)}`,
    start,
    end,
  };
}
