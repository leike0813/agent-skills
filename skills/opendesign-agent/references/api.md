# daemon HTTP API 清单

本文件列出本机 OpenDesign daemon 实际暴露的 HTTP 端点，供 agent 在 CLI 未覆盖时查表调用。

- 清单版本：OpenDesign `0.27.4`（核验日期 `2026-12-16`）。机器可读版本见 `assets/api-inventory.json`，两者由同一份数据生成。
- 核验方式：候选路径来自公开仓库 `nexu-io/open-design` 的 `apps/daemon/src` 路由注册语句；每条路径在本机 daemon 上用 `OPTIONS` 核验存在性与允许方法；流式与二进制标记来自源码处理器特征与路径形态。
- 重新核验：`node "<skill-root>\scripts\probe-api.mjs"`（只发 `OPTIONS`，不改 daemon 状态）。有差异时先读报告，再决定是否用 `--write` 更新清单。
- 版本漂移：`node "<skill-root>\scripts\od.mjs" info --json` 的 `version` 与清单版本不同，就先重新核验。

## 怎么用这份清单

1. 先确认 CLI 是否覆盖：`node $od cli --help` 与 `references/cli-api.md`。CLI 能做的事不要用原始 API。
2. 查表得到路径、方法与类别。只读（GET、HEAD、OPTIONS）可直接执行。
3. 写入（POST、PUT、PATCH、DELETE）发送前必须向用户展示方法、路径与完整请求体，取得明确同意后再发。
4. 请求体字段只能来自 CLI `--help`、OpenDesign 文档、公开源码或用户；本文件没有写字段的端点一律按“字段未核验”处理，不要按路径名拼装。
5. 清单里没有的路径：先 `node $od api OPTIONS <path>` 核验，只使用返回的允许方法，并把它当作未核验端点。

字段含义：

| 列 | 含义 |
| --- | --- |
| 方法 | 本机 `OPTIONS` 返回的 `Allow` |
| 类别 | `read` 只有 GET/HEAD/OPTIONS；`write` 含 POST/PUT/PATCH/DELETE |
| 流式 | `是` 响应不会一次性返回，用 `--stream` 读；`?` 未核验 |
| 二进制 | `是` 用 `--out <path>` 落盘；`?` 未核验 |
| 备注 | `splat` 末段通配；`wildcard` 兜底路由；`源码未匹配` 表示本机有响应但公开源码里没找到注册语句；`源码方法` 表示公开源码注册了本机 `Allow` 之外的方法 |

## 常用能力域说明

### 应用设置（app-config）

- `GET /api/app-config`：读取当前应用设置。
- `PUT /api/app-config`：**部分合并**，只改变请求体里出现的键，其余保持不变；不在白名单里的键会被忽略。
- 可写键（来源：公开源码 `apps/daemon/src/app-config.ts` 的 `ALLOWED_KEYS`）：`onboardingCompleted`、`agentId`、`agentModels`、`agentCliEnv`、`agentCliEnvIntent`、`skillId`、`designSystemId`、`disabledSkills`、`disabledDesignSystems`、`installationId`、`telemetry`、`privacyDecisionAt`、`allowSilentUpdates`、`orbit`、`customInstructions`、`projectLocations`、`defaultProjectLocationId`、`odNextStrategyMode`、`recentLinkedDirs`。
- `agentModels` 的值形如 `{"<agentId>": {"model": "...", "reasoning": "...", "serviceTier": "..."}}`（来源：同文件 `AGENT_MODEL_KEYS`）。
- `odNextStrategyMode` 只接受 `"off"`、`"observe"`、`"active"` 或 `null`，其他值会报错（来源：同文件 `assertWritableControlValues`）。
- 不要动与请求无关的字段；遥测（`telemetry`）、`agentCliEnv`、`installationId` 属于用户隐私与安装标识，除非用户明确要求，否则不修改。
- 写入前先 `GET` 读当前值，逐字段展示当前值与目标值，取得同意后只发送要改的字段。

```powershell
node $od api GET /api/app-config
# 写入前把请求体写进文件，确认后发送：
node $od api PUT /api/app-config --body "@.od-work\app-config.json"
```

### 事件流与流式端点

