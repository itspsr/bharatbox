import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Photo} from '../apps/web/app/photo-library';
import {changePhoto,withoutPhotos} from '../apps/web/app/photo-optimistic';

const fixture=(id:string):Photo=>({
  id,name:'sample.png',bytes:'1',uploadedAt:'2026-12-01T00:00:00Z',capturedAt:null,camera:null,
  width:1,height:1,latitude:null,longitude:null,media:'photo',labels:[],manual:[],digest:null,
  albums:[],folders:[],archived:false,
});
test('optimistic favourite and album changes are immutable, item-scoped and reversible',()=>{
  const before=[fixture('a'),fixture('b')];
  const favourite={id:'a',kind:'favourite' as const,key:'favourites',enabled:true};
  const album={id:'a',kind:'album' as const,key:'album',enabled:true};
  const after=changePhoto(changePhoto(before,favourite),album);
  assert.deepEqual(after[0].labels,['favourites']);
  assert.deepEqual(after[0].manual,['favourites']);
  assert.deepEqual(after[0].albums,['album']);
  assert.equal(after[1],before[1]);
  assert.deepEqual(changePhoto(after,favourite),after);
  assert.deepEqual(changePhoto(changePhoto(after,{...album,enabled:false}),{...favourite,enabled:false}),before);
});
test('bulk trash rollback can remove only confirmed items and preserve prior order',()=>{
  const before=['a','b','c','d'].map(fixture);
  assert.deepEqual(withoutPhotos(before,['b','c']).map(p=>p.id),['a','d']);
  assert.deepEqual(withoutPhotos(before,['c']).map(p=>p.id),['a','b','d']);
  assert.equal(before.length,4);
});
