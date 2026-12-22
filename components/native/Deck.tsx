'use client';
import {useState,useRef,useMemo} from 'react';
import {ToolFrame,PrimaryAction} from '../Layout';
import type {UiStrings} from '../../lib/ui-strings';
import {importReport,ImportError} from './importReport';
import {ReportError,validateRows,parseReport,makeDeck,layout,type Row,type Cell} from './report';

export default function Deck({t}:{t:UiStrings}) {
 const [source,setSource]=useState(''), [rows,setRows]=useState<Row[]>([]), [title,setTitle]=useState(t.defaultTitle);
 const [active,select]=useState(''), [error,fail]=useState(''), [stage,setStage]=useState(''), [progress,setProgress]=useState(0), [done,finish]=useState(false);
 const serial=useRef(0), input=useRef<HTMLTextAreaElement>(null), next=useRef(0);
 const [checked,mark]=useState<number[]>([]);
 const current=rows.find(r=>r.cells.some(c=>c.id===active))??rows[0];
 const cell=current?.cells.find(c=>c.id===active)??current?.cells[0];
 const filtered=useMemo(()=>rows.filter(r=>r.cells.some(c=>c.value.trim())),[rows]);
 const [url,setUrl]=useState(''), [file,pick]=useState<File>(), [page,show]=useState(0);
 const [result,save]=useState<{blob:Blob,pages:ReturnType<typeof layout>,name:string,draft:Row[],title:string}>();
 const cancel=useRef<AbortController|null>(null), picker=useRef<HTMLInputElement>(null);
 const busy=!!stage,reviewing=!!rows.length, fresh=result?.draft===rows&&result.title===title;
 const state=busy?'working':error?'error':fresh?'success':'idle';
 function stop(){serial.current++;cancel.current?.abort();setStage('');fail('');finish(false)}
 function reset(clear=false){stop();save(undefined);setRows([]);mark([]);pick(undefined);setUrl('');if(clear){setSource('');setTitle(t.defaultTitle)}requestAnimationFrame(()=>input.current?.focus())}
 async function generate(from?:File|string,draft=rows,name=title){
  stop();const id=serial.current,controller=new AbortController();cancel.current=controller;
  setStage(t.reading);setProgress(5);
  let encoding=false;
  try{
   if(from!==undefined)draft=await importReport(from,controller);
   else if(!draft.length){if(source.length>80000)throw new ReportError('Paste up to 80,000 characters.');draft=parseReport(source)}
   if(id!==serial.current)return;
   validateRows(draft);encoding=true;
   const content=draft.filter(r=>r.cells.some(c=>c.value.trim())),heading=name.trim()||t.defaultTitle;
   setStage(t.packing);
   const blob=await makeDeck(content,heading,p=>{if(id!==serial.current)throw Error();setProgress(p)});
   if(id!==serial.current)return;
   if(!blob.size)throw Error();
   if(!reviewing){setRows(draft);select((draft.find(r=>!r.header)??draft[0]).cells.at(-1)!.id)}
   save({blob,pages:layout(content),name:heading,draft,title:name});show(0);
  }catch(e){if(serial.current===id)fail((e instanceof ReportError||e instanceof ImportError?e.message:encoding?'PowerPoint generation failed. Retry here.':'Cannot read this report.')+(!encoding&&!reviewing?' Choose a valid local file or paste the values.':''))}finally{if(serial.current===id)setStage('')}
 }
 function upload(f?:File){if(!f)return;pick(f);setUrl('');setSource('');void generate(f)}
 function update(draft:Row[],name=title){setRows(draft);setTitle(name);void generate(undefined,draft,name)}
 function download(){if(!result)return;try{
 const a=document.createElement('a');a.download='Weekly Report.pptx';a.href=URL.createObjectURL(result.blob);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);finish(true);
 }catch{fail('Download failed. Retry the download here.')}}
 const count=result?.pages.length||0, slide=result?.pages[page];
 function edit(c:Cell,value:string){
  finish(false);fail('');select(c.id);mark(prev=>prev.filter(n=>n!==c.line));
  update(rows.map(r=>r.line!==c.line?r:{...r,cells:r.cells.map(x=>x===c?{...x,value}:x)}));
 }
 function add(){
  const line=--next.current,id='note'+(-line);select(id);finish(false);fail('');
  update([...rows,{line,raw:'',header:false,cells:[{line,id,col:1,original:'',value:'',start:0,end:0}]}]);
  requestAnimationFrame(()=>document.getElementById(id)?.focus());
 }
 const wait=busy&&<div className="wait"><span role="status">{stage} {progress}%</span><progress value={progress} max={100}/><button type="button" className="quiet" onClick={stop}>{t.cancel}</button></div>;
 const status=(x:Cell)=>x.line<0?t.added:x.original===x.value?t.unchanged:!x.value?t.deleted:!x.original?t.added:t.changed;
 return <div data-capability="deck" data-operation="tool-spec" data-state={state} data-error={error?'report':undefined}>
 <ToolFrame id="deck" label={t.paste} state={state}>
 {!reviewing&&<div className="entry">
  <button className="dropReport" type="button" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(e.dataTransfer.files[0])}} onClick={()=>picker.current?.click()}><b>Upload report</b> · Drop or choose XLSX, CSV, TXT or DOCX</button>
  <input hidden ref={picker} type="file" accept=".xlsx,.csv,.txt,.docx" onChange={e=>{upload(e.target.files?.[0]);e.target.value=''}}/>
  <label htmlFor="publicReport">Paste public link</label>
  <input id="publicReport" autoComplete="off" spellCheck={false} placeholder="https://raw.githubusercontent.com/…" value={url} onChange={e=>{stop();pick(undefined);setSource('');setUrl(e.target.value)}}/>
  <small>Public files on raw.githubusercontent.com only · 2 MiB max</small>
  <label htmlFor="report">{t.paste}</label>
  <textarea id="report" ref={input} data-tool-input="report" autoComplete="off" spellCheck={false} placeholder={t.sample} value={source} onChange={e=>{stop();pick(undefined);setUrl('');setSource(e.target.value)}}/>
  {error&&<p role="alert">{error}</p>}{wait}
  <PrimaryAction data-jtbd-action="prepare" disabled={busy} onClick={()=>generate(file??(url?url.trim():undefined))}>{busy?stage:file?'Retry file':'Generate PPT'}</PrimaryAction>
  <small>Files and edits stay in your browser. Public links contact GitHub directly.</small>
 </div>}
 <div data-tool-output="deck">{reviewing&&<div className="review">
 <div className="between"><h2>{t.review}</h2><button className="quiet" disabled={busy} onClick={()=>reset()}>{t.back}</button></div>
 {wait}{error&&<p role="alert">{error}</p>}
 {!fresh&&!busy&&<button className="quiet" onClick={()=>generate()}>Retry changes</button>}
 {result&&slide&&(!busy||fresh)&&<div className="slideStrip">
 <div className="slideCard" aria-label="Slide preview" role="region"><b>{result.name}</b>
 {slide.rows.map((r,j)=><div className={slide.heading&&!j?'headRow':'slideRow'} key={j}>{r.map((v,i)=><span key={i}>{v}</span>)}</div>)}</div>
 <div>{!fresh&&<p>Last successful version · changes not included</p>}
 {count>1&&<div className="between"><button className="quiet" disabled={!page} onClick={()=>show(page-1)}>Previous</button>{page+1} / {count}<button className="quiet" disabled={page===count-1} onClick={()=>show(page+1)}>Next</button></div>}
 <PrimaryAction onClick={download}>{fresh?t.download:'Download last successful version'}</PrimaryAction>
 {done&&<span role="status">{t.done}</span>}</div></div>}
 <div className="reviewGrid">
 <div className="sheet" tabIndex={0} role="region" aria-label={t.review}>
 {rows.map(r=><fieldset key={r.line} className={r===current?'selected':''}>
 <legend>{r.line<0?t.added:`${t.source} ${r.line}`}</legend>
 <div className="cells">{r.cells.map(x=><label key={x.id}>
 <span>{r.line<0?t.added:`${t.column} ${x.col}`}{x.value!==x.original&&r.line>0&&<strong> — {status(x)}</strong>}</span>
 {r.cells.length===1||x.original.length>60?<textarea id={x.id} rows={Math.min(8,Math.ceil(x.value.length/70)+1)} value={x.value} placeholder={r.line<0?t.note:t.blank} onFocus={()=>select(x.id)} onChange={e=>edit(x,e.target.value)}/>:<input id={x.id} value={x.value} placeholder={t.blank} onFocus={()=>select(x.id)} onChange={e=>edit(x,e.target.value)}/>}
 </label>)}</div>
 {r.line<0?<button className="quiet" onClick={()=>{update(rows.filter(x=>x!==r));finish(false)}}>{t.remove}</button>:<label className="check"><input type="checkbox" checked={checked.includes(r.line)} onChange={e=>mark(e.target.checked?[...checked,r.line]:checked.filter(i=>i!==r.line))}/>{t.checked}</label>}
 </fieldset>)}
 </div>
 <div className="proof">
 <label>{t.title}<input value={title} maxLength={90} placeholder={t.defaultTitle} onChange={e=>update(rows,e.target.value)}/></label>
 <div className="sourceProof" id="original">
 {cell.line>0&&<><b>{t.source} {cell.line}, {t.column.toLowerCase()} {cell.col}</b><p>{current.raw.slice(0,cell.start)}<mark>{current.raw.slice(cell.start,cell.end)}</mark>{current.raw.slice(cell.end)}</p><span>{t.original}: {cell.original||t.blank}</span></>}
 <strong>{status(cell)}</strong>
 {cell.original!==cell.value&&cell.line>0&&<button disabled={busy} className="quiet" onClick={()=>edit(cell,cell.original)}>{t.restore}</button>}
 </div>
 <div className="between"><b>{count} {count===1?t.oneSlide:t.slides}</b><button disabled={busy} className="quiet" onClick={add}>{t.add}</button></div>
 {rows.length>100&&<small>{t.large}</small>}
 <button disabled={busy} className="quiet" onClick={()=>reset(true)}>{t.clear}</button>
 </div></div></div>}</div>
 </ToolFrame></div>
}
