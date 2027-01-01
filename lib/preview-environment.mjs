// Environment-specific build and server-rendering safeguards. No private keys.
const TEST_URL='https://qynruylnpbfahlswarbe.supabase.co';
const PRODUCTION_REF='eyzcrtrnpngixcpdvzlg';
export function previewConfig(env=process.env){
  if(env.VERCEL_ENV==='production' && env.VERCEL_GIT_COMMIT_REF==='main') return null;
  if(env.VERCEL_ENV!=='preview'||!['architecture/development','feature/account-lifecycle','feature/issue-centre','feature/admin-mfa','feature/affiliate-foundation','feature/password-recovery','feature/account-management-controls','feature/admin-status-icons','feature/admin-account-editing','feature/admin-account-consolidation','feature/admin-account-checkpoints','fix/affiliate-admin-mfa','feature/affiliate-referral-history','design/residence-index','design/four-bespoke','design/four-shapes','design/four-sculptural','design/distinct-demo-businesses','fix/all-template-comparison-demos','feature/launch-improvements-batch','fix/feature-specific-plus-dialogs','fix/restore-directory-homepage','fix/cover-help-layout','fix/static-business-navigation','feature/business-landing-trial','feature/pwa-install','feature/welcome-mail','fix/affiliate-welcome-trigger','feature/seo-foundation'].includes(env.VERCEL_GIT_COMMIT_REF)) throw Error('Unapproved deployment environment');
  const url=env.BROSURA_TEST_SUPABASE_URL,key=env.BROSURA_TEST_SUPABASE_KEY,host=env.VERCEL_URL;
  if(url!==TEST_URL||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key||'')||!(/^[a-z0-9-]+\.vercel\.app$/i.test(host||''))) throw Error('Invalid isolated preview configuration');
  const branchHost=env.VERCEL_BRANCH_URL?.toLowerCase();
  return {url,key,origin:'https://'+host,...(/^[a-z0-9-]+-git-[a-z0-9-]+\.vercel\.app$/.test(branchHost||'')?{branchHost}:{})};
}
export function prepareHtml(html,config){
  if(!config)return html;
  const prodKey=html.match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
  if(!prodKey||!html.includes(PRODUCTION_REF))throw Error('Legacy database configuration not found');
  let out=html.replaceAll('https://'+PRODUCTION_REF+'.supabase.co',config.url).replaceAll(prodKey,config.key);
  out=out.replaceAll('https://business.brosura.md',config.origin+'/business').replaceAll('https://brosura.md',config.origin).replaceAll('https://brosuramd.vercel.app',config.origin);
  out=out.replaceAll("location.hostname==='brosuramd.vercel.app'","location.hostname.endsWith('.vercel.app')");
  out=out.replace('function pushSupported(){return ','function pushSupported(){return false&&');
  if(out.includes(PRODUCTION_REF)||out.includes(prodKey)||!out.includes(config.url)||!out.includes('function pushSupported(){return false&&'))throw Error('Preview isolation check failed');
  const csp='<meta http-equiv="Content-Security-Policy" content="connect-src \'self\' '+config.url+'; form-action \'self\' '+config.url+'">';
  out=out.replace('<head>','<head>'+csp+'<meta name="brosura-environment" content="isolated-preview">');
  return out;
}
