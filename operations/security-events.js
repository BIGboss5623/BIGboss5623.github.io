import {forward} from './edge.js';

const hosts=new Set(['zgland.com','www.zgland.com','hzct.zgland.com','feitianshan.zgland.com','network.zgland.com','proxy.zgland.com','hzyx.zgland.com','fund.zgland.com','history-cycle.zgland.com','credentials.zgland.com','local-ai.zgland.com','games.zgland.com','domain-console.zgland.com','admin.zgland.com']);
export function classify(request,status) {
  const url=new URL(request.url);
  if(!hosts.has(url.hostname.toLowerCase()))return null;
  let path=url.pathname,query=url.search;
  for(let i=0;i<2;i++){
    try{path=decodeURIComponent(path);query=decodeURIComponent(query);}catch{return 'malformed_request';}
  }
  // Conservative signatures: probes for sensitive artifacts and common unrelated CMS endpoints.
  if(/(?:^|[\\/])(?:\.env(?:\.[^/\\]*)?|\.git|\.svn|wp-login\.php|wp-admin|phpmyadmin|server-status)(?:[\\/]|$)/i.test(path))return 'sensitive_probe';
  if(/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(path)||/\bunion\s+(?:all\s+)?select\b|<\s*script\b/i.test(query))return 'suspicious_request';
  if(path.toLowerCase()==='/api/domains'&&request.method==='POST'&&status===401)return 'auth_rejected';
  if(status===429)return 'rate_limited';
  return null;
}
export function observe(context,response) {
  const category=classify(context.request,response.status);
  if(category&&typeof context.waitUntil==='function'){
    const host=new URL(context.request.url).hostname.toLowerCase();
    context.waitUntil(Promise.resolve().then(()=>forward(context.env,'/security-event',{host,category})).catch(()=>{}));
  }
  return response;
}
