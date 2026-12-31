import{DurableObject}from'cloudflare:workers';
const L=['users','shops','items','orders','costs','pays','buys'];
export class Store extends DurableObject{
async login(pw,create){const st=this.ctx.storage,u=await st.get('user'),f=await st.get('fail')||{n:0,t:0};
if(f.n>=10&&Date.now()-f.t<9e5)return{e:429};
if(!u&&!create)return{e:404};
if(u&&create&&u.k)return{e:409};
if(u&&!create&&!u.k)return{e:423};
const salt=u?u.salt:crypto.randomUUID(),enc=new TextEncoder(),k=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']),
h=[...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},k,256))].join('.');
if(u&&u.h!==h){await st.put('fail',{n:Date.now()-f.t<9e5?f.n+1:1,t:Date.now()});return{e:401}}
if(create)await st.put('user',{salt,h,k:true});await st.delete('fail');
const token=crypto.randomUUID()+crypto.randomUUID();await st.put('s:'+token,true);return{token}}
async who(t){const u=await this.ctx.storage.get('user');return!!(u&&u.k&&await this.ctx.storage.get('s:'+t))}
async gate(ok){const st=this.ctx.storage,f=await st.get('gate')||{n:0,t:0},recent=Date.now()-f.t<9e5;
if(recent&&f.n>=10)return 429;if(ok)return 200;await st.put('gate',{n:recent?f.n+1:1,t:Date.now()});return 403}
async read(p){const m=await this.ctx.storage.get(p);if(!m)return null;let s='';for(let i=0;i<m.n;i++)s+=await this.ctx.storage.get(p+':'+i);return{v:m.v,data:JSON.parse(s)}}
async write(p,v,data){const s=JSON.stringify(data),n=Math.ceil(s.length/400000),o={[p]:{v,n}};for(let i=0;i<n;i++)o[p+':'+i]=s.slice(i*400000,(i+1)*400000);await this.ctx.storage.put(o)}
async fetch(req){const q=new URL(req.url).searchParams.get('day');
if(req.method=='GET')return Response.json(await this.read(q?'b:'+q:'now')||{v:0,data:null},{headers:{'cache-control':'no-store'}});
if(req.method!='PUT')return new Response('',{status:405});
const b=await req.json();if(!b.data||!L.every(k=>Array.isArray(b.data[k])))return new Response('bad',{status:400});
const cur=await this.read('now'),v=cur?cur.v:0;if(v!==b.v)return new Response('old',{status:409});
if(cur){const day=t=>new Date(t+216e5).toISOString().slice(0,10),k='b:'+day(Date.now());
if(!await this.ctx.storage.get(k)){await this.write(k,v,cur.data);const old=await this.ctx.storage.list({prefix:'b:',end:'b:'+day(Date.now()-30*864e5),limit:128});if(old.size)await this.ctx.storage.delete([...old.keys()])}}
await this.write('now',v+1,b.data);return Response.json({v:v+1})}}
export default{async fetch(req,env){const path=new URL(req.url).pathname;if(!path.startsWith('/api/'))return env.ASSETS.fetch(req);
const no=s=>new Response('no',{status:s}),db=m=>env.STORE.get(env.STORE.idFromName('u:'+m));
if(env.APP_KEY&&req.headers.get('x-key')!==env.APP_KEY.trim())return no(412);
const check=async k=>{const want=String(env.CREATE_KEY||'').trim();if(!want)return 503;
return db('gate:'+req.headers.get('cf-connecting-ip')).gate(String(k||'')===want)};
if(path=='/api/key'&&req.method=='POST'){const c=await check((await req.json().catch(()=>({}))).key);return c==200?new Response('ok'):no(c)}
if(path=='/api/login'&&req.method=='POST'){const b=await req.json().catch(()=>({})),m=String(b.email||'').trim().toLowerCase(),pw=String(b.pw||'');
if(!/^[^@\s]+@gmail\.com$/.test(m)||pw.length<6)return no(400);
if(b.create){const c=await check(b.key);if(c!=200)return no(c)}
const r=await db(m).login(pw,!!b.create);return r.e?no(r.e):Response.json(r)}
if(path!='/api/data')return no(404);
const m=req.headers.get('x-user')||'',t=(req.headers.get('authorization')||'').replace('Bearer ','');
if(!m||!t||!await db(m).who(t))return no(401);
return db(m).fetch(req)}};
