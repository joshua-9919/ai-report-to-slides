import {createRemoteJWKSet,jwtVerify} from 'jose';
const googleKeys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const json=(data,status=200,cookie)=>Response.json(data,{status,headers:{'cache-control':'no-store',...(cookie?{'set-cookie':cookie}:{})}});
const fail=(status,error)=>json({error},status);
const redirect=(location,cookie)=>new Response(null,{status:302,headers:{location,'cache-control':'no-store',...(cookie?{'set-cookie':cookie}:{})}});
const cookie=(key,value,age)=>`__Host-${key}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const digest=async text=>encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
const eventKeys=new Set('action capability operation tool tool_id reason code retry probe where moment plan tier product offer variant experiment format test duration duration_ms error value source target method limit stage'.split(' '));
export async function api(request,env){
 const url=new URL(request.url),p=url.pathname,q=url.searchParams,post=request.method==='POST',db=env.DB;
 const now=Math.floor(Date.now()/1000),ready=!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET&&db);
 const sql=(text,...args)=>db.prepare(text).bind(...args);
 const read=key=>request.headers.get('cookie')?.match(new RegExp(`(?:^|; *)__Host-${key}=([a-zA-Z0-9_-]+)(?:;|$)`))?.[1];
 const limited=async (name,max,window=60)=>{
  const visitor=request.headers.get('x-shipsite-qa-visit')||request.headers.get('cf-connecting-ip')||'local';
  const key=await digest(`${name}:${window}:${visitor}`),start=now-now%window;
  const bucket=await sql('INSERT INTO rate_buckets(bucket_hash,window_start,expires_at) VALUES(?,?,?) ON CONFLICT(bucket_hash,window_start) DO UPDATE SET hits=hits+1 RETURNING hits',key,start,start+window).first();
  if(bucket.hits===1)await sql('DELETE FROM rate_buckets WHERE expires_at<=?',now).run();
  return bucket.hits>max;
 };
 const currentUser=async()=>!read('session')||!db?null:sql('SELECT id,email FROM accounts JOIN sessions ON accounts.id=sessions.account_id WHERE token_hash=? AND expires_at>?',await digest(read('session')),now).first();
 try{
  if(!post&&request.method!=='GET')return fail(405,'method_not_allowed');
  if(post&&request.headers.get('origin')!==url.origin)return fail(403,'origin_forbidden');
  if(!post&&p==='/api/auth/config')return json({sign_in_ready:ready});
  if(!post&&p==='/api/auth/me')return json({user:await currentUser()});
  if(post&&p==='/api/auth/logout'){
   if(db&&read('session'))await sql('DELETE FROM sessions WHERE token_hash=?',await digest(read('session'))).run();
   return json({ok:true},200,cookie('session','',0));
  }
  if(!post&&['/api/auth/google/start','/api/auth/google/callback'].includes(p)){
   const error=reason=>redirect('/?sign_in='+reason);
   if(!ready)return error('google_auth_not_configured');
   if(await limited('login',20))return error('rate_limited');
   const client_id=env.GOOGLE_CLIENT_ID,redirect_uri=url.origin+'/api/auth/google/callback';
   await db.batch([sql('DELETE FROM oauth_states WHERE expires_at<=?',now),sql('DELETE FROM sessions WHERE expires_at<=?',now)]);
   if(p.endsWith('/start')){
    const target=q.get('returnTo')||q.get('return_to')||'/';
    const local=/^\/(?!\/)[a-zA-Z0-9/_-]*\/?$/.test(target)&&!target.startsWith('/api/')?target:'/';
    const nonce=random(),state=random(),browser=random(),verifier=random();
    await sql('INSERT INTO oauth_states VALUES(?,?,?,?,?,?)',await digest(state),await digest(browser),nonce,verifier,local,now+600).run();
    const params=new URLSearchParams({client_id,redirect_uri,nonce,state,response_type:'code',scope:'openid email',code_challenge_method:'S256',code_challenge:await digest(verifier)});
    return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+params,cookie('oauth',browser,600));
   }
   if(!read('oauth')||!q.get('state'))return error('invalid_state');
   const row=await sql('DELETE FROM oauth_states WHERE state_hash=? AND browser_hash=? AND expires_at>? RETURNING *',await digest(q.get('state')),await digest(read('oauth')),now).first();
   if(!row)return error('invalid_state');
   if(q.get('error'))return error('cancelled');
   if(!q.get('code'))return error('failed');
   const exchange=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code:q.get('code'),client_id,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri,grant_type:'authorization_code',code_verifier:row.pkce_verifier})});
   if(!exchange.ok)return error('failed');
   const {payload}=await jwtVerify((await exchange.json()).id_token,googleKeys,{algorithms:['RS256'],audience:client_id,issuer:['https://accounts.google.com','accounts.google.com'],requiredClaims:['sub','exp','email']});
   if(payload.nonce!==row.nonce||payload.email_verified!==true)return error('failed');
   const buyer=await sql('INSERT INTO accounts VALUES(?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email RETURNING id',crypto.randomUUID(),payload.sub,payload.email,now).first();
   const token=random();
   await sql('INSERT INTO sessions VALUES(?,?,?)',await digest(token),buyer.id,now+2592000).run();
   return redirect(row.return_to,cookie('session',token,2592000));
  }
  if(p==='/api/pay/status')return json({keysBound:false,ready:false,mode:'setup',project:env.SHIPSITE_PROJECT_ID,products:[]});
  if(p==='/api/pay/plan')return json({plan:'free',active:false});
  if(p.startsWith('/api/pay/'))return fail(503,'payments_not_connected');
  if(p.startsWith('/api/deck/')){
   const user=await currentUser();if(!user)return fail(401,'sign_in_required');
   if(!post&&p==='/api/deck/entitlements')return json({plan:'free',active:false});
   if(post&&p==='/api/deck/export-permits')return fail(503,'payments_not_connected');
   const match=p.match(/^\/api\/deck\/export-permits\/([a-zA-Z0-9_-]+)\/complete$/);
   if(post&&match){
    const record=await sql('UPDATE export_permits SET completed_at=coalesce(completed_at,?) WHERE id=? AND account_id=? AND (completed_at IS NOT NULL OR expires_at>?) RETURNING completed_at',now,match[1],user.id,now).first();
    if(record)return json({ok:true,completed_at:record.completed_at});
    return await sql('SELECT id FROM export_permits WHERE id=? AND account_id=?',match[1],user.id).first()?fail(409,'permit_expired'):fail(404,'permit_not_found');
   }
  }
  if(post&&p.startsWith('/api/_site/')){
   if(Number(request.headers.get('content-length'))>16384)return fail(413,'payload_too_large');
   const text=await request.text();if(text.length>16384)return fail(413,'payload_too_large');
   let body;try{body=JSON.parse(text)}catch{return fail(400,'invalid_request')}
   if(p==='/api/_site/contact'){
    const [name,email,subject,message]=['name','email','subject','message'].map(key=>typeof body?.[key]==='string'?body[key].trim():'');
    if(!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||email.length>254||name.length>100||subject.length>200||!message||message.length>5000)return fail(400,'invalid_contact');
    if(!db)return fail(503,'contact_save_failed');
    if(await limited('contact',5,600)||await limited('contact',20,86400))return fail(429,'rate_limited');
    await sql('INSERT INTO shipsite_contact_messages(id,name,email,subject,message,created_at) VALUES(?,?,?,?,?,?)',crypto.randomUUID(),name,email,subject,message,now).run();
    return json({ok:true});
   }
   if(p==='/api/_site/events'){
    const {name,path}=body||{};
    if(typeof name!=='string'||!/^[a-z][a-z0-9_]{1,39}$/.test(name)||['checkout_started','purchase','refund'].includes(name)||typeof path!=='string'||!/^\/[\w/-]{0,200}$/.test(path))return fail(400,'invalid_event');
    if(!db)return fail(503,'storage_unavailable');
    if(await limited('events',120))return fail(429,'rate_limited');
    const props={};
    for(const [key,value] of Object.entries(body.props||{}))if(eventKeys.has(key)&&(['boolean','number'].includes(typeof value)||typeof value==='string'&&/^[\w.:/-]{1,90}$/.test(value)))props[key]=value;
    await sql('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)','evt_'+crypto.randomUUID().replaceAll('-','').slice(-16),name,path,JSON.stringify(props),new Date().toISOString(),'').run();
    return json({ok:true});
   }
  }
  return fail(404,'not_found');
 }catch{
  if(p.startsWith('/api/auth/google/'))return redirect('/?sign_in=failed');
  if(p.endsWith('/contact'))return fail(500,'contact_save_failed');
  return fail(503,'service_unavailable');
 }
}