- 表中“流式 = 是”的端点要用 `--stream` 读取；默认模式会等到响应结束并套用 30 秒超时。
- 实测 `GET /api/memory/events`、`GET /api/library/events` 返回 `text/event-stream`；`GET /api/workspace/events` 需要 workspace 请求头，否则返回 `WORKSPACE_CONTEXT_REQUIRED`。
- `/api/proxy/<provider>/stream` 与 `/api/runs/:id/agui` 是模型代理与 run 事件通道，可能长时间不结束；放后台运行，由调用方决定何时结束。
- `GET /api/agents` 也不会立刻返回完整响应（实测 4 秒内无响应头），需要 `--stream` 或更长 `--timeout`。

### 二进制与文件端点

- 表中“二进制 = 是”的端点用 `--out <path>` 落盘，不要打印到终端；`--out` 会在 stdout 报告写入路径与字节数。
- 末段为 `*splat` 的资源路由（插件资产、技能资产）按二进制处理。
- 兜底路由 `/api/*`、`/api/:path*`、`/api/tools/*` 会响应任意同前缀路径，不能当作“该路径存在”的证据。

### CLI 已覆盖的能力域

projects、files、run、conversation、chat、comment、export、lint、mcp、skill、plugin、automation、memory、tools、media 的大部分日常操作都有 od CLI 子命令，命令表见 `references/cli-api.md`。只有 CLI 未覆盖或无法表达所需参数时才用原始 API。

### 能力域速查

| 能力域 | CLI 覆盖 | 注意事项 |
| --- | --- | --- |
| projects | `project list/info/create/duplicate/import/delete/share/handoff ...` | `GET /api/projects` 只列未绑定 workspace 的项目；`/api/projects/:id/events` 流式；`/api/projects/:id/archive` 二进制 |
| runs | `run start/info/list/watch/steer/continue/cancel/...` | 事件流优先用 `cli run watch`；`/api/runs/:id/events`、`/api/runs/:id/agui` 流式 |
| plugins | `plugin list/info/install/uninstall/apply/doctor/replay/trust` | `/api/plugins/events` 流式；`/api/plugins/:id/asset/*splat` 二进制；`upload-zip`、`upload-folder`、`share-project` 会写入或外发 |
| memory | `memory tree list/view/edit/move` | `/api/memory/events` 流式（实测 `text/event-stream`）；其余写入端点字段未核验 |
| workspace | 无专用 CLI | `/api/workspace/directory` 取 `workspaceId` 与 `workspaceMemberId`；`/api/workspace/events` 需要 workspace 请求头；`billing/checkout`、`invite` 涉及付费与成员邀请，必须先确认 |
| design-systems | `tools design-systems read`、`project create-design-system` | `/api/design-systems/:id/archive` 二进制；`import/*`、`install`、`generation-jobs` 为写入，字段未核验 |
| automation | `automation list/get/create/update/run/runs/pause/resume/delete` | 写入端点字段未核验，优先用 CLI |
| deploy | 无 CLI | `/api/deploy/config` 为写入、`/api/deploy/cloudflare-pages/zones` 为读取；字段未核验，可能涉及外部服务配置 |
| media | `media generate/scaffold/reference/compare/stock-search` | `/api/media/config` 为写入；`/api/media/tasks/:id/wait` 会等待任务完成；字段未核验 |
| mcp | `mcp`、`mcp install` | `/api/mcp/install-info` 读启动配置；`/api/mcp/install/<agent>` 与 `oauth/*` 会写配置或发起外部授权 |
| app-config | 无 CLI | 见上文“应用设置” |

### 请求体字段未核验的写入端点

除上面的 `/api/app-config` 外，本清单**没有**为写入端点记录请求体字段。使用前按下列顺序确认字段来源：

1. `node $od cli <子命令> --help`（CLI 已封装的写入优先走 CLI）。
2. OpenDesign 文档或公开源码中对应路由的处理器。
3. 用户提供的确切字段与取值。

三者都拿不到时，停下来向用户说明缺少什么，不要凭路径名拼装请求体。

<!-- api-table:start -->
## 全量端点表

共 363 条：只读 137 条、写入 226 条；流式 29 条、二进制 11 条。

### (wildcard)（2 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/:path*` | GET, HEAD | read | ? | ? | wildcard；源码未匹配 |
| `/api/*` | GET, HEAD | read | ? | ? | wildcard |

### active（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/active` | GET, HEAD, POST | write | ? | ? | 源码未匹配 |

