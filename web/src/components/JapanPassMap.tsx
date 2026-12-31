import { tripColor } from '../data/trip-colors';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Feature, FeatureCollection } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';

// Ensure MapLibre Web Worker loads reliably in both Vite dev & production builds
maplibregl.setWorkerUrl(maplibreWorkerUrl);
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Minus,
  Maximize2,
  Compass,
  AlertTriangle,
  X,
  Plane,
  Check,
  Layers,
  ArrowUpRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import { ALL_PASSES, formatJpy, getMinAdultPrice } from '../data';
import {
  CORRIDOR_BY_ID,
  MAP_CORRIDORS,
  MAP_STATIONS,
  REGION_BOUNDS,
  STATION_BY_ID,
  getCorridorCoordinates,
  type MapStation,
} from '../data/map-topology';
import {
  getPassCoverage,
  getPassesBounds,
  getPassesCoveringStation,
} from '../data/pass-map-coverage';
import type { CustomStationLeg } from '../data/station-trip-engine';
import {
  getPrimaryOperatorBadge,
  getStationOperators,
  type OperatorBadge,
  type OperatorGroup,
} from '../data/operator-meta';
import type { PassItem, RegionId } from '../types/pass';

const BASEMAP_STYLE =
  'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

interface HoverTooltip {
  x: number;
  y: number;
  corridorName: string;
  operator: string;
  passName: string;
  passColor: string;
  accessType: 'included' | 'surcharge' | 'specialSurcharge' | 'excluded';
  note?: string;
}

interface StationHoverTooltip {
  x: number;
  y: number;
  name: string;
  jaName: string;
  operators: OperatorBadge[];
}

export type MapSpotFilter =
  | 'all'
  | 'onsen'
  | 'shrine'
  | 'theme_park'
  | 'ski'
  | 'scenic'
  | 'airport';

export type MapOperatorFilter = 'all' | OperatorGroup;

interface JapanPassMapProps {
  /** 当前在地图上高亮叠加的通票 ID（1~4 款；为空时展示全国骨架与可点站点） */
  selectedPassIds: string[];
  /** 当前选中的区域（当 selectedPassIds 为空且无聚焦站点时自动缩放至对应区域） */
  activeRegion?: RegionId | 'all';
  /** 景区/站点类别高亮筛选图层（all = 默认 4 级缩放渐进显示） */
  spotFilter?: MapSpotFilter;
  /** 按铁路/交通公司类型高亮全国线路骨架（JR / 私铁 / 地铁 / 观光交通） */
  operatorFilter?: MapOperatorFilter;
  /** 外部受控的选中站点 ID（用于主页点击地图站点弹出外部 Pass 面板） */
  selectedStationId?: string | null;
  /** 点击地图站点时的回调（提供时交由外层渲染 Pass 面板，不重复渲染内置浮卡） */
  onStationSelect?: (station: MapStation) => void;
  /** 聚焦单站点的相机飞镜目标（如搜索或点选某个地点） */
  focusStationId?: string | null;
  /** 用户在地图上串联的本次行程停靠站点顺序（实时绘制轨迹线与序号圆标） */
  tripStopIds?: string[];
  tripLegs?: CustomStationLeg[];
  tripDay?: number;
  onTripLegSelect?: (indices: number[]) => void;
  tripCamera?: 'fit' | 'manual';
  /** 紧凑微缩模式（嵌入详情抽屉时开启，隐藏站点反查弹窗并精简控件） */
  compact?: boolean;
  /** 隐藏底部默认提示条（主页已有顶部搜索引导时可设为 true） */
  hideBottomHint?: boolean;
  /** 图例放置位置（主页顶部有悬浮搜索框时可放左下角） */
  legendPosition?: 'top-left' | 'bottom-left';
  /** 桌面端右侧有浮出面板时，将缩放控件向左平滑让位 */
  controlsShiftLeft?: boolean;
  /** 点击站点反查列表里的「查看详情」 */
  onInspectPass?: (pass: PassItem) => void;
  /** 点击站点反查列表里的「叠加到地图」 */
  onToggleMapPass?: (passId: string) => void;
  /** 微缩模式下点击「放大到全屏地图」 */
  onExpandToFullMap?: () => void;
  className?: string;
}

const PASS_BY_ID: Record<string, PassItem> = Object.fromEntries(
  ALL_PASSES.map((p) => [p.id, p])
);

