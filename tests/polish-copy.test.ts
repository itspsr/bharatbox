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
