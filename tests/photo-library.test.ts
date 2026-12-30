import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyCollection } from '../apps/api/src/photo-collections';
import { duplicateSummary, galleryBatchSize, galleryDate, groupGallery, matchesCollection, metadataMatcher, memoryMatches, parseLocalRanking,
  type Photo, type Album } from '../apps/web/app/photo-library';

const date = (year:number,month:number,day:number)=>new Date(year,month-1,day,12).toISOString();
const now = new Date(2026,11,26,12);
const make = (input:Partial<Photo> = {}):Photo => ({
  id:'pic',bytes:'1048576',name:'Family.jpg',uploadedAt:date(2026,12,26),capturedAt:null,camera:null,
  width:null,height:null,latitude:null,longitude:null,media:'photo',labels:[],manual:[],digest:null,albums:[],folders:[],archived:false,...input,
});
const albums:Album[]=[{id:'trip',name:'Goa trip 2025',shared:false}];

test('Classifications use folder/filename/EXIF evidence, not guessed contents',()=>{
  const row=classifyCollection(make({name:'Screenshot_20251124.png',width:200,height:300,folders:['Pictures','Screenshots','Downloads'],
    latitude:0,longitude:0,labels:['favourites'],archived:true}));
  assert.deepEqual(row.labels,['favourites','portraits','screenshots','places','downloads','archived']);
  assert.deepEqual(row.manual,['favourites']);
  assert.deepEqual(classifyCollection(make({name:'IMG-20251201-WA0042.jpg'})).labels,['whatsapp']);
  assert.deepEqual(classifyCollection(make({folders:['WhatsApp','Media','WhatsApp Images']})).labels,['whatsapp']);
  assert.deepEqual(classifyCollection(make({name:'random.jpg',latitude:91,longitude:0})).labels,[]);
  assert.deepEqual(classifyCollection(make({name:'Dog.png'})).labels,[]);
});

test('Date and metadata search uses capture date when known, upload date otherwise',()=>{
  const trip=make({capturedAt:date(2025,12,20),albums:['trip'],name:'Beach photo.jpg',folders:['Trips'],camera:'Pixel 9'});
  const recent=make({name:'Screenshot.png',labels:['screenshots'],uploadedAt:date(2026,11,18)});
  const empty=make({name:'IMG_1234.jpg'});
  assert.equal(metadataMatcher('Goa trip 2025',albums,now)(trip),true);
  assert.equal(metadataMatcher('Goa trip 2026',albums,now)(trip),false);
  assert.equal(metadataMatcher('Beach photos',albums,now)(trip),true);
  assert.equal(metadataMatcher('Beahc photos',albums,now)(trip),true);
  assert.equal(metadataMatcher('Last December',albums,now)(trip),true);
  assert.equal(metadataMatcher('Last December',albums,now)(empty),false);
  assert.equal(metadataMatcher('Screenshots from last month',albums,now)(recent),true);
  assert.equal(metadataMatcher('पिछले महीने स्क्रीनशॉट',albums,now)(recent),true);
  assert.equal(metadataMatcher('pichle mahine screenshot',albums,now)(recent),true);
  assert.equal(metadataMatcher('Pixel',albums,now)(trip),true);
  assert.equal(metadataMatcher('dog',albums,now)(empty),false);
  assert.equal(metadataMatcher('पापा का पैन',albums,now)(make({name:'Papa PAN.pdf',media:'document'})),true);
  assert.equal(metadataMatcher('Mummy ke saath photos',albums,now,{Mummy:['pic']})(empty),true);
  assert.equal(metadataMatcher('Mummy ke saath photos',albums,now,{Mummy:['other']})(empty),false);
});

test('Archived items are excluded from discovery but not explicitly opened albums',()=>{
  const photo=make({archived:true,labels:['archived','favourites'],albums:['trip']});
  const predicate=(filter:string)=>matchesCollection(photo,filter,new Map(),new Set(),now);
  assert.equal(predicate(''),false);
  assert.equal(predicate('recent'),false);
  assert.equal(predicate('favourites'),false);
  assert.equal(predicate('archived'),true);
  assert.equal(predicate('trip'),true);
  assert.equal(memoryMatches(photo,'monthly',now),false);
});

