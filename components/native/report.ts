export type Cell = {id:string, line:number, col:number, start:number, end:number, original:string, value:string};
export type Row = {raw:string,line:number,header:boolean,cells:Cell[]};

// Keep coordinates from the paste; a repeated value isn't a key.
function tokenize(raw:string,line:number,sep:string,offset:number,end:number){
 const cells:Cell[]=[];
 let start=offset, quoted=false;
 function commit(until:number){
   const text=raw.slice(start,until), col=cells.length+1;
   const first=start+text.length-text.trimStart().length;
   const last=Math.max(first,start+text.trimEnd().length);
   const clean=raw.slice(first,last);
   const wrapped=!!sep && /^"(?:[^"]|"")*"$/.test(clean);
   const original=wrapped?clean.slice(1,-1).replace(/""/g,'"'):clean;
   cells.push({id:`r${line}c${col}`,line,col,start:first,end:last,original,value:original});
 }
 if(sep) for(let i=offset;i<end;i++){
   if(raw[i]==='"'&&(quoted||!raw.slice(start,i).trim())){
     if(quoted&&raw[i+1]==='"')i++;else quoted=!quoted;
   }else if(!quoted&&raw[i]===sep){commit(i);start=i+1;if(sep===':')break;}
 }
 if(quoted)return tokenizeNote(raw,line);
 commit(end);return cells;
}
function tokenizeNote(raw:string,line:number):Cell[]{return tokenize(raw,line,'',0,raw.length)}
export function parseReport(text:string){
 const rows:Row[]=[];let columns=0;
 for(const [index,raw] of text.split(/\r\n?|\n/).entries()){
   const line=index+1,s=raw.trim();if(!s||(/^\|?[\s:|-]+\|?$/.test(s)&&s.includes('|')&&s.includes('-')))continue;
   const sep=raw.includes('\t')?'\t':s.includes('|')?'|':/^[^:,]{1,72}:\s*[-+~(]?\s*[$€£]?\s*\d/.test(s)?':':s.includes(',')?',':'';
   const start=sep==='|'&&s.startsWith('|')?raw.indexOf('|')+1:0;
   const end=sep==='|'&&s.endsWith('|')?raw.lastIndexOf('|'):raw.length;
   let cells=tokenize(raw,line,sep,start,end);
   const header=cells.length>1&&(/^(kpi|metric|measure|indicator|name|week|period|date|category|channel|campaign|client|region|product)$/i.test(cells[0].value)||(!columns&&cells.slice(1).some(c=>/^(actual|target|value|rate|total|change|this week|last week)$/i.test(c.value))));
   if(sep===','&&!header&&(!columns||cells.length!==columns||/[.!?]$/.test(s))&&!cells.slice(1).some(c=>/^[^\p{L}]*\d[\d\s,./%+()$€£-]*$/u.test(c.value)))cells=tokenizeNote(raw,line);
   if(cells.length>1)columns=cells.length;else columns=0;
   rows.push({line,raw,header,cells});
 }
 return rows;
}

// Break long strings on grapheme boundaries and budget the slide by wrapped lines.
function wrap(s:string,width:number){
 const out:string[]=[];let part='',units=0;
 for(const char of Array.from(s)){
   const size=/[MW@%]|[^\x00-\xff]/.test(char)?2:1;
   if(units+size>width||char==='\n'){out.push(part);units=0;part='';}
   if(char!=='\n'){part+=char;units+=size;}
 }
 out.push(part);return out;
}
export type Page={rows:string[][],heading:boolean};
export function layout(rows:Row[]){
 const pages:Page[]=[];
 let group:Row[]=[];
 function flush(){
   if(!group.length)return;
   const count=group[0].cells.length;
   for(let first=0;first<count;first+=6){
     const size=Math.min(6,count-first),width=Math.floor((count===1?64:70)/size);
     let page:Page={rows:[],heading:false},budget=0,repeat:string[]=[];
     for(const row of group){
       const chunks=row.cells.slice(first,first+size).map(c=>wrap(c.value,width));
       const length=chunks.reduce((n,b)=>Math.max(n,b.length),1);
       for(let from=0;from<length;from+=7){
         const lines=Math.min(7,length-from),cost=lines+1;
         const values=chunks.map(parts=>parts.slice(from,from+7).join('\n'));
         if(!budget||budget+cost>14){
           page={rows:[],heading:row.header||!!repeat.length};pages.push(page);budget=0;
           if(repeat.length&&!row.header){page.rows.push(repeat);budget=Math.max(...repeat.map(s=>s.split('\n').length))+1;}
         }
         if(row.header&&length<=4)repeat=values;
         page.rows.push(values);budget+=cost;
       }
     }
   }
   group=[];
 }
 for(const row of rows){if(row.header||group[0]?.cells.length!==row.cells.length)flush();group.push(row)}flush();return pages;
}
export class ReportError extends Error {}
export function validateRows(rows:Row[]){
 const cells=rows.flatMap(r=>r.cells);
 if(rows.length>500||cells.length>3000||rows.some(r=>r.cells.length>64)||cells.reduce((n,c)=>n+c.value.length,0)>80000)throw new ReportError('Limit: 500 rows, 64 columns, 3,000 cells and 80,000 characters.');
 if(!cells.some(c=>c.value.trim()))throw new ReportError('No report values found.');
 if(cells.some(c=>/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(c.value)))throw new ReportError('Use plain report text.');
}
export async function makeDeck(rows:Row[],title:string,onProgress:(n:number)=>void){
 const {default:Pptx}=await import('pptxgenjs').catch(()=>{throw new ReportError('PowerPoint generator could not load. Check your connection and retry.')});
 const ppt=new Pptx();ppt.layout='LAYOUT_WIDE';ppt.author='AI Report to Slides';ppt.title=title;
 const pages=layout(rows);if(pages.length>150)throw new ReportError('Report exceeds the 150-slide limit.');
 for(const [i,p] of pages.entries()){
   const slide=ppt.addSlide();slide.background={color:'DBF7F2'};
   slide.addText(title,{x:.6,y:.26,w:11,h:.78,fontSize:30,bold:true,color:'092F32',fit:'shrink',margin:0});
   slide.addText(`${i+1} / ${pages.length}`,{x:11.6,y:.26,w:1.1,h:.78,align:'right',fontSize:14,color:'005B55',margin:0});
   if(p.rows[0].length===1){
     let y=1.3;
     for(const [text] of p.rows){const h=.4*(1+text.split('\n').length);slide.addText(text,{x:.6,y,w:12.1,h,fontSize:18,margin:.08,fit:'shrink',color:'092F32'});y+=h;}
   }else slide.addTable(p.rows.map((r,j)=>r.map(text=>({text,options:{bold:(!j&&p.heading),fill:{color:!j&&p.heading?'005B55':j%2?'FFFFFF':'B9EFE6'},color:!j&&p.heading?'FFFFFF':'092F32'}}))),{x:.6,y:1.3,w:12.1,colW:Array(p.rows[0].length).fill(12.1/p.rows[0].length),border:{type:'none'},autoPage:false,margin:.1,fontSize:16,valign:'middle'});
   if(i%12===0){onProgress(20+Math.floor(65*(i+1)/pages.length));await new Promise(r=>setTimeout(r,0));}
 }
 onProgress(90);return await ppt.write({outputType:'blob',compression:true}) as Blob;
}
