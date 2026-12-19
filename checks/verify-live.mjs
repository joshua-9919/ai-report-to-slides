import { chromium, webkit } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
const base=process.env.SHIPSITE_URL, engine=process.env.SHIPSITE_BROWSER||'chromium';
const report={controls:[],downloads:[],realInput:[],overflow:[],consoleErrors:[],failedRequests:[]};
const browser=await ({chromium,webkit})[engine].launch();
const ok=(name,detail)=>report.controls.push({name,detail,ok:true});
async function exercise(phone){
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,isMobile:phone});
 if(phone)await page.addInitScript(()=>{delete Navigator.prototype.gpu});
 const local=url=>url.startsWith(new URL(base).origin+'/');
 page.on('console',m=>{if(m.type()==='error'&&!/report.only/i.test(m.text()))report.consoleErrors.push(m.text())});
 page.on('pageerror',e=>report.consoleErrors.push(e.message));
 page.on('requestfailed',r=>{if(local(r.url()))report.failedRequests.push([r.url(),r.failure()])});
 page.on('response',r=>{if(local(r.url())&&r.status()>=400)report.failedRequests.push([r.url(),r.status()])});
 const $=sel=>page.locator(sel), press=name=>page.getByRole('button',{name,exact:true}).click();
 async function width(){const diff=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(diff>0)report.overflow.push([page.url(),diff])}
 async function fit(sel){const rect=await $(sel).first().boundingBox();assert(rect&&rect.y>=0&&rect.y+rect.height<=(phone?844:900),sel+' outside viewport '+JSON.stringify(rect))}
 async function run(text){
  await $('#report').fill(text);await fit('#report');await fit('[data-jtbd-action=prepare]');await press('Prepare review');
  await $('.review').waitFor({timeout:480000});await page.waitForTimeout(300);await width();
  if(!phone)for(const sel of ['.review','.sheet','.proof input','.proof button:last-child'])await fit(sel);
 }
 async function download(){
  const [d]=await Promise.all([page.waitForEvent('download',{timeout:480000}),press('Download editable PowerPoint')]);
  const data=await readFile(await d.path());assert.equal(data.subarray(0,2).toString(),'PK');assert.match(d.suggestedFilename(),/\.pptx$/i);
  const zip=await JSZip.loadAsync(data,{checkCRC32:true});assert(zip.file('ppt/presentation.xml'));
  const slides=zip.file(/^ppt\/slides\/slide\d+\.xml$/);assert(slides.length>0);
  const count=await $('.proof .between b').innerText();assert.equal(slides.length,parseInt(count));
  const xml=(await Promise.all(slides.map(f=>f.async('string')))).join('');assert(xml.includes('<a:t>'));
  report.downloads.push({name:d.suggestedFilename(),type:'PPTX',bytes:data.length,ok:true});return xml;
 }
 await page.goto(base,{waitUntil:'networkidle'});await width();
 if(engine==='chromium'&&!phone){
  const manifest=JSON.parse(await readFile(process.env.SHIPSITE_FIXTURES,'utf8'));
  const {fixture}=manifest.assignments.find(a=>a.tool==='deck');const text=await readFile(path.join(process.cwd(),manifest.dir,manifest.fixtures[fixture].file),'utf8');
  const start=Date.now();await run(text);const xml=await download();assert.match(xml,/Della/i);assert.match(xml,/Jim/i);assert.match(xml,/magi/i);
  report.realInput.push({tool:'deck',fixtures:[fixture],ok:true,finished:true,seconds:(Date.now()-start)/1000,detail:'Opened full story as editable slides'});await press('Clear report');
 }
 await $('#report').fill('');await $('[data-jtbd-action=prepare]').evaluate(el=>el.click());await $('[role=alert]').first().waitFor();ok('empty','Paste guidance');
 const input='Week\tChannel\tCTR\nApril 1\tSearch\t2.50%\nApril 8\tSearch\t2.50%\nApril 15\tSearch\t3.10%';
 await run(input);await $('#r3c3').fill('1.25%');assert.match(await $('#original').innerText(),/Source line 3/);assert.equal(await $('#original mark').innerText(),'2.50%');await press('Restore original');assert.equal(await $('#r3c3').inputValue(),'2.50%');ok('source','Repeated rate restored by position');
 const box=$('.check input').nth(2);await box.check();await $('#r3c3').fill('2.65%');assert(!await box.isChecked());await box.check();await box.uncheck();
 await $('.proof input').fill('Search traffic');await press('Add a note');await $('.sheet textarea').last().fill('Check campaign filters');await press('Remove note');await press('Add a note');await $('.sheet textarea').last().fill('Spring campaign');
 const xml=await download();for(const term of ['Spring campaign','2.65%','2.50%','Search traffic','<a:tbl>'])assert(xml.includes(term),term);assert(!xml.includes('Check campaign filters'));ok('review and download','Native table, edit, title and note');
 await press('Edit source');assert.equal(await $('#report').inputValue(),input);await run(input);await press('Clear report');assert.equal(await $('#report').inputValue(),'');ok('restart','Source retained then cleared');
 for(const route of ['pricing','about','privacy','terms','cookies','refund','contact']){await page.goto(new URL('/'+route+'/',base).href,{waitUntil:'networkidle'});await width()}
 await $('input[name=email]').fill('qa@example.org');await $('textarea[name=message]').fill('QA delivery check for the report editor. No reply needed.');await press('Send message');await page.getByText('Your message has been received.',{exact:true}).waitFor();ok('contact','Saved');await page.close();
}
try{await exercise(false);if(engine==='chromium')await exercise(true)}catch(e){console.error(e);report.controls.push({name:'flow',detail:e.message,ok:false});process.exitCode=1}finally{await browser.close();if(report.overflow.length||report.failedRequests.length||report.consoleErrors.length)process.exitCode=1;console.log('VERIFY_LIVE '+JSON.stringify(report))}
