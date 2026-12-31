import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const base = process.env.VITE_BASE_PATH || '/';
const server = process.env.APP_URL ? null : await preview({ base, preview: { host: '127.0.0.1', port: 0 } });
const url = process.env.APP_URL ?? server.resolvedUrls.local[0];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});

async function exercise(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 500, hasTouch: width < 500 });
  page.setDefaultTimeout(16000);
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
  page.on('requestfailed', request => {
    if (request.failure().errorText === 'net::ERR_ABORTED' && request.url().includes('cartocdn.com')) return;
    failures.push(request.url() + ' ' + request.failure().errorText);
  });
  page.on('response', response => { if (response.status() >= 400) failures.push(response.url()); });
  // CI checks our actual map layers, worker and offline fallback without
  // making the deployment depend on an external tile provider.
  if (!process.env.LIVE_MAP) await page.route('**/gl/positron-gl-style/style.json', route =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'paper', type: 'background', paint: { 'background-color': '#FAF9F6' } }] } }));
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' }).first();
  const tab = name => page.getByRole('navigation').getByText(name, { exact: true }).click();
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('gtjp_trip_state_v1')));
  const snap = async name => {
    if (process.env.SNAPSHOTS) await page.screenshot({ path: process.env.SNAPSHOTS + '/' + width + name + '.jpg', animations: 'disabled' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
  };
  const search = async value => {
    const input = page.locator('input:visible').first();
    await input.fill(value);
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await input.press('Enter');
  };
  const planner = async () => { await tab('省钱算账'); await page.locator('#trip-verdict').waitFor(); };
  try {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.locator('canvas.maplibregl-canvas').first().waitFor();
    await snap('map');
    await search('新宿到箱根汤本');
    const dialog = page.locator('dialog[open]');
    const pass = page.getByLabel('已有通票');
    await pass.selectOption('odakyu-hakone-freepass');
    assert.match(await dialog.innerText(), /另付 ¥1,200/);
    await button(/小田急普通车/).click();
    await snap('service');
    await button('加入行程并查看明细').click();
    await page.locator('#trip-verdict').waitFor();
    assert.equal((await state()).stops.at(-1).local, true);
    await page.getByLabel('出发日期（选填）').fill('2027-01-11');
    await page.getByLabel('第 1 段出发时间').fill('08:30');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('gtjp_trip_state_v1')).stops[1].time === '08:30');
    await page.reload({ waitUntil: 'networkidle' });
    await planner();
    assert.equal(await page.getByLabel('出发日期（选填）').inputValue(), '2027-01-11');
    assert.equal(await page.getByLabel('第 1 段出发时间').inputValue(), '08:30');
    assert.match(await page.locator('#trip-verdict').innerText(), /1,270/);
    await page.getByLabel('第 1 段出发时间').scrollIntoViewIfNeeded();
    await snap('clock');
    await page.locator('summary').filter({ hasText: '行程草稿' }).click();
    await page.getByLabel('草稿名称').fill('箱根普通车');
    await button('存为草稿方案').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('gtjp_trip_drafts_v1'))?.[0]?.stops[1]?.local);
    await button('粘贴行程').click();
    await button('替换当前行程').click();
    await page.getByLabel('按天粘贴行程').fill('D1 名古屋 → 吉卜力公园\nD2 吉卜力公园 → 名古屋');
    await button('预览行程').click();
    await button('确认替换并比价').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('gtjp_trip_state_v1')).stops.length === 5);
    assert.match(await page.locator('#trip-verdict').innerText(), /1,420/);
    await tab('地图找券');
    await search('美瑛白金青池');
    await button(/收藏美瑛白金青池/).click();
    await button(/从美瑛出发/).waitFor();
    await snap('bluepond');
    await page.reload({ waitUntil: 'networkidle' });
    await button('我的收藏').click();
    await dialog.getByRole('button', { name: /^美瑛白金青池/ }).click();
    await button(/取消收藏美瑛白金青池/).waitFor();
    await tab('全部通票');
    await page.locator('article').first().click();
    await page.getByRole('dialog').getByRole('button', { name: /^收藏/ }).click();
    await page.keyboard.press('Escape');
    await button('我的收藏').click();
    await dialog.getByText('交通通票', { exact: true }).waitFor();
    await snap('favorites');
    await button('关闭收藏').click();
    await page.context().setOffline(true);
    await page.getByText(/离线模式/).first().waitFor();
    const offlinePage = await page.goto(url + '?trip=1:sapporo,1:miyanosawa,1:maruyama-koen,1:odori-sapporo,1:susukino,1:sapporo&start=2027-01-11');
    assert.ok(offlinePage.fromServiceWorker(), 'Offline navigation must use the cached app shell');
    await planner();
    assert.match(await page.locator('#trip-verdict').innerText(), /520/);
    await page.getByLabel('出发日期（选填）').fill('2027-01-12');
    assert.match(await page.locator('#trip-verdict').innerText(), /830/);
    await snap('weekday');
    // Itinerary generation and ticket calculations must also work offline.
    const composer = page.locator('details').filter({ hasText: '一句话排行程' });
    await composer.locator('summary').click();
    await button('试用大阪、京都示例').click();
    await composer.getByRole('button', { name: '预览行程' }).click();
    assert.match(await composer.innerText(), /6 天 · 单买约 ¥7,510/);
    assert.equal((await state()).stops[0].stationId, 'sapporo');
    await composer.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
    await snap('composer');
    await button('套用并编辑行程').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('gtjp_trip_state_v1')).stops.at(-1).stationId === 'kix');
    await page.getByLabel('已购通票', { exact: true }).selectOption('jr-pass-national');
    await page.getByText(/全程另付/).first().waitFor();
    await page.getByLabel('已购通票', {exact:true}).evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
    await snap('budget');
    await page.getByLabel('购买资格').selectOption('resident');
    assert.equal(await page.getByLabel('已购通票', {exact:true}).inputValue(), '');
    await page.getByLabel('购买资格').selectOption('visitor');
    const perks = page.locator('details').filter({hasText: '把景点优惠算进去'});
    await perks.locator('summary').click();
    await page.getByLabel('景点优惠通票').selectOption('osaka-amazing-pass');
    await perks.getByRole('checkbox').first().check();
    assert.match(await perks.innerText(), /景点约省 ¥2,000/);
    await perks.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
    await snap('perks');
    await page.context().setOffline(false);
    await button('分天看地图').click();
    const day = page.getByLabel('地图显示日期');
    await day.selectOption('2');
    await page.getByText('2 段 · 单买约 ¥400', {exact:true}).waitFor();
    await page.locator('canvas.maplibregl-canvas').first().waitFor();
    await page.waitForTimeout(1150);
    await snap('daymap');
    // A shared section of the outbound and return trips should expose both fares.
    const [x, y] = width === 390 ? [150, 301] : [290, 590];
    await page.mouse.click(x, y);
    await button('切换 1/2').click({timeout:4000});
    await button('切换 2/2').waitFor();
    await snap('linefare');
    await button('关闭路线票价').click();
    await day.selectOption('6');
    await page.getByText('1 段 · 单买约 ¥3,590', {exact:true}).waitFor();
    await button('关闭行程面板').click();
    await search('京都到难波');
    assert.match(await dialog.innerText(), /¥820/);
    assert.match(await dialog.innerText(), /经新大阪/);
    await snap('interchange');
    assert.deepEqual(failures, []);
    console.log('OK', width, height);
  } catch (error) {
    console.error(width, page.url(), failures);
    await snap('failure');
    throw error;
  } finally {
    await page.close();
  }
}

try {
  for (const [width, height] of [[390, 844], [1280, 800]]) await exercise(width, height);
} finally {
  await browser.close();
  await server?.close();
}
