import assert from 'node:assert/strict';
import {test} from 'node:test';
import {copy,languages,language} from '../apps/web/app/polish-copy';
test('polish UI translations contain every English key and nonempty strings',()=>{
  const keys=Object.keys(copy.en).sort();
  for(const lang of languages){assert.deepEqual(Object.keys(copy[lang]).sort(),keys);assert.ok(Object.values(copy[lang]).every(value=>value.trim()));}
  assert.equal(language('unexpected'),'en');
});

test('workspace labels preserve English and include both localized alternatives',async()=>{
 const {workspaceCopy,workspaceText}=await import('../apps/web/app/workspace-copy');
 assert.ok(Object.keys(workspaceCopy).length>=150);
 for(const [label,translations] of Object.entries(workspaceCopy)){
  assert.equal(workspaceText('en',label),label);
  for(const lang of ['hi','hinglish'] as const)assert.ok(translations[lang].trim());
 }
 assert.equal(workspaceText('hinglish','Save note'),'Note save karo');
 assert.equal(workspaceText('hi','unknown','स्थानीय'),'स्थानीय');
 assert.equal(workspaceText('en','user-created file'),'user-created file');
});

test('extended gallery and recovery labels preserve meaning in all three locales',async()=>{
 const {workspaceText}=await import('../apps/web/app/workspace-copy');
 const labels=['Videos','Recently added','Select photos & videos','Photo & video Trash','Save limits','Match filename case exactly (optional)','Cancel preview','Install BharatBox'];
 for(const label of labels){
   assert.equal(workspaceText('en',label),label);
   assert.match(workspaceText('hi',label),/[\u0900-\u097f]/u);
   assert.ok(workspaceText('hinglish',label).trim());
 }
 // File/album names aren't dictionary keys, even if they resemble interface copy.
 assert.equal(workspaceText('hi','Family trip 2026.jpg'),'Family trip 2026.jpg');
});

test('workspace prompts preserve every substitution in both translations',async()=>{
 const {workspaceCopy}=await import('../apps/web/app/workspace-copy');
 const fields=(s:string)=>(s.match(/\{\w+\}/g)??[]).sort();
 for(const [key,translations] of Object.entries(workspaceCopy)){
  for(const translation of Object.values(translations))assert.deepEqual(fields(translation),fields(key),key);
 }
});
