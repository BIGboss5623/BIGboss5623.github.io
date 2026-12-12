const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const {collect,onRequest}=await import(pathToFileURL(path.resolve(__dirname,'../functions/api/edge-security-stats.js')).href);
 const env={CLOUDFLARE_ZONE_ID:'test-zone',CLOUDFLARE_ANALYTICS_TOKEN:'test-only'};
 const now=Date.parse('2026-12-12T10:00:00Z');
 let calls=0;
 global.fetch=async(url,init)=>{
  calls++;
  assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');
  assert.equal(init.redirect,'error');
  const b=JSON.parse(init.body);
  assert.equal(b.variables.today,'2026-12-11T16:00:00.000Z');
  assert.equal(b.variables.start,'2026-11-12T16:00:00.000Z');
  assert.equal(b.variables.zoneTag,'test-zone');
  const row=(a,count)=>({count,dimensions:{securityAction:a}});
  return Response.json({data:{viewer:{zones:[{today:[row('block',3)],month:[row('block',10),row('managed_challenge',7)]}]}}});
 };
 let d=await (await collect(env,now)).json();
 assert(d.ok&&d.estimated&&d.today.total===3&&d.month.total===17&&d.month.challenged===7);
 assert(!JSON.stringify(d).includes('test-only'));
 d=await (await collect({},now)).json();assert(!d.ok&&d.reason==='not_configured');
 assert.equal(calls,1);
 global.fetch=async()=>Response.json({errors:[{message:'private upstream error'}]});
 d=await (await collect(env,now)).json();assert(!d.ok&&!JSON.stringify(d).includes('private upstream error'));
 const r=await onRequest({request:new Request('https://zgland.com/api/edge-security-stats',{method:'POST'}),env});assert.equal(r.status,405);
 console.log('PASS read-only fixed query, timezone, action grouping, unavailable state, no upstream diagnostic or secret.');
})().catch(e=>{console.error(e);process.exitCode=1;});