test('Exact duplicate estimate accounts for eligible live files and keeps a copy',()=>{
  const matches=[make({id:'a',digest:'abc'}),make({id:'b',digest:'abc'}),make({id:'c',digest:'abc',archived:true}),
    make({id:'d',digest:'def'}),make({id:'e'})];
  const summary=duplicateSummary(matches);
  assert.equal(summary.counts.get('abc'),3);
  assert.equal(summary.copies,1);
  assert.equal(summary.extraBytes,BigInt(1048576));
  assert.equal(summary.groups,1);
  assert.equal(matchesCollection(matches[3],'duplicates',summary.counts,new Set(),now),false);
});

test('Large video and old screenshot collections use transparent thresholds',()=>{
  const has=(p:Photo,filter:string)=>matchesCollection(p,filter,new Map(),new Set(),now);
  assert.equal(has(make({media:'video',bytes:String(100*1024*1024)}),'large-videos'),true);
  assert.equal(has(make({media:'video',bytes:String(100*1024*1024-1)}),'large-videos'),false);
  assert.equal(has(make({labels:['screenshots'],capturedAt:date(2026,9,20)}),'older-screenshots'),true);
  assert.equal(has(make({labels:['screenshots'],capturedAt:date(2026,12,20)}),'older-screenshots'),false);
});

test('Memories and daily headings respect local calendar dates',()=>{
  const old=make({capturedAt:date(2025,12,26)});
  assert.equal(memoryMatches(old,'on-this-day',now),true);
  assert.equal(memoryMatches(old,'one-year-ago',now),true);
  assert.equal(memoryMatches(old,'monthly',now),false);
  assert.equal(galleryDate(make(),now,''),'Today');
  assert.equal(galleryDate(make({uploadedAt:date(2026,12,25)}),now,''),'Yesterday');
  assert.equal(galleryDate(old,now,'','year'),'2025');
});

test('10,000 synthetic items: initial grouping stays within batch size and search matches indexed metadata',()=>{
  const samples=Array.from({length:10000},(_,i)=>make({id:String(i),name:i%100===0?'Goa beach.jpg':'Other.jpg'}));
  const start=performance.now();
  const sections=groupGallery(samples,now,'',galleryBatchSize);
  assert.equal(Array.from(sections.values()).flat().length,galleryBatchSize);
  const found=samples.filter(metadataMatcher('Goa beach',[],now));
  assert.equal(found.length,100);
  console.log('10,000-item metadata/filter + initial grouping elapsed ms:',(performance.now()-start).toFixed(1));
});

test('Local AI import retains ranked current-library IDs only and rejects oversized input',()=>{
  assert.deepEqual(parseLocalRanking(JSON.stringify({query:'beach photos',ids:['other','b','a','b']}),new Set(['a','b'])),
    {query:'beach photos',ids:['b','a']});
  assert.throws(()=>parseLocalRanking(JSON.stringify({query:'x',ids:Array(101).fill('a')}),new Set(['a'])));
  assert.throws(()=>parseLocalRanking(JSON.stringify({query:42,ids:['a']}),new Set(['a'])));
  assert.throws(()=>parseLocalRanking('x'.repeat(1000001),new Set(['a'])));
  const groups=groupGallery([make({id:'b'}),make({id:'a',capturedAt:date(2020,1,1)})],now,'local-ai',72);
  assert.deepEqual([...groups.values()][0].map(p=>p.id),['b','a']);
});

test('20,000 unique digest catalog and archived-only copies do not inflate the duplicate estimate',()=>{
  const items=Array.from({length:20000},(_,i)=>make({id:String(i),digest:'digest-'+i}));
  items.push(make({id:'archived',digest:'digest-0',archived:true}));
  items.push(make({id:'visible',digest:'digest-1',bytes:'512'}));
  const summary=duplicateSummary(items);
  assert.equal(summary.groups,2);
  assert.equal(summary.copies,1);
  assert.equal(summary.extraBytes,512n);
  assert.equal(summary.counts.size,20000);
});
