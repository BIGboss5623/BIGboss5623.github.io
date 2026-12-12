# 网站安全、统计与自动提醒

规范源代码为本目录；量化服务器以独立代码目录加载，本地资料库分发相同的 `security_core.py` 与 `website_ops.py`（仅通知模式），不依赖本机D盘路径。秘密和SQLite都放在公开根目录以外。请在修改后运行 `python scripts/test_site_operations.py`、`node scripts/test-site-operations.cjs`。

密码规则：每个服务分别累计连续失败，50次后全局暂停3600秒，成功清零。暂停跨重启，暂停期间不再验证；量化私人页面/API和资料库上传也暂停。邮箱通知记录可信IP、服务与目的，不含口令或令牌；Basic API凭据相同客户端10分钟内合并通知，显式网页登录逐次通知。公开读取不受写入暂停影响。

服务器后台线程承担私密持久邮件队列、每小时调度检查、访问日变化（至少30%且20次）每天最多一封、域名每月一次/30天内每日一次。每日检查时区UTC+8、10点以后；漏过当天可补发当前应发项，不追发全部历史日期。供应商失败5分钟起退避，最长6小时。供应商接受不等于收件箱送达；网络超时后重试仍存在供应商已接收但响应丢失造成重复投递的可能。

部署时需配置私密 `config.json`：`edge_key`（Pages派生通信密钥）、`domain_digest`、`visitor_key`（随机256位）、`recipient`、`expiry_snapshot`。不提交这些值。服务环境 `ZGLAND_OPS_CODE` 指向本目录分发，`ZGLAND_OPS_STATE` 指向服务账户可写的私有状态目录，`ZGLAND_OPS_CONFIG`单独指向只读秘密配置。不得为SQLite写入给服务账户开放整个secrets目录的修改权限。RSA私钥用于一次加密配置交接，Pages仅保存公钥。轮换Cloudflare API令牌后须重新交接派生密钥，失败时保护接口返回503，绝不退回无计数验证。

公共接口 `/api/site-stats`；采集 `/api/visit` 的可信来源元数据由Pages补入并签名。来源限制、机器人过滤和去重只能减少噪声，不能提供防作弊保证。统计保留90天、原始IP不进统计表，私密安全邮件独立保存IP。访客摘要每日变化，跨日不可当成独立人数。DNT/GPC不采集。

域名旧GitHub定时邮件已停用，避免并行发重复通知；其手动工作流只查日期，显式send_test才发测试邮件。网络配置按用户要求保留浏览器本地验证，不依赖服务器，不纳入全局密码暂停；数据写入和管理认证由服务端保护。

公开可独立使用的建站恢复规范见 `/site-blueprint/blueprint.md` 与 `routes.json`。部署与恢复先备份控制文件和代码，不覆盖行情、持仓或认证配置。

外部安全事件：Pages 中间件观察有限类别并经已有签名通道上报至统计源站，独立于 PV/UV。只保存日期、允许的站点、固定分类和次数，90天保留；不保存原始路径、查询参数或 IP。每日50次疑似请求/认证拒绝最多排队一封提醒。CDN/WAF 预拦截及独立源站未接入，零记录不等于零攻击。部署需先升级统计后端，再发布 Pages。

Cloudflare 边缘动作：/api/edge-security-stats 使用固定只读 GraphQL 聚合查询（httpRequestsAdaptiveGroups），优先使用专用 Zone Analytics Read 环境变量 CLOUDFLARE_ANALYTICS_TOKEN，未设置时尝试现有服务端 API 凭证；不修改 WAF 或授权。仅 block/challenge/js_challenge/managed_challenge，可能采样，固定缓存10分钟；失败显示不可用。与 Pages 事件不相加，不代表全部 DDoS。
