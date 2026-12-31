import{DurableObject}from'cloudflare:workers';
const L=['users','shops','items','orders','costs','pays','buys'];
export class Store extends DurableObject{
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
export default{fetch(req,env){if(new URL(req.url).pathname!='/api/data')return env.ASSETS.fetch(req);
let key='';try{key=decodeURIComponent(req.headers.get('x-key')||'')}catch(e){}
if(!env.APP_KEY||key!==env.APP_KEY)return new Response('no',{status:401});
return env.STORE.get(env.STORE.idFromName('shop')).fetch(req)}};