export function JapanPassMap({
  selectedPassIds,
  activeRegion = 'all',
  spotFilter = 'all',
  operatorFilter = 'all',
  selectedStationId,
  onStationSelect,
  focusStationId,
  tripStopIds = [],
  tripLegs,
  tripDay,
  onTripLegSelect,
  tripCamera,
  compact = false,
  hideBottomHint = false,
  legendPosition = 'top-left',
  controlsShiftLeft = false,
  onInspectPass,
  onToggleMapPass,
  onExpandToFullMap,
  className = '',
}: JapanPassMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const tripClick = useRef(onTripLegSelect);
  tripClick.current = onTripLegSelect;
  const onStationSelectRef = useRef(onStationSelect);
  onStationSelectRef.current = onStationSelect;

  const [mapReady, setMapReady] = useState(false);
  const [localMap, setLocalMap] = useState(() => !navigator.onLine);
  useEffect(() => {
    const offline = () => setLocalMap(true);
    const online = () => setLocalMap(false);
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, []);
  const [currentZoom, setCurrentZoom] = useState(5.2);
  const [showExcluded, setShowExcluded] = useState(true);
  const [hoverInfo, setHoverInfo] = useState<HoverTooltip | null>(null);
  const [stationHover, setStationHover] = useState<StationHoverTooltip | null>(null);
  const [internalStation, setInternalStation] = useState<MapStation | null>(null);

  const effectiveSelectedStationId =
    selectedStationId !== undefined ? selectedStationId : internalStation?.id ?? null;
  const selectedStation = effectiveSelectedStationId
    ? STATION_BY_ID[effectiveSelectedStationId] ?? null
    : null;

  // 1. Build base nationwide skeleton GeoJSON (reacts to operatorFilter)
  const baseNetworkGeoJson = useMemo<FeatureCollection>(() => {
    return {
      type: 'FeatureCollection',
      features: MAP_CORRIDORS.map((corridor) => {
        const badge = getPrimaryOperatorBadge(corridor.operator);
        const matchesOp =
          operatorFilter === 'all' || badge.group === operatorFilter;
        return {
          type: 'Feature',
          properties: {
            corridorId: corridor.id,
            name: corridor.name,
            mode: corridor.mode,
            operator: corridor.operator,
            operatorGroup: badge.group,
            operatorColor: badge.color,
            isOpFiltered: operatorFilter !== 'all' ? 1 : 0,
            isOpMatch: matchesOp ? 1 : 0,
          },
          geometry: {
            type: 'LineString',
            coordinates: getCorridorCoordinates(corridor),
          },
        };
      }),
    };
  }, [operatorFilter]);

  // 2. Build active passes GeoJSON with automatic parallel offset when multiple passes share a corridor
  const { activeLinesGeoJson, excludedLinesGeoJson, activeStationSet } = useMemo(() => {
    const includedFeatures: Feature[] = [];
    const excludedFeatures: Feature[] = [];
    const stationSet = new Set<string>();

    // Count how many selected passes share each corridor for crisp parallel line-offset
    const corridorPassCount = new Map<string, number>();
    const corridorPassCursor = new Map<string, number>();

    for (const pid of selectedPassIds) {
      const cov = getPassCoverage(pid);
      const uniqueCids = new Set([
        ...cov.included,
        ...(cov.surcharge ?? []),
        ...(cov.specialSurcharge ?? []),
      ]);
      for (const cid of uniqueCids) {
        corridorPassCount.set(cid, (corridorPassCount.get(cid) ?? 0) + 1);
      }
    }

    for (const pid of selectedPassIds) {
      const pass = PASS_BY_ID[pid];
      if (!pass) continue;
      const cov = getPassCoverage(pid);

      const pushCorridors = (
        corridorIds: string[] | undefined,
        accessType: 'included' | 'surcharge' | 'specialSurcharge'
      ) => {
        if (!corridorIds) return;
        for (const cid of corridorIds) {
          const corridor = CORRIDOR_BY_ID[cid];
          if (!corridor) continue;
          const totalOnCorridor = corridorPassCount.get(cid) ?? 1;
          const idx = corridorPassCursor.get(cid) ?? 0;
          corridorPassCursor.set(cid, idx + 1);

          // Center parallel offsets symmetrically around 0 (e.g. [-3.2, +3.2] or [-4.5, 0, +4.5])
          const spacing = totalOnCorridor > 2 ? 4.2 : 4.8;
          const offset = (idx - (totalOnCorridor - 1) / 2) * spacing;

          for (const sid of corridor.stationIds) {
            stationSet.add(sid);
          }

          includedFeatures.push({
            type: 'Feature',
            properties: {
              corridorId: cid,
              corridorName: corridor.name,
              operator: corridor.operator,
              mode: corridor.mode,
              passId: pass.id,
              passName: pass.name,
              passColor: pass.brandColor,
              accessType,
              offset,
              note:
                accessType === 'surcharge'
                  ? pass.surchargeNotes[0] ?? '基本乘车券已含，搭特急需另购特急券'
                  : accessType === 'specialSurcharge'
                    ? '搭 Nozomi / Mizuho 需另购专用追加券（Hikari / Sakura 等免费）'
                    : '通票覆盖范围内直接可用',
            },
            geometry: {
              type: 'LineString',
              coordinates: getCorridorCoordinates(corridor),
            },
          });
        }
      };

      pushCorridors(cov.included, 'included');
      pushCorridors(cov.surcharge, 'surcharge');
      pushCorridors(cov.specialSurcharge, 'specialSurcharge');

      // Excluded warning corridors (only render if NOT covered by another overlaid pass!)
      if (cov.excludedWarning) {
        for (const cid of cov.excludedWarning) {
          if ((corridorPassCount.get(cid) ?? 0) > 0) continue;
          const corridor = CORRIDOR_BY_ID[cid];
          if (!corridor) continue;
          excludedFeatures.push({
            type: 'Feature',
            properties: {
              corridorId: cid,
              corridorName: corridor.name,
              operator: corridor.operator,
              mode: corridor.mode,
              passId: pass.id,
              passName: pass.name,
              passColor: '#C9402C',
              accessType: 'excluded',
              note: cov.excludedNote ?? '该区间明确不包含在通票内',
            },
            geometry: {
              type: 'LineString',
              coordinates: getCorridorCoordinates(corridor),
            },
          });
        }
      }
    }

    return {
      activeLinesGeoJson: {
        type: 'FeatureCollection',
        features: includedFeatures,
      } as FeatureCollection,
      excludedLinesGeoJson: {
        type: 'FeatureCollection',
        features: excludedFeatures,
      } as FeatureCollection,
      activeStationSet: stationSet,
    };
  }, [selectedPassIds]);

  // 3. Build stations GeoJSON (all 572 stations; 4-tier zoom layers + optional spot category filter)
  const stationsGeoJson = useMemo<FeatureCollection>(() => {
    const hasSelection = selectedPassIds.length > 0;
    const isFilteringSpot = spotFilter !== 'all';
    return {
      type: 'FeatureCollection',
      features: MAP_STATIONS.map((st) => {
        const isActive = hasSelection ? activeStationSet.has(st.id) : true;
        const isSelected = effectiveSelectedStationId === st.id;
        const isSpotMatch =
          isFilteringSpot &&
          (spotFilter === 'airport'
            ? Boolean(st.isAirport)
            : st.spotType === spotFilter);
        const isSpotDimmed = isFilteringSpot && !isSpotMatch && !isSelected;
        return {
          type: 'Feature',
          properties: {
            stationId: st.id,
            name: st.name,
            shortName: st.name.replace(/（.*?）/g, '').trim(),
            jaName: st.jaName,
            tier: st.tier,
            spotType: st.spotType ?? '',
            isAirport: st.isAirport ? 1 : 0,
            isActive: isActive ? 1 : 0,
            isSelected: isSelected ? 1 : 0,
            isSpotMatch: isSpotMatch ? 1 : 0,
            isSpotDimmed: isSpotDimmed ? 1 : 0,
          },
          geometry: {
            type: 'Point',
            coordinates: st.coords,
          },
        };
      }),
    };
  }, [selectedPassIds.length, activeStationSet, effectiveSelectedStationId, spotFilter]);

  // 3b. Build user's multi-stop itinerary trajectory & numbered pins GeoJSON
  const { tripRouteGeoJson, tripStopsGeoJson, tripBounds } = useMemo(() => {
    const legs = (tripLegs ?? []).map((leg,index) => ({leg,index}))
      .filter(({leg}) => !tripDay || leg.day === tripDay);
    const visibleStops = new Set(legs.flatMap(({index}) => [index, index + 1]));
    const bounds = new maplibregl.LngLatBounds();
    for (const {leg} of legs) for (const point of leg.pathCoords) bounds.extend(point);
    const routeFeatures: Feature[] = legs
      .filter(({leg}) => leg.pathCoords.length >= 2)
      .map(({leg: l, index}) => ({
        type: 'Feature',
        properties: {
          legIndex: index, day: l.day, color: tripColor(l.day),
          label: `${l.fromName} → ${l.toName}`,
        },
        geometry: {
          type: 'LineString',
          coordinates: l.pathCoords,
        },
      }));

    // Deduplicate station coordinate order while preserving stop numbers (e.g. "1,6" if revisited)
    const stopIndexMap = new Map<string, number[]>();
    tripStopIds.forEach((sid, i) => {
      if (tripDay && !visibleStops.has(i)) return;
      const list = stopIndexMap.get(sid) ?? [];
      list.push(i + 1);
      stopIndexMap.set(sid, list);
    });

    const stopFeatures: Feature[] = [];
    for (const [sid, indices] of stopIndexMap.entries()) {
      const st = STATION_BY_ID[sid];
      if (!st) continue;
      stopFeatures.push({
        type: 'Feature',
        properties: {
          stationId: sid,
          badge: indices.length > 2 ? `${indices[0]}…` : indices.join('·'),
        },
        geometry: {
          type: 'Point',
          coordinates: st.coords,
        },
      });
    }

    return {
      tripBounds: bounds.isEmpty() ? undefined : bounds,
      tripRouteGeoJson: {
        type: 'FeatureCollection',
        features: routeFeatures,
      } as FeatureCollection,
      tripStopsGeoJson: {
        type: 'FeatureCollection',
        features: stopFeatures,
      } as FeatureCollection,
    };
  }, [tripStopIds, tripLegs, tripDay]);

  // 4. Initialize MapLibre GL JS instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialBounds =
      selectedPassIds.length > 0
        ? getPassesBounds(selectedPassIds) ?? REGION_BOUNDS.all
        : REGION_BOUNDS[activeRegion] ?? REGION_BOUNDS.all;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: localMap ? {
        version: 8,
        sources: {},
        layers: [{ id: 'paper', type: 'background', paint: { 'background-color': '#FAF9F6' } }],
      } : BASEMAP_STYLE,
      bounds: initialBounds,
      fitBoundsOptions: {
        padding: compact ? 36 : 64,
        maxZoom: compact ? 10.5 : 11.5,
      },
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({
        compact: false,
        customAttribution: '<a href="https://github.com/yukiice/GoToJapanPass#站点坐标来源" target="_blank" rel="noreferrer">国土交通省</a>',
      }),
      'bottom-right'
    );

    map.on('load', () => {
      // Sources
      map.addSource('base-network', {
        type: 'geojson',
        data: baseNetworkGeoJson,
      });
      map.addSource('excluded-lines', {
        type: 'geojson',
        data: excludedLinesGeoJson,
      });
      map.addSource('active-lines', {
        type: 'geojson',
        data: activeLinesGeoJson,
      });
      map.addSource('stations', {
        type: 'geojson',
        data: stationsGeoJson,
      });
      map.addSource('trip-route', {
        type: 'geojson',
        data: tripRouteGeoJson,
      });
      map.addSource('trip-stops', {
        type: 'geojson',
        data: tripStopsGeoJson,
      });

      // Layer 1: Nationwide railway skeleton (highlights authentic operator brand colors when operatorFilter is active)
      map.addLayer({
        id: 'base-network-line',
        type: 'line',
        source: 'base-network',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'case',
            ['all', ['==', ['get', 'isOpFiltered'], 1], ['==', ['get', 'isOpMatch'], 1]],
            ['get', 'operatorColor'],
            '#B8C2CC',
          ],
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            [
              'case',
              ['all', ['==', ['get', 'isOpFiltered'], 1], ['==', ['get', 'isOpMatch'], 1]],
              3.0,
              1.1,
            ],
            9,
            [
              'case',
              ['all', ['==', ['get', 'isOpFiltered'], 1], ['==', ['get', 'isOpMatch'], 1]],
              4.8,
              2.0,
            ],
          ],
          'line-opacity': [
            'case',
            ['==', ['get', 'isOpFiltered'], 1],
            ['case', ['==', ['get', 'isOpMatch'], 1], 0.96, 0.12],
            0.55,
          ],
        },
      });

      // Layer 2: Excluded trap warning lines (red dashed)
      map.addLayer({
        id: 'excluded-warning-line',
        type: 'line',
        source: 'excluded-lines',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
          visibility: showExcluded ? 'visible' : 'none',
        },
        paint: {
          'line-color': '#C9402C',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.2, 9, 3.6],
          'line-dasharray': [2.2, 2.2],
          'line-opacity': 0.78,
        },
      });

      // Layer 3: Soft halo behind active pass corridors
      map.addLayer({
        id: 'active-pass-glow',
        type: 'line',
        source: 'active-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'passColor'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 8, 9, 12],
          'line-offset': ['get', 'offset'],
          'line-opacity': 0.16,
          'line-blur': 4,
        },
      });

      // Layer 3b: Shinkansen crisp white outer casing (official Japanese rail map distinction)
      map.addLayer({
        id: 'active-shinkansen-casing',
        type: 'line',
        source: 'active-lines',
        filter: ['==', ['get', 'mode'], 'shinkansen'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 6.2, 9, 8.6],
          'line-offset': ['get', 'offset'],
          'line-opacity': 0.92,
        },
      });

      // Layer 4: Active pass — Full Included (crisp solid line)
      map.addLayer({
        id: 'active-pass-included',
        type: 'line',
        source: 'active-lines',
        filter: ['==', ['get', 'accessType'], 'included'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'passColor'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3.2, 9, 4.8],
          'line-offset': ['get', 'offset'],
          'line-opacity': 0.94,
        },
      });

      // Layer 5: Active pass — Surcharge Needed (clear dashed line)
      map.addLayer({
        id: 'active-pass-surcharge',
        type: 'line',
        source: 'active-lines',
        filter: ['==', ['get', 'accessType'], 'surcharge'],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'passColor'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3.0, 9, 4.4],
          'line-dasharray': [3.2, 1.8],
          'line-offset': ['get', 'offset'],
          'line-opacity': 0.92,
        },
      });

      // Layer 6: Active pass — Special Surcharge (dot-dash line)
      map.addLayer({
        id: 'active-pass-special',
        type: 'line',
        source: 'active-lines',
        filter: ['==', ['get', 'accessType'], 'specialSurcharge'],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': '#D97706',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3.2, 9, 4.6],
          'line-dasharray': [4, 1.6, 1.2, 1.6],
          'line-offset': ['get', 'offset'],
          'line-opacity': 0.95,
        },
      });

      // Layer 6b: User's multi-stop itinerary trajectory (crisp white casing + vermilion dashed route)
      map.addLayer({
        id: 'trip-route-casing',
        type: 'line',
        source: 'trip-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 5.5, 9, 7.5],
          'line-opacity': 0.92,
        },
      });
      map.addLayer({
        id: 'trip-route-line',
        type: 'line',
        source: 'trip-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.8, 9, 4.0],
          'line-dasharray': [2.4, 1.8],
          'line-opacity': 0.95,
        },
      });

      // Layer 7a: Selected station indigo pulse halo (always visible at any zoom)
      map.addLayer({
        id: 'station-selected-halo',
        type: 'circle',
        source: 'stations',
        filter: ['==', ['get', 'isSelected'], 1],
        paint: {
          'circle-radius': 13.5,
          'circle-color': '#1B365D',
          'circle-opacity': 0.22,
          'circle-stroke-color': '#1B365D',
          'circle-stroke-width': 2,
        },
      });

      // Helper expression: refined editorial stroke color by scenic spotType
      const spotStrokeColor: maplibregl.ExpressionSpecification = [
        'match',
        ['get', 'spotType'],
        'shrine',
        '#C9402C',
        'onsen',
        '#D97706',
        'theme_park',
        '#E11D48',
        'ski',
        '#0284C7',
        '#1B365D',
      ];

      // Layer 7b–7e: 4-tier zoom-progressive station dots & hit targets
      // Tier 4 (street-level scenic / temple / landmark stops, 86 stations): appears at zoom >= 10.2
      map.addLayer({
        id: 'station-hit-t4',
        type: 'circle',
        source: 'stations',
        minzoom: 10.2,
        filter: ['all', ['==', ['get', 'tier'], 4], ['!=', ['get', 'isSelected'], 1]],
        paint: {
          'circle-radius': 12,
          'circle-color': '#000000',
          'circle-opacity': 0,
        },
      });
      map.addLayer({
        id: 'station-circles-t4',
        type: 'circle',
        source: 'stations',
        minzoom: 10.2,
        filter: ['all', ['==', ['get', 'tier'], 4], ['!=', ['get', 'isSelected'], 1]],
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isActive'], 1], 3.0, 2.0],
          'circle-color': ['case', ['==', ['get', 'isActive'], 1], '#FFFFFF', '#E7E5E0'],
          'circle-stroke-color': ['case', ['==', ['get', 'isActive'], 1], spotStrokeColor, '#CBD5E1'],
          'circle-stroke-width': ['case', ['==', ['get', 'isActive'], 1], 1.5, 1],
          'circle-stroke-opacity': [
            'case',
            ['==', ['get', 'isSpotDimmed'], 1],
            0.12,
            1,
          ],
          'circle-opacity': [
            'case',
            ['==', ['get', 'isSpotDimmed'], 1],
            0.12,
            ['==', ['get', 'isActive'], 1],
            0.95,
            0.42,
          ],
        },
      });

      // Tier 3 (inner-city / local branch & scenic stops, 244 stations): appears at zoom >= 8.6
      map.addLayer({
        id: 'station-hit-t3',
        type: 'circle',
        source: 'stations',
        minzoom: 8.6,
        filter: ['all', ['==', ['get', 'tier'], 3], ['!=', ['get', 'isSelected'], 1]],
        paint: {
          'circle-radius': 13,
          'circle-color': '#000000',
          'circle-opacity': 0,
        },
      });
      map.addLayer({
        id: 'station-circles-t3',
        type: 'circle',
        source: 'stations',
        minzoom: 8.6,
        filter: ['all', ['==', ['get', 'tier'], 3], ['!=', ['get', 'isSelected'], 1]],
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isActive'], 1], 3.5, 2.2],
          'circle-color': ['case', ['==', ['get', 'isActive'], 1], '#FFFFFF', '#E7E5E0'],
          'circle-stroke-color': ['case', ['==', ['get', 'isActive'], 1], spotStrokeColor, '#CBD5E1'],
          'circle-stroke-width': ['case', ['==', ['get', 'isActive'], 1], 1.6, 1],
          'circle-stroke-opacity': [
            'case',
            ['==', ['get', 'isSpotDimmed'], 1],
            0.14,
            1,
          ],
          'circle-opacity': [
            'case',
            ['==', ['get', 'isSpotDimmed'], 1],
            0.14,
            ['==', ['get', 'isActive'], 1],
            0.96,
            0.45,
          ],
        },
      });

      // Tier 2 (popular scenic / onsen / shrine / theme-park stations, 188 stations): appears at zoom >= 6.2
      map.addLayer({
        id: 'station-hit-t2',
        type: 'circle',
        source: 'stations',
        minzoom: 6.2,
        filter: ['all', ['==', ['get', 'tier'], 2], ['!=', ['get', 'isSelected'], 1]],
        paint: {
          'circle-radius': 14,
          'circle-color': '#000000',
          'circle-opacity': 0,
        },
      });
      map.addLayer({
        id: 'station-circles-t2',
        type: 'circle',
        source: 'stations',
        minzoom: 6.2,
        filter: ['all', ['==', ['get', 'tier'], 2], ['!=', ['get', 'isSelected'], 1]],
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isActive'], 1], 4.2, 2.6],
          'circle-color': [
            'case',
            ['==', ['get', 'isAirport'], 1],
            '#C9402C',
            ['==', ['get', 'isActive'], 1],
            '#FFFFFF',
            '#E7E5E0',
          ],
          'circle-stroke-color': [
            'case',
            ['==', ['get', 'isAirport'], 1],
            '#FFFFFF',
            ['==', ['get', 'isActive'], 1],
            spotStrokeColor,
            '#94A3B8',
          ],
          'circle-stroke-width': ['case', ['==', ['get', 'isActive'], 1], 1.8, 1],
          'circle-stroke-opacity': [
            'case',
            ['==', ['get', 'isSpotDimmed'], 1],
            0.15,
            1,
          ],
          'circle-opacity': [
            'case',
            ['==', ['get', 'isSpotDimmed'], 1],
            0.15,
            ['==', ['get', 'isActive'], 1],
            1,
            0.48,
          ],
        },
      });

      // Tier 1 + Selected (major cities & international airports, 54 stations): always visible
      map.addLayer({
        id: 'station-hit-t1',
        type: 'circle',
        source: 'stations',
        filter: ['any', ['==', ['get', 'tier'], 1], ['==', ['get', 'isSelected'], 1]],
        paint: {
          'circle-radius': 16,
          'circle-color': '#000000',
          'circle-opacity': 0,
        },
      });
      map.addLayer({
        id: 'station-circles-t1',
        type: 'circle',
        source: 'stations',
        filter: ['any', ['==', ['get', 'tier'], 1], ['==', ['get', 'isSelected'], 1]],
        paint: {
          'circle-radius': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            7,
            ['==', ['get', 'isActive'], 1],
            5.4,
            3.6,
          ],
          'circle-color': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            '#1B365D',
            ['==', ['get', 'isAirport'], 1],
            '#C9402C',
            ['==', ['get', 'isActive'], 1],
            '#FFFFFF',
            '#E7E5E0',
          ],
          'circle-stroke-color': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            '#FFFFFF',
            ['==', ['get', 'isAirport'], 1],
            '#FFFFFF',
            ['==', ['get', 'isActive'], 1],
            '#1B365D',
            '#94A3B8',
          ],
          'circle-stroke-width': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            2.5,
            ['==', ['get', 'isActive'], 1],
            2,
            1.2,
          ],
          'circle-stroke-opacity': [
            'case',
            ['==', ['get', 'isSpotDimmed'], 1],
            0.15,
            1,
          ],
          'circle-opacity': [
            'case',
            ['==', ['get', 'isSpotDimmed'], 1],
            0.18,
            ['==', ['get', 'isActive'], 1],
            1,
            0.55,
          ],
        },
      });

      // Layer 8: 4-tier zoom-progressive station labels (Tier 1 & selected always take priority)
      map.addLayer({
        id: 'station-labels-t4',
        type: 'symbol',
        source: 'stations',
        minzoom: 10.4,
        filter: [
          'all',
          ['==', ['get', 'tier'], 4],
          ['!=', ['get', 'isSelected'], 1],
          ['==', ['get', 'isActive'], 1],
          ['!=', ['get', 'isSpotDimmed'], 1],
          ['!=', ['get', 'isSpotMatch'], 1],
        ],
        layout: {
          'text-field': ['get', 'name'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 10.4, 9.8, 13, 11.2],
          'text-offset': [0, 0.9],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-padding': 3,
          'symbol-sort-key': 4,
        },
        paint: {
          'text-color': '#57534E',
          'text-halo-color': '#FAF9F6',
          'text-halo-width': 1.5,
        },
      });

      map.addLayer({
        id: 'station-labels-t3',
        type: 'symbol',
        source: 'stations',
        minzoom: 9.0,
        filter: [
          'all',
          ['==', ['get', 'tier'], 3],
          ['!=', ['get', 'isSelected'], 1],
          ['==', ['get', 'isActive'], 1],
          ['!=', ['get', 'isSpotDimmed'], 1],
          ['!=', ['get', 'isSpotMatch'], 1],
        ],
        layout: {
          'text-field': ['get', 'name'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 9, 10, 12, 11.5],
          'text-offset': [0, 0.95],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-padding': 3,
          'symbol-sort-key': 3,
        },
        paint: {
          'text-color': '#44403C',
          'text-halo-color': '#FAF9F6',
          'text-halo-width': 1.6,
        },
      });

      map.addLayer({
        id: 'station-labels-t2',
        type: 'symbol',
        source: 'stations',
        minzoom: 6.4,
        filter: [
          'all',
          ['==', ['get', 'tier'], 2],
          ['!=', ['get', 'isSelected'], 1],
          ['==', ['get', 'isActive'], 1],
          ['!=', ['get', 'isSpotDimmed'], 1],
          ['!=', ['get', 'isSpotMatch'], 1],
        ],
        layout: {
          'text-field': [
            'step',
            ['zoom'],
            ['get', 'shortName'],
            8.5,
            ['get', 'name'],
          ],
          'text-size': ['interpolate', ['linear'], ['zoom'], 6.4, 10.2, 10, 12],
          'text-offset': [0, 1.0],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-padding': 3,
          'symbol-sort-key': 2,
        },
        paint: {
          'text-color': '#292524',
          'text-halo-color': '#FAF9F6',
          'text-halo-width': 1.7,
        },
      });

      map.addLayer({
        id: 'station-labels-t1',
        type: 'symbol',
        source: 'stations',
        filter: [
          'any',
          ['==', ['get', 'isSelected'], 1],
          [
            'all',
            ['==', ['get', 'tier'], 1],
            ['!=', ['get', 'isSpotDimmed'], 1],
            ['!=', ['get', 'isSpotMatch'], 1],
          ],
        ],
        layout: {
          'text-field': [
            'step',
            ['zoom'],
            [
              'case',
              ['==', ['get', 'isSelected'], 1],
              ['get', 'name'],
              ['get', 'shortName'],
            ],
            8.5,
            ['get', 'name'],
          ],
          'text-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4.5,
            10.5,
            8,
            12.5,
          ],
          'text-offset': [0, 1.08],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-padding': 3,
          'symbol-sort-key': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            0,
            ['==', ['get', 'isAirport'], 1],
            1,
            1,
          ],
        },
        paint: {
          'text-color': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            '#1B365D',
            ['==', ['get', 'isActive'], 1],
            '#1C1917',
            '#78716C',
          ],
          'text-halo-color': '#FAF9F6',
          'text-halo-width': 1.9,
        },
      });

      // Layer 8b: Scenic Category Spotlight Layers (visible at ALL zoom levels when spotFilter is active)
      const spotFillColor: maplibregl.ExpressionSpecification = [
        'case',
        ['==', ['get', 'isAirport'], 1],
        '#C9402C',
        [
          'match',
          ['get', 'spotType'],
          'onsen',
          '#D97706',
          'shrine',
          '#C9402C',
          'theme_park',
          '#DB2777',
          'ski',
          '#0284C7',
          'scenic',
          '#0D9488',
          '#1B365D',
        ],
      ];

      map.addLayer({
        id: 'station-spot-filter-hit',
        type: 'circle',
        source: 'stations',
        filter: ['==', ['get', 'isSpotMatch'], 1],
        paint: {
          'circle-radius': 15,
          'circle-color': '#000000',
          'circle-opacity': 0,
        },
      });
      map.addLayer({
        id: 'station-spot-filter-circles',
        type: 'circle',
        source: 'stations',
        filter: ['==', ['get', 'isSpotMatch'], 1],
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4.5,
            5.0,
            9.5,
            6.8,
          ],
          'circle-color': spotFillColor,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.0,
          'circle-opacity': ['case', ['==', ['get', 'isActive'], 1], 0.98, 0.55],
        },
      });
      map.addLayer({
        id: 'station-spot-filter-labels',
        type: 'symbol',
        source: 'stations',
        filter: [
          'all',
          ['==', ['get', 'isSpotMatch'], 1],
          ['!=', ['get', 'isSelected'], 1],
        ],
        layout: {
          'text-field': [
            'step',
            ['zoom'],
            ['get', 'shortName'],
            8.2,
            ['get', 'name'],
          ],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4.8, 10.2, 9.5, 12.2],
          'text-offset': [0, 1.08],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-padding': 3,
          'symbol-sort-key': 0.5,
        },
        paint: {
          'text-color': spotFillColor,
          'text-halo-color': '#FAF9F6',
          'text-halo-width': 1.9,
        },
      });

      // Layer 9: Numbered itinerary stop pins (always visible on top of station dots)
      map.addLayer({
        id: 'trip-stops-circle',
        type: 'circle',
        source: 'trip-stops',
        paint: {
          'circle-radius': 10,
          'circle-color': '#C9402C',
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.2,
        },
      });
      map.addLayer({
        id: 'trip-stops-label',
        type: 'symbol',
        source: 'trip-stops',
        layout: {
          'text-field': ['get', 'badge'],
          'text-size': 10.5,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: {
          'text-color': '#FFFFFF',
        },
      });

      // Interactive hover on corridors
      const interactiveLineLayers = [
        'active-pass-included',
        'active-pass-surcharge',
        'active-pass-special',
        'excluded-warning-line',
      ];

      const handleLineHover = (e: maplibregl.MapLayerMouseEvent) => {
        const feat = e.features?.[0];
        if (!feat || !feat.properties) return;
        map.getCanvas().style.cursor = 'pointer';
        setHoverInfo({
          x: e.point.x,
          y: e.point.y,
          corridorName: String(feat.properties.corridorName ?? ''),
          operator: String(feat.properties.operator ?? ''),
          passName: String(feat.properties.passName ?? ''),
          passColor: String(feat.properties.passColor ?? '#1B365D'),
          accessType: feat.properties.accessType as HoverTooltip['accessType'],
          note: feat.properties.note ? String(feat.properties.note) : undefined,
        });
      };

      const handleLeave = () => {
        map.getCanvas().style.cursor = '';
        setHoverInfo(null);
      };

      for (const layerId of interactiveLineLayers) {
        map.on('mousemove', layerId, handleLineHover);
        map.on('mouseleave', layerId, handleLeave);
      }

      // Interactive hover & prioritized single-fire click on spotlight + 4 tiers of stations & labels
      const stationInteractiveLayers = [
        'station-spot-filter-hit',
        'station-spot-filter-labels',
        'station-hit-t1',
        'station-labels-t1',
        'station-hit-t2',
        'station-labels-t2',
        'station-hit-t3',
        'station-labels-t3',
        'station-hit-t4',
        'station-labels-t4',
      ];
      for (const stLayer of stationInteractiveLayers) {
        map.on('mouseenter', stLayer, (e: maplibregl.MapLayerMouseEvent) => {
          map.getCanvas().style.cursor = 'pointer';
          if (compact) return;
          const sid = e.features?.[0]?.properties?.stationId;
          const st = sid ? STATION_BY_ID[String(sid)] : undefined;
          if (st) {
            setHoverInfo(null);
            setStationHover({
              x: e.point.x,
              y: e.point.y,
              name: st.name,
              jaName: st.jaName,
              operators: getStationOperators(st.id),
            });
          }
        });
        map.on('mouseleave', stLayer, () => {
          map.getCanvas().style.cursor = '';
          setStationHover(null);
        });
      }

      if (!compact) {
        map.on('mouseenter', 'trip-route-line', () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'trip-route-line', () => { map.getCanvas().style.cursor = ''; });
        map.on('click', (e: maplibregl.MapMouseEvent) => {
          const rendered = map.queryRenderedFeatures(e.point, {
            layers: stationInteractiveLayers.filter((id) => Boolean(map.getLayer(id))),
          });
          // A label may extend across a nearby route. Only a station marker
          // takes precedence when the user taps the itinerary itself.
          if (!rendered.some(feature => feature.layer.type === 'circle')) {
            const { x, y } = e.point;
            const lines = map.queryRenderedFeatures([[x - 5, y - 5], [x + 5, y + 5]], { layers: ['trip-route-line'] });
            const indices = [...new Set(lines.map(line => Number(line.properties.legIndex)))].sort((a,b) => a - b);
            if (indices.length && tripClick.current) {
              setStationHover(null);
              tripClick.current(indices);
              return;
            }
            if (!rendered.length) return;
          }
          // Prioritize selected -> spot-filter match -> Tier 1 -> Tier 2 -> Tier 3 -> Tier 4
          rendered.sort((a, b) => {
            const sa = Number(a.properties?.isSelected ?? 0);
            const sb = Number(b.properties?.isSelected ?? 0);
            if (sa !== sb) return sb - sa;
            const ma = Number(a.properties?.isSpotMatch ?? 0);
            const mb = Number(b.properties?.isSpotMatch ?? 0);
            if (ma !== mb) return mb - ma;
            return Number(a.properties?.tier ?? 3) - Number(b.properties?.tier ?? 3);
          });
          const sid = rendered[0]?.properties?.stationId;
          if (sid && STATION_BY_ID[String(sid)]) {
            const st = STATION_BY_ID[String(sid)];
            setHoverInfo(null);
            if (onStationSelectRef.current) {
              onStationSelectRef.current(st);
            } else {
              setInternalStation(st);
            }
          }
        });
      }

      setCurrentZoom(Number(map.getZoom().toFixed(1)));
      map.on('zoomend', () => {
        setCurrentZoom(Number(map.getZoom().toFixed(1)));
      });

      setMapReady(true);
    });

    map.on('error', () => {
      // A failed initial style download would otherwise suppress every local layer.
      if (!localMap && !map.getStyle()) setLocalMap(true);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localMap]);

  // 5. Update GeoJSON sources reactively when selection or operator filter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    (map.getSource('base-network') as maplibregl.GeoJSONSource | undefined)?.setData(
      baseNetworkGeoJson
    );
    (map.getSource('active-lines') as maplibregl.GeoJSONSource | undefined)?.setData(
      activeLinesGeoJson
    );
    (map.getSource('excluded-lines') as maplibregl.GeoJSONSource | undefined)?.setData(
      excludedLinesGeoJson
    );
    (map.getSource('stations') as maplibregl.GeoJSONSource | undefined)?.setData(
      stationsGeoJson
    );
    (map.getSource('trip-route') as maplibregl.GeoJSONSource | undefined)?.setData(
      tripRouteGeoJson
    );
    (map.getSource('trip-stops') as maplibregl.GeoJSONSource | undefined)?.setData(
      tripStopsGeoJson
    );
  }, [
    mapReady,
    baseNetworkGeoJson,
    activeLinesGeoJson,
    excludedLinesGeoJson,
    stationsGeoJson,
    tripRouteGeoJson,
    tripStopsGeoJson,
  ]);

  // 6. Toggle excluded warning layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('excluded-warning-line')) {
      map.setLayoutProperty(
        'excluded-warning-line',
        'visibility',
        showExcluded ? 'visible' : 'none'
      );
    }
  }, [mapReady, showExcluded]);

  // Keep the route above the mobile sheet and to the left of the desktop panel.
  const visibleTripBounds = tripCamera === 'fit' ? tripBounds : undefined;
  // 7. Smooth camera fitBounds when selected passes or region change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const isNarrow = window.innerWidth < 640;

    if (tripCamera === 'manual') return;
    if (visibleTripBounds) {
      const height = map.getContainer().clientHeight;
      map.fitBounds(visibleTripBounds, {
        padding: window.innerWidth < 1024
          ? { top: isNarrow ? 150 : 176, bottom: Math.min(height - 220, Math.ceil(window.innerHeight * 0.54) + 60), left: 62, right: 62 }
          : { top: 180, bottom: 80, left: 64, right: 480 },
        maxZoom: 13,
        duration: 550,
      });
      return;
    }
    if (selectedPassIds.length > 0) {
      const targetBounds = getPassesBounds(selectedPassIds);
      if (targetBounds) {
        map.fitBounds(targetBounds, {
          padding: compact
            ? 36
            : isNarrow
              ? { top: 110, bottom: 110, left: 24, right: 24 }
              : { top: 110, bottom: 70, left: 60, right: onStationSelectRef.current ? 410 : 70 },
          maxZoom: compact ? 11.5 : 12.8,
          duration: 620,
        });
      }
      return;
    }

    if (focusStationId && STATION_BY_ID[focusStationId]) {
      const st = STATION_BY_ID[focusStationId];
      const desiredZoom =
        st.tier === 4 ? 12.2 : st.tier === 3 ? 11.0 : st.tier === 2 ? 9.4 : 8.2;
      // The station sheet sits 36px above the bottom and can occupy 54vh.
      // Keep the marker and its label between that sheet and the search filters.
      const bottomSheet = onStationSelectRef.current && window.innerWidth < 1024;
      const sheetPadding = Math.min(Math.ceil(window.innerHeight * 0.54) + 36,
        Math.max(0, map.getContainer().clientHeight - 176));
      map.flyTo({
        center: st.coords,
        zoom: Math.max(map.getZoom(), desiredZoom),
        padding: bottomSheet
          ? { top: isNarrow ? 120 : 155, bottom: sheetPadding, left: 24, right: 24 }
          : { top: 100, bottom: 60, left: 40, right: onStationSelectRef.current ? 390 : 40 },
        duration: 650,
      });
      return;
    }

    const regionTarget = REGION_BOUNDS[activeRegion] ?? REGION_BOUNDS.all;
    map.fitBounds(regionTarget, {
      padding: compact
        ? 36
        : isNarrow
          ? { top: 110, bottom: 110, left: 24, right: 24 }
          : { top: 105, bottom: 50, left: 50, right: 50 },
      maxZoom: compact ? 10.5 : 11.2,
      duration: 620,
    });
  }, [mapReady, selectedPassIds, activeRegion, focusStationId, compact, tripCamera, visibleTripBounds]);

  const handleFitSelection = () => {
    const map = mapRef.current;
    if (!map) return;
    const bounds =
      selectedPassIds.length > 0
        ? getPassesBounds(selectedPassIds) ?? REGION_BOUNDS.all
        : REGION_BOUNDS.all;
    map.fitBounds(bounds, { padding: compact ? 36 : 70, maxZoom: 11.2, duration: 550 });
  };

  const handleFitJapan = () => {
    mapRef.current?.fitBounds(REGION_BOUNDS.all, { padding: 40, duration: 600 });
  };

  const stationHits = useMemo(
    () => (selectedStation ? getPassesCoveringStation(selectedStation.id) : []),
    [selectedStation]
  );

  return (
    <div
      className={`relative overflow-hidden bg-[#EBF0F4] ${className}`}
    >
      {/* MapLibre WebGL Container */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Legend & Excluded Toggle (clears bottom-right OSM attribution on mobile & desktop) */}
      <div
        className={`pointer-events-auto absolute left-2.5 z-10 flex flex-wrap items-center gap-1.5 sm:left-3 ${
          legendPosition === 'bottom-left'
            ? 'bottom-7 right-auto max-w-[calc(100%-64px)] lg:bottom-3 lg:max-w-[calc(100%-340px)]'
            : 'top-3'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E7E5E0] bg-white/95 px-2 py-1.5 text-[10px] font-medium text-[#44403C] shadow-md backdrop-blur-md sm:gap-2.5 sm:px-3 sm:py-2 sm:text-[11px]">
          <span className="inline-flex items-center gap-1 sm:gap-1.5">
            <span className="h-[3px] w-3 rounded-full bg-[#1B365D] sm:w-4" />
            全包可用
          </span>
          <span className="inline-flex items-center gap-1 sm:gap-1.5">
            <span className="w-3 border-t-[2.5px] border-dashed border-[#007ED5] sm:w-4" />
            特急需补券
          </span>
          {!compact && (
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <span className="w-4 border-t-[2.5px] border-dotted border-amber-600" />
              专用追加券
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowExcluded((v) => !v)}
            title="开关红色避坑排除路段显示"
            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold transition sm:px-2 ${
              showExcluded
                ? 'bg-[#C9402C]/12 text-[#C9402C]'
                : 'bg-[#F5F3EF] text-[#78716C] hover:text-[#1C1917]'
            }`}
          >
            {showExcluded ? (
              <Eye className="h-3 w-3" />
            ) : (
              <EyeOff className="h-3 w-3" />
            )}
            避坑排除段
          </button>
          {!compact && (
            <span className="hidden items-center gap-1 border-l border-[#E7E5E0] pl-2 text-[10px] text-[#78716C] sm:inline-flex">
              {spotFilter !== 'all' ? (
                <span className="font-semibold text-[#C9402C]">
                  已全图高亮筛选景区 · 点击任意彩点查可用通票
                </span>
              ) : currentZoom >= 10.4 ? (
                <span className="font-semibold text-emerald-700">
                  已展开全部 {MAP_STATIONS.length} 景区与街道级细站
                </span>
              ) : currentZoom >= 8.6 ? (
                <span className="font-medium text-[#1B365D]">
                  支线站已展开 · 继续放大看街道级景区站
                </span>
              ) : currentZoom >= 6.2 ? (
                <span>
                  景区城镇已展开 · 继续放大看全 {MAP_STATIONS.length} 站
                </span>
              ) : (
                <span>
                  放大地图展开全部 {MAP_STATIONS.length} 景区与细分支线站
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Top-Right Compact Expand Button OR Interactive Hint */}
      {compact && onExpandToFullMap ? (
        <button
          type="button"
          onClick={onExpandToFullMap}
          className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E0] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#1B365D] shadow-md backdrop-blur-md transition hover:bg-[#1B365D] hover:text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          放大并叠加对比
        </button>
      ) : !compact && !hideBottomHint ? (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden sm:block">
          <div className="rounded-xl border border-[#E7E5E0] bg-white/92 px-3 py-1.5 text-[11px] font-medium text-[#57534E] shadow-sm backdrop-blur-md">
            提示：悬停高亮线路看补票规则 · 点击任意车站圆点可反查「哪些通票能到该站」
          </div>
        </div>
      ) : null}

      {/* Right-Side Map Zoom & Fit Controls (shifts left smoothly when right Pass panel is open) */}
      <div
        className={`absolute bottom-8 right-3 z-10 flex flex-col gap-1.5 transition-all duration-300 ${
          controlsShiftLeft ? 'lg:right-[416px]' : 'lg:right-4'
        }`}
      >
        <div className="flex flex-col overflow-hidden rounded-xl border border-[#E7E5E0] bg-white/95 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            aria-label="放大地图"
            title="放大地图"
            className="p-2 text-[#44403C] transition hover:bg-[#F5F3EF] hover:text-[#1B365D]"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="border-t border-[#F1EFEA]" />
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            aria-label="缩小地图"
            title="缩小地图"
            className="p-2 text-[#44403C] transition hover:bg-[#F5F3EF] hover:text-[#1B365D]"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleFitSelection}
          aria-label="自适应当前通票视角"
          title="自适应当前通票视角"
          className="rounded-xl border border-[#E7E5E0] bg-white/95 p-2 text-[#44403C] shadow-md backdrop-blur-md transition hover:bg-[#1B365D] hover:text-white"
        >
          <Compass className="h-4 w-4" />
        </button>

        {!compact && (
          <button
            type="button"
            onClick={handleFitJapan}
            aria-label="全国全景"
            title="回到日本全国全景"
            className="rounded-xl border border-[#E7E5E0] bg-white/95 px-2 py-1.5 text-[10px] font-bold text-[#44403C] shadow-md backdrop-blur-md transition hover:bg-[#1B365D] hover:text-white"
          >
            全景
          </button>
        )}
      </div>

      {/* Floating Corridor Hover Tooltip */}
      <AnimatePresence>
        {hoverInfo && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            style={{
              left: Math.min(hoverInfo.x + 14, (containerRef.current?.clientWidth ?? 600) - 290),
              top: Math.max(hoverInfo.y - 12, 54),
            }}
            className="pointer-events-none absolute z-20 w-[272px] rounded-xl border border-[#E7E5E0] bg-white/98 p-3 shadow-xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: hoverInfo.passColor }}
                />
                <span className="truncate text-[11px] font-bold text-[#1C1917]">
                  {hoverInfo.passName}
                </span>
              </div>
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  hoverInfo.accessType === 'included'
                    ? 'bg-emerald-50 text-emerald-700'
                    : hoverInfo.accessType === 'surcharge'
                      ? 'bg-amber-50 text-amber-800'
                      : hoverInfo.accessType === 'specialSurcharge'
                        ? 'bg-orange-50 text-orange-800'
                        : 'bg-rose-50 text-[#C9402C]'
                }`}
              >
                {hoverInfo.accessType === 'included'
                  ? '全包可用'
                  : hoverInfo.accessType === 'surcharge'
                    ? '特急补券'
                    : hoverInfo.accessType === 'specialSurcharge'
                      ? '需追加券'
                      : '明确排除'}
              </span>
            </div>
            <div className="mt-1.5 text-xs font-semibold text-[#1B365D]">
              {hoverInfo.corridorName}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#57534E]">
              <span
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                style={{
                  backgroundColor: getPrimaryOperatorBadge(hoverInfo.operator).color,
                }}
              >
                {getPrimaryOperatorBadge(hoverInfo.operator).group}
              </span>
              <span className="truncate font-semibold text-[#1C1917]">
                {hoverInfo.operator}
              </span>
            </div>
            {hoverInfo.note && (
              <div className="mt-1.5 flex items-start gap-1 border-t border-[#F1EFEA] pt-1.5 text-[11px] leading-snug text-[#57534E]">
                {hoverInfo.accessType === 'excluded' && (
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[#C9402C]" />
                )}
                <span>{hoverInfo.note}</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Station Operator Ownership Tooltip */}
      <AnimatePresence>
        {!hoverInfo && stationHover && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            style={{
              left: Math.min(
                stationHover.x + 14,
                (containerRef.current?.clientWidth ?? 600) - 260
              ),
              top: Math.max(stationHover.y - 12, 54),
            }}
            className="pointer-events-none absolute z-20 w-[248px] rounded-xl border border-[#E7E5E0] bg-white/98 p-2.5 shadow-xl backdrop-blur-md"
          >
            <div className="text-xs font-extrabold text-[#1C1917]">
              {stationHover.name}
            </div>
            <div className="text-[10px] text-[#78716C]">
              {stationHover.jaName}
            </div>
            {stationHover.operators.length > 0 && (
              <div className="mt-1.5 border-t border-[#F1EFEA] pt-1.5">
                <div className="mb-1 text-[9.5px] font-semibold text-[#78716C]">
                  进驻铁路 / 交通公司（点击查可用通票）
                </div>
                <div className="flex flex-wrap gap-1">
                  {stationHover.operators.slice(0, 6).map((op) => (
                    <span
                      key={op.shortName}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: op.color }}
                    >
                      {op.shortName}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Station Reverse-Lookup Card (only when uncontrolled) */}
      <AnimatePresence>
        {!compact && !onStationSelect && selectedStation && (
          <motion.div
            initial={{ opacity: 0, x: 16, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            className="absolute right-3 top-3 z-20 flex max-h-[calc(100%-6rem)] w-80 flex-col overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white/98 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#F1EFEA] bg-[#FAF9F6] px-4 py-3">
              <div>
                <div className="flex items-center gap-1.5">
                  {selectedStation.isAirport && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-[#C9402C] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      <Plane className="h-2.5 w-2.5" />
                      机场
                    </span>
                  )}
                  <h4 className="text-sm font-extrabold text-[#1C1917]">
                    {selectedStation.name}
                  </h4>
                </div>
                <p className="mt-0.5 text-[11px] text-[#78716C]">
                  {selectedStation.jaName} · 共{' '}
                  <strong className="text-[#1B365D]">
                    {stationHits.length}
                  </strong>{' '}
                  款通票可到达
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInternalStation(null)}
                aria-label="关闭车站反查"
                className="rounded-full p-1 text-[#78716C] transition hover:bg-[#EDEAE4] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 divide-y divide-[#F5F3EF] overflow-y-auto p-2">
              {stationHits.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#A8A29E]">
                  暂无收录直达此站的通票
                </div>
              ) : (
                stationHits.map(({ pass, access }) => {
                  const isOnMap = selectedPassIds.includes(pass.id);
                  return (
                    <div
                      key={pass.id}
                      className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition hover:bg-[#FAF9F6]"
                    >
                      <button
                        type="button"
                        onClick={() => onInspectPass?.(pass)}
                        className="group min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: pass.brandColor }}
                          />
                          <span className="truncate text-xs font-bold text-[#1C1917] group-hover:text-[#1B365D]">
                            {pass.name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#78716C]">
                          <span className="font-semibold text-[#1B365D]">
                            {formatJpy(getMinAdultPrice(pass))} 起
                          </span>
                          <span>·</span>
                          <span
                            className={
                              access === 'included'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }
                          >
                            {access === 'included'
                              ? '全包可用'
                              : access === 'surcharge'
                                ? '特急需补券'
                                : '部分需追加券'}
                          </span>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        {onToggleMapPass && (
                          <button
                            type="button"
                            onClick={() => onToggleMapPass(pass.id)}
                            title={isOnMap ? '从地图移出' : '叠加到地图'}
                            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[10px] font-semibold transition ${
                              isOnMap
                                ? 'bg-[#1B365D] text-white'
                                : 'border border-[#E7E5E0] bg-white text-[#57534E] hover:border-[#1B365D] hover:text-[#1B365D]'
                            }`}
                          >
                            {isOnMap ? (
                              <>
                                <Check className="h-2.5 w-2.5" />
                                已叠加
                              </>
                            ) : (
                              <>
                                <Layers className="h-2.5 w-2.5" />
                                叠加
                              </>
                            )}
                          </button>
                        )}
                        {onInspectPass && (
                          <button
                            type="button"
                            onClick={() => onInspectPass(pass)}
                            aria-label={`查看 ${pass.name} 详情`}
                            className="rounded-full p-1 text-[#78716C] transition hover:bg-[#1B365D]/10 hover:text-[#1B365D]"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Station Operator Ownership Tooltip */}
      <AnimatePresence>
        {!hoverInfo && stationHover && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            style={{
              left: Math.min(
                stationHover.x + 14,
                (containerRef.current?.clientWidth ?? 600) - 260
              ),
              top: Math.max(stationHover.y - 12, 54),
            }}
            className="pointer-events-none absolute z-20 w-[248px] rounded-xl border border-[#E7E5E0] bg-white/98 p-2.5 shadow-xl backdrop-blur-md"
          >
            <div className="text-xs font-extrabold text-[#1C1917]">
              {stationHover.name}
            </div>
            <div className="text-[10px] text-[#78716C]">
              {stationHover.jaName}
            </div>
            {stationHover.operators.length > 0 && (
              <div className="mt-1.5 border-t border-[#F1EFEA] pt-1.5">
                <div className="mb-1 text-[9.5px] font-semibold text-[#78716C]">
                  进驻铁路 / 交通公司（点击查可用通票）
                </div>
                <div className="flex flex-wrap gap-1">
                  {stationHover.operators.slice(0, 6).map((op) => (
                    <span
                      key={op.shortName}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: op.color }}
                    >
                      {op.shortName}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
