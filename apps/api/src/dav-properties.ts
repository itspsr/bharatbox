import {SaxesParser,type SaxesTagNS} from 'saxes';

export type PropertyName={uri:string;local:string};
export type Property=PropertyName&{value:string};
type Node={tag:SaxesTagNS;children:(Node|string)[];scope:Record<string,string>};
export type FindRequest={mode:'all'|'names'|'selected';properties:PropertyName[]};
export type PatchOperation={name:PropertyName;operation:'set'|'remove';value:string;text:string|null};
export class DavPropertyError extends Error{
  constructor(readonly status=400){super('Invalid WebDAV property request');}
}
const namespace='DAV:';
export const escapeXml=(v:string)=>v.replace(/[<>&'"]/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;'}[ch]!));
export const propertyKey=(name:PropertyName)=>JSON.stringify([name.uri,name.local]);
const nameOf=(n:Node):PropertyName=>({uri:n.tag.uri,local:n.tag.local});
const is=(n:Node,name:string)=>n.tag.uri===namespace&&n.tag.local===name;
function elements(node:Node){
  if(node.children.some(x=>typeof x==='string'&&x.trim()))throw new DavPropertyError();
  return node.children.filter((n):n is Node=>typeof n!=='string');
}
function parse(input:string){
  if(Buffer.byteLength(input)>16384)throw new DavPropertyError(413);
  const p=new SaxesParser({xmlns:true});
  const stack:Node[]=[];
  let root:Node|undefined,count=0;
  p.on('error',()=>{throw new DavPropertyError();});
  p.on('doctype',()=>{throw new DavPropertyError();});
  p.on('processinginstruction',()=>{throw new DavPropertyError();});
  p.on('opentag',tag=>{
    if(++count>256||stack.length>=16||tag.local.length>128||tag.uri.length>512||Object.keys(tag.attributes).length>32)throw new DavPropertyError(413);
    const scope={...stack.at(-1)?.scope,...tag.ns};
    if(Object.keys(scope).length>32)throw new DavPropertyError(413);
    const node:Node={tag,scope,children:[]};
    if(stack.length)stack.at(-1)!.children.push(node);
    else if(root)throw new DavPropertyError();
    else root=node;
    stack.push(node);
  });
  p.on('closetag',()=>{stack.pop();});
  const append=(value:string)=>{if(stack.length)stack.at(-1)!.children.push(value);else if(value.trim())throw new DavPropertyError();};
  p.on('text',append);p.on('cdata',append);
  p.write(input).close();
  if(!root)throw new DavPropertyError();
  return root;
}
function serialize(node:Node,root=true):string{
  const declarations=Object.entries(root?node.scope:node.tag.ns).map(([prefix,uri])=>
    ' xmlns'+(prefix?':'+prefix:'')+'="'+escapeXml(uri)+'"').join('');
  const attrs=Object.values(node.tag.attributes).filter(a=>a.uri!=='http://www.w3.org/2000/xmlns/')
    .map(a=>' '+a.name+'="'+escapeXml(a.value)+'"').join('');
  const body=node.children.map(child=>typeof child==='string'?escapeXml(child):serialize(child,false)).join('');
  return '<'+node.tag.name+declarations+attrs+'>'+body+'</'+node.tag.name+'>';
}
function names(nodes:Node[]){
  if(nodes.length>64)throw new DavPropertyError(413);
  return [...new Map(nodes.map(n=>[propertyKey(nameOf(n)),nameOf(n)])).values()];
}
export function parseFind(input:string):FindRequest{
  if(!input.trim())return {mode:'all',properties:[]};
  const root=parse(input);
  if(!is(root,'propfind'))throw new DavPropertyError();
  const children=elements(root),first=children[0];
  if(!first)throw new DavPropertyError();
  if(is(first,'prop')&&children.length===1)return {mode:'selected',properties:names(elements(first))};
  if(is(first,'propname')&&children.length===1&&!elements(first).length)return {mode:'names',properties:[]};
  if(is(first,'allprop')&&!elements(first).length&&(children.length===1||children.length===2&&is(children[1],'include'))){
    return {mode:'all',properties:children[1]?names(elements(children[1])):[]};
  }
  throw new DavPropertyError();
}
export function parsePatch(input:string):PatchOperation[]{
  const root=parse(input);
  if(!is(root,'propertyupdate'))throw new DavPropertyError();
  const result:PatchOperation[]=[];
  for(const command of elements(root)){
    if(!is(command,'set')&&!is(command,'remove'))throw new DavPropertyError();
    const props=elements(command);
    if(props.length!==1||!is(props[0],'prop'))throw new DavPropertyError();
    for(const prop of elements(props[0])){
      const operation=is(command,'set')?'set':'remove';
      if(operation==='remove'&&elements(prop).length)throw new DavPropertyError();
      result.push({name:nameOf(prop),operation,value:serialize(prop),text:prop.children.every(x=>typeof x==='string')?prop.children.join(''):null});
    }
  }
  if(!result.length||result.length>64)throw new DavPropertyError();
  return result;
}
export function emptyProperty(name:PropertyName){
  if(name.uri===namespace)return '<D:'+name.local+'/>';
  if(!name.uri)return '<'+name.local+' xmlns=""/>';
  return '<P:'+name.local+' xmlns:P="'+escapeXml(name.uri)+'"/>';
}
const statusText:Record<number,string>={200:'OK',403:'Forbidden',404:'Not Found',409:'Conflict',424:'Failed Dependency',507:'Insufficient Storage'};
export function propstat(values:string[],status:number){
  return '<D:propstat><D:prop>'+values.join('')+'</D:prop><D:status>HTTP/1.1 '+status+' '+statusText[status]+'</D:status></D:propstat>';
}
export function reportProperties(request:FindRequest,available:Property[]){
  const byName=new Map(available.map(p=>[propertyKey(p),p]));
  const selected=request.mode==='selected'?request.properties:request.mode==='names'?available:
    [...new Map([...available,...request.properties].map(p=>[propertyKey(p),p])).values()];
  const found:string[]=[],missing:string[]=[];
  for(const key of selected){
    const prop=byName.get(propertyKey(key));
    if(prop)found.push(request.mode==='names'?emptyProperty(prop):prop.value);
    else missing.push(emptyProperty(key));
  }
  return (found.length||!missing.length?propstat(found,200):'')+(missing.length?propstat(missing,404):'');
}
