export const affiliateAdminAccountScript = String.raw`
let affiliateListQuery='',affiliateListStatus='',affiliateListOrder='';
const affiliateAccountWords=(ro,ru,en)=>lang==='ru'?ru:lang==='en'?en:ro;

function affiliateAdminSearch(){
 const text=affiliateAccountWords, form=h('form','row-actions affiliate-admin-search');
 field(form,text('Nume, e-mail sau ID','Имя, почта или ID','Name, email or ID'),'query','search',affiliateListQuery,{required:false,maxLength:120});
 field(form,text('Stare cont','Статус аккаунта','Account status'),'status','select',affiliateListStatus,{required:false,options:[
  ['',text('Toate','Все','All')],['active',tr('Activ')],['pending',tr('În așteptare')],['suspended',tr('Suspendat')],['blocked',text('Blocat','Заблокирован','Blocked')]
 ]});
 field(form,text('Ordine','Порядок','Order'),'order','select',affiliateListOrder,{required:false,options:[
  ['',text('Cele mai noi','Сначала новые','Newest')],['name',text('Nume A–Z','Имя А–Я','Name A–Z')],['name_desc',text('Nume Z–A','Имя Я–А','Name Z–A')]
 ]});
 const submit=h('button','button primary',text('Caută','Поиск','Search'));submit.type='submit';form.append(submit);
 form.addEventListener('submit',event=>{
  event.preventDefault();
  const input=new FormData(form);
  affiliateListQuery=String(input.get('query')||'').trim();
  affiliateListStatus=String(input.get('status')||'');
  affiliateListOrder=String(input.get('order')||'');
  offset=0;void load();
 });
 return form;
}

const affiliateAccountRpc=async (action,id,data={})=>request('/rest/v1/rpc/admin_accounts',{
 p_action:action,p_data:{kind:'affiliate',id,...data}
},await access());

function affiliateActionLabel(action){
 const text=affiliateAccountWords;
 return ({
  edit:text('Editează datele','Изменить данные','Edit details'),history:text('Istoric','Журнал','History'),
  suspend:text('Suspendă','Приостановить','Suspend'),restore:text('Anulează suspendarea','Снять приостановку','Unsuspend'),
  block:text('Blochează','Заблокировать','Block'),unblock:text('Deblochează','Разблокировать','Unblock'),
  delete:text('Șterge definitiv','Удалить навсегда','Permanently delete'),status:text('Stare','Статус','Status')
 })[action]||tr(action);
}

function affiliateAccountMenu(account){
 const text=affiliateAccountWords, menu=h('details','affiliate-account-menu'),actions=h('div','row-actions affiliate-account-actions');
 const item=action=>button(affiliateActionLabel(action),async()=>{
  menu.open=false;await affiliateAccountDialog(account,action);
 },action==='delete'||action==='block'?'danger':'secondary');
 actions.append(item('edit'),item('history'));
 if(account.status==='suspended')actions.append(item('restore'));
 if(account.status==='blocked')actions.append(item('unblock'));
 if(account.status==='pending')actions.append(button(text('Aprobă','Одобрить','Approve'),()=>affiliateAccountDialog(account,'approve')));
 actions.append(h('hr'));
 if(account.status==='active'||account.status==='pending')actions.append(item('suspend'));
 if(account.status!=='blocked')actions.append(item('block'));
 actions.append(item('delete'));
 menu.append(h('summary','button secondary',text('Acțiuni','Действия','Actions')+' ▾'),actions);
 return menu;
}

async function affiliateAccountDialog(account,action){
 const text=affiliateAccountWords, scroll=window.scrollY, currentSession=session?.user?.id;
 const dialog=h('dialog','affiliate-account-dialog'), title=h('h2','',action==='approve'?text('Aprobă','Одобрить','Approve'):affiliateActionLabel(action));
 const error=h('p','message error'), loading=h('p','',tr('Se încarcă…')), form=h('form');
 error.setAttribute('role','alert');error.hidden=true;
 const close=button(text('Închide','Закрыть','Close'),()=>dialog.close());
 title.id='affiliate-account-dialog-title';
 dialog.setAttribute('aria-labelledby',title.id);
 dialog.append(title,h('p','',account.display_name+' · '+account.id),loading,error,form,close);
 dialog.addEventListener('close',()=>{dialog.remove();window.scrollTo(0,scroll)},{once:true});
 document.body.append(dialog);dialog.showModal();
 try{
  if(action==='history'){
   const result=await affiliateAccountRpc('history',account.id);
   if(!dialog.open)return;
   loading.remove();
   const entries=result.rows.slice(0,5);
   const value=fields=>fields?.name??fields?.status;
   const rows=entries.map(event=>[dt(event.created_at),affiliateActionLabel(event.action),event.actor||'—',
     [value(event.previous_value),value(event.new_value)].filter(Boolean).join(' → ')||'—']);
   form.append(table([tr('Data'),tr('Acțiune'),text('Administrator','Администратор','Administrator'),tr('Stare')],rows,text('Nu există modificări înregistrate.','Изменений нет.','No recorded changes.')));
   const link=h('a','button secondary',text('Istoric complet','Полная история','Full history'));
   link.href='/admin?history=affiliate&account='+encodeURIComponent(account.id);form.append(link);
   return;
  }
  const preview=await affiliateAccountRpc('preview',account.id);
  if(!dialog.open)return;
  loading.remove();
  const permitted=preview.enabled&&({
   edit:preview.can_edit,approve:preview.status==='pending',suspend:preview.status!=='suspended'&&preview.status!=='blocked',
   restore:preview.can_restore&&preview.status==='suspended',block:preview.can_block,unblock:preview.can_unblock,delete:!preview.blocked
  })[action];
  if(!permitted){
   error.hidden=false;
   error.textContent=preview.blocked==='settlement'?text('Rezolvă plățile sau soldul înainte de ștergere.','Урегулируйте выплаты и баланс перед удалением.','Settle outstanding payouts and the balance before deletion.'):
    text('Acțiunea nu este disponibilă pentru acest cont.','Действие недоступно для этого аккаунта.','This action is unavailable for this account.');
   return;
  }
  const challenge=action==='delete'?preview.challenge:action==='block'?preview.block_challenge:'';
  if(action==='edit'){
   field(form,tr('Nume'),'name','text',preview.details?.name||account.display_name,{maxLength:120});
   field(form,'Email','email','email',preview.details?.email,{required:false}).readOnly=true;
  }else if(action==='approve'){
   field(form,tr('Motiv'),'reason','text','',{maxLength:500});
  }else{
   const reasons=['request','duplicate','policy','testing','other'];
   field(form,tr('Motiv'),'reason','select','',{options:[['','—'],...reasons.map(reason=>[reason,referralHistoryReason({status_reason:reason})])]});
   if(challenge)field(form,text('Pentru confirmare scrie','Для подтверждения введите','To confirm, type')+' '+challenge,'confirmation','text');
  }
  const submit=h('button','button '+(challenge?'danger':'primary'),action==='edit'?text('Salvează','Сохранить','Save'):title.textContent);
  submit.type='submit';form.append(submit);
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(submit.disabled||session?.user?.id!==currentSession)return;
   const data=new FormData(form),confirmation=data.get('confirmation');
   if(challenge&&confirmation!==challenge){error.textContent=text('Verifică textul de confirmare.','Проверьте подтверждение.','Check the confirmation text.');error.hidden=false;return}
   if(!['edit','approve'].includes(action)&&!confirm(title.textContent+' · '+preview.label+' ('+preview.id+')?'))return;
   submit.disabled=true;close.disabled=true;error.hidden=true;
   const cancel=event=>event.preventDefault();
   dialog.addEventListener('cancel',cancel);
   try{
    if(action==='approve')await rpc('admin_status',account.id,{status:'active',reason:data.get('reason')});
    else await affiliateAccountRpc(action,account.id,{token:preview.token,confirmation,reason:data.get('reason'),fields:{name:data.get('name')}});
    dialog.close();
    if(action==='delete'&&selected===account.id){selected=null;view='overview'}
    await load();window.scrollTo(0,scroll);note(tr('Stare actualizată.'));
   }catch(e){
    error.textContent=localizedError(e);error.hidden=false;
   }finally{submit.disabled=false;close.disabled=false;dialog.removeEventListener('cancel',cancel)}
  });
 }catch(e){
  if(dialog.open){loading.remove();error.textContent=localizedError(e);error.hidden=false}
 }
}
`;
