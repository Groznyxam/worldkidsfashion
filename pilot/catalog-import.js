'use strict';

/** Offline preview only. All uploaded data stays with the operator. */
function parseCsv(input) {
  if (typeof input !== 'string' || input.length > 2_000_000) throw Error('CSV must be text of at most 2 MB');
  const text = input.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const separator = first.includes(';') ? ';' : ',';
  let row = [], rows = [], cell = '', quoted = false, closed = false;
  function finishCell() { row.push(cell.trim()); cell = ''; closed = false; }
  function finishRow() {
    finishCell();
    if (row.some(Boolean)) rows.push(row);
    row = [];
    if (rows.length > 1001) throw Error('Maximum 1000 product rows per preview');
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i+1] === '"') { cell += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else cell += c;
    } else if (c === separator) finishCell();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i+1] === '\n') i++;
      finishRow();
    } else if (c === '"' && !cell && !closed) quoted = true;
    else if (closed || c === '"') throw Error('Malformed CSV quoting');
    else cell += c;
  }
  if (quoted) throw Error('Unclosed quoted field');
  if (cell || row.length || closed) finishRow();
  return rows;
}
const fields = ['sku','title','category','size_range','currency','unit_price','pack_multiple','stock_sets','image_url'];
const currencies = new Set(['USD','EUR','GEL','TRY','GBP','AED','PLN','CAD','CNY']);
const categories = new Set(['tops','bottoms','dresses','sets','outerwear','sleepwear','accessories','footwear','underwear']);
const aliases = [
  ['tops', /^(t.?shirts?|shirts?|blouses?|футболки?|рубашки?|блузки?)$/iu],
  ['bottoms', /^(trousers|pants|shorts|jeans|брюки|шорты|джинсы)$/iu],
  ['dresses', /^(dress(es)?|платья?|платье)$/iu],
  ['sets', /^(sets?|outfits?|комплекты?|костюмы?)$/iu],
  ['outerwear', /^(coats?|jackets?|куртки?|пальто)$/iu],
  ['sleepwear', /^(pyjamas?|pajamas?|пижамы?)$/iu]
];
function classify(category) {
  const c = category.toLowerCase().trim();
  if (categories.has(c)) return c;
  return aliases.find(([, re]) => re.test(c))?.[0] ?? null;
}
function preview(input) {
  const [header, ...rows] = parseCsv(input);
  if (!header || header.length !== fields.length || new Set(header).size !== fields.length || fields.some(f => !header.includes(f))) {
    throw Error('Use the template header: ' + fields.join(','));
  }
  const seen = new Map();
  const output = rows.map((row, i) => {
    const errors = [], review = [];
    const p = Object.fromEntries(header.map((key,j) => [key,row[j] ?? '']));
    if (row.length !== header.length) errors.push('Wrong number of columns');
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(p.sku)) errors.push('Invalid SKU');
    const sku = p.sku.toUpperCase();
    seen.set(sku, (seen.get(sku) || 0) + 1);
    if (!p.title || p.title.length > 200) errors.push('Invalid title');
    if (!p.size_range) review.push('Size range not confirmed');
    const category = classify(p.category);
    if (!category) review.push('Category needs confirmation');
    const currency = p.currency.toUpperCase();
    if (!currencies.has(currency)) review.push('Currency requires support verification');
    const price = p.unit_price.replace(',', '.');
    let priceMinor = null;
    if (/^\d{1,8}(\.\d{1,2})?$/.test(price)) {
      const [a,b=''] = price.split('.');
      priceMinor = Number(a)*100 + Number(b.padEnd(2,'0'));
      if (!priceMinor) errors.push('Price must be positive');
    } else errors.push('Invalid unit price (per set, max 2 decimals)');
    const whole = (v, min) => /^\d{1,7}$/.test(v) && Number(v)>=min;
    if (!whole(p.pack_multiple,1)) errors.push('Pack multiple must be a positive integer');
    if (!whole(p.stock_sets,0)) errors.push('Stock must be a nonnegative integer');
    if (whole(p.stock_sets,0) && whole(p.pack_multiple,1) && Number(p.stock_sets)<Number(p.pack_multiple)) review.push('Stock below one pack');
    try {
      const url = new URL(p.image_url);
      if (url.protocol !== 'https:' || url.username || url.password) throw Error();
    } catch { review.push('HTTPS photo URL required'); }
    return {row:i+2, sku:p.sku, title:p.title, category, currency, priceMinor, packMultiple:Number(p.pack_multiple), stockSets:Number(p.stock_sets), sizeRange:p.size_range, imageUrl:p.image_url, errors, review};
  });
  for (const p of output) {
    if (seen.get(p.sku.toUpperCase()) > 1) p.errors.push('Duplicate SKU');
    p.status = p.errors.length ? 'invalid' : p.review.length ? 'review' : 'ready';
  }
  return output;
}
const api = {parseCsv,preview,fields};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else globalThis.CatalogImport = api;