### agents（3 条，写 2 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/agents` | GET, HEAD | read | 是 | 否 |  |
| `/api/agents/:agentId/companion/install` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/agents/:agentId/oauth-launch` | GET, HEAD, POST | write | 否 | 否 |  |

### amr（2 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/amr/models` | GET, HEAD | read | 否 | 否 |  |
| `/api/amr/web-intent` | GET, HEAD, POST | write | 否 | 否 |  |

### analytics（4 条，写 3 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/analytics/config` | GET, HEAD | read | 否 | 否 |  |
| `/api/analytics/input-checkpoint` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/analytics/mcp/context` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/analytics/mcp/event` | GET, HEAD, POST | write | 否 | 否 |  |

### app-config（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/app-config` | GET, HEAD, PUT | write | 否 | 否 |  |

### applied-plugins（5 条，写 2 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/applied-plugins` | GET, HEAD | read | 否 | 否 |  |
| `/api/applied-plugins/:snapshotId` | GET, HEAD | read | 否 | 否 |  |
| `/api/applied-plugins/:snapshotId/canon` | GET, HEAD | read | 否 | 否 |  |
| `/api/applied-plugins/export` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/applied-plugins/prune` | GET, HEAD, POST | write | 否 | 否 |  |

### artifacts（2 条，写 2 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/artifacts/lint` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/artifacts/save` | GET, HEAD, POST | write | 否 | 否 |  |

### asset-cache（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/asset-cache` | GET, HEAD | read | 否 | 否 |  |

### atoms（2 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/atoms` | GET, HEAD | read | 否 | 否 |  |
| `/api/atoms/:id` | GET, HEAD | read | 否 | 否 |  |

### attribution（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/attribution/bridge-url` | GET, HEAD, POST | write | 否 | 否 |  |

### automation-ingestions（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/automation-ingestions` | GET, HEAD, POST | write | 否 | 否 |  |

### automation-proposals（4 条，写 3 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/automation-proposals` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/automation-proposals/:id` | GET, HEAD | read | 否 | 否 |  |
| `/api/automation-proposals/:id/apply` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/automation-proposals/:id/reject` | GET, HEAD, POST | write | 否 | 否 |  |

### automation-source-packets（2 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/automation-source-packets` | GET, HEAD | read | 否 | 否 |  |
| `/api/automation-source-packets/:id` | GET, HEAD | read | 否 | 否 |  |

### automation-templates（2 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/automation-templates` | GET, HEAD | read | 否 | 否 |  |
| `/api/automation-templates/:id` | GET, HEAD | read | 否 | 否 |  |

### brands（8 条，写 7 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/brands` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/brands/:id` | DELETE, GET, HEAD | write | 否 | 否 |  |
| `/api/brands/:id/cancel-extraction` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/brands/:id/continue-extraction` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/brands/:id/extract-from-html` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/brands/:id/finalize` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/brands/:id/logo` | GET, HEAD | read | 否 | 是 |  |
| `/api/brands/:id/preview` | GET, HEAD, POST | write | 否 | 否 |  |

### chat（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/chat` | GET, HEAD, POST | write | 否 | 否 |  |

### codex-pets（3 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/codex-pets` | GET, HEAD | read | 否 | 否 |  |
| `/api/codex-pets/:id/spritesheet` | GET, HEAD | read | 否 | 是 |  |
| `/api/codex-pets/sync` | GET, HEAD, POST | write | 否 | 否 |  |

### community（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/community/discord` | GET, HEAD | read | 否 | 否 |  |

### craft（2 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/craft` | GET, HEAD | read | 否 | 否 |  |
| `/api/craft/:id` | GET, HEAD | read | 否 | 否 |  |

### critique（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/critique/conformance` | GET, HEAD | read | 否 | 否 |  |

### daemon（5 条，写 3 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/daemon/db` | GET, HEAD | read | 否 | 否 |  |
| `/api/daemon/db/vacuum` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/daemon/db/verify` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/daemon/shutdown` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/daemon/status` | GET, HEAD | read | 否 | 否 |  |

### deploy（2 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/deploy/cloudflare-pages/zones` | GET, HEAD | read | 否 | 否 |  |
| `/api/deploy/config` | GET, HEAD, PUT | write | 否 | 否 |  |

