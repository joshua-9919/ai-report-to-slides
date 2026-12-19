'use client';
import {useState,useRef,useMemo} from 'react';
import {ToolFrame,PrimaryAction} from '../Layout';
import type {UiStrings} from '../../lib/ui-strings';
import {parseReport,makeDeck,layout,type Row,type Cell} from './report';

export default function Deck({t}:{t:UiStrings}) {
 const [source,setSource]=useState(t.sample), [rows,setRows]=useState<Row[]>([]), [title,setTitle]=useState(t.defaultTitle);
 const [active,select]=useState(''), [error,fail]=useState(''), [stage,setStage]=useState(''), [progress,setProgress]=useState(0), [done,finish]=useState(false);
 const serial=useRef(0), input=useRef<HTMLTextAreaElement>(null), next=useRef(0);
 const [checked,mark]=useState<number[]>([]);
 const current=rows.find(r=>r.cells.some(c=>c.id===active))??rows[0];
 const cell=current?.cells.find(c=>c.id===active)??current?.cells[0];
 const filtered=useMemo(()=>rows.filter(r=>r.cells.some(c=>c.value.trim())),[rows]);
 const count=useMemo(()=>layout(filtered).length,[filtered]);
 const busy=!!stage, ready=!!source.trim(), reviewing=rows.length>0;
 const state=stage&& !reviewing?'working':error&&!reviewing?'error':reviewing?'success':'idle';
 function reset(clear=false){serial.current++;setStage('');fail('');finish(false);setRows([]);mark([]);if(clear){setSource('');setTitle(t.defaultTitle)}requestAnimationFrame(()=>input.current?.focus())}
 async function prepare(){
  if(busy)return;
  if(!ready){fail(t.empty);input.current?.focus();return}
  const id=++serial.current;fail('');setStage(t.reading);setProgress(10);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  if(id!==serial.current)return;
  try{
   const result=parseReport(source);if(!result.length){fail(t.empty);return}
   setStage(t.linking);setProgress(70);
   await new Promise(r=>requestAnimationFrame(r));if(id!==serial.current)return;
   setRows(result);select((result.find(r=>!r.header)??result[0]).cells.at(-1)!.id);
  }catch{fail(t.failed)}finally{if(serial.current===id)setStage('')}
 }
 function edit(c:Cell,value:string){
  finish(false);fail('');select(c.id);mark(prev=>prev.filter(n=>n!==c.line));
  setRows(old=>old.map(r=>r.line!==c.line?r:{...r,cells:r.cells.map(x=>x===c?{...x,value}:x)}));
 }
 function add(){
  const line=--next.current,id='note'+(-line);select(id);finish(false);fail('');
  setRows(prev=>[...prev,{line,raw:'',header:false,cells:[{line,id,col:1,original:'',value:'',start:0,end:0}]}]);
  requestAnimationFrame(()=>document.getElementById(id)?.focus());
 }
 async function download(){
  if(busy)return;
  if(!filtered.length){fail(t.none);return}
  const id=++serial.current;setStage(t.packing);setProgress(5);fail('');finish(false);
  try{
   const blob=await makeDeck(filtered,title.trim()||t.defaultTitle,p=>{if(serial.current!==id)throw Error();setProgress(p)});
   if(serial.current!==id)return;
   const a=document.createElement('a');a.download=(title.trim().replace(/[^\p{L}\p{N} _-]/gu,'')||t.defaultTitle)+'.pptx';a.href=URL.createObjectURL(blob);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);finish(true);
  }catch{if(serial.current===id)fail(t.failed)}finally{if(serial.current===id)setStage('')}
 }
 const wait=busy&&<div className="wait"><span role="status">{stage} {progress}%</span><progress value={progress} max={100}/><button type="button" className="quiet" onClick={()=>{serial.current++;setStage('')}}>{t.cancel}</button></div>;
 const status=(x:Cell)=>x.line<0?t.added:x.original===x.value?t.unchanged:!x.value?t.deleted:!x.original?t.added:t.changed;
 return <div data-capability="deck" data-operation="tool-spec" data-state={state} data-error={error?'report':undefined}>
 <ToolFrame id="deck" label={t.paste} state={state}>
 {!reviewing&&<div className="entry">
  <label htmlFor="report">{t.paste}</label>
  <textarea id="report" ref={input} data-tool-input="report" spellCheck={false} placeholder={t.sample} value={source} readOnly={busy} onChange={e=>{setSource(e.target.value);fail('')}}/>
  {error&&<p role="alert">{error}</p>}
  {wait}
  <PrimaryAction data-jtbd-action="prepare" aria-disabled={!ready||busy} onClick={prepare}>{busy?stage:ready?t.prepare:t.missing}</PrimaryAction>
  <small>{t.hint}</small>
 </div>}
 <div data-tool-output="deck">{reviewing&&<div className="review">
 <div className="between"><h2>{t.review}</h2><button className="quiet" disabled={busy} onClick={()=>reset()}>{t.back}</button></div>
 <div className="reviewGrid">
 <div className="sheet" tabIndex={0} role="region" aria-label={t.review}>
 {rows.map(r=><fieldset key={r.line} disabled={busy} className={r===current?'selected':''}>
 <legend>{r.line<0?t.added:`${t.source} ${r.line}`}</legend>
 <div className="cells">{r.cells.map(x=><label key={x.id}>
 <span>{r.line<0?t.added:`${t.column} ${x.col}`}{x.value!==x.original&&r.line>0&&<strong> — {status(x)}</strong>}</span>
 {r.cells.length===1||x.original.length>60?<textarea id={x.id} rows={Math.min(8,Math.ceil(x.value.length/70)+1)} value={x.value} placeholder={r.line<0?t.note:t.blank} onFocus={()=>select(x.id)} onChange={e=>edit(x,e.target.value)}/>:<input id={x.id} value={x.value} placeholder={t.blank} onFocus={()=>select(x.id)} onChange={e=>edit(x,e.target.value)}/>}
 </label>)}</div>
 {r.line<0?<button className="quiet" onClick={()=>{setRows(rows.filter(x=>x!==r));finish(false)}}>{t.remove}</button>:<label className="check"><input type="checkbox" checked={checked.includes(r.line)} onChange={e=>mark(e.target.checked?[...checked,r.line]:checked.filter(i=>i!==r.line))}/>{t.checked}</label>}
 </fieldset>)}
 </div>
 <div className="proof">
 <label>{t.title}<input value={title} disabled={busy} placeholder={t.defaultTitle} onChange={e=>{setTitle(e.target.value);finish(false)}}/></label>
 <div className="sourceProof" id="original">
 {cell.line>0&&<><b>{t.source} {cell.line}, {t.column.toLowerCase()} {cell.col}</b><p>{current.raw.slice(0,cell.start)}<mark>{current.raw.slice(cell.start,cell.end)}</mark>{current.raw.slice(cell.end)}</p><span>{t.original}: {cell.original||t.blank}</span></>}
 <strong>{status(cell)}</strong>
 {cell.original!==cell.value&&cell.line>0&&<button disabled={busy} className="quiet" onClick={()=>edit(cell,cell.original)}>{t.restore}</button>}
 </div>
 <div className="between"><b>{count} {count===1?t.oneSlide:t.slides}</b><button disabled={busy} className="quiet" onClick={add}>{t.add}</button></div>
 {rows.length>100&&<small>{t.large}</small>}
 {wait}{error&&<p role="alert">{error}</p>}
 <PrimaryAction disabled={busy} onClick={download}>{t.download}</PrimaryAction>
 {done&&<span role="status">{t.done}</span>}
 <button disabled={busy} className="quiet" onClick={()=>reset(true)}>{t.clear}</button>
 </div></div></div>}</div>
 </ToolFrame></div>
}
