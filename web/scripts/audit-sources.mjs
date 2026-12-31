// Offline integrity checks are deterministic. Network checks are an opt-in review queue.
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const online = process.argv.includes('--online');
const report = process.argv.find(s => s.startsWith('--report='))?.slice(9);
const filter = process.argv.find(s => s.startsWith('--host='))?.slice(7);
const sources = new Map();
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const load = name => server.ssrLoadModule('/src/data/' + name + '.ts');
function register(url, item, checkedAt) {
  const parsed = new URL(url);
  assert.equal(parsed.protocol, 'https:', item);
  parsed.hash = '';
  const entry = sources.get(parsed.href) ?? { items: [], oldest: undefined };
  entry.items.push(item);
  if (checkedAt && (!entry.oldest || entry.oldest > checkedAt)) entry.oldest = checkedAt;
  sources.set(parsed.href, entry);
}
try {
  const { ALL_PASSES } = await load('index');
  const { getPassBookingGuide } = await load('booking-channels');
  const { EXACT_FARE_ANCHORS } = await load('station-trip-engine');
  const { SOURCED_FARES } = await load('sourced-fares');
  const { ROUTE_FARE_REFERENCES } = await load('route-fare-references');
  const { LOCAL_SERVICES } = await load('travel-options');
  const { readDate } = await load('trip-calendar');
  const { STATION_BY_ID } = await load('map-topology');
  for (const p of ALL_PASSES) {
    const { officialLinks } = getPassBookingGuide(p);
    assert(officialLinks.length, p.id);
    for (const link of officialLinks) register(link.url, p.id);
  }
  const prices = { ...SOURCED_FARES, ...ROUTE_FARE_REFERENCES };
  assert.deepEqual(Object.keys(prices).sort(), Object.keys(EXACT_FARE_ANCHORS).sort());
  for (const [pair, fare] of [...Object.entries(prices), ...Object.entries(LOCAL_SERVICES)]) {
    const ids = pair.split('|');
    assert(ids.length === 2 && ids[0] < ids[1] && ids.every(id => STATION_BY_ID[id]), pair);
    assert(readDate(fare.checkedAt) && Date.parse(fare.checkedAt) <= Date.now() + 86400000, pair);
    assert(Number.isInteger(fare.jpy) && (fare.jpy > 0 || (fare.jpy === 0 && fare.modeLabel === '步行')), pair);
    register(fare.url, pair, fare.checkedAt);
  }
  console.log({ passes: ALL_PASSES.length, pairs: Object.keys(prices).length,
    alternatives: Object.keys(LOCAL_SERVICES).length, urls: sources.size });
} finally { await server.close(); }

async function inspect(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) {
      await res.body?.cancel();
      return { status: res.status, issue: [404, 410].includes(res.status) ? '失效' : '待复查' };
    }
    const pdf = /pdf/i.test(res.headers.get('content-type') ?? '');
    const bytes = Buffer.from(await res.arrayBuffer());
    const text = pdf ? '' : bytes.toString().replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const digest = createHash('sha256').update(pdf ? bytes : text).digest('hex');
    const flag = text.match(/販売終了|発売終了|発売を終了|運賃改定|料金改定|停止销售|停止发售|价格调整|页面不存在|ページが見つかりません|discontinued|no longer available/i);
    return { status: res.status, digest, issue: flag?.[0] ?? (!pdf && text.length < 50 ? '正文过短' : undefined) };
  } catch (error) { return { issue: error.cause?.code ?? error.name }; }
}
if (online) {
  const previous = report ? await readFile(report, 'utf8').then(JSON.parse).catch(e => {
    if (e.code !== 'ENOENT') throw e;
    return {};
  }) : {};
  const results = { ...previous };
  // Group by host so a single operator never receives simultaneous probes.
  const groups = new Map();
  for (const [url, source] of sources) {
    const host = new URL(url).hostname;
    if (filter ? host !== filter : host === 'transit.yahoo.co.jp') continue;
    if (!groups.has(host)) groups.set(host, []);
    groups.get(host).push([url, source]);
  }
  let count = 0, review = 0;
  const queue = groups.values();
  async function worker() {
    for (const group of queue) for (const [url, source] of group) {
      const item = await inspect(url);
      const changed = previous[url]?.digest && item.digest && item.digest !== previous[url].digest;
      const old = source.oldest && Date.now() - Date.parse(source.oldest) > 180 * 86400000;
      const issues = [item.issue, changed && '正文有变更', old && '核价超过 180 天'].filter(Boolean);
      results[url] = { ...item, digest: item.digest ?? previous[url]?.digest, issues, ...source };
      count++;
      if (issues.length) { review++; console.log(issues.join('、'), item.status ?? '', url, source.items.length); }
      if (group.length > 1) await new Promise(r => setTimeout(r, 350));
    }
  }
  await Promise.all(Array.from({length: 4}, worker));
  if (report) await writeFile(report, JSON.stringify(results, null, 2) + '\n');
  console.log({ checked: count, review });
}
