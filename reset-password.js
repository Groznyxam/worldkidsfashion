'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const ru=(navigator.language||'').toLowerCase().startsWith('ru');
 const tr=(en,ruText)=>ru?ruText:en;
 const status=msg=>{$('status').textContent=msg;};
 $('title').textContent=tr('Reset your password','Восстановление пароля');
 $('passwordLabel').textContent=tr('New password (at least 12 characters)','Новый пароль (не менее 12 символов)');
 $('confirmLabel').textContent=tr('Confirm password','Повторите пароль');
 $('savePassword').textContent=tr('Save password','Сохранить пароль');
 $('back').textContent=tr('Return to sign in or request another recovery link','Войти или запросить новую ссылку восстановления');
 const invalid=()=>status(tr('This recovery link is invalid or expired. Request a new link on the sign-in page.','Ссылка недействительна или устарела. Запросите новую на странице входа.'));
 const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
 if(hash.has('error')||query.has('error')){history.replaceState(null,'',location.pathname);invalid();return;}
 // Require a genuine Password Recovery auth event; an ordinary sign-in session alone does not unlock this form.
 const hasCallback=hash.get('type')==='recovery'||query.has('code');
 if(!hasCallback){invalid();return;}
 let client,recovery=false,completed=false,busy=false;
 try{client=supabase.createClient(wkfCatalog.url,wkfCatalog.key,{auth:{detectSessionInUrl:true}});}catch{invalid();return;}
 const timer=setTimeout(()=>{if(!recovery)invalid();},12000);
 client.auth.onAuthStateChange((event,session)=>{
  if(event==='PASSWORD_RECOVERY'&&session?.user&&!completed){recovery=true;clearTimeout(timer);history.replaceState(null,'',location.pathname);$('resetForm').hidden=false;status(tr('Choose a new password.','Введите новый пароль.'));}
  if(event==='SIGNED_OUT'&&!completed){recovery=false;$('resetForm').hidden=true;invalid();}
 });
 $('resetForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!recovery||busy||completed)return;const a=$('newPassword'),b=$('confirmPassword');
  if(a.value.length<12||a.value!==b.value){status(tr('Use at least 12 characters and ensure both passwords match.','Пароль должен содержать не менее 12 символов, оба поля должны совпадать.'));return;}
  busy=true;$('savePassword').disabled=true;
  try{const {error}=await client.auth.updateUser({password:a.value});if(error)throw error;
   completed=true;a.value='';b.value='';$('resetForm').hidden=true;
   await client.auth.signOut({scope:'local'});status(tr('Password updated. Sign in with your new password.','Пароль обновлён. Войдите с новым паролем.'));
  }catch{status(tr('Unable to update the password. Choose a different password or request a new recovery link.','Не удалось обновить пароль. Выберите другой пароль или запросите новую ссылку.'));}
  finally{busy=false;$('savePassword').disabled=false;}
 });
})();