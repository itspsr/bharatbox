/** Local deterministic metadata search: no inference or external network requests. */
export type Photo = {
  id: string; bytes: string; name: string; uploadedAt: string; capturedAt: string | null; camera: string | null;
  width: number | null; height: number | null; latitude: number | null; longitude: number | null;
  media: 'photo' | 'video' | 'document'; labels: string[]; manual: string[]; digest: string | null; albums: string[];
  blurhash?: string|null; color?: string|null;
  folders: string[]; archived: boolean;
};
export type Album = { id: string; name: string; shared: boolean; expiresAt?: string };

export const photoCollections = [
  ['recent','Recently added','◷'],['favourites','Favourites','♥'],['selfies','Selfies','☺'],
  ['videos','Videos','▶'],['portraits','Portraits','◉'],['places','Places','⌖'],
  ['screenshots','Screenshots','▣'],['whatsapp','WhatsApp images','◌'],['downloads','Downloads','↓'],
  ['duplicates','Duplicates','❐'],['large-videos','Large videos','▹'],['older-screenshots','Old screenshots','◴'],
  ['documents','Documents','▤'],['archived','Archived','▧'],
] as const;
export const galleryBatchSize = 72;

const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const monthAliases = [
  'january jan जनवरी', 'february feb फरवरी फ़रवरी', 'march mar मार्च', 'april apr अप्रैल',
  'may मई', 'june jun जून', 'july jul जुलाई', 'august aug अगस्त', 'september sep sept सितंबर सितम्बर',
  'october oct अक्टूबर', 'november nov नवंबर नवम्बर', 'december dec दिसंबर दिसम्बर',
].map(names => names.split(' '));
const aliases: Record<string, string> = {
  screenshot:'screenshots', स्क्रीनशॉट:'screenshots', whatsapp:'whatsapp', व्हाट्सऐप:'whatsapp', व्हाट्सएप:'whatsapp',
  video:'videos', वीडियो:'videos', favorite:'favourites', favorites:'favourites', favourite:'favourites',
  पसंदीदा:'favourites', download:'downloads', डाउनलोड:'downloads', document:'documents',
  दस्तावेज:'documents', दस्तावेज़:'documents', duplicate:'duplicates', archive:'archived',
  father:'papa', dad:'papa', पापा:'papa', पिता:'papa', mother:'mummy', mom:'mummy', मम्मी:'mummy', माता:'mummy',
  कुत्ता:'dog', कुत्ते:'dog', समुद्र:'beach', लाल:'red', गाड़ी:'car', कार:'car', गोवा:'goa',
  जन्मदिन:'birthday', जन्मदिवस:'birthday', बीमा:'insurance', पैन:'pan',
};
const ignored = new Set(['photo','photos','pic','pics','picture','pictures','image','images','of','from','with',
  'in','the','ki','ke','ka','mein','me','wali','wale','saath','aur','फोटो','तस्वीर','तस्वीरें','की','के','का','में','साथ','और']);
const word = (value: string) => aliases[value] || value;

function oneEdit(a: string, b: string) {
  if (Math.abs(a.length-b.length)>1) return false;
  let i=0,j=0,edits=0;
  while(i<a.length && j<b.length){
    if(a[i]===b[j]){i++;j++;continue;}
    if(++edits>1)return false;
    // Also allow transposed adjacent letters.
    if(a.length===b.length && a[i]===b[j+1] && a[i+1]===b[j]){i+=2;j+=2;continue;}
    if(a.length>=b.length)i++;
    if(b.length>=a.length)j++;
  }
  return edits + (i<a.length || j<b.length ? 1 : 0) <= 1;
}

export function takenDate(photo: Photo) {
  return new Date(photo.capturedAt ?? photo.uploadedAt);
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
}

export function memoryMatches(photo: Photo, memory: string, now: Date) {
  if(photo.media!=='photo' || photo.archived) return false;
  const date=takenDate(photo);
  if(memory==='on-this-day')return date.getFullYear()<now.getFullYear() && date.getMonth()===now.getMonth() && date.getDate()===now.getDate();
  if(memory==='one-year-ago')return date.getFullYear()===now.getFullYear()-1 && date.getMonth()===now.getMonth() && date.getDate()===now.getDate();
  if(memory==='monthly')return date.getFullYear()===now.getFullYear() && date.getMonth()===now.getMonth();
  return false;
}

