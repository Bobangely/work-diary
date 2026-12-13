// WDDates — local date keys (YYYY-MM-DD) and Thai formatting.
const WDDates = (() => {
  const MONTH_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const MONTH_LONG = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const DAY_SHORT = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  const DAY_LONG = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const pad = (n) => String(n).padStart(2, '0');

  function toISO(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }
  function parts(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return { y, m0: m - 1, d };
  }
  function parseISO(iso) {
    const { y, m0, d } = parts(iso);
    return new Date(y, m0, d);
  }
  const today = () => toISO(new Date());
  function addDays(iso, n) {
    const { y, m0, d } = parts(iso);
    return toISO(new Date(y, m0, d + n));
  }
  function diffDays(a, b) {
    const pa = parts(a), pb = parts(b);
    return Math.round((Date.UTC(pb.y, pb.m0, pb.d) - Date.UTC(pa.y, pa.m0, pa.d)) / 86400000);
  }
  const weekday = (iso) => parseISO(iso).getDay();
  function weekStart(iso) {
    return addDays(iso, -((weekday(iso) + 6) % 7));
  }
  function weekRange(iso) {
    const start = weekStart(iso);
    const days = [];
    for (let i = 0; i < 7; i++) days.push(addDays(start, i));
    return { start, end: days[6], days };
  }
  // the calendar and the week box run Sunday to Saturday; weekStart stays Monday, as the weekly summary is kept by it
  function calendarWeek(iso) {
    const start = addDays(iso, -weekday(iso));
    const days = [];
    for (let i = 0; i < 7; i++) days.push(addDays(start, i));
    return { start, end: days[6], days };
  }
  function monthGrid(year, month0) {
    const first = toISO(new Date(year, month0, 1));
    const { start } = calendarWeek(first);
    const out = [];
    for (let i = 0; i < 42; i++) out.push(addDays(start, i));
    return out;
  }
  const thaiMonthShort = (m0) => MONTH_SHORT[m0];
  const thaiMonthLong = (m0) => MONTH_LONG[m0];
  const thaiDayShort = (iso) => DAY_SHORT[weekday(iso)];
  const thaiYear = (y) => y + 543;

  function formatThai(iso, opts = {}) {
    const { y, m0, d } = parts(iso);
    if (opts.long) {
      const base = d + ' ' + MONTH_LONG[m0] + ' ' + thaiYear(y);
      return opts.weekday ? 'วัน' + DAY_LONG[weekday(iso)] + 'ที่ ' + base : base;
    }
    const base = d + ' ' + MONTH_SHORT[m0] + ' ' + thaiYear(y);
    return opts.weekday ? DAY_SHORT[weekday(iso)] + '. ' + base : base;
  }
  function formatThaiRange(startIso, endIso) {
    const a = parts(startIso), b = parts(endIso);
    if (a.y !== b.y) return formatThai(startIso) + ' – ' + formatThai(endIso);
    if (a.m0 !== b.m0) return a.d + ' ' + MONTH_SHORT[a.m0] + ' – ' + formatThai(endIso);
    return a.d + ' – ' + formatThai(endIso);
  }
  function isWeekend(iso) {
    const w = weekday(iso);
    return w === 0 || w === 6;
  }
  return {
    toISO, parseISO, today, addDays, diffDays, weekStart, weekRange, calendarWeek, monthGrid,
    thaiMonthShort, thaiMonthLong, thaiDayShort, thaiYear, formatThai, formatThaiRange, isWeekend,
  };
})();
if (typeof module !== 'undefined') module.exports = WDDates;
