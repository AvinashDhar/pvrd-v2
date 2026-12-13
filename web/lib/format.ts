export function formatINR(value: number | string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function productCount(count: number) {
  return `${count} ${count === 1 ? "product" : "products"}`;
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN").format(value);
}

export function formatDate(value: string | Date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function parseDbDate(value: string | Date | null | undefined) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = value.includes("T") ? value : value.replace(" ", "T");
  const zoned = /Z$|[+-]\d{2}:\d{2}$/.test(text) ? text : `${text}Z`;
  const date = new Date(zoned);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatRelativeTime(value: string | Date, now = new Date()) {
  const then = parseDbDate(value);
  if (!then) return "";
  const delta = now.getTime() - then.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (delta < minute) return "Just now";
  if (delta < hour) {
    const count = Math.floor(delta / minute);
    return `${count} ${count === 1 ? "minute" : "minutes"} ago`;
  }
  if (delta < day) {
    const count = Math.floor(delta / hour);
    return `${count} ${count === 1 ? "hour" : "hours"} ago`;
  }
  if (delta < 7 * day) {
    const count = Math.floor(delta / day);
    return `${count} ${count === 1 ? "day" : "days"} ago`;
  }
  return formatDate(then);
}

export function formatDateTime(value: string | Date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
