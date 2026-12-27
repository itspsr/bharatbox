import type {Photo} from './photo-library';

export type PhotoChange={id:string;kind:'favourite'|'album';key:string;enabled:boolean};
function membership(list:string[],key:string,enabled:boolean){
  return enabled?[...new Set([...list,key])]:list.filter(value=>value!==key);
}
export function changePhoto(photos:Photo[],change:PhotoChange){
  return photos.map(photo=>{
    if(photo.id!==change.id)return photo;
    if(change.kind==='album')return {...photo,albums:membership(photo.albums,change.key,change.enabled)};
    return {...photo,labels:membership(photo.labels,'favourites',change.enabled),
      manual:membership(photo.manual,'favourites',change.enabled)};
  });
}
export function withoutPhotos(photos:Photo[],ids:Iterable<string>){
  const removed=new Set(ids);
  return photos.filter(photo=>!removed.has(photo.id));
}
