# AGENTS.md

GoToJapanPass 是面向日本自由行的交通通票查询、覆盖可视化与省钱算账 Web 应用。当前已覆盖 **84 款日本通票（含 1 款历史记录）**、**814 个真实 WGS-84 车站/景区** 与 **273 条交通走廊**，支持离线 PWA、按天行程编排与滑动窗口最佳启用日优化。

- 线上地址：https://yukiice.github.io/GoToJapanPass/
- 远端仓库：`git@github.com:yukiice/GoToJapanPass.git`（分支 `main`）

## 目录结构

- `web/`：前端主应用（React 19 + TypeScript 7 + Vite 8 + Tailwind CSS v4 + Framer Motion + MapLibre GL JS v6），包管理器为 **pnpm**
  - `web/src/App.tsx`：顶层三 Tab 导航、搜索与筛选、行程持久化/草稿箱、分享链接、导出与打印入口
  - `web/src/components/`：核心 UI 组件（`HomeMapView.tsx`、`JapanPassMap.tsx`、`TripSavingsView.tsx`、`PassCard.tsx`、`PassTable.tsx`、`PassDetailDrawer.tsx`、`CompareModal.tsx`、`PrintableTripSheet.tsx`、`HighlightText.tsx`、`Toast.tsx`）
  - `web/src/data/passes-jr.ts` / `passes-kanto.ts` / `passes-kansai-others.ts`：84 款通票主数据（汇总于 `index.ts`）
  - `web/src/data/topology/stations-{north,kanto,chubu,kansai,west-south}.ts`：全国 814 站分大区坐标与别名数据
  - `web/src/data/map-topology.ts`：273 条交通走廊拓扑与 `REGION_BOUNDS`
  - `web/src/data/pass-map-coverage.ts`：通票与走廊映射（全包 / 特急补券 / 专用追加券 / 避坑排除段）
  - `web/src/data/operator-meta.ts`：日本铁路/地铁/巴士公司品牌色、归属解析与站点线路索引
  - `web/src/data/exchange-counters.ts`：16 个核心机场与枢纽通票兑换窗口 / 护照自助机指引
  - `web/src/data/station-trip-engine.ts`：全 814 站最短路算价、耗时估算、每日节奏诊断、滑动窗口通票优化器与经典预设
  - `web/src/data/trip-planner.ts`：33 段热门干线快算模式
  - `web/src/data/booking-channels.ts`：84 款通票官方资料和预约指引
  - `web/src/data/pass-perks.ts`：通票附带景点免票/体验/折扣福利数据
  - `web/src/utils/trip-storage.ts`：URL 分享参数编解码、`localStorage` 持久化与多草稿箱（`gtjp_trip_state_v1`、`gtjp_trip_drafts_v1`）
  - `web/src/utils/trip-export.ts`：Markdown 攻略导出生成
  - `web/public/`：PWA 静态资源（`icon.svg`、`manifest.webmanifest`、`sw.js`）
- `docs/`：架构选型、数据模型与 77 款通票参考清单（`01`～`06`）
- `.github/workflows/deploy-pages.yml`：推送 `main` 后自动构建并发布到 GitHub Pages

## 常用命令

所有前端命令在 `web/` 下执行，必须使用 `pnpm`：

```bash
cd web
pnpm dev                                # 启动本地开发服务器
pnpm run audit:sources                  # 离线校验票价来源及核价日期
pnpm verify                             # 自动校验拓扑、覆盖、短途路由、预设行程与兑换点完整性
pnpm build                              # 类型检查 (tsc --noEmit) + 生产构建 (base=/)
VITE_BASE_PATH=/GoToJapanPass/ pnpm build  # 模拟 GitHub Pages 子路径构建
VITE_BASE_PATH=/GoToJapanPass/ pnpm run verify:browser  # 使用 Chromium 测试子路径构建
pnpm preview                            # 预览生产构建产物
```

## 不可回退的产品与交互约束

1. **默认单人成人成本**：所有价格展示、行程算账与详情抽屉必须默认 **1 成人 / 0 儿童**；同行家庭人数核算仅作为可选功能，不可默认按 2 人计算。
2. **两段式搜索**：输入文字时只展示实时联想下拉，**不得自动过滤主列表或自动弹出结果面板**；必须等用户按 `Enter`、点击搜索按钮或点选联想项后才触发筛选/定位。
3. **顶层三 Tab 结构**：`地图找券`（默认全屏交互地图 + 悬浮搜索）｜`全部通票 84`｜`省钱算账`。
4. **视觉与交互一致性**：保持暖和纸编辑风配色（画布 `#FAF9F6`、靛蓝 `#1B365D`、朱红 `#C9402C`）；所有可交互元素保持 `cursor: pointer` 与平滑 hover/过渡动效；响应文案使用简体中文。
5. **移动端与地图边界**：改版地图悬浮条、图例或算账页工具栏/对比表时，必须兼顾 `390×844` 窄屏（无页面级横向溢出，图例不遮挡右下角 `© OpenStreetMap` 版权条，横滑筛选条保持右缘渐隐提示，对比表首列保持 `sticky left-0`）。

