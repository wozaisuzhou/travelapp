// 按每段的出发日期和时区算出抵达的当地时间，再看每一站能待几天、安排有没有问题。
// 没买票时抵达是一个范围（早班到晚班，转机再加等待）；填了机票上的抵达时间就按它算
const HOUR = 3_600_000;
const EARLIEST = '06:00';
const LATEST = '23:00';
const LATE = '21:00'; // 这之后才到，当天基本走不了
const TIRING_DAY = 10; // 同一天到又走，路上合计超过这么多小时就太赶了
const SIGHTS_PER_DAY = 4;

const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / (24 * HOUR));

// 某个时刻在某时区的当地日期和时间
export function localAt(utc, zone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(utc)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

// 当地时间比 UTC 早多少毫秒
const offset = (utc, zone) => {
  const local = localAt(utc, zone);
  return Date.parse(`${local.date}T${local.time}Z`) - Math.floor(utc / 60_000) * 60_000;
};

// 当地的日期和时间换算成 UTC（夏令时切换前后算两次）
export function toUtc(date, time, zone) {
  const guess = Date.parse(`${date}T${time}Z`);
  return guess - offset(guess - offset(guess, zone), zone);
}

// 第 i 段从第 i 个点出发、到第 i 站。dates/times/tickets 按段，zones 按路线上的点。
// leg.min / leg.max 是含转机的最短、最长小时数
export function planStays({ stops, legs, dates, times, tickets = [], zones, today }) {
  const arrivals = legs.map((leg, i) => {
    const booked = tickets[i]?.arriveDate;
    if (!booked && !dates[i]) return null;
    const moment = (utc) => ({ utc, ...localAt(utc, zones[i + 1]) });
    const depart = (time) => toUtc(dates[i], time, zones[i]);
    let early;
    let late;
    if (booked) early = late = moment(toUtc(booked, tickets[i].arriveTime || '12:00', zones[i + 1]));
    else {
      early = moment(depart(times[i] || EARLIEST) + (leg.min ?? leg.hours) * HOUR);
      late = moment(depart(times[i] || LATEST) + (leg.max ?? leg.hours) * HOUR);
    }
    const from = dates[i] ? depart(times[i] || '12:00') : early.utc;
    return { early, late, booked: !!booked, shift: (offset(early.utc, zones[i + 1]) - offset(from, zones[i])) / HOUR };
  });

  const stays = stops.map((stop, i) => {
    const inbound = legs[i];
    const outbound = legs[i + 1]; // 单程的最后一站没有下一段
    const eta = arrivals[i];
    const arrive = eta?.early.date ?? null;
    const leave = (outbound && dates[i + 1]) || null;
    const nights = arrive && leave ? between(arrive, leave) : null; // 最多几晚
    const fewest = nights === null ? null : between(eta.late.date, leave); // 坐晚班时几晚
    const sights = (stop.todo ?? []).filter((x) => x.kind === 'sight').length;
    const need = Math.ceil(sights / SIGHTS_PER_DAY); // 清单里的景点大约要几天

    const problems = [];
    if (nights !== null && nights < 0) problems.push({ type: 'order' });
    else if (fewest !== null && fewest < 0) problems.push({ type: 'maybeLate' });
    else if (nights === 0) {
      // 赶不赶得上：填了出发时间就按时间算（飞机提前 3 小时，其他 1 小时）
      const buffer = outbound.mode === 'plane' ? 3 : 1;
      const missed = times[i + 1] ? toUtc(leave, times[i + 1], zones[i + 1]) - eta.early.utc < buffer * HOUR : eta.early.time >= LATE;
      problems.push({ type: missed ? 'missed' : (inbound.min ?? inbound.hours) + outbound.hours > TIRING_DAY ? 'tooTight' : 'sameDay' });
    } else if (fewest === 0) problems.push({ type: 'maybeTight' });
    if (nights !== null && nights >= 0 && need > nights + 1) problems.push({ type: 'rushed', sights, days: need });
    return { stop, arrive, leave, nights, fewest: fewest === null ? null : Math.max(0, fewest), open: !outbound, problems };
  });

  const known = dates.filter(Boolean);
  const last = arrivals.at(-1);
  return {
    stays,
    arrivals,
    missing: legs.length - known.length, // 还有几段没填日期
    past: known.some((date) => date < today),
    // 从第一段出发到最后一段抵达
    total: known.length === legs.length && legs.length > 1 ? between(dates[0], last.late.date) + 1 : null,
  };
}