/** Prepare the query once; date terms refer to capture time or upload time when missing. */
export function metadataMatcher(query: string, albums: Album[], now = new Date(), groups: Record<string,string[]> = {}) {
  let normalized = normalize(query.slice(0,200));
  const dateTests: ((date: Date)=>boolean)[] = [];
  function consume(pattern: RegExp, condition: (date: Date)=>boolean) {
    if(pattern.test(normalized)){dateTests.push(condition);normalized=normalized.replace(pattern,' ').trim();}
  }
  const lastMonth=new Date(now.getFullYear(),now.getMonth()-1,1);
  consume(/(?:^|\s)(?:last month|pich(?:h)?le mahine|पिछले महीने)(?=\s|$)/g,
    d=>d.getFullYear()===lastMonth.getFullYear()&&d.getMonth()===lastMonth.getMonth());
  consume(/(?:^|\s)(?:last year|pich(?:h)?le saal|पिछले साल)(?=\s|$)/g,d=>d.getFullYear()===now.getFullYear()-1);
  consume(/(?:^|\s)(?:today|aaj|आज)(?=\s|$)/g,d=>isSameDay(d,now));
  const yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);
  consume(/(?:^|\s)(?:yesterday|कल)(?=\s|$)/g,d=>isSameDay(d,yesterday));
  monthAliases.forEach((names,month)=>{
    // A preceding "last" means the preceding occurrence of this calendar month.
    const joined=names.join('|');
    consume(new RegExp('(?:^|\\s)last (?:'+joined+')(?=\\s|$)','g'),
      d=>d.getMonth()===month&&d.getFullYear()===now.getFullYear()-(now.getMonth()<=month?1:0));
    // "may" is intentionally not interpreted as an English verb; metadata searches
    // containing the month name use its actual capture/upload month.
    consume(new RegExp('(?:^|\\s)(?:'+joined+')(?=\\s|$)','g'), d=>d.getMonth()===month);
  });
  normalized = normalized.replace(/(?:^|\s)(19\d{2}|20\d{2}|21\d{2})(?=\s|$)/g,(_,year)=>{
    dateTests.push(d=>d.getFullYear()===Number(year));return ' ';
  });
  const terms=normalized.split(/\s+/).filter(t=>t&&!ignored.has(t)).map(word);
  const albumNames=new Map(albums.map(album=>[album.id,album.name]));
  const peopleByPhoto=new Map<string,string[]>();
  for(const [label,ids] of Object.entries(groups)){
    for(const id of ids){const labels=peopleByPhoto.get(id)??[];labels.push(label);peopleByPhoto.set(id,labels);}
  }
  return (photo: Photo) => {
    if(!dateTests.every(test=>test(takenDate(photo))))return false;
    if(!terms.length)return true;
    const fields=[photo.name,photo.camera??'',...(photo.folders??[]),...photo.labels,photo.media,
      ...photo.albums.map(id=>albumNames.get(id)??''),...(peopleByPhoto.get(photo.id)??[])];
    const words=normalize(fields.join(' ')).split(' ').filter(Boolean).map(word);
    return terms.every(t=>words.some(w=>w===t || (t.length>=4&&w.includes(t)) ||
      (t.length>=5&&t.length<=24&&w.length<=25&&oneEdit(w,t))));
  };
}

export function matchesCollection(photo: Photo, filter: string, counts: ReadonlyMap<string,number>, people: ReadonlySet<string>, now: Date) {
  if(filter==='archived')return photo.archived;
  // Archive hides items from discovery, not explicit album membership.
  if(photo.albums.includes(filter))return true;
  if(photo.archived)return false;
  if(filter==='recent'||!filter)return photo.media==='photo';
  if(filter==='videos')return photo.media==='video';
  if(filter==='large-videos')return photo.media==='video'&&Number(photo.bytes)>=100*1024*1024;
  if(filter==='older-screenshots')return photo.labels.includes('screenshots')&&now.getTime()-takenDate(photo).getTime()>=90*86400000;
  if(filter==='documents')return photo.media==='document'||photo.labels.includes(filter);
  if(filter==='duplicates')return !!photo.digest&&(counts.get(photo.digest)??0)>1;
  if(filter==='people')return people.has(photo.id);
  if(filter.startsWith('memory:'))return memoryMatches(photo,filter.slice(7),now);
  return photo.labels.includes(filter);
}

