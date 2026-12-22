# rules
个人用

## 脚本说明

### 推荐使用

**`convert_clash_reference.js`**：主脚本，支持客户端/路由器分层配置。

### 兼容参考

**`convert_auto.js`**：来自 [powerfullz/override-rules](https://github.com/powerfullz/override-rules) 的外部脚本，保留作为参考。如需新功能（`profile` 分层、更全规则集），请使用 `convert_clash_reference.js`。

### 下载地址

GitHub 直连下载和失效的 `github.ithome.me` 入口改用 `https://gh-proxy.org/` 前缀，现有可用的 jsDelivr 和其他 CDN 地址保留。主脚本的 GitHub 原始规则地址由 `wrapRaw` 统一拼接前缀，修改时避免重复添加。

精简配置也显式设置 `geox-url`，沿用主脚本的 jsDelivr Geo 数据源。`IP-ASN` 规则即使带有 `no-resolve` 也依赖 ASN 数据库；遗漏 `geox-url.asn` 时，内核仍可能从默认 GitHub 地址下载并超时。更新时应重新加载整个精简配置，确保顶层 `geox-url` 生效。

2026-11-09 已对配置和脚本生成结果中的下载地址执行完整 GET 与内容格式检查，310 个下载 URL 全部通过；81 个新镜像 URL 与 GitHub 原始文件的 SHA-256 一致。详见[校验记录](docs/reports/download-audit-2026-11-09.md)。这是本机当前网络的一次校验，后续镜像或上游变更仍可能影响下载；修改后需在客户端重新加载配置。

---
个人用

## convert_clash_reference.js 参数

- `full=true`：输出完整 Mihomo 配置
- `full=false`：仅输出共享策略层（`proxy-groups`、`rule-providers`、`rules`、`dns`、`sniffer`、`geodata` 等），不包含运行时端口与 controller
- `profile=legacy`：保留旧完整输出行为
- `profile=client`：生成更适合客户端的运行时字段（`mixed-port`、本机 `external-controller`、关闭 `allow-lan`）
- `profile=router`：生成更适合路由器的运行时字段（`redir-port` / `tproxy-port` / `routing-mark`、开启 `allow-lan`、本机 `external-controller`）
- `profile` 仅在 `full=true` 时生效；当 `full=false` 时，无论传入 `profile=client/router` 与否，都只输出共享策略层
- `fakeip=true`：切换到 Fake-IP DNS 模式
- `compact=true`：默认精简重复策略组；`compact=false` 恢复完整分组，与 `full`、`profile` 独立。兼容转换脚本也支持此参数。

## DNS 分流与接管

精简 Mihomo 配置及两个转换脚本显式指定主 DNS：国外和未分类域名使用 Cloudflare / Google DoH，通过现有“节点选择”组查询；国内域名、私有域名和 `DIRECT` 出口保持阿里 / 腾讯解析，避免直连网站因海外解析被分配到海外 CDN。代理节点域名和加密 DNS 的启动解析使用独立的国内 DNS，避免代理与 DNS 循环依赖。国内、直连和节点启动解析仍允许本地 DNS 查询，保护目标是应走代理的访问域名。

`proxy` 单独写在 DNS 服务器列表中会被当作服务器主机名，并不表示走代理；正确的指定出口形式是 `https://1.1.1.1/dns-query#节点选择`。`respect-rules` 只表示 DNS 连接遵守规则，不会强制所有 DNS 走代理。`fallback: []` 防止沿用订阅中的回落解析设置；代理组应选用可用节点，选成 `DIRECT` 会使该组的 DNS 连接也直连。

共享配置只声明 `tun.dns-hijack: [any:53, tcp://any:53]`，不启用 TUN、不改路由范围或节点选择。需要在负责接管的客户端或路由器启用对应功能，才能覆盖系统和应用的 UDP/TCP 53 查询。macOS 的 TUN 无法自动接管发往局域网 DNS 的请求，双网卡和局域网 DNS 需另行实测；应用自带 DoH/DoT 也不受 53 端口接管约束。

`防止dns泄露(雾).js` 可作为已有订阅的 DNS 覆写，优先使用“节点选择”，否则使用 `MATCH` 指向的代理组，保留已有的规则、Fake-IP 排除项和 TUN 路由。它不再添加外部的 DNS 测试域名规则集。修改后需重新加载配置或关联覆写脚本，仓库修改不会自动改变运行中的客户端。

DNS 改动影响解析及首次建连，持续下载速度主要由出口、线路和服务器决定。国内直连解析与现有流量分流保持不变，但不能承诺任何线路在所有时间都不降速；部署后应对比解析耗时、首包耗时和下载吞吐。参数参考 [Mihomo DNS 文档](https://wiki.metacubex.one/config/dns/) 与 [TUN 文档](https://wiki.metacubex.one/config/inbound/tun/)。


## 弱节点与故障切换

健康检查参数调整覆盖主脚本 `convert_clash_reference.js`、`clash_config_slim.yaml` 和 `shadowrocket_slim.conf`；独立 AI 分流覆写脚本和兼容参考脚本的健康检查参数保持各自实现。

- “节点选择”默认使用“自动选择”，也可手动选择“故障转移”，避免默认经手动组落到 DIRECT。
- Mihomo 故障转移直接测试候选节点，每 60 秒检查一次，超时 4000 毫秒；自动选择和负载均衡每 120 秒检查，闲置组按需检测，自动选择切换容差为 100 毫秒。普通与 AI 连通性测试统一使用 HTTPS Google 204。
- AI 默认使用现有“自动选择”，按普通测速周期选择延迟较低的可用线路；不再单独运行 AI 故障转移测速。负载均衡选项收在转换脚本的 `compact=false` 完整分组中。长会话若需要固定出口，可手动指定已确认可用的节点。
- 修复主脚本地区负载均衡缺少健康检查、其他地区测速参数不一致、空国家分组和小写国家代码识别问题。保留精简配置已经删除地区负载均衡组的布局。
- 精简配置与两个转换脚本删除韩国、东南亚、土耳其和阿根廷地区分组，这些地区的节点统一并入“其他地区”，仍可通过自动选择、故障转移和手动切换使用，只是不再提供独立的地区入口。
- Shadowrocket 的 AI 默认走“自动选择”，并同步普通故障转移、直接节点兜底和自动选择参数；其 timeout 单位为秒，不能照搬 Mihomo 的毫秒值。

更新文件后，需要在实际客户端重新加载配置。客户端若保存了上次选择，默认排序不会覆盖它，请将“节点选择”设为“故障转移”，将“人工智能”设为“自动选择”。

204 测试只证明测速地址可达，不代表 AI 解锁、带宽或持续丢包质量；切换也不会迁移已有 TCP/SSE 连接。全部线路都差时仍需要更换节点或线路。以上间隔是配置基线，并非根据现场丢包测量得到的最优值。使用 proxy-providers 的客户端还需检查 provider 自身的 health-check；组级测速不能替代其检查。

参数语义参考 [Mihomo 策略组文档](https://wiki.metacubex.one/config/proxy-groups/)、[故障转移](https://wiki.metacubex.one/config/proxy-groups/fallback/) 和 [自动选择](https://wiki.metacubex.one/config/proxy-groups/url-test/)。

## 苹果海外

「苹果海外」默认选美国，可手动切换日本、新加坡或其他出口。两个转换脚本会跳过订阅里缺少或未达到数量阈值的地区，三个地区都不可用时默认跟随「节点选择」。静态配置保留固定地区菜单，使用前请确认所选地区有可用节点。

- 模型下载域名 `cdn-apple.com` 及子域名始终优先直连。Mihomo 使用国内 DNS 解析，并在 Fake-IP 模式中排除 `+.cdn-apple.com`。
- 地图、聚焦、天气、News、Siri、专用代理和媒体的指定域名先于通用直连白名单及 Apple 总规则匹配。其余苹果流量沿用原配置。转换脚本中，这些专用规则也先于 UDP 443 拦截。
- Mihomo 还按进程匹配 `assistantd`、`Siri`、`SiriPreferenceExtension`。普通 ChatGPT 继续沿用 AI 规则，独立的 OpenAI 分组在精简模式下仍合并到「人工智能」。路由器无法识别 Mac 本地进程，主脚本的路由器配置关闭进程匹配。Shadowrocket 和 ACL 模板只同步域名。
- 在 `policy.json` 的 `appleOverseas` 维护清单，运行 `npm run sync:policy` 和 `npm test` 后重新加载配置。规则只影响客户端实际接管的流量。TUN、系统绕过和账户地区均由客户端或设备管理，Shadowrocket 模板保留原有的 `bypass-system`、`skip-proxy` 和 `block-quic` 设置。

## 规则优先级

局域网、自定义直连白名单和通用国内直连规则使用内置 `DIRECT`，例如 `RULE-SET,Custom_Direct,DIRECT`。

规则按从上到下首次命中生效。Clash 精简配置、主转换脚本、兼容转换脚本和 ACL4SSR 模板将微软等服务分流放在通用国内直连规则之前；Shadowrocket 原有顺序已符合这一要求，保持不变。

- 局域网、自定义白名单和广告拦截保留前置；指定的直连例外不变。
- AI 分流优先于微软总规则；转换脚本中 OneDrive 也优先于微软总规则。
- 通用 `Direct`、`China`、`MICROSOFT@CN` 分类位于适用配置的服务分流之后，避免 `microsoftonline.com` 同时属于国内与微软规则集时绕过“微软服务”。自定义 `DirectList` 不属于通用直连集，仍保持白名单优先级。
- 仅调整规则顺序，不改变规则内容、策略组默认选择或 DNS 设置。`npm test` 包含顺序和微软登录域重叠的回归测试。
- 自定义白名单 `clash/direct.list` 已移除 `epicgames.com`，Epic 不再被白名单抢先直连；Clash 精简配置、两份转换脚本和 Shadowrocket 均由显式规则指向“游戏平台”，ACL4SSR 模板沿用 `Epic.list` 指向“🎮 游戏服务”。

使用更新后的配置需在实际客户端更新订阅或重新加载配置；如需微软登录走代理，请确认“微软服务”选择“节点选择”或可用代理，而不是 `DIRECT`。修改仓库文件不会自动更新本机正在运行的配置。

## AI 域名补漏

`chatgpt.site` 及其子域名由显式 `DOMAIN-SUFFIX` 规则分到“人工智能”；Clash 精简配置、Shadowrocket、ACL 模板和两个转换脚本均已覆盖，不依赖上游清单是否收录或客户端 GeoSite 是否更新。独立 `AI分流覆写.js` 将其分到“🤖 ChatGPT”。分流分类不代表该域名属于 OpenAI。

通用配置统一引用本仓库的 `clash/OtherAI.list`，补充 ChatGPT、Claude、Google AI、Cursor、Windsurf / Codeium、Augment、Grok、Perplexity 和 Poe 等服务域名。补充规则位于厂商专用规则之后、通用国内直连及兜底之前；已有直连白名单和拦截规则仍优先。清单仅使用具体域名后缀，不用 `ai` / `chatgpt` 关键词或整个 `.ai` 后缀兜底。接入时移除了旧清单中的通用视频、CDN、验证码和证书根域名，避免扩大 AI 分流范围。

显式规则需重新加载对应配置或覆写脚本；补充清单的更新需先发布到远端，再在客户端刷新规则集。独立 AI 覆写仍只负责现有 ChatGPT / Claude / Gemini 入口，不接管其他 AI 服务。

## 策略组展示顺序

Clash 精简配置、Shadowrocket、ACL4SSR 模板和两个转换脚本按“节点控制 → AI 服务 → 常用服务 → 媒体与游戏 → 地区与专线 → 拦截 → 兜底”组织策略组；“漏网之鱼”始终放在策略组列表末尾。转换脚本的可选落地、低倍率和动态地区组保留在对应区域，未启用或没有节点时仍不生成。

三种顺序各自影响不同的行为：策略组声明顺序用于组织界面；组内 `proxies` 候选顺序影响初始选择，故障转移的节点顺序还影响切换优先级；`rules` 顺序决定实际分流的首次命中。展示顺序调整本身只移动策略组声明；下方精简模式会合并服务的出口控制。`policy.json` 的 `services` 是共享候选列表的适用名单，不决定界面排序；`sync:policy` 保留文件里的策略组声明顺序。

更新订阅或重新加载配置后检查展示效果。部分 Mihomo 面板按内置 `GLOBAL` 组的成员顺序展示，客户端自定义排序也可能覆盖配置顺序；若界面仍沿用旧排列，需检查客户端的排序设置及正在加载的配置。参见 [Mihomo 内置策略组文档](https://wiki.metacubex.one/config/proxy-groups/built-in/)。

## 精简分组

Clash 精简配置现有 27 组，Shadowrocket 现有 28 组。GitHub 和 Cloudflare 验证保留独立控制；中转站域名规则保留并固定直连，移除独立策略组。Telegram 统一到“电报消息”，社交站点统一到“社交平台”。两个转换脚本默认启用精简，数量随节点地区及可选功能变化；传入 `compact=false` 可恢复完整分组。`full=true` 仅决定是否包含运行时配置，不代表恢复完整分组。

- OpenAI、Claude、Gemini 共用“人工智能”，默认走“自动选择”测速；移除单独的 AI 故障转移组。Claude 更新下载单独匹配“节点选择”，不跟随 AI 出口。
- Netflix 的域名与 IP 规则独立指向“奈飞节点”，不会跟随“国外媒体”出口；精简 Clash 配置和转换脚本会按现有 204 连通性测速，在 NF、奈飞、解锁或 Netflix 标记的节点中自动选择延迟较低的线路。此测速不验证 Netflix 实际播放或地区解锁状态。
- 推特X、Discord、TikTok 与 Shadowrocket 的 Twitter/Facebook 并入“社交平台”，默认“节点选择”；Cloudflare 验证保留独立分组；Linux.do、OneDrive 共用“节点选择”。OneDrive 的专用规则仍先于微软总规则，微软服务的直连默认值不变。
- Clash 原有的 3 个 Telegram DC 分组删除，DC 专用 IP-ASN/IP-CIDR 规则保留在最前并全部指向“电报消息”，不再为各 DC 单独维护目标测速。
- YouTube Music、油管视频、Shadowrocket 的 YouTube、Spotify、PikPak、Disney+、Max 并入“国外媒体”；Netflix 的域名与 IP 规则独立走“奈飞节点”，并按延迟自动选择带 NF、Netflix、奈飞或解锁标记的线路。Epic 并入“游戏平台”。
- 全球优选、两种全局负载均衡、AI 负载均衡、AI 故障转移、中转站与 Shadowrocket 的 AI 专线入口收起；自动选择、普通故障转移和手动切换保留。“应用净化”并入广告拦截，原净化规则仍生效。
- 奈飞专用节点、国内媒体、微软/苹果、阿里海外、GitHub、Cloudflare 验证、自定义/中转规则和地区选择保留；精简模式的 PT 规则使用内置 `DIRECT`。地区分组只保留香港、台湾、狮城、日本、美国、欧洲和其他地区；韩国、东南亚、土耳其、阿根廷分组删除，其节点并入“其他地区”。“漏网之鱼”仍位于末尾。

精简保留规则内容、规则顺序、下载源与 DNS，只替换合并服务的规则目标、删除重复组并整理候选引用。普通健康检查参数保留。合并的服务不再能通过原有组分别选出口，客户端保存的旧选择也不会自动迁移到目标组。更新后确认“人工智能”、微软和奈飞等保留组的选择。

`policy.json` 的 `groupMerges` 维护合并关系；`scripts/compact-policy.mjs` 同时用于静态配置同步和两个独立转换脚本的内嵌实现。修改后运行 `npm run sync:policy`。独立 `AI分流覆写.js` 面向已有机场订阅，仍提供其专用的四个 AI 入口。

## 测速地址

普通自动选择、故障转移和地区组统一使用 `https://www.gstatic.com/generate_204`，预期状态为 204。AI 现在复用普通“自动选择”的连通性测速；该检测适合检查普通 HTTPS 连通性，但不代表 AI 服务本身可用。

204 测试只证明测速地址可达，不代表 AI 解锁、带宽或持续丢包质量；切换也不会迁移已有 TCP/SSE 连接。Mihomo 使用 HEAD 请求测速，不跟随重定向，请勿改为依赖 GET 返回码的地址。客户端手动测速若统一指定其他地址，会覆盖配置中的目标测速。参数语义参考 [Mihomo 策略组文档](https://wiki.metacubex.one/config/proxy-groups/)。

## 共享策略维护

`policy.json` 集中维护普通服务候选列表、适用服务名称、普通健康检查参数和分组合并关系。修改后运行 `npm run sync:policy`，同步到 Clash 精简配置、Shadowrocket、ACL 模板和两个转换脚本。兼容脚本共享合并关系，仍沿用自己的候选列表及健康检查参数。`npm run check:policy` 只检查同步状态，`npm test` 会先执行此检查。

Clash 配置用 YAML 锚点复用相同的候选列表和健康检查，加载后仍是完整策略组；Shadowrocket 输出其原生的展开格式。主转换脚本内嵌生成的数据，可以继续直接粘贴到客户端使用，无需读取本地 JSON。`npm run gen` 仍输出主转换脚本的完整配置，不代替精简配置的同步命令。

普通服务统一列出现有的自动选择、故障转移、地区、手动选择和直连；转换脚本完整模式还包含两种负载均衡。保留组的原默认出口和奈飞等专用候选保留；Shadowrocket 的 `select` 索引随列表重排，维持保留组的原默认选择。阿里海外补齐候选，但继续默认直连。

AI、国内媒体等专用列表保持独立；AI 出口复用普通“自动选择”，不再额外运行 AI 故障转移的直接节点检查。地区识别表达式保留各客户端现有实现；不改变域名/IP 匹配内容。普通健康检查继续使用原有的 HTTPS Google 204 地址，间隔和超时不变。
