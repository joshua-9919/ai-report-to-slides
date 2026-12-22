import {parseReport,type Row,validateRows} from './report';
export class ImportError extends Error {}
function check(ok:unknown,message='Malformed or unsupported report.'):asserts ok {if(!ok)throw new ImportError(message)}
const limit=2*1024*1024;
async function read(stream:ReadableStream<Uint8Array>,max:number){
 const reader=stream.getReader(), chunks:Uint8Array[]=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;check(total<=max&&chunks.length<8192,'File or expanded data exceeds the safe limit.');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const data=new Uint8Array(total);let at=0;for(const c of chunks){data.set(c,at);at+=c.length}return data;
}
function decode(bytes:Uint8Array){const s=new TextDecoder('utf-8',{fatal:true}).decode(bytes);check(!/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(s));return s}
const crcTable=Array.from({length:256},(_,c)=>{for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c});
async function unpack(data:Uint8Array){
 const view=new DataView(data.buffer,data.byteOffset,data.length),u=(i:number)=>view.getUint16(i,true),v=(i:number)=>view.getUint32(i,true);
 const end=data.length-22;check(end>0&&v(end)===0x06054b50&&!v(end+4)&&!u(end+20));
 let at=v(end+16),total=0;const count=u(end+10), files=new Map<string,string>();
 check(count<=128&&count===u(end+8)&&at+v(end+12)===end);
 for(let i=0;i<count;i++){
 check(v(at)===0x02014b50);const flags=u(at+8),method=u(at+10),packed=v(at+20),size=v(at+24),len=u(at+28),local=v(at+42);
 const name=decode(data.subarray(at+46,at+46+len));check(/^[\w.\[\] /-]+$/.test(name)&&!name.includes('..')&&!files.has(name)&&!/(?:vba|macros?|activex|embedding|externalLink|connections|scripts?|\.bin$)/i.test(name),'Unsafe or unsupported Office attachment.');
 check(!(flags&~0x80e)&&(method===0||method===8)&&v(local)===0x04034b50&&u(local+6)===flags&&u(local+8)===method&&u(local+26)===len&&decode(data.subarray(local+30,local+30+len))===name);
 const start=local+30+len+u(local+28);total+=size;check(start+packed<=v(end+16)&&size<=packed*150&&total<=6*1024*1024,'Office archive exceeds expansion limits.');
 const block=data.slice(start,start+packed),bytes=method===0?block:await read(new Blob([block]).stream().pipeThrough(new DecompressionStream('deflate-raw')),size);
 check(bytes.length===size&&((bytes.reduce((c,b)=>crcTable[(c^b)&255]^(c>>>8),-1)^-1)>>>0)===v(at+16));
 const text=/\.(xml|rels)$/.test(name)?decode(bytes):'';
 check(!/<!DOCTYPE|<!ENTITY|<\?|macroEnabled|vbaProject|<(?:\w+:)?(?:script|externalReference|fldSimple|instrText|altChunk)\b/i.test(text.replace(/^<\?xml [^?]*\?>/,'')),'Active or external Office content is not supported.');
 if(name.endsWith('.rels'))for(const rel of all(xml(text),'Relationship'))check(!rel.hasAttribute('TargetMode')&&!/[:\\]|^\/\//.test(rel.getAttribute('Target')||''),'Remove external links before importing.');
 files.set(name,text);at+=46+len+u(at+30)+u(at+32);
 }check(at===end&&files.has('[Content_Types].xml'));return files;
}
function xml(text:string){check(text&&(text.match(/</g)?.length||0)<100000);const d=new DOMParser().parseFromString(text,'application/xml');check(!d.querySelector('parsererror'));return d}
const all=(d:Document|Element,n:string)=>Array.from(d.getElementsByTagNameNS('*',n));
const attr=(el:Element|undefined,n:string)=>el?.getAttribute(n)??'';
const rich=(el:Element)=>all(el,'t').map(t=>t.textContent).join('');
function row(line:number,values:string[]):Row{
 let raw='';const cells=values.map((original,i)=>{if(i)raw+='\t';const start=raw.length;raw+=original;return {line,col:i+1,id:`r${line}c${i+1}`,original,value:original,start,end:raw.length}});return {line,cells,raw,header:false};
}
function spreadsheet(files:Map<string,string>){
 const get=(name:string)=>xml(files.get(`xl/${name}.xml`)||'');
 const sheets=all(get('workbook'),'sheet');check(sheets.length===1&&(!attr(sheets[0],'state')||attr(sheets[0],'state')==='visible'),'Save one visible worksheet as a separate file.');
 const sheet=get('worksheets/sheet1');check(!all(sheet,'f').length,'Export formulas as values first.');
 const strings=files.has('xl/sharedStrings.xml')?all(get('sharedStrings'),'si').map(rich):[];
 const styles=files.has('xl/styles.xml')?get('styles'):null;
 const formats=new Map(styles?all(styles,'numFmt').map(el=>[attr(el,'numFmtId'),attr(el,'formatCode')]):[]);
 const xf=styles?all(all(styles,'cellXfs')[0],'xf'):[];
 const rows:Row[]=[];let used=0,last=0;
 for(const r of all(sheet,'row')){
 const line=Number(attr(r,'r'));check(Number.isInteger(line)&&line>last&&line<=1048576);last=line;const values:string[]=[];
 for(const c of all(r,'c')){
 const ref=/^([A-Z]{1,3})(\d+)$/.exec(attr(c,'r'));check(ref&&Number(ref[2])===line);const col=Array.from(ref[1]).reduce((a,b)=>a*26+b.charCodeAt(0)-64,0);check(col>values.length&&col<=64);while(values.length<col-1)values.push('');
 const type=attr(c,'t');let value=all(c,'v')[0]?.textContent??'';
 if(type==='inlineStr')value=rich(c);else if(type==='s'){check(/^\d+$/.test(value)&&strings[+value]!==undefined);value=strings[+value]}
 else if(value&&(!type||type==='n')){
 check(/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)&&Number.isFinite(+value));
 const id=attr(xf[Number(attr(c,'s'))],'numFmtId')||'0',fmt=id==='9'?'0%':id==='10'?'0.00%':formats.get(id)||'';
 if(fmt.includes('%')){check(/^0(?:\.0{1,15})?%$/.test(fmt)&&Math.abs(+value)<1e18,'Export complex percentages as displayed CSV values.');const digits=fmt.includes('.')?fmt.length-3:0;value=new Intl.NumberFormat('en-US',{style:'percent',minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:false}).format(value as unknown as number)}
 }else check(!value||['str','b','d'].includes(type));
 used+=value.length;check(used<=80000);values.push(value);
 }if(values.some(s=>s.trim()))rows.push(row(line,values));check(rows.length<=500)
 }return rows;
}
function csv(text:string){const rows:Row[]=[];let width=0;
 for(const [index,raw] of text.split(/\r\n?|\n/).entries()){
 if(!raw.trim())continue;const values:string[]=[],spans:number[][]=[];let at=0;
 while(at<=raw.length){const start=at;let value='';if(raw[at]==='"'){at++;for(;;){check(at<raw.length,'Check CSV quotes and keep each record on one line.');const c=raw[at++];if(c==='"'){if(raw[at]!=='"')break;at++}value+=c}}
 else while(at<raw.length&&raw[at]!==','){check(raw[at]!=='"');value+=raw[at++]}
 check(at===raw.length||raw[at]===',');spans.push([start,at++]);values.push(value);check(values.length<=64)}
 width ||= values.length;check(values.length===width,'CSV rows have different column counts.');const r=row(index+1,values);r.raw=raw;r.cells.forEach((c,i)=>{[c.start,c.end]=spans[i]});rows.push(r);check(rows.length<=500)
 }return rows}