export function duplicateSummary(photos: Photo[]) {
  // Count digests first. The common case (every photo unique) should not
  // allocate an array for every hash or keep a second copy of the catalog.
  const counts = new Map<string,number>();
  for(const photo of photos)if(photo.digest)counts.set(photo.digest,(counts.get(photo.digest)??0)+1);
  const firstVisible=new Set<string>();
  let extraBytes=BigInt(0), copies=0, groups=0;
  for(const photo of photos){
    const hash=photo.digest;
    if(!hash||photo.archived||(counts.get(hash)??0)<2)continue;
    if(!firstVisible.has(hash)){firstVisible.add(hash);groups++;continue;}
    // Keep at least one visible original, even when another is archived.
    if(/^\d+$/.test(photo.bytes))extraBytes+=BigInt(photo.bytes);
    copies++;
  }
  return {counts,extraBytes,copies,groups};
}

export function galleryDate(photo: Photo, now: Date, filter: string, grouping = 'day') {
  const date=filter==='recent'?new Date(photo.uploadedAt):takenDate(photo);
  if(grouping==='year')return String(date.getFullYear());
  if(grouping==='month')return date.toLocaleDateString(undefined,{month:'long',year:'numeric'});
  const yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);
  if(isSameDay(date,now))return 'Today';
  if(isSameDay(date,yesterday))return 'Yesterday';
  return date.toLocaleDateString(undefined,{dateStyle:'long'});
}

export function groupGallery(photos: Photo[], now: Date, filter: string, limit: number, grouping = 'day', locale?:string) {
  const sections = new Map<string,Photo[]>();
  // Intl date formatting is costly on low-end CPUs. Format once for each
  // calendar section, not once for every photo in that section.
  const labels=new Map<string,string>();
  const dayFormatter=new Intl.DateTimeFormat(locale,{dateStyle:'long'});
  const monthFormatter=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'});
  const yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);
  for(let index=0;index<Math.min(limit,photos.length);index++){
    const photo=photos[index];
    let key:string;
    if(filter==='duplicates') key=photo.digest??'Unknown';
    else if(filter==='local-ai')key='Ranked local results';
    else{
      const date=filter==='recent'?new Date(photo.uploadedAt):takenDate(photo);
      const id=grouping==='year'?String(date.getFullYear()):grouping==='month'?date.getFullYear()+'-'+date.getMonth():date.getFullYear()+'-'+date.getMonth()+'-'+date.getDate();
      const cached=labels.get(id);
      if(cached!==undefined)key=cached;
      else{
        key=grouping==='year'?id:grouping==='month'?monthFormatter.format(date):isSameDay(date,now)?'Today':isSameDay(date,yesterday)?'Yesterday':dayFormatter.format(date);
        labels.set(id,key);
      }
    }
    const section=sections.get(key);
    if(section)section.push(photo);else sections.set(key,[photo]);
  }
  return sections;
}

/** Accept only a bounded ranking and IDs already present in this account's library. */
export function parseLocalRanking(raw: string, ids: ReadonlySet<string>) {
  if(raw.length>1_000_000)throw new Error('Search file is too large');
  const value:unknown=JSON.parse(raw);
  if(!value||typeof value!=='object'||!('query' in value)||typeof value.query!=='string'||
      !value.query.trim()||value.query.length>200||!('ids' in value)||!Array.isArray(value.ids)||value.ids.length>100)
    throw new Error('Invalid local ranking');
  return {query:value.query.trim(),ids:[...new Set(value.ids.filter((id):id is string=>typeof id==='string'&&ids.has(id)))]};
}
