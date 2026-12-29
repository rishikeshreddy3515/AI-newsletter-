import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve as pathResolve } from 'node:path';
import { recipientKey, snapshotArticles } from '../src/lib/newsletter-dedup.ts';

const root = pathResolve(import.meta.dirname, '..');
const mockExports = {
  'next/server': 'export const NextResponse={json:(v,o)=>Response.json(v,o)}',
  '@/lib/firebase': 'export const getDb=()=>globalThis.mock.db',
  '@/lib/resend': 'export const resend={emails:{send:(...args)=>globalThis.mock.send(...args)}}',
  '@/lib/cron-auth': 'export const isCronAuthorized=()=>globalThis.mock.authorized',
  '@/lib/brief-store': 'export const getWorthyRecentArticles=async()=>globalThis.mock.pool',
  '@/lib/interests': 'export const INTEREST_BY_ID=new Map(); export const rankArticlesForUser=(a)=>a;',
  '@/lib/personalized-email': 'export const generatePersonalizedIntro=async()=>null; export const renderNewsletterHtml=({articles})=>JSON.stringify(articles.map(a=>a.id));',
};
registerHooks({ resolve(spec, context, next) {
  if (spec in mockExports) return { url:'data:text/javascript,'+encodeURIComponent(mockExports[spec]),shortCircuit:true };
  if (spec.startsWith('@/')) return next(pathToFileURL(pathResolve(root,'src',spec.slice(2)+'.ts')).href,context);
  if (spec === './newsletter-dedup') return next(new URL(spec+'.ts',context.parentURL).href,context);
  return next(spec,context);
}});
const { POST } = await import('../src/app/api/cron/newsletter/route.ts');
const today = new Date().toISOString().slice(0,10);
const yesterday = new Date(Date.now()-86400000).toISOString().slice(0,10);
const prior = new Date(Date.now()-2*86400000).toISOString().slice(0,10);
const user=(uid,email)=>({uid,email,interests:[],custom_keywords:[],daily_email_enabled:true});
const article=(id,url='https://example.test/'+id)=>({id,url,publication_date:new Date().toISOString(),category:'News'});
const a=article('a'), b=article('b'), c=article('c');
function receipt(email,date) { return 'newsletter_deliveries/'+recipientKey(email)+'/days/'+date; }

function setup({ users=[], pool=[a,b], initial={}, fail=false, historyFail=false }={}) {
  const docs=new Map(Object.entries(initial));
  for(const u of users) docs.set('users/'+u.uid,u);
  const snap=path=>({id:path.split('/').at(-1),exists:docs.has(path),get:k=>docs.get(path)?.[k],data:()=>docs.get(path)});
  const ref=path=>({path,collection:name=>collection(path+'/'+name),get:async()=>snap(path),
    set:async data=>{docs.set(path,data)},update:async data=>{docs.set(path,{...docs.get(path),...data})}});
  const collection=path=>({doc:id=>ref(path+'/'+id),where:()=>({get:async()=>({docs:users.map(u=>snap('users/'+u.uid))})})});
  const sent=[];const attempts=[];
  const db={collection,getAll:async(...refs)=>{
    if(historyFail) throw new Error('Firestore history down');
    return refs.map(r=>snap(r.path));
  },runTransaction:async fn=>fn({get:r=>r.get(),set:(r,d)=>r.set(d)}),batch:()=>{const actions=[];return {set:(r,d)=>actions.push(()=>r.set(d)),update:(r,d)=>actions.push(()=>r.update(d)),commit:async()=>{for(const f of actions)await f()}}}};
  globalThis.mock={db,pool,authorized:true,send:async(payload,options)=>{
    attempts.push({payload,options});
    if(fail) return {data:null,error:{message:'send failed'}};
    sent.push(payload);return {data:{id:'fake-resend-id'},error:null};
  }};
  delete process.env.NEWSLETTER_TO_EMAIL;
  return {docs,sent,attempts};
}
async function run(){const res=await POST(new Request('https://test.invalid/api/cron/newsletter',{method:'POST'}));return {status:res.status,body:await res.json()};}

