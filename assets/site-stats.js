(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const format = n => Number(n).toLocaleString('zh-CN');
  const refresh = byId('refresh');
  const status = byId('status');
  const error = byId('error');
  let lastUpdated = '';

  function row(parent, values) {
    const tr = document.createElement('tr');
    for (const value of values) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    }
    parent.append(tr);
  }

  function renderSecurity(data) {
    const s=data.security, labels={sensitive_probe:'敏感路径探测',suspicious_request:'疑似异常请求',malformed_request:'异常编码请求',auth_rejected:'认证拒绝',rate_limited:'限流响应'};
    byId('securityToday').textContent='—';
    byId('securityMonth').textContent='—';
    for(const id of ['securityCategories','securityHosts','securityDaily'])byId(id).replaceChildren();
    if(!s||!Array.isArray(s.daily)||!Array.isArray(s.categories)||!Array.isArray(s.hosts)){
      byId('securityStatus').textContent='安全统计后端尚未启用或数据暂不可用。';return;
    }
    byId('securityToday').textContent=format(s.today);
    byId('securityMonth').textContent=format(s.total_30d);
    byId('securityStatus').textContent=s.first_event_day?'首次收到事件：'+s.first_event_day:'尚未收到安全事件；不代表没有攻击。';
    for(const c of s.categories)row(byId('securityCategories'),[labels[c.category]||'其他',format(c.events)]);
    for(const h of s.hosts)row(byId('securityHosts'),[h.host,format(h.events)]);
    for(const d of s.daily)row(byId('securityDaily'),[d.day,format(d.events)]);
    if(!s.categories.length)row(byId('securityCategories'),['暂无记录','—']);
    if(!s.hosts.length)row(byId('securityHosts'),['暂无记录','—']);
  }

  async function loadEdgeSecurity() {
    const st=byId('edgeSecurityStatus');
    try{
      const response=await fetch('/api/edge-security-stats',{signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error();
      const d=await response.json();
      if(!d.ok){
        for(const id of ['edgeToday','edgeMonth','edgeBlocked','edgeChallenged'])byId(id).textContent='—';
        st.textContent='Cloudflare 安全统计暂未接通或当前权限不支持；不代表零攻击。';return;
      }
      if(!d.today||!d.month||!['total','blocked','challenged'].every(k=>Number.isSafeInteger(d.today[k])&&Number.isSafeInteger(d.month[k])))throw Error();
      byId('edgeToday').textContent=format(d.today.total);
      byId('edgeMonth').textContent=format(d.month.total);
      byId('edgeBlocked').textContent=format(d.month.blocked);
      byId('edgeChallenged').textContent=format(d.month.challenged);
      st.textContent='Cloudflare 估算数据 · '+new Date(d.updated_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})+'（UTC+8）';
    }catch{
      for(const id of ['edgeToday','edgeMonth','edgeBlocked','edgeChallenged'])byId(id).textContent='—';
      st.textContent='Cloudflare 安全统计暂不可用；不代表零攻击。';
    }
  }

  function render(data) {
    const daily = byId('dailyRows');
    const hosts = byId('hostRows');
    const pages = byId('pageRows');
    const trend = byId('trend');
    const max = Math.max(1, ...data.daily.map(day => day.pv));
    for (const el of [daily, hosts, pages, trend]) el.replaceChildren();

    byId('todayPv').textContent = format(data.today.pv);
    byId('todayUv').textContent = format(data.today.visitors);
    byId('monthPv').textContent = format(data.daily.reduce((total, day) => total + day.pv, 0));
    for (const day of data.daily) {
      row(daily, [day.day, format(day.pv), format(day.visitors)]);
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.style.height = Math.max(1, day.pv / max * 100) + '%';
      bar.title = `${day.day} · ${format(day.pv)} 次浏览`;
      trend.append(bar);
    }
    if (!data.hosts.length) row(hosts, ['数据正在积累', '—']);
    if (!data.pages.length) row(pages, ['暂无访问记录', '—']);
    for (const host of data.hosts) row(hosts, [host.host, format(host.pv)]);
    for (const page of data.pages) row(pages, [page.host + page.path, format(page.pv)]);
    renderSecurity(data);
    byId('statsBreakdown').hidden = false;
    byId('dailyPanel').hidden = !data.daily.length;
  }

  async function load() {
    refresh.disabled = true;
    refresh.textContent = '正在刷新…';
    error.hidden = true;
    status.textContent = lastUpdated ? '正在刷新统计数据…' : '正在读取网站访问统计…';
    try {
      const response = await fetch('/api/site-stats', {cache: 'no-cache', signal: AbortSignal.timeout(12000)});
      if (!response.ok) throw new Error('统计请求失败');
      const data = await response.json();
      if (!data.ok || !data.today || ![data.daily, data.hosts, data.pages].every(Array.isArray)) {
        throw new Error('统计数据格式有误');
      }
      render(data);
      void loadEdgeSecurity();
      const time = new Date(data.updated_at).toLocaleString('zh-CN', {timeZone: 'Asia/Shanghai', hour12: false});
      lastUpdated = `${time}（UTC+8）`;
      status.textContent = `更新于 ${lastUpdated}${data.first_recorded_day ? ' · 首次记录 ' + data.first_recorded_day : ' · 尚无访问记录'}`;
      refresh.textContent = '刷新数据';
    } catch {
      error.hidden = false;
      status.textContent = lastUpdated ? `当前显示 ${lastUpdated} 的数据` : '网站访问统计暂时不可用';
      refresh.textContent = '重试';
    } finally {
      refresh.disabled = false;
    }
  }

  refresh.addEventListener('click', load);
  load();
})();
