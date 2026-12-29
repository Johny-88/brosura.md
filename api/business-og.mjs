import {previewConfig} from '../lib/preview-environment.mjs';
import {readClientSource} from '../lib/application-assets.mjs';
import {createSnapshotRequest} from '../lib/public-snapshot.mjs';
import {createPublicSnapshotCache} from '../lib/public-snapshot-cache.mjs';
import {createPublicImageSource} from '../lib/media-handler.mjs';
import {createBusinessOgHandler} from '../lib/business-og-handler.mjs';

const preview=previewConfig();
const backend=preview||{
 url:'https://eyzcrtrnpngixcpdvzlg.supabase.co',
 key:readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1]
};
const snapshots=createPublicSnapshotCache(createSnapshotRequest(backend));

export default createBusinessOgHandler({
 origin:preview?.origin||'https://brosura.md',
 preview:!!preview,
 loadSnapshot:snapshots.load,
 readImage:createPublicImageSource(backend)
});