### design-systems（20 条，写 12 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/design-systems` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/design-systems/:id` | DELETE, GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/design-systems/:id/archive` | GET, HEAD | read | 否 | 是 |  |
| `/api/design-systems/:id/file` | GET, HEAD | read | 否 | 否 |  |
| `/api/design-systems/:id/files` | GET, HEAD | read | 否 | 否 |  |
| `/api/design-systems/:id/preview` | GET, HEAD | read | 否 | 否 |  |
| `/api/design-systems/:id/revision-jobs` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/design-systems/:id/revisions` | GET, HEAD | read | 否 | 否 |  |
| `/api/design-systems/:id/revisions/:revisionId` | GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/design-systems/:id/showcase` | GET, HEAD | read | 否 | 否 |  |
| `/api/design-systems/:id/static` | GET, HEAD | read | 否 | 否 |  |
| `/api/design-systems/:id/sync-assets` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/design-systems/:id/token-contract/rebuild-jobs` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/design-systems/:id/workspace` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/design-systems/generation-jobs` | DELETE, GET, HEAD, PATCH, POST | write | 否 | 否 |  |
| `/api/design-systems/generation-jobs/:jobId` | GET, HEAD | read | 否 | 否 |  |
| `/api/design-systems/import/github` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/design-systems/import/local` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/design-systems/import/shadcn` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/design-systems/install` | DELETE, GET, HEAD, PATCH, POST | write | 否 | 否 |  |

### design-templates（2 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/design-templates` | GET, HEAD | read | 否 | 否 |  |
| `/api/design-templates/:id` | GET, HEAD | read | 否 | 否 |  |

### diagnostics（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/diagnostics/amr-terminal-reports` | GET, HEAD | read | 否 | 否 |  |

### dialog（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/dialog/open-folder` | GET, HEAD, POST | write | 否 | 否 |  |

### dir-exists（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/dir-exists` | GET, HEAD, POST | write | 否 | 否 |  |

### editors（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/editors` | GET, HEAD | read | 否 | 否 |  |

### github（2 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/github/open-design` | GET, HEAD | read | 否 | 否 |  |
| `/api/github/open-design/releases/latest` | GET, HEAD | read | 否 | 否 |  |

### health（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/health` | GET, HEAD | read | 否 | 否 |  |

### import（2 条，写 2 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/import/claude-design` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/import/folder` | GET, HEAD, POST | write | 否 | 否 |  |

### integrations（8 条，写 5 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/integrations/vela/analytics-entry` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/integrations/vela/analytics-profile` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/integrations/vela/login` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/integrations/vela/login/cancel` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/integrations/vela/logout` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/integrations/vela/message-center-public/messages` | GET, HEAD | read | 否 | 否 |  |
| `/api/integrations/vela/status` | GET, HEAD | read | 否 | 否 |  |
| `/api/integrations/vela/wallet` | GET, HEAD | read | 否 | 否 |  |

### library（14 条，写 7 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/library/assets` | GET, HEAD | read | 否 | 否 |  |
| `/api/library/assets/:id` | DELETE, GET, HEAD | write | 否 | 否 |  |
| `/api/library/assets/:id/apply` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/library/assets/:id/edit-as-page` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/library/assets/:id/element` | GET, HEAD | read | 否 | 否 |  |
| `/api/library/assets/:id/figma` | GET, HEAD | read | 否 | 否 |  |
| `/api/library/assets/:id/raw` | GET, HEAD | read | 否 | 是 |  |
| `/api/library/clipper-probe` | GET, HEAD | read | 否 | 否 |  |
| `/api/library/connection` | GET, HEAD | read | 否 | 否 |  |
| `/api/library/events` | GET, HEAD | read | 是 | 否 |  |
| `/api/library/ingest` |  | write | 否 | 否 | 源码方法 OPTIONS,POST |
| `/api/library/pair` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/library/pair/confirm` |  | write | 否 | 否 | 源码方法 OPTIONS,POST |
| `/api/library/sync` | GET, HEAD, POST | write | 否 | 否 |  |

### live-artifacts（5 条，写 2 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/live-artifacts` | GET, HEAD | read | 否 | 否 |  |
| `/api/live-artifacts/:artifactId` | DELETE, GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/live-artifacts/:artifactId/preview` |  | read | 否 | 否 | 源码方法 GET,OPTIONS |
| `/api/live-artifacts/:artifactId/refresh` |  | write | 否 | 否 | 源码方法 OPTIONS,POST |
| `/api/live-artifacts/:artifactId/refreshes` | GET, HEAD | read | 否 | 否 |  |

### marketplaces（5 条，写 4 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/marketplaces` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/marketplaces/:id` | DELETE, GET, HEAD | write | 否 | 否 |  |
| `/api/marketplaces/:id/plugins` | GET, HEAD | read | 否 | 否 |  |
| `/api/marketplaces/:id/refresh` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/marketplaces/:id/trust` | GET, HEAD, POST | write | 否 | 否 |  |

