const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const origin = 'http://127.0.0.1:4173';
const products = ['girls','boys','boys','baby-boy','baby-girl','newborn'].map((category, i) => ({
  id: String(i), sku: 'TEST-' + i, name: 'Shirt ' + i,
  category, is_organic: i < 2, display_price_range: '20.40 USD'
}));

async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 850 } });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('supabase-js')) {
      return route.fulfill({ contentType: 'application/javascript', body:
        'window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}})}})};' });
    }
    if (url.pathname === '/rest/v1/products' && url.searchParams.get('available') === 'eq.true') {
      return route.fulfill({ json: products, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey' } });
    }
    return route.abort();
  });
  const results = async expected => {
    await page.waitForSelector('.product-card, #productGrid .empty-state');
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.locator('.product-name').allTextContents(), expected.map(i => products[i].name));
    if (!expected.length) assert.match(await page.locator('#productGrid').innerText(), /No products match/);
  };
  const expand = async () => {
    if (!(await page.locator('#catalogFilters').evaluate(el => el.open))) await page.locator('#catalogFilters summary').click();
  };
  const search = async (term, expected) => {
    await page.fill('#catalogSearch', term);
    await Promise.all([page.waitForEvent('load'), page.click('#catalogForm button')]);
    await results(expected);
  };
  await page.goto(origin + '/catalog.html');
  await results([0,1,2,3,4,5]);
  await expand();
  await page.check('[value="girls"]');
  await search('shirt', [0]);
  await expand();
  await page.check('[value="boys"]');
  await page.check('.organic-filter');
  await search('TEST', [0,1]);
  assert.deepEqual(new URL(page.url()).searchParams.getAll('cat'), ['girls','boys']);
  await page.reload();
  await results([0,1]);
  await search('TEST-2', []);
  await expand();
  await page.click('.filter-clear');
  await results([0,1,2,3,4,5]);
  assert.equal(new URL(page.url()).search, '');
  await search('test-2', [2]);
  await page.goto(origin + '/catalog.html?cat=baby');
  await results([3,4]);
  await search('shirt', [3,4]);
  await page.goto(origin + '/catalog.html?sku=TEST-1');
  await results([1]);
  await page.click('#loginPrompt a[href="login.html"]');
  assert.equal(new URL(page.url()).pathname, '/login.html');
  await page.close();
  console.log('Passed catalog checks at width', width);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390, 1280]) await check(browser, width);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
