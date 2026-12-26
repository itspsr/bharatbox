import assert from 'node:assert/strict';
import {test} from 'node:test';
import {copy,languages,language} from '../apps/web/app/polish-copy';
test('polish UI translations contain every English key and nonempty strings',()=>{
  const keys=Object.keys(copy.en).sort();
  for(const lang of languages){assert.deepEqual(Object.keys(copy[lang]).sort(),keys);assert.ok(Object.values(copy[lang]).every(value=>value.trim()));}
  assert.equal(language('unexpected'),'en');
});
