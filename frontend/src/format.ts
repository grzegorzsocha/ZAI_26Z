import { format, parseISO } from "date-fns";
import { pl } from "date-fns/locale";

export function formatTimestamp(iso: string): string {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return format(date, "dd.MM.yyyy, HH:mm:ss", { locale: pl });
}

export function toDatetimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 }).format(value);
}