### mcp（8 条，写 4 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/mcp/install-info` | GET, HEAD | read | 否 | 否 |  |
| `/api/mcp/install/codex` | DELETE, GET, HEAD, POST | write | 否 | 否 |  |
| `/api/mcp/install/codex/status` | GET, HEAD | read | 否 | 否 |  |
| `/api/mcp/oauth/callback` | GET, HEAD | read | 否 | 否 |  |
| `/api/mcp/oauth/disconnect` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/mcp/oauth/start` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/mcp/oauth/status` | GET, HEAD | read | 否 | 否 |  |
| `/api/mcp/servers` | GET, HEAD, PUT | write | 否 | 否 |  |

### media（6 条，写 2 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/media/config` | GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/media/models` | GET, HEAD | read | 否 | 否 |  |
| `/api/media/providers/aihubmix/models` | GET, HEAD | read | 否 | 否 |  |
| `/api/media/providers/elevenlabs/voices` | GET, HEAD | read | 否 | 否 |  |
| `/api/media/providers/vela/models` | GET, HEAD | read | 否 | 否 |  |
| `/api/media/tasks/:id/wait` | GET, HEAD, POST | write | 否 | 否 |  |

### memory（16 条，写 16 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/memory` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/memory/:id` | DELETE, GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/memory/config` | DELETE, GET, HEAD, PATCH, PUT | write | 是 | 否 |  |
| `/api/memory/connectors/extract` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/memory/connectors/suggest` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/memory/events` | DELETE, GET, HEAD, PUT | write | 是 | 否 |  |
| `/api/memory/extract` | DELETE, GET, HEAD, POST, PUT | write | 否 | 否 |  |
| `/api/memory/extractions` | DELETE, GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/memory/extractions/:id` | DELETE, GET, HEAD | write | 否 | 否 |  |
| `/api/memory/index` | DELETE, GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/memory/rules/suggest` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/memory/system-prompt` | DELETE, GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/memory/tree` | DELETE, GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/memory/tree/:id` | GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/memory/verifications` | DELETE, GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/memory/verifications/:id` | DELETE, GET, HEAD | write | 否 | 否 |  |

### metrics（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/metrics` | GET, HEAD | read | 否 | 否 |  |

### observability（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/observability/event` | GET, HEAD, POST | write | 否 | 否 |  |

### orbit（2 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/orbit/run` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/orbit/status` | GET, HEAD | read | 否 | 否 |  |

### plugins（22 条，写 13 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/plugins` | GET, HEAD | read | 否 | 否 |  |
| `/api/plugins/:id` | GET, HEAD | read | 否 | 否 |  |
| `/api/plugins/:id/apply` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/:id/apply-local` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/:id/asset/*splat` | GET, HEAD | read | 否 | 是 | splat |
| `/api/plugins/:id/doctor` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/:id/duplicate-project` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/:id/example/:name` | GET, HEAD | read | 否 | 否 |  |
| `/api/plugins/:id/preview` | GET, HEAD | read | 否 | 否 |  |
| `/api/plugins/:id/share-project` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/:id/trust` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/:id/uninstall` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/:id/upgrade` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/events` | GET, HEAD | read | 是 | 否 |  |
| `/api/plugins/events/purge` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/plugins/events/snapshot` | GET, HEAD | read | 是 | 否 |  |
| `/api/plugins/events/stats` | GET, HEAD | read | 是 | 否 |  |
| `/api/plugins/install` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/share-tasks/:id/wait` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/stats` | GET, HEAD | read | 否 | 否 |  |
| `/api/plugins/upload-folder` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/plugins/upload-zip` | GET, HEAD, POST | write | 否 | 否 |  |

### preview（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/preview/isolation` | GET, HEAD | read | 否 | 否 |  |