## 数据与技术约定

- **MapLibre GL JS v6 + Vite 8**：
  - 使用 `import * as maplibregl from 'maplibre-gl'` 并通过 `?url` 显式调用 `maplibregl.setWorkerUrl(maplibreWorkerUrl)`。
  - `web/vite.config.ts` 中保持 `optimizeDeps.exclude: ['maplibre-gl']` 与 `rolldownOptions.output.codeSplitting` 分包策略，避免主入口体积回涨。
- **铁路公司归属准确性**：新增或拆分线路时，优先按运营公司拆分为独立走廊，避免把多家私铁/地铁混入同一走廊导致站点 `operator-meta.ts` 归属串扰。
- **短途路由约束**：`station-trip-engine.ts` 中 `< 42 km` 同城短途禁止优先借道新干线，防止市内段被误算成新干线票价与耗时。
- **PWA 路径与缓存**：静态资源（`manifest.webmanifest`、`icon.svg`、`sw.js`）使用相对路径以兼容 `/` 与 `/GoToJapanPass/` 双环境；调整关键缓存策略时同步递增 `sw.js` 中的 `CACHE_NAME`。
- **代码懒加载**：非首屏重组件（`PassTable`、`PassDetailDrawer`、`CompareModal`、`TripSavingsView`）保持 `React.lazy` 按需加载。
- **本地存储兼容**：修改 `trip-storage.ts` 存储结构时须做好字段校验与向后兼容，避免旧用户 `localStorage` 数据报错。

## 修改后的必做核验

1. **拓扑与数据完整性**（修改 `stations-*.ts`、`map-topology.ts`、`pass-map-coverage.ts`、`booking-channels.ts` 后必跑）：

```bash
cd web && node -e '
import("vite").then(async ({ createServer }) => {
  const s = await createServer({ server: { middlewareMode: true }, appType: "custom" });
  const m = await s.ssrLoadModule("/src/data/map-topology.ts");
  const cov = await s.ssrLoadModule("/src/data/pass-map-coverage.ts");
  const data = await s.ssrLoadModule("/src/data/index.ts");
  const bk = await s.ssrLoadModule("/src/data/booking-channels.ts");
  const ids = new Set(); const dups = [];
  for (const st of m.MAP_STATIONS) { if (ids.has(st.id)) dups.push(st.id); ids.add(st.id); }
  const used = new Set(); const broken = [];
  for (const c of m.MAP_CORRIDORS) for (const sid of c.stationIds) { if (!ids.has(sid)) broken.push(`${c.id}:${sid}`); used.add(sid); }
  const orphans = m.MAP_STATIONS.filter(st => !used.has(st.id)).map(st => st.id);
  const badCov = [];
  for (const [pid, pc] of Object.entries(cov.PASS_MAP_COVERAGE)) {
    for (const cid of [...pc.included, ...(pc.surcharge || []), ...(pc.specialSurcharge || []), ...(pc.excludedWarning || [])]) {
      if (!m.CORRIDOR_BY_ID[cid]) badCov.push(`${pid}:${cid}`);
    }
  }
  const missingBk = data.ALL_PASSES.filter(p => !bk.getPassBookingGuide(p).officialLinks[0]?.url?.startsWith("https://")).map(p => p.id);
  console.log({ passes: data.ALL_PASSES.length, stations: m.MAP_STATIONS.length, corridors: m.MAP_CORRIDORS.length, dups, broken, orphans, badCov, missingBk });
  await s.close();
});
'
```

   确认 `dups`、`broken`、`orphans`、`badCov`、`missingBk` 全为空数组。

2. **双环境构建**：本地 `pnpm build` 与 `VITE_BASE_PATH=/GoToJapanPass/ pnpm build` 均需零报错通过。
3. **浏览器实测**：涉及 UI/交互/地图改动时，在桌面端（`1280×800`）与移动端（`390×844`）验证核心路径、无控制台报错与无失败请求，并检查实际截图后再提交。

## 发布与 Git 约定

- 默认仅在用户明确要求提交/推送时执行 `git commit` / `git push`。
- 推送 `main` 会触发 `.github/workflows/deploy-pages.yml`（需保持 `actions/configure-pages@v5` 步骤与 `VITE_BASE_PATH: /GoToJapanPass/`）。
- 提交信息使用清晰的 Conventional Commits 前缀（如 `feat:`、`fix:`、`ci:`、`docs:`）。
