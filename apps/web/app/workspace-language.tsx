'use client';
import {createContext,useContext} from 'react';
import type {Language} from './polish-copy';
import {workspaceText} from './workspace-copy';
export const WorkspaceLanguage=createContext<Language>('en');
export function useWorkspaceText(){
  const lang=useContext(WorkspaceLanguage);
  return (label:string)=>workspaceText(lang,label);
}
