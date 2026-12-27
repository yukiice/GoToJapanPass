// Japan Cabinet Office, https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv
// Observed and citizens' holidays included. Treat Japanese dates as civil
// calendar days regardless of the time zone of the browser planning the trip.
const holidays: Record<string, string> = {
  2026: '01-01 01-12 02-11 02-23 03-20 04-29 05-03 05-04 05-05 05-06 07-20 08-11 09-21 09-22 09-23 10-12 11-03 11-23',
  2027: '01-01 01-11 02-11 02-23 03-21 03-22 04-29 05-03 05-04 05-05 07-19 08-11 09-20 09-23 10-11 11-03 11-23',
};

export function readDate(value: unknown) {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return undefined;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) && d.toISOString().startsWith(value) ? value : undefined;
}

export function travelDate(start: string | undefined, day: number) {
  if (!start || !readDate(start)) return undefined;
  return new Date(Date.parse(start) + (day - 1) * 86400000).toISOString().slice(0, 10);
}

export function dayInfo(date: string) {
  const weekday = new Date(date).getUTCDay();
  const known = holidays[date.slice(0, 4)];
  const holiday = !!known && known.split(' ').includes(date.slice(5));
  const weekend = weekday === 0 || weekday === 6;
  return { holiday, weekend, label: date.slice(5) + ' 周' + '日一二三四五六'[weekday] +
    (holiday ? ' · 日本假日' : !known ? ' · 假日未收录' : '') };
}

export function discountDay(passId: string, date?: string) {
  if (!date) return false;
  const { holiday, weekend } = dayInfo(date);
  const monthDay = date.slice(5);
  return holiday || weekend || (passId === 'sapporo-subway-day' && (monthDay >= '12-29' || monthDay <= '01-03'));
}

export function readTime(value: unknown) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}

export function tripMinute(day: number, time?: string) {
  return (day - 1) * 1440 + (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : 0);
}
