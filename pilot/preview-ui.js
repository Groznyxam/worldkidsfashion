'use strict';
const el=id=>document.getElementById(id);
const sample='sku,title,category,size_range,currency,unit_price,pack_multiple,stock_sets,image_url\nDEMO-001,Sample cotton set,sets,2-5 years,USD,12.50,2,80,https://example.org/sample.jpg\nDEMO-002,Sample jacket,outerwear,6-9 years,USD,18.00,1,25,https://example.org/sample2.jpg\nDEMO-003,Sample item,unknown,,USD,9.00,1,20,';
let request=0;
function render(content) {
  const rows=CatalogImport.preview(content);
  el('rows').replaceChildren();
  for (const item of rows) {
    const tr=document.createElement('tr');
    const values=[item.sku+' — '+item.title,item.category||'Unclassified',item.priceMinor===null?'—':(item.priceMinor/100).toFixed(2)+' '+item.currency,item.packMultiple+' / '+item.stockSets,{ready:'Valid',review:'Review',invalid:'Invalid'}[item.status],[...item.errors,...item.review].join('; ')||'—'];
    values.forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i===4)td.className=item.status;tr.append(td);});
    el('rows').append(tr);
  }
  for (const s of ['ready','review','invalid'])el(s).textContent=rows.filter(r=>r.status===s).length;
  el('total').textContent=rows.length;el('result').hidden=false;
  el('message').className='';el('message').textContent=rows.length?'Preview complete. No data was sent.':'No product rows found.';
}
function fail(err){el('message').className='error';el('message').textContent=err.message;el('result').hidden=true;el('rows').replaceChildren();}
el('sample').addEventListener('click',()=>{request++;el('catalog-file').value='';try{render(sample);}catch(e){fail(e);}});
el('catalog-file').addEventListener('change',async e=>{
  const id=++request,file=e.target.files[0];if(!file)return;
  el('result').hidden=true;el('message').textContent='Reading file…';
  try{
    if(file.size>2_000_000)throw Error('File exceeds 2 MB');
    const contents=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if(id===request)render(contents);
  }catch(err){if(id===request)fail(err);}
});