export async function importReport(input:File|string,controller:AbortController){
 let ext:string,data:Uint8Array;
 if(typeof input==='string'){
 check(input.length<=1024&&/^https:\/\/raw\.githubusercontent\.com\/[\w-]+\/[\w.-]+\/[\w.-]+\/(?:[\w.-]+\/)*[\w.-]+\.(?:csv|xlsx|txt|docx)$/i.test(input)&&!input.split('/').some(s=>s==='.'||s==='..'),'Use a direct public raw.githubusercontent.com HTTPS file without credentials, query or fragment.');
 ext=input.split('.').pop()!.toLowerCase();const timer=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetch(input,{mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});check(response.status===200&&response.body&&!/html|json/i.test(response.headers.get('content-type')||''),'No public file found. Check sharing permissions.');data=await read(response.body,limit)}catch(e){if(e instanceof ImportError)throw e;throw new ImportError('Public download failed. Check CORS, redirects and connection.')}finally{clearTimeout(timer)}
 }else{check(/\.(csv|txt|xlsx|docx)$/i.test(input.name),'Choose CSV, TXT, XLSX or DOCX.');check(input.size<=limit,'Choose a file up to 2 MiB.');ext=input.name.split('.').pop()!.toLowerCase();data=await read(input.stream(),limit)}
 check(data.length,'Empty file.');let rows:Row[];
 if(ext==='csv'||ext==='txt'){const text=decode(data);check(text.length<=80000&&!/^\s*</.test(text),'Use plain UTF-8 report text up to 80,000 characters.');rows=ext==='csv'?csv(text):parseReport(text)}else{
 const files=await unpack(data);if(ext==='xlsx')rows=spreadsheet(files);else{const doc=xml(files.get('word/document.xml')||'');check(doc.documentElement.localName==='document'&&!all(doc,'tbl').length,'Use paragraph-only DOCX or export tables as CSV.');rows=all(doc,'p').map((p,i)=>row(i+1,[rich(p)])).filter(r=>r.raw.trim())}}
 if(rows[0]?.cells.length>1&&ext!=='txt')rows[0].header=true;
 validateRows(rows);return rows;
}
