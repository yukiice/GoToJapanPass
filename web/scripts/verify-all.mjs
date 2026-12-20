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
  assert(data.ALL_PASSES.length === 77, `Expected 77 passes, got ${data.ALL_PASSES.length}`);
  assert(topo.MAP_STATIONS.length === 762, `Expected 762 stations, got ${topo.MAP_STATIONS.length}`);
  assert(topo.MAP_CORRIDORS.length === 199, `Expected 199 corridors, got ${topo.MAP_CORRIDORS.length}`);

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
    assert(
      ev.bestPlan && ev.bestPlan.savingJpy > 0,
      `Preset ${preset.id} should recommend a money-saving pass (got ${ev.bestPlan?.savingJpy ?? 'none'})`
    );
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

  // 9. Exact perk coverage count
  const passesWithPerks = data.ALL_PASSES.filter((p) => Boolean(perks.getPassPerks(p.id))).length;

  console.log(
    JSON.stringify(
      {
        status: 'OK',
        passes: data.ALL_PASSES.length,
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
