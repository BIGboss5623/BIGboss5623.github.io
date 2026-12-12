// Fixed, read-only aggregate query. Never return credentials, raw events or API diagnostics.
const actions=['block','challenge','js_challenge','managed_challenge'];
const query=`query SecurityCounts($zoneTag: string, $today: Time, $start: Time, $end: Time) {
  viewer { zones(filter: {zoneTag: $zoneTag}) {
    today: httpRequestsAdaptiveGroups(limit: 20, filter: {datetime_geq: $today, datetime_lt: $end, securityAction_in: ["block","challenge","js_challenge","managed_challenge"]}, orderBy: [count_DESC]) { count dimensions {securityAction} }
    month: httpRequestsAdaptiveGroups(limit: 20, filter: {datetime_geq: $start, datetime_lt: $end, securityAction_in: ["block","challenge","js_challenge","managed_challenge"]}, orderBy: [count_DESC]) { count dimensions {securityAction} }
  } }
}`;
const headers={'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=600'};
const result=(body)=>Response.json(body,{headers});
function unavailable(reason){return result({ok:false,reason,source:'cloudflare',estimated:true});}
function dateBounds(now){
 const china=new Date(now+8*3600000);
 const midnight=Date.UTC(china.getUTCFullYear(),china.getUTCMonth(),china.getUTCDate())-8*3600000;
 return {today:new Date(midnight).toISOString(),start:new Date(midnight-29*86400000).toISOString(),end:new Date(now).toISOString()};
}
function summarize(rows){
 if(!Array.isArray(rows))throw Error('Unexpected response');
 const counts=Object.fromEntries(actions.map(a=>[a,0]));
 for(const row of rows){
   const a=row?.dimensions?.securityAction,n=row?.count;
   if(!actions.includes(a)||!Number.isSafeInteger(n)||n<0)throw Error('Unexpected response');
   counts[a]+=n;
 }
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 if(!Number.isSafeInteger(total))throw Error('Invalid count');
 return {total,blocked:counts.block,challenged:total-counts.block};
}
export async function collect(env,now=Date.now()){
 const token=env.CLOUDFLARE_ANALYTICS_TOKEN||env.CLOUDFLARE_API_TOKEN;
 if(!token||!env.CLOUDFLARE_ZONE_ID)return unavailable('not_configured');
 try {
   const bounds=dateBounds(now);
   // At midnight, the today's interval may be empty. Skip query until time has elapsed.
   if(bounds.today===bounds.end)return unavailable('pending');
   const resp=await fetch('https://api.cloudflare.com/client/v4/graphql',{
     method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
     body:JSON.stringify({query,variables:{zoneTag:env.CLOUDFLARE_ZONE_ID,...bounds}}),
     redirect:'error',signal:AbortSignal.timeout(6000)
   });
   if(!resp.ok)return unavailable(resp.status===401||resp.status===403?'permission_or_entitlement':'upstream_unavailable');
   const data=await resp.json();
   if(data.errors?.length)return unavailable('query_not_available');
   const zones=data?.data?.viewer?.zones;
   if(!Array.isArray(zones)||zones.length!==1)return unavailable('query_not_available');
   return result({ok:true,source:'cloudflare',estimated:true,updated_at:new Date(now).toISOString(),today:summarize(zones[0].today),month:summarize(zones[0].month)});
 }catch{return unavailable('upstream_unavailable');}
}
let pending=null;
export async function onRequest(context){
 const {request,env}=context;
 if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
 // Single canonical cache key; URL parameters cannot vary the query or bust this cache.
 const key=new Request('https://zgland.com/api/edge-security-stats');
 let cache;
 try{cache=globalThis.caches?.default;const cached=await cache?.match(key);if(cached)return cached;}catch{}
 if(!pending)pending=collect(env).finally(()=>{pending=null;});
 const response=(await pending).clone();
 if(cache&&typeof context.waitUntil==='function')context.waitUntil(cache.put(key,response.clone()).catch(()=>{}));
 return response;
}