### project-locations（2 条，写 2 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/project-locations` | GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/project-locations/scan` | GET, HEAD, POST | write | 否 | 否 |  |

### projects（96 条，写 69 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/projects` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id` | DELETE, GET, HEAD, PATCH | write | 是 | 否 |  |
| `/api/projects/:id/archive` | GET, HEAD | read | 否 | 是 |  |
| `/api/projects/:id/archive/batch` | GET, HEAD, POST | write | 否 | 是 |  |
| `/api/projects/:id/browser-sessions` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/browser-sessions/:sessionId` | DELETE, GET, HEAD | write | 否 | 否 |  |
| `/api/projects/:id/chat-artifact-snapshots/:sid` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/chat-artifact-snapshots/:sid/content` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/chat-artifact-snapshots/:sid/thumbnail` | GET, HEAD | read | 否 | 是 |  |
| `/api/projects/:id/collab/bootstrap` | GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/projects/:id/collab/changed` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/collab/publish` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/collab/pull` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/collab/status` | GET, HEAD | read | 是 | 否 |  |
| `/api/projects/:id/collab/sync-intent` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/collab/update` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/comment-sync-state` | GET, HEAD, POST | write | ? | ? | 源码未匹配 |
| `/api/projects/:id/comments/align` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/comments/read` | GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/projects/:id/conversations` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid` | DELETE, GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid/comments` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid/comments/:commentId` | DELETE, GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid/comments/:commentId/anchor` | GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid/comments/:commentId/reorder` | GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid/comments/pull` | DELETE, GET, HEAD, PATCH, POST | write | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid/messages` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid/messages/:mid` | GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/projects/:id/conversations/:cid/messages/:mid/artifacts` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/deploy` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/deploy/preflight` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/deployments` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/deployments/:deploymentId/check-link` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/design-system-copy` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/design-system-package-audit` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/design-token-suggestions` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/duplicate` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/events` | GET, HEAD | read | 是 | 否 |  |
| `/api/projects/:id/export` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/export/*splat` | GET, HEAD | read | 否 | 否 | splat |
| `/api/projects/:id/export/html` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/export/image` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/export/manifest` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/export/pdf` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/export/pdf-image` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/export/pptx` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/figma/import` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/files` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/files/:filename` | DELETE, GET, HEAD | write | 否 | 否 |  |
| `/api/projects/:id/files/:name/preview` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/files/rename` | DELETE, GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/finalize/:provider` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/folders` | DELETE, GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/handoff` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/media/generate` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/media/hyperframes/scaffold` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/media/motion-compare` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/media/motion-reference` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/media/stock-search` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/media/tasks` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/open-in` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/plugin-candidates` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/plugin-candidates/:candidateId/dismiss` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/plugin-candidates/:candidateId/draft` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/plugin-candidates/:candidateId/share-tasks` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/plugins/contribute-open-design` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/plugins/install-folder` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/plugins/publish-github` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/plugins/share-tasks` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/presence` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/presence/heartbeat` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/presence/leave` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/preview-url` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/preview/:scope/renew` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/scenario/restore-automatic` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/search` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/share-state` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:id/submissions` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/tabs` | GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/projects/:id/terminals` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/terminals/:tid` | DELETE, GET, HEAD | write | 否 | 否 |  |
| `/api/projects/:id/terminals/:tid/kill` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/terminals/:tid/resize` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/terminals/:tid/stdin` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/terminals/:tid/stream` | GET, HEAD | read | 是 | 否 |  |
| `/api/projects/:id/upload` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/working-dir` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:id/workspace-artifacts/:aid` | GET, HEAD | read | 是 | 是 |  |
| `/api/projects/:id/workspace-scope` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:param/raw` | GET, HEAD | read | ? | 是 | 源码未匹配 |
| `/api/projects/:projectId/applied-plugins` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:projectId/critique/:runId/artifact` | GET, HEAD | read | 是 | 否 |  |
| `/api/projects/:projectId/critique/:runId/interrupt` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:projectId/genui` | GET, HEAD | read | 否 | 否 |  |
| `/api/projects/:projectId/genui/:surfaceId/revoke` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/projects/:projectId/genui/prefill` | GET, HEAD, POST | write | 否 | 否 |  |

### prompt-templates（2 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/prompt-templates` | GET, HEAD | read | 否 | 否 |  |
| `/api/prompt-templates/:surface/:id` | GET, HEAD | read | 否 | 否 |  |

