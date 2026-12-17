'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, text) => {const node=document.createElement(tag);node.textContent=String(text ?? '—');return node;};
  const text=(id,value)=>{$(id).textContent=String(value??'—');};
  function message(id,value,error=false){text(id,value);$(id).className='message '+(error?'error':'ok');}
  function state(value,login=false){const node=$('state');node.replaceChildren(el('p',value));if(login){const a=el('a','Sign in');a.href='login.html';a.className='button';node.append(a);}node.hidden=false;$('workspace').hidden=true;}
  function link(label,url){const a=el('a',label);a.href=url;a.className='button secondary';$('actions').append(a);}
  function details(id,entries){$(id).replaceChildren(...entries.flatMap(([label,value])=>[el('dt',label),el('dd',value||'—')]));}
  function rows(id,data,columns,empty){const target=$(id);target.replaceChildren();if(!data.length){const tr=el('tr','');const td=el('td',empty);td.colSpan=columns.length;tr.append(td);target.append(tr);return;}for(const item of data){const tr=el('tr','');for(const col of columns)tr.append(el('td',col(item)));target.append(tr);}}
  const date=value=>value?new Date(value).toLocaleDateString():'—';
  let client,user,profile,factory,loadedCsv=null,revision=0,busy=false;
  async function query(q){const {data,error}=await q;if(error)throw new Error(error.message||'Request failed');return data;}
  async function buyer(){
    $('buyer').hidden=false;text('roleLabel','Buyer workspace');text('welcome',profile.company||'My account');
    text('buyerEmail',profile.email);text('buyerStatus',profile.status);text('accountStatus',profile.status==='verified'?'Your business is verified.':'Account status: '+(profile.status||'pending')+'. Purchase requests require verification.');
    link('Browse products','catalog.html');link('Open basket','cart.html');
    details('buyerBusiness',[['Company',profile.company],['Business type',profile.business_type],['Country',profile.country],['Registration number',profile.registration_number],['VAT number',profile.vat_number]]);
    const form=$('buyerForm');for(const key of ['first_name','last_name','phone','website'])form.elements[key].value=profile[key]||'';
    form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;try{const updates={};for(const key of ['first_name','last_name','phone','website'])updates[key]=form.elements[key].value.trim()||null;await query(client.from('profiles').update(updates).eq('id',user.id).select('id').single());message('profileMessage','Contact details saved.');}catch{message('profileMessage','Unable to save contact details.',true);}finally{button.disabled=false;}});
    try{
      const data=await query(client.from('inquiries').select('id,status,items,total_quantity,delivery_country,quote_amount,quote_currency,quoted_at,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100));
      text('inquiryCount',data.length);text('quoteCount',data.filter(x=>x.quoted_at&&x.quote_amount!=null).length);
      rows('inquiries',data,[x=>date(x.created_at),x=>x.total_quantity??'—',x=>x.delivery_country||'—',x=>x.status||'new',x=>x.quoted_at&&x.quote_amount!=null?String(x.quote_amount)+' '+(x.quote_currency||''):'Awaiting offer'],'No requests yet.');
    }catch{rows('inquiries',[],[0,0,0,0,0],'Unable to load requests. Please retry.');}
  }
  async function applications(){
    $('application').hidden=false;text('roleLabel','Manufacturer registration');text('welcome',profile.company||'Company verification');text('accountStatus','Your manufacturer access is pending review.');
    const form=$('applicationForm'),button=form.querySelector('button');WKFCountries.fill(form.elements.country,profile.country);for(const [k,v] of Object.entries({company_name:profile.company,contact_person:[profile.first_name,profile.last_name].filter(Boolean).join(' '),country:profile.country,phone:profile.phone}))form.elements[k].value=k==='country'?WKFCountries.canonical(v):v||'';
    button.disabled=true;
    try{const submitted=await query(client.from('wkf_supplier_applications').select('status,review_note').eq('user_id',user.id).maybeSingle());
      if(submitted){message('applicationMessage','Application: '+submitted.status+(submitted.review_note?' — '+submitted.review_note:''));return;}button.disabled=false;
    }catch{message('applicationMessage','Verification service is not available yet.',true);return;}
    form.addEventListener('submit',async e=>{e.preventDefault();button.disabled=true;const record={user_id:user.id};for(const k of ['company_name','contact_person','country','city','registration_number','phone'])record[k]=form.elements[k].value.trim();try{await query(client.from('wkf_supplier_applications').insert(record).select('user_id').single());message('applicationMessage','Application submitted. Awaiting admin review.');}catch{message('applicationMessage','Unable to submit application.',true);button.disabled=false;}});
  }
  async function staff(){
    $('staff').hidden=false;text('roleLabel','Administration');text('welcome','Manufacturer verification');text('accountStatus','Review applications.');link('Open full admin panel','admin.html');
    async function refresh(){
      try{const data=await query(client.from('wkf_supplier_applications').select('user_id,company_name,contact_person,country,city,registration_number,phone,status').order('submitted_at',{ascending:false}).limit(100));
        const tbody=$('applications');tbody.replaceChildren();
        if(!data.length){rows('applications',[],[0,0,0,0,0],'No applications.');return;}
        for(const x of data){const tr=el('tr','');for(const value of [x.company_name+' / '+x.contact_person+' / '+x.phone,x.country+' · '+x.city,x.registration_number,x.status])tr.append(el('td',value));const td=el('td','');
          if(x.status==='submitted'){for(const [label,decision] of [['Approve','approved'],['Reject','rejected']]){const btn=el('button',label);btn.type='button';btn.addEventListener('click',async()=>{if(!confirm(label+' this manufacturer application?'))return;btn.disabled=true;try{await query(client.rpc('wkf_review_supplier',{applicant:x.user_id,decision}));message('staffMessage','Application '+decision+'.');await refresh();}catch{message('staffMessage','Review failed. Confirm the business and email status.',true);btn.disabled=false;}});td.append(btn);}}
          tr.append(td);tbody.append(tr);}
      }catch{message('staffMessage','Unable to load manufacturer applications.',true);}
    }
    await refresh();
  }
  async function supplier(){
    factory=await query(client.from('factories').select('id,factory_name,contact_person,country,city,status,specialization,lead_time_days,monthly_capacity').eq('id',user.id).single());
    $('supplier').hidden=false;text('roleLabel','Manufacturer workspace');text('welcome',factory.factory_name);text('supplierStatus',profile.status);
    text('accountStatus',profile.status==='verified'?'Manage your catalog and wholesale requirements.':'Your company needs verification before submitting products.');
    link('Company details','factory-profile.html');link('Documents','factory-catalog.html');link('Partner terms','factory-dashboard.html');
    details('companyInfo',[['Company',factory.factory_name],['Contact',factory.contact_person],['Country',factory.country],['City',factory.city],['Lead time',factory.lead_time_days==null?'—':factory.lead_time_days+' days'],['Capacity',factory.monthly_capacity==null?'—':String(factory.monthly_capacity)]]);
    if(profile.status!=='verified'){$('minForm').querySelector('button').disabled=true;$('csvFile').disabled=true;return;}
    const form=$('minForm');const minButton=form.querySelector('button');minButton.disabled=true;$('csvFile').disabled=true;
    try{
      const preference=await query(client.from('wkf_supplier_preferences').select('minimum_sets').eq('factory_id',user.id).maybeSingle());
      form.elements.minimum_sets.value=preference?.minimum_sets??20;text('minStat',preference?.minimum_sets??20);
      minButton.disabled=false;$('csvFile').disabled=false;
    }catch{message('minMessage','Supplier settings are not available yet. Contact support.',true);message('importMessage','Catalog submissions are not available yet.',true);return;}
    form.addEventListener('submit',async e=>{e.preventDefault();const minimum=Number(form.elements.minimum_sets.value);if(!Number.isSafeInteger(minimum)||minimum<20||minimum>1000000){message('minMessage','Enter a whole number from 20 to 1,000,000.',true);return;}minButton.disabled=true;try{await query(client.from('wkf_supplier_preferences').upsert({factory_id:user.id,minimum_sets:minimum},{onConflict:'factory_id'}).select('minimum_sets').single());text('minStat',minimum);message('minMessage','Minimum saved.');}catch{message('minMessage','Unable to save minimum.',true);}finally{minButton.disabled=false;}});
    async function history(){try{const data=await query(client.from('wkf_catalog_submissions').select('id,source_name,status,review_note,submitted_at').eq('factory_id',user.id).order('submitted_at',{ascending:false}).limit(100));text('submissionCount',data.length);rows('submissions',data,[x=>date(x.submitted_at),x=>x.source_name,x=>x.status,x=>x.review_note||'—'],'No submitted catalogs yet.');}catch{rows('submissions',[],[0,0,0,0],'Unable to load submissions.');}}
    await history();
    $('csvFile').addEventListener('change',async e=>{
      const token=++revision;loadedCsv=null;$('submitCatalog').disabled=true;$('previewTable').hidden=true;const file=e.target.files[0];if(!file)return;
      try{if(file.size>2000000)throw Error('Maximum CSV file size is 2 MB.');const csv=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());if(token!==revision)return;const data=CatalogImport.preview(csv);const invalid=data.filter(x=>x.status==='invalid').length,review=data.filter(x=>x.status==='review').length;
        text('preview',data.length+' products · '+invalid+' invalid · '+review+' need review');rows('previewRows',data.slice(0,100),[x=>x.sku,x=>x.title,x=>x.category||'Unclassified',x=>[x.status,...x.errors,...x.review].join(' — ')],'No products.');$('previewTable').hidden=false;
        if(!invalid&&data.length){loadedCsv={source_name:file.name.slice(0,200),csv_text:csv};$('submitCatalog').disabled=false;}
      }catch(err){if(token===revision)text('preview',err.message);}
    });
    $('importForm').addEventListener('submit',async e=>{e.preventDefault();if(!loadedCsv||busy)return;busy=true;$('csvFile').disabled=true;$('submitCatalog').disabled=true;
      try{await query(client.from('wkf_catalog_submissions').insert({factory_id:user.id,...loadedCsv}).select('id').single());message('importMessage','Catalog submitted for processing. Nothing was published.');loadedCsv=null;$('csvFile').value='';$('previewTable').hidden=true;text('preview','');await history();}
      catch(err){message('importMessage',/duplicate|unique/i.test(err.message)?'This exact catalog was previously submitted.':'Unable to submit catalog. Please retry.',true);}
      finally{busy=false;$('csvFile').disabled=false;$('submitCatalog').disabled=!loadedCsv;}
    });
  }
  async function initialize(){
    try{
      client=supabase.createClient(wkfCatalog.url,wkfCatalog.key);
      const {data,error}=await client.auth.getUser();if(error||!data?.user){state('Sign in to access your workspace.',true);return;}user=data.user;
      $('signout').hidden=false;
      $('signout').onclick=async()=>{try{const {error}=await client.auth.signOut();if(error)throw error;location.replace('login.html');}catch{state('Sign out failed. Please retry.');}};
      profile=await query(client.from('profiles').select('id,email,first_name,last_name,company,business_type,country,phone,website,vat_number,registration_number,role,status').eq('id',user.id).single());
      if(profile.role==='manager'){location.replace('admin.html');return;}
      if(['suspended','rejected'].includes(profile.status)){state('Your account is not active. Please contact support.');return;}
      if(profile.role==='admin'&&profile.status==='verified')await staff();else if(profile.role==='factory')await supplier();else if(profile.role==='user'&&profile.business_type==='manufacturer')await applications();else if(profile.role==='user')await buyer();else{state('Your account role could not be verified. Please contact support.');return;}
      $('state').hidden=true;$('workspace').hidden=false;
      client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){ $('workspace').replaceChildren();state('Signed out.',true); }});
    }catch{state('Unable to load your workspace. Please sign in again or contact support.',true);}
  }
  initialize();
})();