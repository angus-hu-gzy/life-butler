# 拾光管家（Life Butler）

> **在线使用链接**：https://angus-hu-gzy.github.io/life-butler/（手机浏览器打开后可「添加到主屏幕」作为 Web App 使用；Android 强提醒精确闹钟建议用 Capacitor APK）
>
> 功能独立的多模块个人生活管理 App + 跨模块 AI Agent 管家（纯端侧本地优先 · 零后端）

## 核心特性

- **4 个独立分区**：`日程` / `学习` / `备忘` / `管家`（前三个模块断网、不配 Key 也能完整手动使用）。
- **可靠提醒与强闹钟**：单次/重复规则、稍后提醒、普通通知与 Android `SCHEDULE_EXACT_ALARM` 强提醒精确闹钟、重启/回前台自动恢复调度。
- **三层学习规划**：`学习目标 → 阶段里程碑 → 每日任务`，零依赖手写 SVG 进度环与周环比（`↑↓`），支持动态顺延；与 `日程` 模块彻底解耦（学习任务不写入日程列表，`日程` 页顶部提供只读学习摘要条一键跳转 `学习`）。
- **学习进阶（V2.1）**：`学习` 页已内置 **番茄钟专注计时器**（15/25/45/60m + 正向计时 + 柔和到点响铃 + 周环比统计）、**GitHub 式 12 周学习热力图**（零依赖 SVG + 连续学习天数）及 **艾宾浩斯（1/3/7/14 天）间隔复习队列**（任务完成后可一键加入复习）。
- **多模态备忘录**：纯文本/清单/标签/置顶/归档/本地全文搜索（覆盖 OCR 文字）、Android 原生语音速记、拍照/选图本地文件分离存储 + 可选 AI 识图提取。
- **管家与情感陪伴**：
  - 19 个跨模块 Tool Calling，严格执行 **Tier 1（直写 + 可撤销 + 手动编辑冲突检测）** 与 **Tier 2（变更预览先确认）**。
  - 3 种语气预设（`温和陪伴` / `理性教练` [融入 `objective-advisor`] / `轻松好友`）。
  - 3 秒情绪打卡 + 7/14 天零依赖 SVG 趋势回顾 + **晚间复盘三问**。
  - **3 步透明推理卡片** + **「中式轻养生」3~5 分钟微行动库**（含强制非医疗免责声明）+ 静默时段自动 LLM 熔断。
  - 可开关的 **`FatFishPet` 小橘猫陪伴桌宠**（迁移自 `mindmate-health`，默认仅在管家页显示，支持贴边收起）。
  - **心理危机安全兜底**：命中高危表达立即暂停全部工具调用并给出 12356 / 120 / 110 援助信息。

## 本地运行与调试（PC 浏览器）

> Windows PowerShell 若限制了 `npm.ps1`，请使用 `npm.cmd` / `npx.cmd`。

```powershell
npm.cmd install
npm.cmd run dev        # 浏览器打开 http://localhost:5173 调试全部 4 个 Tab
npm.cmd test           # 运行 Vitest 单元测试
npm.cmd run build      # 类型检查（vue-tsc -b）+ 生产构建
```

## Android 打包指引

```powershell
npm.cmd run build
npx.cmd cap sync android
npx.cmd cap open android   # 在 Android Studio 中连接真机运行或打包 APK
```

### 国产 Android 机型提醒可靠性建议
在系统设置中为「拾光管家」开启：
1. **通知权限** 与 **闹钟和提醒（精确闹钟）权限**（Android 12+）。
2. **电池策略设为「无限制 / 允许后台高耗电」** 与 **允许自启动**（小米 / 华为 / OPPO / Vivo 常见省电拦截）。

## BYOK 模型与备份说明
- 在右上角 **「设置 → AI 模型配置」** 中填写 OpenAI 兼容的 `Base URL`、`API Key` 与模型名（支持 DeepSeek、通义千问、智谱 GLM、Gemini、OpenAI、自定义/Ollama）。
- 若主力模型为纯文本（如 DeepSeek），可在下方开启 **「可选独立识图模型」** 用于图片备忘 OCR。
- 所有业务数据与图片仅保存在设备本地；在 **「设置 → 数据备份与迁移」** 可导出 ZIP 备份包（**默认不含 API Key**），支持合并/覆盖导入迁移。

## 相关文档
- 产品规格：[spec.md](./spec.md)
- 技术架构：[architecture.md](./architecture.md)
- 任务清单：[tasks.md](./tasks.md)

> 非医疗声明：仅作日常健康生活方式与自我调节参考，不构成医疗诊断或治疗建议。