### provider（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/provider/models` | GET, HEAD, POST | write | 否 | 否 |  |

### proxy（8 条，写 8 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/proxy/:provider/stream` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/proxy/aihubmix/stream` | GET, HEAD, POST | write | 是 | ? | 源码未匹配 |
| `/api/proxy/anthropic/stream` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/proxy/azure/stream` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/proxy/google/stream` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/proxy/ollama/stream` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/proxy/openai/stream` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/proxy/senseaudio/stream` | GET, HEAD, POST | write | 是 | ? | 源码未匹配 |

### public-file-stops（2 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/public-file-stops` | GET, HEAD | read | 否 | 否 |  |
| `/api/public-file-stops/retry` | GET, HEAD, POST | write | 否 | 否 |  |

### ready（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/ready` | GET, HEAD | read | 否 | 否 |  |

### recent-dirs（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/recent-dirs` | GET, HEAD | read | 否 | 否 |  |

### research（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/research/search` | GET, HEAD, POST | write | 否 | 否 |  |

### routines（5 条，写 4 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/routines` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/routines/:id` | DELETE, GET, HEAD, PATCH | write | 否 | 否 |  |
| `/api/routines/:id/run` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/routines/:id/runs` | GET, HEAD | read | 否 | 否 |  |
| `/api/routines/:id/runs/:runId/crystallize` | GET, HEAD, POST | write | 否 | 否 |  |

### run-notices（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/run-notices` | GET, HEAD | read | 否 | 否 |  |

### runs（15 条，写 6 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/runs` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/runs/:id` | GET, HEAD | read | 否 | 否 |  |
| `/api/runs/:id/agui` | GET, HEAD | read | 是 | 否 |  |
| `/api/runs/:id/cancel` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/runs/:id/events` | GET, HEAD | read | 是 | 否 |  |
| `/api/runs/:id/feedback` | GET, HEAD, POST | write | 是 | 否 |  |
| `/api/runs/:id/result-package` | GET, HEAD | read | 否 | 否 |  |
| `/api/runs/:id/steer` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/runs/:runId/devloop-iterations` | GET, HEAD | read | 否 | 否 |  |
| `/api/runs/:runId/genui` | GET, HEAD | read | 否 | 否 |  |
| `/api/runs/:runId/genui/:surfaceId` | GET, HEAD | read | 否 | 否 |  |
| `/api/runs/:runId/genui/:surfaceId/respond` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/runs/:runId/replay` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/runs/active-count` | GET, HEAD | read | 否 | 否 |  |
| `/api/runs/by-plugin-workflow/:workflowId` | GET, HEAD | read | 否 | 否 |  |

