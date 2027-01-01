import {previewConfig} from '../lib/preview-environment.mjs';
import {readClientSource} from '../lib/application-assets.mjs';
import {createOgBusinessRequest,createAliasRequest} from '../lib/public-snapshot.mjs';
import {createPublicImageSource} from '../lib/media-handler.mjs';
import {createBusinessOgHandler} from '../lib/business-og-handler.mjs';
import {createManagedAliasRequest} from '../lib/seo-settings.mjs';

const preview=previewConfig();
const backend=preview||{
 url:'https://eyzcrtrnpngixcpdvzlg.supabase.co',
 key:readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1]
};
export default createBusinessOgHandler({
 origin:preview?.origin||'https://brosura.md',
 loadSnapshot:createOgBusinessRequest({...backend,managed:true}),
 requestAlias:createManagedAliasRequest(backend,createAliasRequest(backend)),
 readImage:createPublicImageSource(backend)
});
