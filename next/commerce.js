'use strict';
// Only the project's publishable key is used. Auth and order permissions remain enforced by Supabase RLS.
const AUTH_ROOT=new URL(CATALOG_API.url).origin;
const PREVIEW_SESSION='wkf-preview-auth-v1';
let buyerSession=null,buyerProfile=null,priceBySku=new Map(),sessionRefresh=null;
const tx=(en,rr)=>ru?rr:en;
const authText=(en,rr)=>esc(tx(en,rr));
const str=(v)=>String(v??'').trim();
const saveSession=s=>{buyerSession=s; if(s)sessionStorage.setItem(PREVIEW_SESSION,JSON.stringify({access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at}));else sessionStorage.removeItem(PREVIEW_SESSION)};
const authError=msg=>new Error(msg);
async function request(path,{method='GET',body,token,headers={}}={}){
 const response=await fetch(AUTH_ROOT+path,{method,headers:{apikey:CATALOG_API.key,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(20000)});
 const raw=await response.text();let result=null;try{result=raw?JSON.parse(raw):null}catch{}
 if(!response.ok){const e=authError(result?.msg||result?.message||result?.error_description||('HTTP '+response.status));e.status=response.status;e.code=result?.error_code||result?.code;throw e}return result;
}
const isVerified=()=>buyerProfile?.status==='verified'&&buyerSession?.user?.id===buyerProfile?.id;
function acceptSession(s){if(!s?.access_token||!s?.refresh_token)throw authError('No valid session returned');saveSession({...s,expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600)});}
async function ensureToken(force=false){
 if(!buyerSession?.access_token)throw authError(tx('Sign in first.','Сначала войдите.'));
 if(!force&&buyerSession.expires_at>Date.now()/1000+60)return buyerSession.access_token;
 if(!sessionRefresh)sessionRefresh=request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:buyerSession.refresh_token}}).then(s=>{acceptSession(s);return s.access_token}).finally(()=>sessionRefresh=null);
 return sessionRefresh;
}
async function rest(path,opts={}){
 let token=await ensureToken();
 try{return await request('/rest/v1/'+path,{...opts,token})}catch(e){if(e.status===401&&(!opts.method||opts.method==='GET'))return request('/rest/v1/'+path,{...opts,token:await ensureToken(true)});throw e}
}
async function loadBuyer(){
 const token=await ensureToken();
 const user=await request('/auth/v1/user',{token});
 if(!user?.id)throw authError('No authenticated user');
 buyerSession.user=user;
 let rows=await rest('profiles?select=id,email,first_name,last_name,company,country,status,role,verified_at,rejection_reason&id=eq.'+encodeURIComponent(user.id));
 buyerProfile=rows?.length===1&&rows[0].id===user.id?rows[0]:null;
 priceBySku.clear();
 if(isVerified()){
  try{const items=await rest('products?select=sku,display_price_range&available=eq.true&limit=1000');items.forEach(p=>{if(p.display_price_range)priceBySku.set(shortSku(p.sku),p.display_price_range)})}catch{}
 }
 updateAccountIcon();render(false);
}
function updateAccountIcon(){const a=document.getElementById('account');a.classList.toggle('signed-in',!!buyerSession?.user);a.title=buyerSession?.user?tx('Signed in','Вход выполнен'):tx('Sign in','Войти')}
function clearBuyer(){saveSession(null);buyerProfile=null;priceBySku.clear();updateAccountIcon();render(false)}
const priceLabel=sku=>isVerified()?(priceBySku.has(sku)?esc(priceBySku.get(sku))+' · '+authText('per piece, shipping separate','за изделие, доставка отдельно'):authText('Price on request','Цена по запросу')):tr('unlock');
function msg(html,kind='error'){const e=document.getElementById('commerceMessage');if(e){e.textContent=html;e.className='commerce-message '+kind}}
function busy(form,on){const button=form.querySelector('button[type=submit]');if(button)button.disabled=on}
const formMsg='<p id="commerceMessage" role="status" aria-live="polite"></p>';
const field=(label,name,type='text',extra='')=>'<label class="commerce-field">'+label+'<input name="'+name+'" type="'+type+'" '+extra+'></label>';
const linkButton=(label,action)=>'<button type="button" class="btn outline" data-commerce="'+action+'">'+label+'</button>';
const consent=(label,name)=>'<label class="commerce-check"><input name="'+name+'" type="checkbox" required> <span>'+label+'</span></label>';
function loginForm(){
 show(tr('account'),'<p>'+authText('Use your existing WorldKidsFashion email and password.','Введите email и пароль существующего аккаунта WorldKidsFashion.')+'</p><form id="wkfLogin" class="commerce-form">'+field(authText('Email','Email'),'email','email','required autocomplete="username" maxlength="254"')+field(authText('Password','Пароль'),'password','password','required autocomplete="current-password" maxlength="256"')+formMsg+'<button type="submit" class="btn">'+authText('Sign in','Войти')+'</button></form>'+linkButton(authText('Create wholesale account','Создать оптовый аккаунт'),'register')+'<a class="link" href="https://worldkidsfashion.org/login.html" target="_blank" rel="noopener noreferrer">'+authText('Forgot password? Recover your account','Забыли пароль? Восстановить аккаунт')+'</a>');
}
function registerForm(){
 const types=[['boutique','Boutique / shop','Бутик / магазин'],['online','Online store','Интернет-магазин'],['marketplace','Marketplace seller','Продавец маркетплейса'],['distributor','Distributor / wholesaler','Дистрибьютор / оптовик'],['brand','Brand','Бренд'],['other','Other business','Другой бизнес']];
 show(authText('Create wholesale account','Создать оптовый аккаунт'),'<p>'+authText('Your account will be created in the existing WKF system. Email confirmation and business verification are required.','Аккаунт будет создан в действующей системе WKF. Требуется подтверждение email и проверка бизнеса.')+'</p><form id="wkfRegister" class="commerce-form"><div class="commerce-cols">'+field(authText('First name','Имя'),'first_name','text','required maxlength="100" autocomplete="given-name"')+field(authText('Last name','Фамилия'),'last_name','text','required maxlength="100" autocomplete="family-name"')+'</div>'+field('Email','email','email','required maxlength="254" autocomplete="email"')+field(authText('Password (at least 8 characters)','Пароль (от 8 символов)'),'password','password','required minlength="8" maxlength="256" autocomplete="new-password"')+field(authText('Company','Компания'),'company','text','required minlength="2" maxlength="200" autocomplete="organization"')+'<label class="commerce-field">'+authText('Business type','Тип бизнеса')+'<select name="business_type" required><option value="">'+authText('Select','Выберите')+'</option>'+types.map(t=>'<option value="'+t[0]+'">'+authText(t[1],t[2])+'</option>').join('')+'</select></label><label class="commerce-field">'+authText('Country / territory','Страна / территория')+'<select name="country" required></select></label>'+field(authText('WhatsApp / phone (optional)','WhatsApp / телефон (необязательно)'),'phone','tel','placeholder="+123456789" autocomplete="tel"')+field(authText('Website (optional)','Сайт (необязательно)'),'website','url','maxlength="300" autocomplete="url"')+consent(authText('I accept the ','Я принимаю ')+'<a class="link" href="https://worldkidsfashion.org/terms.html" target="_blank" rel="noopener">'+authText('Terms & Conditions','Условия использования')+'</a> '+authText('and','и')+' <a class="link" href="https://worldkidsfashion.org/privacy.html" target="_blank" rel="noopener">'+authText('Privacy Policy','Политика конфиденциальности')+'</a>','terms')+consent(authText('I am registering for wholesale business purchasing, not personal retail.','Я регистрируюсь для оптовых закупок бизнеса, не для розничных покупок.'),'wholesale')+consent(authText('I consent to processing of my business information for account and order support.','Я согласен на обработку данных бизнеса для обслуживания аккаунта и заказов.'),'gdpr')+formMsg+'<button type="submit" class="btn">'+authText('Create account','Зарегистрироваться')+'</button></form>'+linkButton(authText('Already registered? Sign in','Уже зарегистрированы? Войти'),'login'));
 WKFCountries.fill(document.querySelector('#wkfRegister [name=country]'));
}
async function account(){
 if(!buyerSession?.access_token){loginForm();return}
 show(tr('account'),'<p>'+authText('Loading your account…','Загрузка аккаунта…')+'</p>');
 try{
  await loadBuyer();
  if(!buyerProfile){show(tr('account'),'<p>'+authText('Your business profile is not available. Contact WKF support.','Профиль бизнеса недоступен. Обратитесь в поддержку WKF.')+'</p>'+linkButton(authText('Sign out','Выйти'),'logout'));return}
  let p=buyerProfile; const rows=await rest('inquiries?select=id,status,total_quantity,delivery_country,delivery_method,required_by,quote_amount,quote_currency,created_at&user_id=eq.'+encodeURIComponent(p.id)+'&order=created_at.desc&limit=100');
  const status=p.status==='verified'?authText('Verified','Подтверждён'):p.status==='pending'?authText('Pending verification','Ожидает проверки'):authText('Not verified','Не подтверждён');
  show(tr('account'),'<div class="account-profile"><h3>'+esc([p.first_name,p.last_name].filter(Boolean).join(' ')||p.email)+'</h3><p>'+esc(p.company||'')+'</p><p class="note">'+esc(p.email)+' · '+esc(countryName(p.country)||'')+'</p><span class="account-status '+(isVerified()?'verified':'')+'">'+status+'</span></div>'+(!isVerified()?'<p class="note">'+authText('You can prepare a request, but submission is available only after business verification.','Можно подготовить запрос, но отправить его можно только после проверки бизнеса.')+'</p>':'')+'<h3>'+authText('My inquiries','Мои заявки')+'</h3>'+(rows?.length?rows.map(r=>'<div class="inquiry-card"><strong>#'+esc(r.id.slice(0,8))+' · '+esc(inquiryStatus(r.status||'new'))+'</strong><p>'+esc(r.total_quantity??'—')+' '+authText('pieces','шт.')+' · '+esc(countryName(r.delivery_country)||'—')+'</p><p class="note">'+esc(r.created_at?new Date(r.created_at).toLocaleDateString(ru?'ru':'en'):'')+(r.quote_amount!=null?' · '+esc(r.quote_amount)+' '+esc(r.quote_currency||''):'')+'</p></div>').join(''):'<p class="note">'+authText('No inquiries yet.','Заявок пока нет.')+'</p>')+linkButton(authText('Refresh account','Обновить аккаунт'),'account')+linkButton(authText('Sign out','Выйти'),'logout'));
 }catch(e){if(e.status===401||e.status===400){clearBuyer();loginForm();msg(tx('Please sign in again.','Войдите повторно.'))}else show(tr('account'),'<p>'+authText('Could not load your account. Try again.','Не удалось загрузить аккаунт. Повторите попытку.')+'</p>'+linkButton(authText('Retry','Повторить'),'account')+linkButton(authText('Sign out','Выйти'),'logout'))}
}
function cartRows(){return bag.map((b,i)=>{const r=dataBySku.get(b.sku);return '<div class="bag-row"><img src="'+img(b.sku)+'" alt=""><div><strong>'+esc(productName(r)||b.sku)+'</strong><p class="note">'+esc(r?.sku||b.sku)+' · '+esc(b.qty)+' '+authText('pcs','шт.')+'</p></div><button data-remove="'+i+'" aria-label="'+tr('remove')+'">×</button></div>'}).join('')}
function showBag(){
 show(tr('bag'),(bag.length?cartRows()+'<p class="note">'+authText('The inquiry is a request for a proforma invoice, not a payment or confirmed purchase.','Заявка — запрос счёта-проформы, а не оплата или подтверждённая покупка.')+'</p>'+ (buyerSession?.user?(isVerified()?'<button class="btn" data-commerce="checkout">'+authText('Prepare live inquiry','Подготовить реальную заявку')+'</button>':'<p class="note">'+authText('Your business must be verified before sending an inquiry.','Для отправки заявки нужен подтверждённый аккаунт.')+'</p>'+linkButton(authText('View account','Посмотреть аккаунт'),'account')):linkButton(authText('Sign in to send an inquiry','Войти для отправки заявки'),'login')):'<p>'+tr('emptyBag')+'</p>')+linkButton(tr('continue'),'continue'));
}
function checkout(){
 if(!buyerSession?.user){loginForm();return}if(!isVerified()||!bag.length){showBag();return}
 const options=[['','To be confirmed','Уточнить'],['DHL','DHL','DHL'],['UPS','UPS','UPS'],['FedEx','FedEx','FedEx'],['Air Cargo','Air Cargo','Авиакарго'],['Sea Cargo','Sea Cargo','Морское карго']];
 const itemFields=bag.map(b=>{let r=dataBySku.get(b.sku);return '<fieldset class="commerce-item"><legend>'+esc(productName(r)||b.sku)+'</legend><p class="note">'+esc(r?.sku||b.sku)+'</p><label class="commerce-field">'+authText('Quantity','Количество')+'<input type="number" name="qty_'+esc(b.sku)+'" min="'+Math.max(1,Number(r?.moq)||1)+'" max="10000" required value="'+esc(b.qty)+'"></label>'+(r?.sizes?.length?'<fieldset><legend>'+authText('Requested sizes (optional)','Желаемые размеры (необязательно)')+'</legend>'+r.sizes.map((s,i)=>'<label class="commerce-check"><input type="checkbox" name="size_'+esc(b.sku)+'" value="'+i+'"><span>'+esc(sizeName(s))+'</span></label>').join('')+'</fieldset>':'<p class="note">'+authText('Sizes to be confirmed by WKF.','Размеры уточняются WKF.')+'</p>')+'</fieldset>'}).join('');
 show(authText('Submit quote request','Запросить счёт-проформу'),'<div class="live-warning">'+authText('This is a REAL inquiry: submitting will save it to the existing WKF system and notify the team. No payment is taken.','Это РЕАЛЬНАЯ заявка: отправка сохранит её в действующей системе WKF и уведомит команду. Оплата не списывается.')+'</div><form id="wkfOrder" class="commerce-form">'+itemFields+'<label class="commerce-field">'+authText('Delivery country','Страна доставки')+'<select name="country" required></select></label><label class="commerce-field">'+authText('Delivery method','Способ доставки')+'<select name="method">'+options.map(o=>'<option value="'+o[0]+'">'+authText(o[1],o[2])+'</option>').join('')+'</select></label>'+field(authText('Required by (optional)','Желаемая дата (необязательно)'),'required_by','date')+'<label class="commerce-field">'+authText('Notes','Комментарий')+'<textarea name="notes" rows="3" maxlength="2000"></textarea></label>'+consent(authText('I confirm sending this real quote request to WorldKidsFashion.','Я подтверждаю отправку реального запроса в WorldKidsFashion.'),'confirm')+formMsg+'<button type="submit" class="btn">'+authText('Send real inquiry','Отправить реальную заявку')+'</button></form>'+linkButton(authText('Back to inquiry','Вернуться к заявке'),'bag'));
 WKFCountries.fill(document.querySelector('#wkfOrder [name=country]'),buyerProfile.country);
}
let submitting=false;
document.addEventListener('click',async e=>{const b=e.target.closest('[data-commerce]');if(!b)return;const a=b.dataset.commerce;if(a==='login')loginForm();if(a==='register')registerForm();if(a==='account')await account();if(a==='bag')showBag();if(a==='checkout')checkout();if(a==='continue')modal.close();if(a==='logout'){try{await request('/auth/v1/logout?scope=local',{method:'POST',token:await ensureToken()})}catch{}clearBuyer();loginForm()}});
document.addEventListener('submit',async e=>{
 const form=e.target;if(!['wkfLogin','wkfRegister','wkfOrder'].includes(form.id))return;e.preventDefault();if(!form.reportValidity()||submitting)return;submitting=true;busy(form,true);const f=new FormData(form);
 try{
  if(form.id==='wkfLogin'){
   const email=str(f.get('email')),password=String(f.get('password'));
   const s=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
   acceptSession(s);await account();
  }else if(form.id==='wkfRegister'){
   const d={first_name:str(f.get('first_name')),last_name:str(f.get('last_name')),company:str(f.get('company')),business_type:str(f.get('business_type')),country:WKFCountries.canonical(f.get('country')),phone:str(f.get('phone')),website:str(f.get('website')),consent_wholesale:true,consent_gdpr:true,registered_at:new Date().toISOString()};
   if(!WKFCountries.person(d.first_name)||!WKFCountries.person(d.last_name)||!WKFCountries.company(d.company)||!d.country||!WKFCountries.phone(d.phone)||!WKFCountries.website(d.website))throw authError(tx('Check your name, company, country, phone and website.','Проверьте имя, компанию, страну, телефон и сайт.'));
   await request('/auth/v1/signup?redirect_to='+encodeURIComponent('https://worldkidsfashion.org/login.html'),{method:'POST',body:{email:str(f.get('email')),password:String(f.get('password')),data:d}});
   show(authText('Check your email','Проверьте почту'),'<p>'+authText('If registration is accepted, the existing confirmation email will be sent. Follow the confirmation link, then return to the storefront and sign in. Business approval is still required.','Если регистрация принята, будет отправлено действующее письмо подтверждения. Перейдите по ссылке подтверждения, затем вернитесь в каталог и войдите. Затем потребуется проверка бизнеса.')+'</p>'+linkButton(authText('Sign in','Войти'),'login'));
  }else{
   await loadBuyer();if(!isVerified())throw authError(tx('Your account is not verified.','Ваш аккаунт не подтверждён.'));
   if(!bag.length)throw authError(tx('Inquiry is empty.','Заявка пуста.'));
   const live=await rest('products?select=id,sku,name,category,sizes,moq,image_url,available&available=eq.true&limit=1000'),by=new Map(live.map(x=>[shortSku(x.sku),x]));
   const items=bag.map(b=>{const r=by.get(b.sku),quantity=Number(f.get('qty_'+b.sku));if(!r||!Number.isInteger(quantity)||quantity<Math.max(1,Number(r.moq)||1)||quantity>10000)throw authError(tx('Some items are unavailable or quantities have changed. Return to the inquiry.','Некоторые товары недоступны или изменились количества. Вернитесь к заявке.'));const selected_sizes=f.getAll('size_'+b.sku).map(i=>r.sizes?.[Number(i)]).filter(Boolean);return {id:r.id,sku:r.sku,name:r.name,category:r.category,sizes:r.sizes,moq:r.moq,image_url:r.image_url,quantity,selected_sizes}});
   const country=WKFCountries.canonical(f.get('country'));if(!country)throw authError(tx('Choose delivery country.','Выберите страну доставки.'));
   const id=form.dataset.inquiryId||(form.dataset.inquiryId=crypto.randomUUID());
   const payload={id,user_id:buyerSession.user.id,status:'new',items,total_quantity:items.reduce((n,x)=>n+x.quantity,0),delivery_country:country,delivery_method:str(f.get('method'))||null,required_by:str(f.get('required_by'))||null,buyer_message:str(f.get('notes'))||null};
   let saved;
   try{saved=await rest('inquiries?select=id,status',{method:'POST',body:payload,headers:{Prefer:'return=representation'}})}
   catch(error){try{saved=await rest('inquiries?select=id,status&id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(buyerSession.user.id))}catch{}if(!saved?.some(x=>x.id===id))throw error}
   if(!saved?.some(x=>x.id===id))throw authError(tx('Could not confirm submission. Check My Inquiries before trying again.','Не удалось подтвердить отправку. Проверьте раздел «Мои заявки» перед повтором.'));
   bag=[];saveBag();show(authText('Inquiry received','Заявка принята'),'<p>'+authText('Your inquiry is saved in the existing system. The team will prepare a quote.','Заявка сохранена в действующей системе. Команда подготовит предложение.')+'</p><p class="note">#'+esc(id.slice(0,8))+'</p>'+linkButton(authText('My inquiries','Мои заявки'),'account'));
  }
 }catch(err){
   let message=String(err.message||'');
   if(form.id==='wkfLogin')message=err.status===400||err.status===401?tx('Incorrect email or password, or email is not confirmed.','Неверный email или пароль, либо email не подтверждён.'):tx('Sign-in is unavailable. Try again later.','Вход временно недоступен. Попробуйте позже.');
   else if(form.id==='wkfRegister'&&err.status)message=tx('Registration was not completed. Check your details or sign in if already registered.','Регистрация не завершена. Проверьте данные или войдите, если уже зарегистрированы.');
   else if(form.id==='wkfOrder'&&err.status)message=tx('Submission not confirmed. Check My Inquiries before retrying.','Отправка не подтверждена. Проверьте «Мои заявки» перед повтором.');
   msg(message);
 }finally{submitting=false;if(form.isConnected)busy(form,false)}
});
Object.assign(translations,{preview:['WHOLESALE KIDSWEAR · ISTANBUL','ДЕТСКАЯ ОДЕЖДА ОПТОМ · СТАМБУЛ'],sign:['Wholesale account','Оптовый аккаунт'],demo:['Preparing an inquiry does not send it. Submit explicitly from the inquiry list.','Подготовка заявки не отправляет её. Отправьте явно из списка заявок.'],add:['Add to inquiry','В оптовый запрос'],added:['Added to inquiry list','Добавлено в список заявок']});
// app.js binds the existing account and bag functions dynamically.
window.addEventListener('load',async()=>{try{const s=JSON.parse(sessionStorage.getItem(PREVIEW_SESSION)||'null');if(s){buyerSession=s;await loadBuyer()}}catch{clearBuyer()}});
localize();render(false);
