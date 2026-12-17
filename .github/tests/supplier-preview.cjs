'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  try{
    for (const viewport of [{width:1366,height:900},{width:390,height:844}]){
      const page=await browser.newPage({viewport});
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      await page.goto('http://127.0.0.1:4173/pilot/');
      await page.locator('#sample').click();
      assert.equal(await page.locator('#total').innerText(),'3');
      assert.equal(await page.locator('#ready').innerText(),'2');
      assert.equal(await page.locator('#review').innerText(),'1');
      assert.equal(await page.locator('#rows tr').count(),3);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const data='sku,title,category,size_range,currency,unit_price,pack_multiple,stock_sets,image_url\nA1,"<img src=x onerror=alert(1)>",sets,2-5,USD,3.50,1,20,https://example.org/a.jpg';
      await page.locator('#catalog-file').setInputFiles({name:'example.csv',mimeType:'text/csv',buffer:Buffer.from(data)});
      await page.waitForFunction(()=>document.querySelector('#total').textContent==='1');
      assert.ok((await page.locator('#rows').innerText()).includes('<img src=x onerror=alert(1)>'));
      assert.equal(await page.locator('#rows img').count(),0);
      await page.locator('#catalog-file').setInputFiles({name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from('bad,header\n1,2')});
      await page.waitForFunction(()=>document.querySelector('#result').hidden);
      await page.waitForFunction(()=>document.querySelector('#message').className==='error');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Supplier preview passed:',viewport.width+'px');
    }
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
