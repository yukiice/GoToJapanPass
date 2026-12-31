import { createServer } from 'vite';

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`[VERIFY FAILED] ${msg}`);
  }
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const data = await server.ssrLoadModule('/src/data/index.ts');
  const topo = await server.ssrLoadModule('/src/data/map-topology.ts');
  const cov = await server.ssrLoadModule('/src/data/pass-map-coverage.ts');
  const bk = await server.ssrLoadModule('/src/data/booking-channels.ts');
  const perks = await server.ssrLoadModule('/src/data/pass-perks.ts');
  const exchange = await server.ssrLoadModule('/src/data/exchange-counters.ts');
  const engine = await server.ssrLoadModule('/src/data/station-trip-engine.ts');
  const planner = await server.ssrLoadModule('/src/data/trip-planner.ts');

  // 1. Core counts
  assert(data.ALL_PASSES.length === 84, `Expected 84 passes, got ${data.ALL_PASSES.length}`);
  assert(topo.MAP_STATIONS.length === 814, `Expected 814 stations, got ${topo.MAP_STATIONS.length}`);
  assert(topo.MAP_CORRIDORS.length === 273, `Expected 273 corridors, got ${topo.MAP_CORRIDORS.length}`);

  // 2. Duplicate station IDs, broken corridor refs, orphan stations
  const stationIds = new Set();
  const dups = [];
  for (const st of topo.MAP_STATIONS) {
    if (stationIds.has(st.id)) dups.push(st.id);
    stationIds.add(st.id);
  }
  assert(dups.length === 0, `Duplicate station IDs: ${dups.join(', ')}`);

  const usedStations = new Set();
  const brokenRefs = [];
  const mixedOperators = [];
  for (const c of topo.MAP_CORRIDORS) {
    if (c.operator.includes('/') || c.operator.includes('+')) {
      mixedOperators.push(`${c.id}(${c.operator})`);
    }
    for (const sid of c.stationIds) {
      if (!stationIds.has(sid)) brokenRefs.push(`${c.id}:${sid}`);
      usedStations.add(sid);
    }
  }
  assert(brokenRefs.length === 0, `Broken corridor station refs: ${brokenRefs.join(', ')}`);
  assert(mixedOperators.length === 0, `Mixed-operator corridors found: ${mixedOperators.join(', ')}`);

  const orphans = topo.MAP_STATIONS.filter((st) => !usedStations.has(st.id)).map((st) => st.id);
  assert(orphans.length === 0, `Orphan stations: ${orphans.join(', ')}`);

  // 3. Pass map coverage integrity & duplicate refs within same list
  const badCov = [];
  const dupCov = [];
  for (const [pid, pc] of Object.entries(cov.PASS_MAP_COVERAGE)) {
    const groups = [
      ['included', pc.included],
      ['surcharge', pc.surcharge || []],
      ['specialSurcharge', pc.specialSurcharge || []],
      ['excludedWarning', pc.excludedWarning || []],
    ];
    for (const [gname, list] of groups) {
      const seen = new Set();
      for (const cid of list) {
        if (!topo.CORRIDOR_BY_ID[cid]) badCov.push(`${pid}:${gname}:${cid}`);
        if (seen.has(cid)) dupCov.push(`${pid}:${gname}:${cid}`);
        seen.add(cid);
      }
    }
  }
  assert(badCov.length === 0, `Bad pass coverage refs: ${badCov.join(', ')}`);
  assert(dupCov.length === 0, `Duplicate pass coverage refs: ${dupCov.join(', ')}`);

  // 4. Booking channels HTTPS links
  const missingBk = data.ALL_PASSES.filter(
    (p) => !bk.getPassBookingGuide(p).officialLinks[0]?.url?.startsWith('https://')
  ).map((p) => p.id);
  assert(missingBk.length === 0, `Missing booking HTTPS links: ${missingBk.join(', ')}`);

  // 5. Exchange points reference valid station IDs
  const badExchange = Object.keys(exchange.EXCHANGE_POINTS_BY_STATION).filter(
    (sid) => !stationIds.has(sid)
  );
  assert(badExchange.length === 0, `Invalid exchange point station IDs: ${badExchange.join(', ')}`);

  // 6. Short-hop routing guard: oshiage -> shibuya must use subway (not shinkansen)
  const shortLegs = engine.buildLegsFromStopSequence([
    { stationId: 'oshiage', day: 1 },
    { stationId: 'shibuya', day: 1 },
  ]);
  assert(shortLegs.length === 1, 'Expected 1 leg for oshiage -> shibuya');
  const shortLeg = shortLegs[0];
  assert(
    !shortLeg.modeLabel.includes('新干线'),
    `oshiage -> shibuya wrongly routed via shinkansen: ${shortLeg.modeLabel}`
  );
  assert(
    shortLeg.modeLabel.includes('半藏门线') && shortLeg.oneWayJpy === 260,
    `oshiage -> shibuya expected 半藏门线 ¥260, got ${shortLeg.modeLabel} ¥${shortLeg.oneWayJpy}`
  );

  // 7. All MAP_STOP_PRESETS evaluate cleanly & Tokyo 6-day hybrid recommends JR Tokyo Wide + Tokyo Subway
  const presetResults = [];
  const family = { adults: 1, children: 1 };
  let estimatedLegs = 0;
  let fixedPricePresets = 0;
  for (const preset of engine.MAP_STOP_PRESETS) {
    const legs = engine.buildLegsFromStopSequence(preset.stops);
    const ev = engine.evaluateCustomStationTrip(legs, preset.tripDays);
    const group = engine.evaluateCustomStationTrip(legs, preset.tripDays, family);
    assert(group.cashTotalJpy === group.dailyPace.reduce((n, day) => n + day.totalCashJpy, 0) &&
      group.cashTotalJpy === legs.reduce((n, l) => n + (l.oneWayJpy + engine.childFare(l)) * l.count, 0),
      'Family day totals disagree for ' + preset.id);
    assert(group.plans.every((plan, i) =>
      (!i || group.plans[i - 1].totalCostJpy <= plan.totalCostJpy) &&
      plan.totalCostJpy + plan.savingJpy === group.cashTotalJpy &&
      plan.passCostJpy + plan.uncoveredCashJpy + plan.surchargeJpy === plan.totalCostJpy &&
      plan.legBreakdown.reduce((n, b) => n + b.cashJpy + b.surchargeJpy, plan.passCostJpy) === plan.totalCostJpy),
      'Family breakdown or ranking error for ' + preset.id);
    assert(ev.cashTotalJpy > 0, `Preset ${preset.id} has cashTotalJpy <= 0`);
    assert(ev.dailyPace.length > 0, `Preset ${preset.id} has empty dailyPace`);
    assert(legs.length === preset.stops.length - 1 && legs.every(l => l.routeSteps.length),
      'Invalid preset route ' + preset.id);
    assert((ev.bestPlan?.savingJpy ?? 0) === Math.max(0, ...ev.plans.map(p => p.savingJpy)),
      'Unexpected savings for ' + preset.id);
    for (const plan of ev.plans) {
      assert(plan.totalCostJpy === plan.passCostJpy + plan.uncoveredCashJpy + plan.surchargeJpy &&
        plan.totalCostJpy + plan.savingJpy === ev.cashTotalJpy, 'Plan accounting ' + preset.id);
    }
    if (preset.id === 'preset-tokyo-6d-combo') {
      assert(ev.bestPlan && ev.bestPlan.savingJpy > 0, 'Tokyo 6d preset should have saving > 0');
      const passIds = ev.bestPlan.passes.map((p) => p.id);
      assert(
        passIds.includes('jr-tokyo-wide-pass') &&
          passIds.some((id) => id.includes('tokyo-subway')),
        `Tokyo 6d preset expected jr-tokyo-wide-pass + tokyo-subway, got ${passIds.join(', ')}`
      );
    }
    const tripChecks = {
      'preset-tokyo-6d-combo': [35660, 17900], 'preset-kyushu-5d': [23440, 2140],
      'preset-hokuriku-arch-7d': [39300, 4300], 'preset-setouchi-hiroshima-5d': [35350, 12150],
      'preset-kansai-deep': [26220, 14220], 'preset-tohoku-snow-5d': [48080, 11080],
      'nagoya-inuyama': [3220, 0], 'osaka-usj': [400, 0],
    }[preset.id];
    if (tripChecks) assert(ev.cashTotalJpy === tripChecks[0] && (ev.bestPlan?.savingJpy ?? 0) === tripChecks[1],
      'Trip prices changed for ' + preset.id);
    if (preset.id === 'preset-tokyo-6d-combo') {
      const shorter = engine.evaluateCustomStationTrip(legs.slice(1), preset.tripDays);
      assert(shorter.bestPlan?.id === 'jr-tokyo-wide-pass', 'Skipping the first subway ride should favor the JR pass alone');
      const wide = ev.plans.find(p => p.id === 'jr-tokyo-wide-pass');
      assert(wide?.totalCostJpy - ev.bestPlan.totalCostJpy === 50, 'Incremental subway savings');
      assert(legs.slice(0, 7).every(l => l.routeSteps.flat().every(cid => topo.CORRIDOR_BY_ID[cid].mode === 'subway')),
        'Tokyo subway day routed on a non-subway service');
    }
    const estimates = legs.filter(l => l.fareSource === 'estimate').length;
    estimatedLegs += estimates;
    if (!estimates) fixedPricePresets++;
    const expected = {
      'sapporo-subway': [1170, 340], 'fukuoka-city': [1150, 510],
      'okinawa-aquarium': [4800, 1000], 'wakayama-tama': [1220, 20],
      'nagoya-subway': [1200, 440], 'nagoya-ghibli': [1420, 0], 'shirakawago-bus': [5800, 0],
      'naoshima-day': [740, 0], 'naoshima-teshima': [3000, 0],
    }[preset.id];
    if (expected) {
      assert(legs.every(l => l.fareSource === 'official') && ev.cashTotalJpy === expected[0] &&
        (ev.bestPlan?.savingJpy ?? 0) === expected[1], 'Fare regression for ' + preset.id);
    }
    if (preset.id === 'fukuoka-city') {
      assert(group.cashTotalJpy === 1740 && group.bestPlan?.totalCostJpy === 960 &&
        group.bestPlan.savingJpy === 780, 'Fukuoka subway family price');
      const returnStops = preset.stops.slice(0, -1).reverse().map(stop => ({ ...stop, day: 3 }));
      const both = engine.buildLegsFromStopSequence([...preset.stops, ...returnStops]);
      const repeated = engine.evaluateCustomStationTrip(both, 3);
      assert(repeated.bestPlan?.totalCostJpy === 1280 && repeated.bestPlan.savingJpy === 1020 &&
        repeated.bestPlan.activationWindows[0].label.includes('1、3') &&
        engine.evaluateCustomStationTrip(both, 3, family).bestPlan?.totalCostJpy === 1920,
        'Separate daily passes should cover both busy days');
      const light = engine.evaluateCustomStationTrip(both.slice(0, legs.length + 1), 3);
      assert(light.bestPlan?.passCostJpy === 640 && light.bestPlan.uncoveredCashJpy === both[legs.length].oneWayJpy,
        'A single ride should not trigger another day pass');
      // Two synthetic travel days where the higher child fares change the best activation day.
      const differentDays = [
        { ...legs[0], day: 1, oneWayJpy: 650, childOneWayJpy: 280 },
        { ...legs[1], day: 2, oneWayJpy: 630, childOneWayJpy: 350 },
      ];
      assert(engine.evaluateCustomStationTrip(differentDays, 2).bestPlan?.activationWindows[0].startDay === 1 &&
        engine.evaluateCustomStationTrip(differentDays, 2, family).bestPlan?.activationWindows[0].startDay === 2,
        'Family activation day was taken from the adult plan');
      assert(legs.reduce((sum, leg) => sum + engine.childFare(leg), 0) === 590 &&
        ev.bestPlan.childPassCostJpy === 320, 'Fukuoka child fare rounding');
    }
    presetResults.push({
      id: preset.id,
      cash: ev.cashTotalJpy,
      best: ev.bestPlan ? `${ev.bestPlan.passes.map((p) => p.name).join(' + ')} (省 ¥${ev.bestPlan.savingJpy})` : '单买更省',
    });
  }

  // 8. Classic 33-leg mode conversion to valid station stops
  assert(
    planner.TRIP_LEGS_CATALOG.length === 33,
    `Expected 33 classic legs, got ${planner.TRIP_LEGS_CATALOG.length}`
  );
  for (const leg of planner.TRIP_LEGS_CATALOG) {
    const stops = planner.convertClassicLegsToStops([{ legId: leg.id, count: 1 }], 5);
    assert(stops.length >= 2, `Classic leg ${leg.id} produced < 2 stops`);
    for (const s of stops) {
      assert(Boolean(topo.STATION_BY_ID[s.stationId]), `Classic leg ${leg.id} mapped to invalid station: ${s.stationId}`);
    }
  }

  // Regression cases cover both the displayed price and the exact ticket being sold.
  const search = await server.ssrLoadModule('/src/data/place-search.ts');
  const { SOURCED_FARES, ACCESS_ORIGINS } = await server.ssrLoadModule('/src/data/sourced-fares.ts');
  const { ROUTE_FARE_REFERENCES } = await server.ssrLoadModule('/src/data/route-fare-references.ts');
  assert(estimatedLegs === 0, 'A preset has fallen back to mileage pricing');
  for (const [target, origins] of Object.entries(ACCESS_ORIGINS)) {
    for (const from of origins) {
      const access = engine.buildLegsFromStopSequence(engine.routeStopIds(from, target));
      assert(access.length && access.every(l => l.routeSteps.length && l.fareSource !== 'estimate' && l.sourceUrl), 'Missing access fare ' + from + ' → ' + target);
    }
  }
  for (const st of topo.MAP_STATIONS) {
    assert(cov.getPassesCoveringStation(st.id).length || ACCESS_ORIGINS[st.id]?.length,
      'No direct ticket or onward connection for ' + st.id);
  }
  const pairs = Object.entries(engine.EXACT_FARE_ANCHORS);
  assert(pairs.length >= 2000, 'Fixed fare coverage declined');
  for (const [key, fare] of pairs) {
    const [a, b] = key.split('|');
    assert(a < b, 'Unsorted fare key ' + key);
    for (const [from, to] of [[a, b], [b, a]]) {
      const leg = engine.buildCustomStationLeg(from, to);
      assert(leg?.sourceUrl && leg.fareCheckedAt, 'Unsourced fixed fare ' + key);
      if (ROUTE_FARE_REFERENCES[key]) {
        assert(!SOURCED_FARES[key] && leg?.fareSource === 'reference' && leg.sourceUrl === ROUTE_FARE_REFERENCES[key].url &&
          new URL(leg.sourceUrl).hostname === 'transit.yahoo.co.jp' && leg.fareCheckedAt, 'Invalid reference ' + key);
      }
      if (SOURCED_FARES[key]) {
        assert(leg?.sourceUrl === SOURCED_FARES[key].url && leg.sourceUrl.startsWith('https://') && /^\d{4}-\d{2}-\d{2}$/.test(leg.fareCheckedAt) &&
          leg.oneWayJpy > 0 && engine.childFare(leg) > 0 && leg.fareSource === 'official', 'Invalid source ' + key);
      }
      assert(leg?.routeSteps.length && leg.oneWayJpy === fare.jpy && leg.fareSource !== 'estimate',
        'Unreachable fare ' + from + ' → ' + to);
    }
  }
  for (const [query, stationId] of Object.entries({
    '直岛': 'naoshima-miyanoura', '直島': 'naoshima-miyanoura', '丰岛': 'teshima', '豊島': 'teshima',
    '兔子岛': 'okunoshima', '大久野島': 'okunoshima', '美丽海水族馆': 'churaumi-aquarium',
    '白色恋人公园': 'miyanosawa', '大通公园': 'odori-sapporo', '小玉猫站长': 'kishi',
    '京都': 'kyoto', '京都站': 'kyoto', '新宿站': 'shinjuku', '東京駅': 'tokyo', 'USJ': 'usj',
    '吉卜力公园': 'ghibli-park', '乐高乐园': 'legoland-japan', '银山温泉': 'ginzan-onsen',
    '丰田博物馆': 'geidai-dori', '白川乡': 'shirakawago', '富士急': 'fuji-q-highland',
    '旭山动物园': 'asahiyama-zoo', '福冈机场': 'fukuoka-airport', '迪士尼': 'maihama',
  })) {
    assert(search.exactPlace(query)?.id === stationId, 'Unexpected search result for ' + query);
    const mapped = cov.getPassesCoveringStation(stationId).map(h => h.pass.id).sort();
    const listed = data.ALL_PASSES.filter(p => search.matchesSearch(p, query)).map(p => p.id).sort();
    assert(mapped.join() === listed.join(), 'Map/catalog search mismatch for ' + query);
  }
  assert(search.parseRoute('从关西机场到京都')?.to.id === 'kyoto', 'Route search failed');
  assert(search.parseRoute('大阪 ↔ USJ')?.roundTrip && !search.parseRoute('京都到京都'), 'Invalid route parsing');
  const { previewItinerary } = await server.ssrLoadModule('/src/utils/trip-import.ts');
  const { looksLikeItinerary } = await server.ssrLoadModule('/src/utils/itinerary-input.ts');
  const { editStopOrder, moveStopDay } = await server.ssrLoadModule('/src/utils/trip-edit.ts');
  assert(looksLikeItinerary('关西机场，京都，大阪') && looksLikeItinerary('东京到京都；大阪到姬路') &&
    !looksLikeItinerary('关西机场到京都') && !looksLikeItinerary('大阪往返USJ'), 'Itinerary suggestion conflicts with route search');
  const imported = previewItinerary('D1 关西机场 → 京都\nD2 京都 → USJ → 大阪\nD3 大阪 → 关西机场').preview;
  assert(imported?.cash === 7540 && imported.stops.map(s => s.day).join() === '1,1,2,2,3' &&
    imported.days.map(d => d.cash).join() === '3590,1040,2910' &&
    engine.evaluateCustomStationTrip(engine.buildLegsFromStopSequence(imported.stops), imported.tripDays).cashTotalJpy === imported.cash,
    'Import and planner disagree on day boundaries');
  const via = previewItinerary('Day 1: 名古屋到吉卜力公园；第 4 天 吉卜力公园 -> 名古屋').preview;
  assert(via?.cash === 1420 && via.transfers === 2 && via.tripDays === 4 &&
    via.stops.map(s => s.stationId).join() === 'nagoya,fujigaoka,ghibli-park,fujigaoka,nagoya',
    'Import missing transfers or day gap');
  const appended = previewItinerary('京都 → 姬路', { stationId: 'kix', day: 3 }).preview;
  assert(appended?.tripDays === 4 && appended.cash === 5800 && appended.connection &&
    appended.stops.map(s => s.stationId).join() === 'kyoto,himeji', 'Missing connection when appending');
  assert(previewItinerary('广岛往返松山').preview?.cash === 13400 &&
    previewItinerary('东京到银山温泉\n银山温泉到东京').preview?.cash === 27560, 'Incorrect multi-leg imported fare');
  for (const invalid of ['广岛到那霸机场', 'D2 京都\nD1 大阪', 'D22 广岛→松山', '大阪→', '大阪→大阪', '名古屋→虚构车站']) {
    assert(previewItinerary(invalid).error, 'Should reject invalid import ' + invalid);
  }
  const edited = { travelers: family, stops: imported.stops, tripDays: 3, fareOverrides: { 'seq-2-usj-osaka': 237, 'seq-0-kix-kyoto': 5 } };
  const later = moveStopDay(edited, 1, 3);
  const earlier = moveStopDay(later, 3, 1);
  assert(later.stops.map(s => s.day).join() === '1,3,3,3,3' &&
    earlier.stops.map(s => s.day).join() === '1,1,1,1,3' &&
    earlier.fareOverrides === edited.fareOverrides && earlier.travelers === family &&
    moveStopDay(edited, 0, 22) === edited && edited.stops.map(s => s.day).join() === '1,1,2,2,3',
    'Day edits must preserve order, fares, party and undo history');
  const removed = editStopOrder(edited, 0, 0);
  assert(removed.fareOverrides['seq-1-usj-osaka'] === 237 && Object.keys(removed.fareOverrides).length === 1 &&
    edited.stops.length === 5 && edited.fareOverrides['seq-2-usj-osaka'] === 237, 'Fare lost on removal or mutated previous state');
  const moved = editStopOrder(edited, 1, 1);
  assert(!Object.keys(moved.fareOverrides).length && moved.stops.map(s => s.day).join() === '1,1,2,2,3',
    'Reordering changed day order or applied a fare to a different ride');
  const duplicate = editStopOrder({ ...edited, stops: via.stops, fareOverrides: { 'seq-3-fujigaoka-nagoya': 100 } }, 2, 0);
  assert(duplicate.stops.length === 3 && duplicate.fareOverrides['seq-1-fujigaoka-nagoya'] === 100,
    'Removing a return point should not create a zero-distance leg');

  const trip = (ids, days = []) => engine.evaluateCustomStationTrip(
    engine.buildLegsFromStopSequence(ids.map((stationId, i) => ({ stationId, day: days[i] ?? 1 }))),
    Math.max(1, ...days)
  );
  const planFor = (ev, pass) => ev.plans.find(p => p.id === pass);
  const { LOCAL_SERVICES } = await server.ssrLoadModule('/src/data/travel-options.ts');
  const calendar = await server.ssrLoadModule('/src/data/trip-calendar.ts');
  assert(!calendar.readDate('2027-02-29') && !calendar.readDate('2026-13-01') &&
    !calendar.readTime('24:00') && calendar.travelDate('2026-12-31', 2) === '2027-01-01' &&
    calendar.discountDay('sapporo-subway-day', '2026-12-30') &&
    calendar.dayInfo('2026-09-22').holiday, 'Invalid date or holiday handling');
  assert(Object.keys(LOCAL_SERVICES).length >= 12, 'Missing service comparisons');
  for (const [pair, local] of Object.entries(LOCAL_SERVICES)) {
    const [a, b] = pair.split('|');
    for (const [from, to] of [[a, b], [b, a]]) {
      const ride = engine.buildCustomStationLeg(from, to, 1, 1, true);
      assert(ride.local && ride.oneWayJpy === local.jpy && ride.sourceUrl === local.url &&
        ride.routeSteps.length && ride.routeSteps.every(ids => ids.some(id => local.corridors.split(' ').includes(id))),
        'Alternative fare or route mismatch ' + pair);
      const supplement = {
        'hakone-yumoto|shinjuku': ['odakyu-hakone-freepass', 1200],
        'asakusa|nikko': ['tobu-nikko-world-heritage', 1650],
        'kix|namba': ['nankai-all-line-2day', 700],
      }[pair];
      if (supplement) {
        const [id, fee] = supplement;
        const charge = leg => engine.evaluateCustomStationTrip([leg], 1).singlePlans.find(p => p.id === id)?.surchargeJpy;
        assert(charge(ride) === 0 && charge(engine.buildCustomStationLeg(from, to)) === fee,
          'Reserved seat supplement ' + pair);
      }
    }
  }
  const presetLegs = id => engine.buildLegsFromStopSequence(engine.MAP_STOP_PRESETS.find(p => p.id === id).stops);
  const { composeTrip, cities, sampleTrip, interests } = await server.ssrLoadModule('/src/data/trip-composer.ts');
  const { readPreferences } = await server.ssrLoadModule('/src/data/trip-preferences.ts');
  const { perkEstimate, scheduleWarnings } = await server.ssrLoadModule('/src/data/trip-insights.ts');
  const heldTicket = (id, day = 1, time) => ({ id, day, time, variant: data.ALL_PASSES.find(p => p.id === id).variants[0].label });
  const heldJR = heldTicket('jr-pass-national');
  const withTicket = (legs, held = heldJR, visitor) =>
    engine.evaluateCustomStationTrip(legs, 2, undefined, undefined, { held, visitor });
  const priced = (a,b) => engine.buildLegsFromStopSequence(engine.routeStopIds(a,b));
  const journey = priced('kyoto','namba');
  assert(engine.routeChoices('kyoto','namba').map(r => trip(r.ids).cashTotalJpy).join() === '820,870' &&
    engine.routeStopIds('namba','kyoto',true).join() === 'namba,osaka,kyoto,osaka,namba' &&
    withTicket(journey).bestPlan?.totalCostJpy === 240 && !withTicket(journey,heldTicket('jr-pass-national',2)).bestPlan &&
    !withTicket(journey,heldJR,'resident').bestPlan, 'Interchanges, held pass or visitor restrictions');
  assert(!readPreferences({ visitor:'unrestricted', held: heldJR }).held &&
    !readPreferences({ held:{...heldJR,day:0} }).held && !readPreferences({ held:{...heldJR,variant:'bad'} }).held &&
    !readPreferences({ held:heldTicket('kansai-railway-pass-lite') }).held, 'Invalid preferences accepted');
  const hakoneTicket = heldTicket('odakyu-hakone-freepass');
  assert(withTicket(priced('shinjuku','hakone-yumoto'), hakoneTicket).bestPlan?.totalCostJpy === 1200 &&
    withTicket([engine.buildCustomStationLeg('shinjuku','hakone-yumoto',1,1,true)], hakoneTicket).bestPlan?.totalCostJpy === 0 &&
    withTicket(priced('odawara','hakone-yumoto'), hakoneTicket).bestPlan?.totalCostJpy === 0, 'Held Hakone regional travel');
  const heldClock = time => withTicket(presetLegs('nagoya-subway').map(l => ({...l, day:2, time})),
    heldTicket('nagoya-subway-24h',1,'09:00'));
  assert(heldClock('08:59').bestPlan?.totalCostJpy === 0 && !heldClock('09:00').bestPlan, 'Held ticket exact expiration');
  const bay = priced('osaka','yumeshima');
  assert(bay[0].oneWayJpy === 430 && engine.childFare(bay[0]) === 220 &&
    withTicket(bay,heldTicket('osaka-amazing-pass')).bestPlan?.totalCostJpy === 0 &&
    !trip(['osaka','yumeshima']).singlePlans.some(p => p.id === 'osaka-metro-enjoy-eco') &&
    withTicket(priced('osaka','namba'),heldTicket('osaka-amazing-pass')).bestPlan?.totalCostJpy === 0,
    'Yumeshima supplement or ticket exclusions');
  assert(priced('kyoto','kurama').map(l => l.oneWayJpy).join() === '150,300,470' &&
    priced('kyoto','ohara')[0].modeLabel.includes('巴士') &&
    priced('shin-osaka','banpaku').map(l => l.oneWayJpy).join() === '290,250', 'New Kansai connections');
  const gift = 'osaka-amazing-pass';
  const name = perks.getPassPerks(gift).perks[0].name;
  const chosen = engine.evaluateCustomStationTrip(bay, 1, family, undefined,
    readPreferences({held:heldTicket(gift), perks:{id:gift, names:[name,name,'unknown']}}));
  assert(chosen.bestPlan?.totalCostJpy === 220 && perkEstimate(chosen)?.bonus === 2000 &&
    perkEstimate(chosen)?.saving === 2430 && chosen.bestPlan.savingJpy === 430, 'Child fare or duplicate benefits');
  const { buildItineraryMarkdown: renderGuide } = await server.ssrLoadModule('/src/utils/trip-export.ts');
  const heldGuide = held => renderGuide({stops: engine.routeStopIds('kyoto','namba').map(stationId=>({stationId,day:1})),
    tripDays: 2, evaluation: withTicket(journey, held), currency:'JPY', cnyRate:4.8});
  assert(heldGuide(heldJR).includes('全程另付**：¥240') &&
    heldGuide(heldTicket('jr-pass-national',2)).includes('全程另付 ¥820'), 'Purchased pass export');
  const warningTest = time => scheduleWarnings([{...journey[0],time:'10:00'}, {...journey[1],time}]).join();
  assert(warningTest('10:20').includes('早 8 分钟') && warningTest('10:30').includes('2 分钟换乘') &&
    !warningTest('10:38') && warningTest('22:15').includes('末班'), 'Departure warnings');
  const plan = composeTrip(sampleTrip);
  assert(plan.days === 6 && !plan.notes.length && plan.stops.at(-1).stationId === 'kix' &&
    plan.stops.find(s => s.stationId === 'usj').day === 2 && plan.stops.find(s => s.stationId === 'arashiyama').day === 5 &&
    trip(plan.stops.map(s=>s.stationId)).cashTotalJpy === 7510, 'Kansai itinerary generation');
  for (const city of cities) for (const theme of interests) {
    const t = composeTrip(city + '七天，' + theme);
    assert(t.days === 7 && t.stops.every((s,i) => topo.STATION_BY_ID[s.stationId] &&
      (!i || s.day >= t.stops[i-1].day && s.stationId !== t.stops[i-1].stationId)) &&
      engine.buildLegsFromStopSequence(t.stops).every(l => l.sourceUrl && l.routeSteps.length), 'Generated route for ' + city + theme);
  }
  assert(!composeTrip('大阪二十一晚').stops.length && composeTrip('京都一天，奈良、岚山、未知地点').notes.length === 2 &&
    composeTrip('东京1天，亲子').stops.some(s=>s.stationId==='maihama'), 'Trip length, unknown places or interests');
  const editedRoute = priced('kyoto','namba');
  editedRoute[0].routeSteps[0].length = 0;
  assert(priced('kyoto','namba')[0].routeSteps[0].length > 0, 'Cached route was mutated by a caller');
  const overnight = time => engine.evaluateCustomStationTrip(presetLegs('nagoya-subway').map((leg, i) =>
    ({ ...leg, day: i < 2 ? 1 : 2, time: i < 2 ? '09:00' : time })), 2);
  assert(overnight('08:59').bestPlan?.totalCostJpy === 760 && !overnight('09:00').bestPlan &&
    !overnight(undefined).bestPlan, '24-hour pass expiry or missing times');
  const sapporo = date => engine.evaluateCustomStationTrip(presetLegs('sapporo-subway'), 1, undefined, date);
  assert(sapporo('2027-01-11').bestPlan?.totalCostJpy === 520 &&
    sapporo('2027-01-12').bestPlan?.totalCostJpy === 830, 'Holiday price on an ineligible day');
  // Both individual winners want day 7. Moving Tokyo Wide to day 1 wins overall.
  const nikkoLeg = engine.buildCustomStationLeg('tokyo', 'nikko');
  const overlap = engine.evaluateCustomStationTrip([20000, 28000, 24000].map((oneWayJpy, i) =>
    ({ ...nikkoLeg, day: [1, 7, 11][i], oneWayJpy })), 11);
  assert(overlap.bestPlan?.totalCostJpy === 51000 && overlap.bestPlan.savingJpy === 21000 &&
    overlap.bestPlan.activationWindows.map(w => w.startDay).sort().join() === '1,7' &&
    overlap.bestPlan.passes.length === 2, 'Overlapping passes must be optimized jointly');
  const kouri = engine.buildCustomStationLeg('churaumi-aquarium', 'kouri-island');
  assert(engine.groupLegFare(kouri, family) === 1280 && kouri.durationMinutes === 60 &&
    engine.buildCustomStationLeg('kouri-island', 'churaumi-aquarium').durationMinutes === 45,
    'Missing bus transfer or incorrect child rounding');
  const ghibli = engine.routeStopIds('nagoya', 'ghibli-park', true);
  assert(ghibli.join() === 'nagoya,fujigaoka,ghibli-park,fujigaoka,nagoya', 'Missing Fujigaoka transfer');
  const park = trip(ghibli);
  assert(park.cashTotalJpy === 1420 && park.legs.map(l => l.oneWayJpy).join() === '310,400,400,310' &&
    park.legs.map(engine.childFare).join() === '150,200,200,150', 'Nagoya fare or child rounding');
  assert(planFor(park, 'nagoya-subway-24h')?.coveredLegCount === 2 &&
    !planFor(trip(['nagoya', 'legoland-japan']), 'nagoya-subway-24h'), 'Nagoya subway pass on private railway');
  const linimo = trip(['fujigaoka', 'geidai-dori', 'ghibli-park', 'fujigaoka']);
  assert(linimo.cashTotalJpy === 1020 && planFor(linimo, 'linimo-day')?.savingJpy === 120 &&
    trip(['irigaike-koen', 'geidai-dori']).cashTotalJpy === 280, 'Linimo fare zones');
  const ginzan = engine.routeStopIds('tokyo', 'ginzan-onsen');
  assert(ginzan.join() === 'tokyo,oishida,ginzan-onsen' &&
    engine.routeStopIds('ginzan-onsen', 'tokyo').join() === 'ginzan-onsen,oishida,tokyo' &&
    trip(ginzan).cashTotalJpy === 13780 && planFor(trip(ginzan), 'jr-east-pass-unified')?.coveredLegCount === 1,
    'Ginzan bus missing or incorrectly included in JR pass');
  assert(engine.routeStopIds('oka', 'ginzan-onsen').length === 2 &&
    engine.routeStopIds('asahiyama-zoo', 'sapporo').join() === 'asahiyama-zoo,asahikawa,sapporo',
    'Unexpected bus connection');
  assert(trip(engine.routeStopIds('takayama', 'kanazawa')).cashTotalJpy === 4400 &&
    trip(['takayama', 'shirakawago', 'kanazawa']).cashTotalJpy === 5800, 'Shirakawago stopover fare');
  const ferryTransfer = engine.routeStopIds('hiroshima', 'matsuyama');
  const crossing = trip(ferryTransfer);
  assert(ferryTransfer.join() === 'hiroshima,hiroshima-port,matsuyama-port,matsuyama' &&
    engine.routeStopIds('matsuyama', 'hiroshima').join() === [...ferryTransfer].reverse().join() &&
    crossing.cashTotalJpy === 6700 && planFor(crossing, 'jrw-setouchi')?.uncoveredCashJpy === 700,
    'Setouchi ferry cannot absorb the two urban transfers');
  assert(trip(engine.routeStopIds('hiroshima', 'miyajima')).cashTotalJpy === 620 &&
    trip(['hiroshima', 'miyajima']).cashTotalJpy === 620, 'Legacy Miyajima trip changed');
  assert(!engine.buildCustomStationLeg('takamatsu', 'matsuyama').routeSteps.flat().includes('ferry-setouchi'),
    'Spurious Takamatsu to Matsuyama sailing');
  assert(engine.routeStopIds('kishi', 'kix').join() === 'kishi,wakayama,kix' &&
    trip(engine.routeStopIds('kishi', 'kix')).cashTotalJpy === 1360, 'Wakayama return transfer');
  assert(engine.routeStopIds('sendai', 'ginzan-onsen').join() === 'sendai,oishida,ginzan-onsen' &&
    !trip(['sendai', 'oishida']).legs[0].routeSteps.flat().some(id => id.startsWith('shink-')), 'Senzan local route');
  assert(trip(['osaka', 'himeji']).cashTotalJpy === 1460 && trip(['okayama', 'kurashiki']).cashTotalJpy === 330,
    'JR local service fare');
  assert(!planFor(trip(['shibuya', 'roppongi']), 'tokyo-metro-24h') &&
    planFor(trip(['shibuya', 'roppongi']), 'tokyo-subway-ticket'), 'Two different subway operators required');
  const haruka = 'jrw-haruka-one-way';
  const outbound = planFor(trip(['kix', 'kyoto']), haruka);
  assert(outbound?.passCostJpy === 2700 && outbound.variantLabels[0].includes('京都'), 'Wrong HARUKA zone');
  const both = planFor(trip(['kix', 'kyoto', 'kix']), haruka);
  assert(both?.passCostJpy === 5400 && both.childPassCostJpy === 2700, 'HARUKA ticket used twice');
  assert(!planFor(trip(['osaka', 'kyoto']), haruka), 'Airport ticket used without airport');
  for (const [to, price] of [['nara', 2200], ['kobe', 2300], ['tennoji', 1600]]) {
    assert(planFor(trip(['kix', to]), haruka)?.passCostJpy === price, 'HARUKA transfer to ' + to);
    assert(cov.getPassesCoveringStation(to).some(h => h.pass.id === haruka), 'Missing HARUKA destination ' + to);
  }
  const local = engine.buildCustomStationLeg('kurihashi', 'tochigi');
  assert(local.routeSteps.length && !local.routeSteps.flat().some(id => id.endsWith('-nikko-through')),
    'Through service used for boarding at Kurihashi');
  const mixed = planFor(trip(['kix', 'osaka', 'kyoto', 'kix'], [1, 1, 3, 5]), haruka);
  assert(mixed?.passCostJpy === 4600 && mixed.coveredLegCount === 2, 'Mixed HARUKA zones');
  assert(planFor(trip(['kix', 'namba', 'kix']), 'nankai-rapit-ticket')?.passCostJpy === 2820, 'Rapi:t quantity');
  const nex = 'jr-nex-round-trip';
  assert(planFor(trip(['nrt', 'tokyo', 'nrt'], [1, 1, 14]), nex)?.passCostJpy === 5200, 'NEX day 14');
  assert(!planFor(trip(['nrt', 'tokyo', 'nrt'], [1, 1, 15]), nex), 'NEX expired');
  assert(!planFor(trip(['nrt', 'tokyo', 'shinjuku']), nex), 'NEX is not a city pass');
  assert(!planFor(trip(['nrt', 'tokyo', 'nrt']), 'keisei-skyliner-subway'), 'Keisei replacing JR');
  assert(!planFor(trip(['hakata', 'yufuin', 'hakata']), 'kyushu-sunq-pass'), 'Bus pass replacing JR');
  assert(!planFor(trip(['shinjuku', 'hakone-yumoto', 'shinjuku']), 'odakyu-enoshima-kamakura'), 'Enoshima ticket to Hakone');
  assert(!planFor(trip(['tokyo', 'kyoto']), 'hokuriku-arch-pass'), 'Hokuriku pass on Tokaido');
  assert(!trip(['osaka', 'usj', 'osaka']).bestPlan, 'Cash should win for USJ');
  assert(engine.buildCustomStationLeg('ngo', 'nagoya').oneWayJpy === 980, 'Meitetsu fare');
  assert(engine.buildCustomStationLeg('asahikawa', 'asahiyama-zoo').durationMinutes === 40, 'Zoo bus');
  const shuttle = 'okinawa-shuttle-two';
  const aquarium = 'churaumi-aquarium';
  const rides = ['oka', aquarium, 'oka', aquarium, 'oka'];
  assert(!planFor(trip(rides.slice(0, 2)), shuttle), 'Two-use ticket on one ride');
  const two = planFor(trip(rides.slice(0, 3)), shuttle);
  assert(two?.passCostJpy === 3800 && two.childPassCostJpy === 0 && two.childUncoveredCashJpy === 2400,
    'Shuttle needs two regular child fares');
  assert(planFor(trip(rides.slice(0, 4)), shuttle)?.totalCostJpy === 6200 &&
    planFor(trip(rides), shuttle)?.totalCostJpy === 7600, 'Shuttle ticket reuse');
  const repeated = engine.evaluateCustomStationTrip([engine.buildCustomStationLeg('oka', aquarium, 2)], 1);
  assert(repeated.bestPlan?.totalCostJpy === 3800, 'Shuttle return leg');
  const bus = engine.buildCustomStationLeg('asahibashi', 'american-village');
  assert(bus.modeLabel.includes('巴士') && bus.oneWayJpy > 400, 'Bus charged as monorail');
  assert(!trip(['wakayama', 'kishi', 'wakayama']).bestPlan, 'Kishigawa return cheaper without pass');
  const tram = trip(['matsuyama', 'dogo-onsen']);
  assert(!planFor(tram, 'jr-pass-national') && planFor(tram, 'jr-all-shikoku'), 'Dogo tram coverage');
  const ferry = trip(['takamatsu', 'naoshima-miyanoura', 'takamatsu']);
  assert(ferry.cashTotalJpy === 1360 && ferry.totalDurationMinutes === 110 &&
    ferry.legs[0].durationMinutes === 50, 'Naoshima ferry direction');
  assert(engine.buildCustomStationLeg('tadanoumi', 'okunoshima').oneWayJpy === 360, 'Rabbit island crossing');
  // Synthetic catalog mix. The family top five must include a pair outside the adult shortlist.
  const sample = ['fukuoka-city', 'nagoya-subway', 'sapporo-subway', 'okinawa-aquarium']
    .flatMap(id => engine.buildLegsFromStopSequence(engine.MAP_STOP_PRESETS.find(p => p.id === id).stops));
  const soloIds = new Set(engine.evaluateCustomStationTrip(sample, 2).plans.map(p => p.id));
  const ranked = engine.evaluateCustomStationTrip(sample, 2, family);
  assert(ranked.plans.some(p => !soloIds.has(p.id) && p.savingJpy === 1310),
    'Family ranking incorrectly limited to adult top five');
  const shuttleGroup = engine.evaluateCustomStationTrip(engine.buildLegsFromStopSequence(rides.slice(0, 3)), 2, family);
  assert(shuttleGroup.cashTotalJpy === 7200 && shuttleGroup.bestPlan?.totalCostJpy === 6200 &&
    shuttleGroup.bestPlan.passCostJpy === 3800 && shuttleGroup.bestPlan.uncoveredCashJpy === 2400 &&
    shuttleGroup.bestPlan.legBreakdown.every(b => b.cashJpy === 1200), 'Child shuttle tickets missing');
  const osakaStops = ['osaka', 'usj'].map(stationId => ({ stationId, day: 1 }));
  const osakaGroup = engine.evaluateCustomStationTrip(engine.buildLegsFromStopSequence(osakaStops), 1, family);
  assert(osakaGroup.cashTotalJpy === 300 && previewItinerary('大阪到USJ', undefined, family).preview?.cash === 300,
    'USJ family fare mismatch');
  const { buildItineraryMarkdown } = await server.ssrLoadModule('/src/utils/trip-export.ts');
  const markdown = buildItineraryMarkdown({ stops: osakaStops, tripDays: 1, evaluation: osakaGroup, currency: 'JPY', cnyRate: 4.8 });
  assert(markdown.includes('1 成人 + 1 儿童') && markdown.includes('¥300') && !markdown.includes('1 位成人'),
    'Markdown lost travelers or fare');
  const { previewRouteChange } = await server.ssrLoadModule('/src/utils/route-preview.ts');
  const base = { stops: [{ stationId: 'osaka', day: 1 }], travelers: { adults: 1, children: 0 }, tripDays: 5, fareOverrides: {} };
  const kyoto = previewRouteChange(base, 'kyoto', 'kix', true, 3);
  assert(kyoto.connectionLegs.length === 1 && kyoto.connectionLegs[0].oneWayJpy === 580 &&
    kyoto.combined.cashTotalJpy === 4170 && kyoto.combined.bestPlan?.totalCostJpy === 2700 &&
    kyoto.next.stops.map(s => s.day).join() === '1,3,3' && base.stops.length === 1,
    'Preview must include the connecting ride, with no mutation');
  const toPark = previewRouteChange(base, 'nagoya', 'ghibli-park', false, 2, 4);
  assert(toPark.next.stops.map(s => s.day).join() === '2,2,2,4,4' && toPark.next.tripDays === 4 &&
    toPark.next.stops.map(s => s.stationId).join() === 'nagoya,fujigaoka,ghibli-park,fujigaoka,nagoya',
    'Return transfers must use the selected return day');
  assert(previewRouteChange(base, 'nrt', 'tokyo', false, 1, 14).quote.bestPlan?.passCostJpy === 5200 &&
    !previewRouteChange(base, 'nrt', 'tokyo', false, 1, 15).quote.bestPlan, 'NEX preview expiry boundary');
  const gap = previewRouteChange(kyoto.next, 'oka', aquarium, true, 3, 4);
  assert(gap.combined.missingFares === 1 && !gap.combined.bestPlan && !gap.combined.plans.length &&
    gap.connectionLegs[0].oneWayJpy === 0 && !gap.connectionLegs[0].pathCoords.length &&
    gap.connectionLegs[0].durationMinutes === 0, 'Missing connection invented a path, price or time');
  const pending = buildItineraryMarkdown({ ...gap.next, evaluation: gap.combined, currency: 'JPY', cnyRate: 4.8 });
  assert(pending.includes('待补价') && pending.includes('已知交通费用小计') && !pending.includes('最省钱'),
    'Export claims a complete quote for a disconnected itinerary');
  const filled = previewRouteChange(kyoto.next, 'oka', aquarium, true, 3, 4, 12000);
  const actual = engine.evaluateCustomStationTrip(
    engine.buildLegsFromStopSequence(filled.next.stops, filled.next.fareOverrides), filled.next.tripDays);
  assert(filled.next.fareOverrides['seq-2-kix-oka'] === 12000 && !actual.missingFares &&
    filled.combined.bestPlan.totalCostJpy === actual.bestPlan.totalCostJpy && actual.bestPlan.totalCostJpy === 18500 &&
    actual.bestPlan.uncoveredCashJpy === 12000 && !Object.keys(kyoto.next.fareOverrides).length,
    'Manual transfer lost, double-charged or covered by a rail pass');
  for (const invalid of [-1, 1.5, 500001, NaN]) {
    assert(previewRouteChange(kyoto.next, 'oka', aquarium, true, 3, 4, invalid).combined.missingFares,
      'Invalid transfer fare accepted');
  }
  assert(!previewRouteChange(kyoto.next, 'oka', aquarium, true, 3, 4, 0).combined.missingFares,
    'A prepaid transfer must accept zero');
  const seibuLegs = engine.buildLegsFromStopSequence(['shinjuku', 'kawagoe', 'shinjuku']);
  const adultOnly = engine.evaluateCustomStationTrip(seibuLegs, 1, family).singlePlans.find(p => p.id === 'seibu-kawagoe-pass');
  assert(adultOnly?.childPassCostJpy === 0 && adultOnly.uncoveredCashJpy === seibuLegs.reduce((n, l) => n + engine.childFare(l), 0),
    'Adult-only Seibu pass charged a child pass');
  const quickSeibu = planFor(planner.evaluateTripSavings([{ legId: 'tokyo-kawagoe', count: 1 }], 1, family), 'seibu-kawagoe-pass');
  assert(quickSeibu?.passCostJpy === 1000 && quickSeibu.surchargeJpy === 500 && quickSeibu.uncoveredCashJpy === 775,
    'Quick mode must leave child rides uncovered on an adult-only ticket');
  const quick = planner.evaluateTripSavings([{ legId: 'kix-kyoto-haruka', count: 2 }], 5, family);
  assert(planFor(quick, haruka)?.passCostJpy === 8100, 'Quick mode family fare');
  const classicReturn = planner.evaluateTripSavings([{ legId: 'kix-kyoto-haruka', count: 2 }], 5);
  assert(planFor(classicReturn, haruka)?.passCostJpy === 5400, 'Classic HARUKA quantity');
  const subway = planner.evaluateTripSavings([{ legId: 'tokyo-subway-day', count: 4 }], 4);
  assert(!planFor(subway, 'tokyo-subway-ticket'), '72h pass covering four full days');
  assert(planFor(planner.evaluateTripSavings([{ legId: 'nrt-tokyo-nex', count: 2 }], 14), nex),
    'Classic NEX duration');
  const allIds = data.ALL_PASSES.map(p => p.id);
  assert(new Set(allIds).size === allIds.length && allIds.every(id => cov.PASS_MAP_COVERAGE[id]),
    'Duplicate or unmapped pass');

  // Verify old saved data and round-trip a shared snapshot without depending on a browser.
  const storage = await server.ssrLoadModule('/src/utils/trip-storage.ts');
  const originalWindow = globalThis.window;
  try {
    const oldTrip = { stops: [{ stationId: 'osaka', day: 4 }, { stationId: 'usj', day: 2 }], tripDays: 1 };
    const records = new Map([
      ['gtjp_trip_state_v1', JSON.stringify(oldTrip)],
      ['gtjp_trip_drafts_v1', JSON.stringify([{ ...oldTrip, id: 'old', name: '旧行程' }])],
    ]);
    const base = 'https://example.test/GoToJapanPass/';
    globalThis.window = {
      location: new URL(base),
      history: { replaceState: (_, __, url) => { window.location = new URL(url); } },
      localStorage: { getItem: key => records.get(key), setItem: (key, value) => records.set(key, value) },
    };
    for (const value of [storage.loadPersistedTripState(), storage.loadSavedDrafts()[0]]) {
      assert(value.travelers.adults === 1 && value.travelers.children === 0 && value.tripDays === 4 &&
        value.stops[1].day === 4, 'Old local trip or draft migration failed');
    }
    const shared = storage.buildShareTripUrl({ ...edited, travelers: { adults: 2, children: 1 } });
    assert(window.location.href === base, 'Sharing changed the current address');
    window.location = new URL(shared + '&source=test#map');
    const decoded = storage.parseShareStateFromUrl();
    assert(decoded.travelers.adults === 2 && decoded.travelers.children === 1 &&
      decoded.fareOverrides['seq-2-usj-osaka'] === 237 && storage.savePersistedTripState(decoded),
      'Share lost travelers or manual fares');
    storage.consumeShareParams();
    assert(window.location.href === base + '?source=test#map' && !storage.parseShareStateFromUrl() &&
      storage.loadPersistedTripState().travelers.children === 1, 'Shared snapshot still overrides saved edits');
    window.location = new URL(base + '?trip=3:osaka,1:usj&days=1&adults=0&children=99');
    const invalid = storage.parseShareStateFromUrl();
    assert(invalid.travelers.adults === 1 && !invalid.travelers.children && invalid.stops[1].day === 3 &&
      invalid.tripDays === 3, 'Invalid URL dates or headcount');
    const dated = { ...edited, preferences:{visitor:'visitor',held:hakoneTicket,perks:{id:hakoneTicket.id,names:['船票']}}, startDate: '2027-01-11', fareOverrides: {}, stops: [
      { stationId: 'shinjuku', day: 1 }, { stationId: 'hakone-yumoto', day: 1, time: '08:30', local: true },
    ] };
    window.location = new URL(storage.buildShareTripUrl(dated));
    assert(storage.saveSavedDrafts([{ ...dated, id: 'dated', name: '箱根', updatedAt: 1 }]) &&
      storage.savePersistedTripState(dated), 'Storing trip with date failed');
    for (const value of [storage.parseShareStateFromUrl(), storage.loadPersistedTripState(), storage.loadSavedDrafts()[0]]) {
      const leg = engine.buildLegsFromStopSequence(value.stops)[0];
      assert(value.preferences?.held?.variant === hakoneTicket.variant && value.preferences?.perks.names[0] === '船票', 'Lost trip preferences');
      assert(value.startDate === dated.startDate && leg.time === '08:30' && leg.local && leg.oneWayJpy === 1270,
        'Date, departure time or service lost during round trip');
    }
    const drafts = Array.from({ length: storage.DRAFT_LIMIT }, (_, i) => ({ ...edited, name: '草稿' + i, id: 'd' + i, updatedAt: i }));
    assert(storage.saveSavedDrafts(drafts) && !storage.saveSavedDrafts([...drafts, drafts[0]]) &&
      storage.loadSavedDrafts().at(-1).id === drafts.at(-1).id, 'A full draft vault evicted an existing draft');
    window.localStorage.setItem = () => { throw new Error('quota'); };
    assert(!storage.saveSavedDrafts([]) && !storage.savePersistedTripState(edited) &&
      storage.loadSavedDrafts().length === storage.DRAFT_LIMIT, 'Failed storage writes should not report success');
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }

  // 9. Exact perk coverage count
  const passesWithPerks = data.ALL_PASSES.filter((p) => Boolean(perks.getPassPerks(p.id))).length;

  console.log(
    JSON.stringify(
      {
        status: 'OK',
        passes: data.ALL_PASSES.length,
        farePairs: pairs.length,
        fixedPricePresets,
        estimatedLegs,
        sourcedPairs: Object.keys(SOURCED_FARES).length,
        routeReferencePairs: Object.keys(ROUTE_FARE_REFERENCES).length,
        unlinkedStops: topo.MAP_STATIONS.filter(s => !cov.getPassesCoveringStation(s.id).length).length,
        stations: topo.MAP_STATIONS.length,
        corridors: topo.MAP_CORRIDORS.length,
        mixedOperators: mixedOperators.length,
        dups: dups.length,
        brokenRefs: brokenRefs.length,
        orphans: orphans.length,
        badCov: badCov.length,
        dupCov: dupCov.length,
        missingBk: missingBk.length,
        exchangeHubs: Object.keys(exchange.EXCHANGE_POINTS_BY_STATION).length,
        passesWithPerks,
        presets: presetResults.length,
        presetSummary: presetResults,
        shortHopCheck: `${shortLeg.modeLabel} ¥${shortLeg.oneWayJpy} (${shortLeg.durationMinutes}min)`,
      },
      null,
      2
    )
  );
} finally {
  await server.close();
}
