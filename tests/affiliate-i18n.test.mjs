import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {portalScript,portalHtml} from '../api/affiliate-portal.mjs';
const start=portalScript.indexOf('const translations='),end=portalScript.indexOf('const h=',start);
test('All translated affiliate strings have Romanian, English and Russian coverage',()=>{const dictionary=JSON.parse(portalScript.slice(start+'const translations='.length,portalScript.indexOf(';\n',start)));for(const [key,value] of Object.entries(dictionary)){assert(key);assert(value.en);assert(value.ru)}assert(Object.keys(dictionary).length>180);for(const m of portalScript.slice(end).matchAll(/tr\('([^']+)'\)/g))assert(dictionary[m[1]],'Missing translation: '+m[1])});
test('Language selector available before and after sign-in',()=>{const html=portalHtml({url:'https://fixture.supabase.co',key:'safe',businessUrl:'https://fixture.vercel.app/business'},false);for(const code of ['ro','en','ru'])assert(html.includes('data-language="'+code+'"'));assert(html.includes('class="iconbtn language-choice"'));assert(html.includes('aria-controls="language-options"'));assert(!html.includes('id="portal-language"'));assert(portalScript.includes("localStorage.setItem('brosura-lang',lang)"));assert(portalScript.includes('language:lang'))});

test('Server-rendered shell respects explicit language',()=>{const c={url:'https://fixture.supabase.co',key:'safe',businessUrl:'https://fixture.vercel.app/business'};assert(portalHtml({...c,lang:'en'},false).includes('<html lang="en">'));assert(portalHtml({...c,lang:'ru'},true).includes('Управление партнёрами'));assert(portalHtml({...c,lang:'bad'},false).includes('<html lang="ro">'))});
