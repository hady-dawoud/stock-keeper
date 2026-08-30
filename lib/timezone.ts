export const APP_TIME_ZONE = "Africa/Cairo";

const appDateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE
});

const appDateTimeLocalFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: APP_TIME_ZONE
});

const appOffsetFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: APP_TIME_ZONE,
  timeZoneName: "longOffset"
});

type LocalDateTimeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

function formatterPartMap(formatter: Intl.DateTimeFormat, date: Date) {
  return Object.fromEntries(
    formatter.formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );
}

function localDateTimeParts(date: Date): LocalDateTimeParts {
  const parts = formatterPartMap(appDateTimeLocalFormatter, date);

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute)
  };
}

function timezoneOffsetMinutes(date: Date) {
  const timezoneName = formatterPartMap(appOffsetFormatter, date).timeZoneName;
  const match = /^GMT(?:(\+|-)(\d{1,2})(?::(\d{2}))?)?$/.exec(timezoneName);

  if (!match) {
    throw new Error(`Unsupported timezone offset: ${timezoneName}`);
  }

  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const offset = hours * 60 + minutes;

  return match[1] === "-" ? -offset : offset;
}

function parseLocalDateTime(value: string): LocalDateTimeParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);

  if (!match) {
    throw new Error("Enter a valid transaction date.");
  }

  const parts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5])
  };
  const candidate = new Date(Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute
  ));

  if (
    candidate.getUTCFullYear() !== parts.year
    || candidate.getUTCMonth() !== parts.month - 1
    || candidate.getUTCDate() !== parts.day
    || candidate.getUTCHours() !== parts.hour
    || candidate.getUTCMinutes() !== parts.minute
  ) {
    throw new Error("Enter a valid transaction date.");
  }

  return parts;
}

function padDatePart(value: number, size: number) {
  return String(value).padStart(size, "0");
}

export function formatAppDate(value: string) {
  return appDateFormatter.format(new Date(value));
}

export function getAppDateTimeLocalValue(date = new Date()) {
  const parts = localDateTimeParts(date);
  const datePart = [padDatePart(parts.year, 4), padDatePart(parts.month, 2), padDatePart(parts.day, 2)].join("-");
  const timePart = [padDatePart(parts.hour, 2), padDatePart(parts.minute, 2)].join(":");

  return `${datePart}T${timePart}`;
}

export function parseAppDateTime(value: string) {
  const parts = parseLocalDateTime(value);
  const wallTimeMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute
  );
  let utcTimeMs = wallTimeMs;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const nextUtcTimeMs = wallTimeMs - timezoneOffsetMinutes(new Date(utcTimeMs)) * 60_000;
    if (nextUtcTimeMs === utcTimeMs) {
      return new Date(utcTimeMs).toISOString();
    }
    utcTimeMs = nextUtcTimeMs;
  }

  return new Date(utcTimeMs).toISOString();
}

export function parseAppDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());

  if (!match) {
    throw new Error("Enter a valid expiry date.");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const candidate = new Date(Date.UTC(year, month - 1, day));

  if (
    candidate.getUTCFullYear() !== year
    || candidate.getUTCMonth() !== month - 1
    || candidate.getUTCDate() !== day
  ) {
    throw new Error("Enter a valid expiry date.");
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function formatAppDateOnly(value: string, locale: string = "en-US") {
  const trimmedValue = value.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedValue);
  const date = dateOnlyMatch
    ? new Date(Date.UTC(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3]),
      12
    ))
    : new Date(trimmedValue);

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: APP_TIME_ZONE
  }).format(date);
}

export function getAppDateValue(date = new Date()) {
  const parts = localDateTimeParts(date);
  return [padDatePart(parts.year, 4), padDatePart(parts.month, 2), padDatePart(parts.day, 2)].join("-");
}