### skills（7 条，写 3 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/skills` | GET, HEAD | read | 否 | 否 |  |
| `/api/skills/:id` | DELETE, GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/skills/:id/assets/*splat` | GET, HEAD | read | 否 | 是 | splat |
| `/api/skills/:id/example` | GET, HEAD | read | 否 | 否 |  |
| `/api/skills/:id/files` | GET, HEAD | read | 否 | 否 |  |
| `/api/skills/import` | DELETE, GET, HEAD, POST, PUT | write | 否 | 否 |  |
| `/api/skills/install` | DELETE, GET, HEAD, POST, PUT | write | 否 | 否 |  |

### social-share（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/social-share` | GET, HEAD, POST | write | 否 | 否 |  |

### strategies（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/strategies/od-next/rollout` | GET, HEAD | read | 否 | 否 |  |

### system（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/system/open-external` | GET, HEAD, POST | write | 否 | 否 |  |

### templates（2 条，写 2 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/templates` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/templates/:id` | DELETE, GET, HEAD | write | 否 | 否 |  |

### test（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/test/connection` | GET, HEAD, POST | write | 否 | 否 |  |

### tools（10 条，写 8 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/tools/*` | GET, HEAD | read | ? | ? | wildcard；源码未匹配 |
| `/api/tools/deliverable-syntax/check` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/tools/design-systems/read` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/tools/library/apply` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/tools/library/search` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/tools/live-artifacts/create` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/tools/live-artifacts/list` | GET, HEAD | read | 否 | 否 |  |
| `/api/tools/live-artifacts/refresh` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/tools/live-artifacts/update` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/tools/media/generate` | GET, HEAD, POST | write | 否 | 否 |  |

### upload（1 条，写 1 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/upload` | GET, HEAD, POST | write | 否 | 否 |  |

### version（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/version` | GET, HEAD | read | 否 | 否 |  |

### whats-new（1 条，写 0 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/whats-new` | GET, HEAD | read | 否 | 否 |  |

### workspace（16 条，写 8 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/workspace/active` | GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/workspace/billing` | GET, HEAD | read | 否 | 否 |  |
| `/api/workspace/billing/catalog` | GET, HEAD | read | 否 | 否 |  |
| `/api/workspace/billing/checkout` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/workspace/billing/interests/:clientId` | DELETE, GET, HEAD, PUT | write | 否 | 否 |  |
| `/api/workspace/billing/preflight` | GET, HEAD | read | 否 | 否 |  |
| `/api/workspace/billing/request-concurrency` | GET, HEAD | read | 否 | 否 |  |
| `/api/workspace/context` | GET, HEAD, PUT | write | 是 | 否 |  |
| `/api/workspace/directory` | GET, HEAD | read | 否 | 否 |  |
| `/api/workspace/events` | GET, HEAD | read | 是 | 否 |  |
| `/api/workspace/invite` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/workspace/invite/continue` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/workspace/members` | GET, HEAD | read | 否 | 否 |  |
| `/api/workspace/projects/team` | GET, HEAD | read | 否 | 否 |  |
| `/api/workspace/resources/:kind/:id/copy-check` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/workspace/resources/:kind/:id/state` | GET, HEAD, PUT | write | 否 | 否 |  |

### workspaces（4 条，写 3 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/workspaces/:workspaceId/projects` | GET, HEAD | read | 否 | 否 |  |
| `/api/workspaces/:workspaceId/projects/:projectId/move` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/workspaces/:workspaceId/projects/batch-delete` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/workspaces/:workspaceId/projects/batch-move` | GET, HEAD, POST | write | 否 | 否 |  |

### xai（6 条，写 5 条）

| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `/api/xai/auth/status` | GET, HEAD | read | 否 | 否 |  |
| `/api/xai/oauth/cancel` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/xai/oauth/complete` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/xai/oauth/disconnect` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/xai/oauth/start` | GET, HEAD, POST | write | 否 | 否 |  |
| `/api/xai/search` | GET, HEAD, POST | write | 否 | 否 |  |

## 无法确认的路径

这些路径在本机返回响应，但同前缀下追加随机后缀的对照路径返回相同结果，无法确认它们是独立路由（可能是兜底路由或提取伪路径）。使用前必须单独核验，并按未核验端点处理。

- `/api/integrations/vela/api-proxy`
- `/api/integrations/vela/message-center`
- `/api/integrations/vela/message-center-public`
- `/api/integrations/vela/referral-account`
- `/api/integrations/vela/referral-summary`
- `/api/plugins/:p/asset/:p:p`
- `/api/projects/:p/preview/:p/:p`
- `/api/skills/:p/assets/`
- `/api/v1/`
- `/api/v1/collab/sync-digest`
- `/api/v1/me`
- `/api/v1/message-center:p:p`
- `/api/v1/referrals/me`
- `/api/v1/touchpoints:p`
- `/api/v1/touchpoints/runtime:p`
- `/api/v1/workspaces`
- `/api/workspace/:p`

## main 分支有、本机没有的路径

这些路径出现在公开仓库 main 分支的路由注册里，但本机 0.27.4 上不存在。升级后用 `probe-api.mjs` 复核，当前版本不要调用。

- `/api/connectors`
- `/api/connectors/:connectorId`
- `/api/connectors/:connectorId/authorization/cancel`
- `/api/connectors/:connectorId/connect`
- `/api/connectors/:connectorId/connection`
- `/api/connectors/auth-configs/prepare`
- `/api/connectors/composio/config`
- `/api/connectors/discovery`
- `/api/connectors/logos/:slug`
- `/api/connectors/oauth/callback/:connectorId`
- `/api/connectors/status`
- `/api/integrations/vela/api-proxy/*splat`
- `/api/integrations/vela/message-center/*splat`
- `/api/objects/authorize`
- `/api/objects/batch`
- `/api/objects/devices/register`
- `/api/tools/connectors/execute`
- `/api/tools/connectors/list`

<!-- api-table:end -->
