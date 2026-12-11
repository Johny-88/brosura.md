import {previewConfig} from '../lib/preview-environment.mjs';
import {createMediaHandler} from '../lib/media-handler.mjs';
const preview=previewConfig();
export default createMediaHandler({url:preview?.url||'https://eyzcrtrnpngixcpdvzlg.supabase.co',key:preview?.key||"sb_publishable_XTlx-4HSw6j2g2Xtl1GBOw_LH_-aPxN",preview:!!preview});
