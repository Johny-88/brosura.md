import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {portalScript} from '../api/affiliate-portal.mjs';
class Node{constructor(tag,text){this.tag=tag;this.textContent=text;this.children=[]}append(...nodes){this.children.push(...nodes)}}
test('Empty table renders translated message without shadowing the translator',()=>{const ctx=vm.createContext({Node,h:(tag,cls,text)=>new Node(tag,text),add:(p,...nodes)=>{p.append(...nodes);return p},tr:s=>'Translated: '+s});vm.runInContext(portalScript.slice(portalScript.indexOf('function table('),portalScript.indexOf('function daysLeft(')),ctx);const cell=ctx.table(['Heading'],[]).children[0].children[1].children[0].children[0];assert.equal(cell.textContent,'Translated: Nu există încă înregistrări.');assert.equal(cell.colSpan,1);assert.equal(ctx.table(['Heading'],[],'Custom empty').children[0].children[1].children[0].children[0].textContent,'Custom empty')});
