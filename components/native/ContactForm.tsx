'use client';
import {useState} from 'react';
import type {uiStringsFor} from '../../lib/ui-strings';
export default function ContactForm({t}:{t:ReturnType<typeof uiStringsFor>}){
 const [busy,setBusy]=useState(false),[status,setStatus]=useState('');
 return <form data-shipsite-contact onSubmit={async e=>{
 e.preventDefault();if(busy)return;
 const form=e.currentTarget,data=Object.fromEntries(new FormData(form));
 if(!String(data.message).trim()){setStatus(t.invalidContact);return}
 setBusy(true);setStatus(t.sendingContact);
 try{const r=await fetch('/api/_site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok||!(await r.json()).ok)throw Error();setStatus(t.sentContact);form.reset()}catch{setStatus(t.failedContact)}finally{setBusy(false)}
 }}><label>{t.replyEmail}<input required name="email" type="email" autoComplete="email" maxLength={254}/></label>
 <label>{t.messageBody}<textarea required name="message" rows={6} maxLength={5000}/></label>
 <button type="submit" className="ss-primary" disabled={busy} aria-busy={busy}>{busy?t.sendingContact:t.submitContact}</button>
 <p data-shipsite-status role="status" aria-live="polite">{status}</p></form>
}
