export function bookmarkPage(value:string|null):number|null {
  return value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : null;
}

export function pdfSource(objectUrl:string,page:number|null) {
  const resource=new URL(objectUrl);
  if(resource.protocol!=='blob:')throw new Error('Invalid preview resource');
  resource.hash='page='+String(bookmarkPage(String(page))??1);
  return resource.href;
}
