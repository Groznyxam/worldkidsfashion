'use strict';
// Server-side calculation prototype. Never trust client-submitted price, stock,
// supplier minimum or shipping quote. All amounts are integer minor units.
const safe = (n, min=0) => Number.isSafeInteger(n) && n >= min;
function check(n, name, min=0) { if (!safe(n,min)) throw Error('Invalid '+name); return n; }
function sum(a,b) { return check(a+b,'amount'); }
function priceWithMarkup(cost, basisPoints) {
  check(cost,'cost',1); check(basisPoints,'markup');
  const value = (BigInt(cost)*(10000n+BigInt(basisPoints))+5000n)/10000n;
  return check(Number(value),'sale price',1);
}
function quote({items, suppliers, currency, shippingMinor=0, floorSets}) {
  if (!Array.isArray(items) || !items.length || items.length>1000) throw Error('Invalid basket');
  if (!/^[A-Z]{3}$/.test(currency)) throw Error('Invalid currency');
  check(floorSets,'minimum floor',1); check(shippingMinor,'shipping');
  const grouped = new Map(), keys = new Set();
  let goods = 0, supplierTotal=0;
  for (const item of items) {
    if (!item.supplierId || !item.sku || item.currency !== currency) throw Error('Invalid item or mixed currency');
    const key=JSON.stringify([item.supplierId,item.sku]);
    if(keys.has(key)) throw Error('Duplicate basket item'); keys.add(key);
    if (!Object.hasOwn(suppliers,item.supplierId)) throw Error('Unknown supplier');
    const min = Math.max(floorSets, check(suppliers[item.supplierId].minimumSets,'supplier minimum',1));
    const qty = check(item.sets,'sets',1), multiple=check(item.packMultiple,'pack multiple',1);
    if(qty%multiple!==0) throw Error('Pack multiple not met: '+item.sku);
    if(qty>check(item.stockSets,'stock')) throw Error('Insufficient inventory: '+item.sku);
    const cost=check(item.costMinor,'supplier cost',1), sale=check(item.saleMinor,'sale price',1);
    if(sale<cost) throw Error('Sale price below cost');
    const subtotal=check(qty*sale,'line total'), payable=check(qty*cost,'supplier total');
    const group=grouped.get(item.supplierId)||{supplierId:item.supplierId,minimumSets:min,sets:0,goodsMinor:0,payableMinor:0};
    group.sets=sum(group.sets,qty);group.goodsMinor=sum(group.goodsMinor,subtotal);group.payableMinor=sum(group.payableMinor,payable);
    grouped.set(item.supplierId,group); goods=sum(goods,subtotal);supplierTotal=sum(supplierTotal,payable);
  }
  const groups=[...grouped.values()];
  const shortfalls=groups.filter(g=>g.sets<g.minimumSets).map(g=>({supplierId:g.supplierId,missingSets:g.minimumSets-g.sets}));
  const platformMinor=goods-supplierTotal;
  const totalMinor=sum(goods,shippingMinor);
  return {currency,eligible:shortfalls.length===0,shortfalls,groups,goodsMinor:goods,shippingMinor,totalMinor,allocations:shortfalls.length?null:{suppliers:groups.map(g=>({supplierId:g.supplierId,amountMinor:g.payableMinor})),platformMinor,carrierMinor:shippingMinor}};
}
module.exports={priceWithMarkup,quote};