test('fallback legacy archive prevents repeat and records exact send, not archive contents',async()=>{
  const email='fallback@example.test';
  const {docs,sent}=setup({pool:[a,b,c],initial:{['newsletters/'+yesterday]:{content_json:{News:[a,b]},is_sent:true}}});
  process.env.NEWSLETTER_TO_EMAIL=email;
  const {status}=await run();assert.equal(status,200);
  assert.deepEqual(JSON.parse(sent[0].html),['c']);
  assert.deepEqual(docs.get(receipt(email,today)).article_ids,['c']);
  await run();assert.equal(sent.length,1);
});
test('identical pool all previously emailed is no-send',async()=>{
  const email='fallback@example.test';
  const {sent}=setup({initial:{[receipt(email,yesterday)]:{email_sent:true,...snapshotArticles([a,b])}}});
  process.env.NEWSLETTER_TO_EMAIL=email;
  assert.match((await run()).body.message,/No new/);assert.equal(sent.length,0);
});
test('two user histories remain isolated; legacy IDs and canonical URLs resolve',async()=>{
  const alice=user('alice','a@example.test'), bob=user('bob','b@example.test');
  const variant=article('new-a','https://www.example.test/a/?utm_source=x');
  const {sent,docs}=setup({users:[alice,bob],pool:[variant,b,c],initial:{
    ['users/alice/daily_briefs/'+yesterday]:{email_sent:true,article_ids:['a']},
    'articles/a':a,
    [receipt(bob.email,prior)]:{email_sent:true,...snapshotArticles([b])}
  }});
  await run();
  assert.deepEqual(JSON.parse(sent.find(s=>s.to===alice.email).html),['b','c']);
  assert.deepEqual(JSON.parse(sent.find(s=>s.to===bob.email).html),['new-a','c']);
  assert.deepEqual(docs.get(receipt(alice.email,today)).article_ids,['b','c']);
});
test('failed delivery does not create success history or flag',async()=>{
  const u=user('alice','a@example.test');
  const {docs,sent}=setup({users:[u],fail:true});
  const result=await run();assert.equal(result.body.results[0].status,'failed');
  assert.equal(docs.has(receipt(u.email,today)),false);
  assert.equal(docs.get('users/alice/daily_briefs/'+today).email_sent,false);
  assert.equal(docs.get('newsletters/'+today).is_sent,false);assert.equal(sent.length,0);
});
test('failed history fetch fails closed before send',async()=>{
  const email='fallback@example.test';
  const {sent}=setup({historyFail:true});process.env.NEWSLETTER_TO_EMAIL=email;
  assert.equal((await run()).status,500);assert.equal(sent.length,0);
});
test('global prior sent flag alone is not a recipient receipt for other users',async()=>{
  const u=user('alice','a@example.test');
  const {sent}=setup({users:[u],initial:{['newsletters/'+yesterday]:{content_json:{News:[a,b]},is_sent:true}}});
  await run();assert.deepEqual(JSON.parse(sent[0].html),['a','b']);
});
test('fallback to personalized switch respects identical recipient receipt',async()=>{
  const u=user('alice','a@example.test');
  const {sent}=setup({users:[u],initial:{[receipt(u.email,yesterday)]:{email_sent:true,...snapshotArticles([a])}}});
  await run();assert.deepEqual(JSON.parse(sent[0].html),['b']);
});
test('unauthorized route cannot send or write',async()=>{
  const {sent,docs}=setup();globalThis.mock.authorized=false;process.env.NEWSLETTER_TO_EMAIL='fallback@example.test';
  assert.equal((await run()).status,401);assert.equal(sent.length,0);assert.equal(docs.size,0);
});

test('failed fallback attempt is not a sent receipt and is eligible next day',async()=>{
  const email='fallback@example.test';
  const first=setup({fail:true});process.env.NEWSLETTER_TO_EMAIL=email;
  assert.equal((await run()).status,502);
  assert.equal(first.docs.get(receipt(email,today)).email_sent,false);
  const next=setup({initial:{
    [receipt(email,yesterday)]:{date:yesterday,email_sent:false},
    ['newsletters/'+yesterday]:{content_json:{News:[a,b]},is_sent:false}
  }});process.env.NEWSLETTER_TO_EMAIL=email;
  await run();assert.deepEqual(JSON.parse(next.sent[0].html),['a','b']);
});
