'use client';
import {Component,type ReactNode} from 'react';
import {copy,type Language} from './polish-copy';

export function Skeleton({label,rows=4}:{label:string;rows?:number}){
  return <div role="status" aria-label={label} className="bb-skeleton" aria-busy="true">
    <span className="sr-only">{label}</span>
    {Array.from({length:rows},(_,i)=><span aria-hidden="true" key={i} className="bb-skeleton-row"/>)}
  </div>;
}
export class WorkspaceBoundary extends Component<{children:ReactNode;lang:Language},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){const text=copy[this.props.lang];return this.state.failed?<section className="panel p-5 rounded-xl" role="alert"><p>{text.workspaceError}</p><button className="primary" onClick={()=>this.setState({failed:false})}>{text.retry}</button></section>:this.props.children;}
}
