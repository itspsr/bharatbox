// Extend only the visible grid/menu terminology we can translate accurately.
// The pinned vendor locale remains the source for formula syntax/help and
// uncommon UI phrases, so unsupported keys never disappear.
import {workspaceText} from '../apps/web/app/workspace-copy';
const localizedSections=new Set(['design','sheets','sheets-ui','ui','sheets-numfmt-ui','sheets-formula-ui']);
export function gridLocale(english,lang){
 if(lang==='en')return english;
 const translate=value=>{
  if(typeof value==='string')return workspaceText(lang,value);
  if(Array.isArray(value))return value.map(translate);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,child])=>[key,translate(child)]));
  return value;
 };
 return Object.fromEntries(Object.entries(english).map(([key,value])=>[key,localizedSections.has(key)?translate(value):value]));
}
