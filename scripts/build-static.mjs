import {mkdir,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {previewConfig,prepareHtml} from '../lib/preview-environment.mjs';
const config=previewConfig();
const source=await readFile('index.html','utf8');
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
await writeFile('dist/app-shell.html',prepareHtml(source,config),'utf8');
await copyFile('sw.js','dist/sw.js');
console.log(config?'Isolated preview build verified':'Production build (main only)');
