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
  assert(data.ALL_PASSES.length === 80, `Expected 80 passes, got ${data.ALL_PASSES.length}`);
  assert(topo.MAP_STATIONS.length === 763, `Expected 763 stations, got ${topo.MAP_STATIONS.length}`);
  assert(topo.MAP_CORRIDORS.length === 203, `Expected 203 corridors, got ${topo.MAP_CORRIDORS.length}`);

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
    shortLeg.modeLabel.includes('半藏门线') && shortLeg.oneWayJpy === 250,
    `oshiage -> shibuya expected 半藏门线 ¥250, got ${shortLeg.modeLabel} ¥${shortLeg.oneWayJpy}`
  );

  // 7. All MAP_STOP_PRESETS evaluate cleanly & Tokyo 6-day hybrid recommends JR Tokyo Wide + Tokyo Subway
  const presetResults = [];
  for (const preset of engine.MAP_STOP_PRESETS) {
    const legs = engine.buildLegsFromStopSequence(preset.stops);
    const ev = engine.evaluateCustomStationTrip(legs, preset.tripDays);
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
  const pairs = Object.entries(engine.EXACT_FARE_ANCHORS);
  for (const [key, fare] of pairs) {
    const [a, b] = key.split('|');
    assert(a < b, 'Unsorted fare key ' + key);
    for (const [from, to] of [[a, b], [b, a]]) {
      const leg = engine.buildCustomStationLeg(from, to);
      assert(leg?.routeSteps.length && leg.oneWayJpy === fare.jpy && leg.fareSource !== 'estimate',
        'Unreachable fare ' + from + ' → ' + to);
    }
  }
  for (const [query, stationId] of Object.entries({
    '京都': 'kyoto', '京都站': 'kyoto', '新宿站': 'shinjuku', '東京駅': 'tokyo', 'USJ': 'usj',
    '旭山动物园': 'asahiyama-zoo', '福冈机场': 'fukuoka-airport', '迪士尼': 'maihama',
  })) {
    assert(search.exactPlace(query)?.id === stationId, 'Unexpected search result for ' + query);
    const mapped = cov.getPassesCoveringStation(stationId).map(h => h.pass.id).sort();
    const listed = data.ALL_PASSES.filter(p => search.matchesSearch(p, query)).map(p => p.id).sort();
    assert(mapped.join() === listed.join(), 'Map/catalog search mismatch for ' + query);
  }
  assert(search.parseRoute('从关西机场到京都')?.to.id === 'kyoto', 'Route search failed');
  assert(search.parseRoute('大阪 ↔ USJ')?.roundTrip && !search.parseRoute('京都到京都'), 'Invalid route parsing');
  const trip = (ids, days = []) => engine.evaluateCustomStationTrip(
    engine.buildLegsFromStopSequence(ids.map((stationId, i) => ({ stationId, day: days[i] ?? 1 }))),
    Math.max(1, ...days)
  );
  const planFor = (ev, pass) => ev.plans.find(p => p.id === pass);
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
  const classicReturn = planner.evaluateTripSavings([{ legId: 'kix-kyoto-haruka', count: 2 }], 5);
  assert(planFor(classicReturn, haruka)?.passCostJpy === 5400, 'Classic HARUKA quantity');
  const subway = planner.evaluateTripSavings([{ legId: 'tokyo-subway-day', count: 4 }], 4);
  assert(!planFor(subway, 'tokyo-subway-ticket'), '72h pass covering four full days');
  assert(planFor(planner.evaluateTripSavings([{ legId: 'nrt-tokyo-nex', count: 2 }], 14), nex),
    'Classic NEX duration');
  const allIds = data.ALL_PASSES.map(p => p.id);
  assert(new Set(allIds).size === allIds.length && allIds.every(id => cov.PASS_MAP_COVERAGE[id]),
    'Duplicate or unmapped pass');

  // 9. Exact perk coverage count
  const passesWithPerks = data.ALL_PASSES.filter((p) => Boolean(perks.getPassPerks(p.id))).length;

  console.log(
    JSON.stringify(
      {
        status: 'OK',
        passes: data.ALL_PASSES.length,
        farePairs: pairs.length,
        sourcedPairs: pairs.filter(([, fare]) => fare.url).length,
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
