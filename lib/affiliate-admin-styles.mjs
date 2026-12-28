export const affiliateAdminCss = String.raw`
/* Admin-only layout. The public affiliate workspace keeps its existing design. */
.affiliate-admin{font-family:Arial,Helvetica,sans-serif}
.affiliate-admin .header-inner,.affiliate-admin main{max-width:1136px}
.affiliate-admin .header-inner{padding:14px 18px;gap:12px}
.affiliate-admin .portal-header-controls,.affiliate-admin .head-actions{gap:8px}
.affiliate-admin .brand small{letter-spacing:.1em;line-height:1.3;font-size:10px;white-space:normal}
.affiliate-admin main{padding:22px 18px 40px}
.affiliate-admin h1{font-size:clamp(25px,3.4vw,36px);line-height:1.18;letter-spacing:-.6px;overflow-wrap:anywhere}
.affiliate-admin h2{font:400 21px/1.25 Georgia,serif;letter-spacing:-.3px;overflow-wrap:anywhere}
.affiliate-admin h3{margin:16px 0 8px;line-height:1.4}
.affiliate-admin .title-block{margin:6px 0 18px}
.affiliate-admin .title-block .muted{font-size:14px}
.affiliate-admin .button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;max-width:100%;padding:8px 13px;font:600 13px/1.3 Arial,Helvetica,sans-serif;border-radius:9px;white-space:normal;text-align:center;text-decoration:none}
.affiliate-admin .button.danger{color:#b42335;border-color:#e8c7cb}
.affiliate-admin .button:disabled{opacity:.55;cursor:default}
.affiliate-admin .panel{padding:18px;border-radius:12px;margin:14px 0;min-width:0;box-shadow:none;overflow-wrap:anywhere}
.affiliate-admin .panel>p{margin:8px 0;line-height:1.55}
.affiliate-admin .panel>h2{margin:0 0 10px}
.affiliate-admin .panel>h2+p{margin-top:0}
.affiliate-admin .grid{gap:10px;margin:12px 0}
.affiliate-admin .metric{padding:13px;border-radius:10px;background:var(--paper)}
.affiliate-admin .metric-value{font-size:clamp(23px,3vw,29px);font-variant-numeric:tabular-nums;letter-spacing:-.4px}
.affiliate-admin .metric-label{font-size:12px;line-height:1.35}
.affiliate-admin .form{gap:12px;margin-top:14px}
.affiliate-admin .field{min-width:0;gap:5px;font-size:12px;line-height:1.4;align-content:start}
.affiliate-admin :is(.field input,.field select,.link-input){min-height:40px;padding:8px 10px;font-size:13px;border-radius:9px;max-width:100%;min-width:0}
.affiliate-admin .form>.button{width:auto;justify-self:end}
.affiliate-admin .link-row{gap:8px;margin-top:12px}
.affiliate-admin .link-row .button{width:auto}
.affiliate-admin .tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-auto-rows:1fr;gap:8px;margin:16px 0 10px;overflow:visible;padding:0;clear:both}
.affiliate-admin .tabs .button{min-width:0;width:100%;min-height:42px;padding:8px;white-space:normal;overflow-wrap:anywhere}
.affiliate-admin .tabs .button.active{color:var(--accent);border-color:var(--accent);background:var(--accent-soft);box-shadow:inset 0 -2px var(--accent)}
.affiliate-admin .badge{font-size:12px;padding:5px 9px;line-height:1.4}
.affiliate-admin .admin-status-mark{margin-inline-start:6px}
.affiliate-admin #main>.button{margin-bottom:12px}
.affiliate-admin #main>.affiliate-account-menu{float:inline-end;margin:0 0 8px}
.affiliate-admin #main>.badge{margin:8px 0 0}
.affiliate-admin .affiliate-admin-search{display:grid;grid-template-columns:minmax(180px,2fr) repeat(2,minmax(120px,1fr)) auto;gap:8px;align-items:end;margin:16px 0}
.affiliate-admin .table-wrap{margin:12px 0 0;min-width:0}
.affiliate-admin .admin-cell-label{display:none}
.affiliate-admin table{min-width:560px}
.affiliate-admin :is(td,th){padding:11px 9px}
.affiliate-admin td{font-size:13px;line-height:1.45}
.affiliate-admin th{font-size:12px}
.affiliate-admin .table-wrap:has(.affiliate-account-menu){overflow:visible}
.affiliate-admin .table-wrap:has(.affiliate-account-menu) table{min-width:0;table-layout:auto}
.affiliate-admin .table-wrap:has(.affiliate-account-menu) td:first-child{font-weight:650;overflow-wrap:anywhere}
.affiliate-admin .table-wrap:has(.affiliate-account-menu) td:nth-child(5){white-space:nowrap;font-variant-numeric:tabular-nums}
.affiliate-admin .table-wrap:has(.affiliate-account-menu) td:last-child{min-width:178px}
.affiliate-admin td .row-actions{gap:7px;align-items:center;justify-content:flex-end;flex-wrap:nowrap}
.affiliate-admin td .row-actions:not(:has(.affiliate-account-menu)){flex-wrap:wrap}
.affiliate-admin .row-actions .button{min-height:40px;padding:8px 12px;font-size:13px}
.affiliate-admin .affiliate-account-menu{position:relative;min-width:0;flex:0 0 auto}
.affiliate-admin .affiliate-account-menu summary{display:inline-flex;align-items:center;justify-content:center;white-space:nowrap}
.affiliate-admin .affiliate-account-menu[open]{z-index:12}
.affiliate-admin .affiliate-account-actions{position:absolute;inset-inline-end:0;top:calc(100% + 6px);width:220px;max-width:calc(100vw - 44px);min-width:0;max-height:min(60dvh,420px);overflow-y:auto;overscroll-behavior:contain;display:grid;gap:2px;margin:0;padding:6px;background:var(--white);border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 28px #0002}
.affiliate-admin .affiliate-account-menu>.affiliate-account-actions{display:grid;grid-template-columns:minmax(0,1fr);justify-content:stretch;align-items:stretch}
.affiliate-admin .affiliate-account-menu:not([open])>.affiliate-account-actions{display:none}
.affiliate-admin .affiliate-account-actions .button{width:100%;min-height:40px;justify-content:flex-start;text-align:start;padding:8px 10px;border-color:transparent;border-radius:6px;background:transparent}
.affiliate-admin .affiliate-account-actions .button:hover,.affiliate-admin .affiliate-account-actions .button:focus-visible{background:var(--paper)}
.affiliate-admin .affiliate-account-actions hr{margin:3px 0}
.affiliate-admin .pagination{gap:8px}
.affiliate-admin .pagination:empty{display:none}
.affiliate-admin .empty{padding:20px 12px;line-height:1.5}
.affiliate-admin .affiliate-account-dialog{padding:18px;border-radius:12px}
.affiliate-admin .affiliate-account-dialog>p{margin:8px 0;overflow-wrap:anywhere;line-height:1.5}
.affiliate-admin .affiliate-account-dialog form{display:grid;gap:12px;margin:14px 0}
.affiliate-admin .affiliate-account-dialog form>.button{justify-self:start}
.affiliate-admin .affiliate-account-dialog>.button{margin-top:8px}
.affiliate-admin .affiliate-account-dialog .message{margin:10px 0;padding:10px 12px}
.affiliate-admin .auth-wrap{max-width:440px;margin:24px auto}
.affiliate-admin .auth-wrap .panel{padding:22px;border-top:3px solid #b49a66}
.affiliate-admin .auth-wrap .form>.button{width:100%;justify-self:stretch}
.affiliate-admin #affiliate-admin-mfa-code{text-align:center;letter-spacing:.2em;font-size:20px;font-variant-numeric:tabular-nums}
@supports (anchor-scope: --affiliate-actions) and (position-area: bottom span-left){
 .affiliate-admin .affiliate-account-menu{anchor-scope:--affiliate-actions}
 .affiliate-admin .affiliate-account-menu summary{anchor-name:--affiliate-actions}
 .affiliate-admin .affiliate-account-actions{position:fixed;position-anchor:--affiliate-actions;position-area:bottom span-left;inset:auto;margin:6px 0;justify-self:end;align-self:start;position-try-fallbacks:flip-block,flip-inline,flip-block flip-inline}
}
@media(max-width:900px){
 .affiliate-admin .affiliate-admin-search{grid-template-columns:repeat(2,minmax(0,1fr))}
 .affiliate-admin .affiliate-admin-search .field:first-child{grid-column:1/-1}
 .affiliate-admin .affiliate-admin-search>.button{justify-self:end;grid-column:1/-1}
 .affiliate-admin .table-wrap{overflow:visible}
 .affiliate-admin table{display:block;min-width:0!important;width:100%}
 .affiliate-admin thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
 .affiliate-admin tbody{display:grid;gap:10px}
 .affiliate-admin tbody tr{display:grid;min-width:0;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--white)}
 .affiliate-admin tbody td{display:grid;grid-template-columns:minmax(85px,40%) minmax(0,1fr);align-items:center;gap:8px;border-bottom:1px solid var(--line);min-width:0;padding:8px 0;overflow-wrap:anywhere}
 .affiliate-admin tbody td>.admin-cell-label{display:block;color:var(--muted);font-size:12px;font-weight:500;line-height:1.3}
 .affiliate-admin tbody td:last-child{border-bottom:0}
 .affiliate-admin tbody td.empty{display:block;border:0;text-align:center;padding:12px 3px}
 .affiliate-admin tbody td.empty>.admin-cell-label,.affiliate-admin tbody td[data-column-label=""]>.admin-cell-label{display:none}
 .affiliate-admin tbody td[data-column-label=""]{display:block}
 .affiliate-admin tbody td>div,.affiliate-admin tbody td>span{min-width:0;max-width:100%}
 .affiliate-admin tbody td>.badge{justify-self:start}
 .affiliate-admin .report-link{min-width:0}
 .affiliate-admin tbody td:has(.row-actions){grid-template-columns:minmax(0,1fr)}
 .affiliate-admin .table-wrap:has(.affiliate-account-menu) tbody td:first-child{display:block;padding:4px 0 10px;font-size:16px}
 .affiliate-admin .table-wrap:has(.affiliate-account-menu) tbody td:first-child>.admin-cell-label{display:none}
 .affiliate-admin .table-wrap:has(.affiliate-account-menu) tbody td:last-child{min-width:0;padding:10px 0 0}
 .affiliate-admin .table-wrap:has(.affiliate-account-menu) tbody td:last-child>.row-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}
 .affiliate-admin .table-wrap:has(.affiliate-account-menu) tbody td:last-child>.row-actions>.button,.affiliate-admin .table-wrap:has(.affiliate-account-menu) .affiliate-account-menu summary{width:100%}
 .affiliate-admin tbody td:nth-child(5){white-space:normal!important}
}
@media(max-width:650px){
 .affiliate-admin .header-inner{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:10px 16px}
 .affiliate-admin .portal-header-controls{display:contents}
 .affiliate-admin .language-wrap{grid-column:2;grid-row:1;justify-self:end}
 .affiliate-admin .head-actions{grid-column:1/-1;justify-content:flex-end}
 .affiliate-admin .head-actions:empty{display:none}
 .affiliate-admin .header-inner .brand{font-size:27px}
 .affiliate-admin main{padding:16px 14px 36px}
 .affiliate-admin .panel{padding:14px}
 .affiliate-admin .grid{grid-template-columns:repeat(2,minmax(0,1fr))}
 .affiliate-admin .form{grid-template-columns:minmax(0,1fr)}
 .affiliate-admin .tabs{display:flex;flex-wrap:wrap}
 .affiliate-admin .tabs .button{flex:1 1 30%;width:auto;min-height:40px}
 .affiliate-admin .metric{padding:11px}
 .affiliate-admin .affiliate-account-dialog{padding:14px}
}
`;
