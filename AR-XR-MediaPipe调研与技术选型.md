# AR / XR / MediaPipe / 数字人 / WebGPU 调研与技术选型

> 调研时间：2026-07 ｜ 目标：Viz Lab 平台下一阶段技术方向
> 已确认路线调整：云渲染 ❌（无硬件条件）、多人协作 ❌（暂缓）、WebGPU ✅、数字人走纯前端低成本 ✅、新增 AR/XR/MediaPipe 线 ✅

---

## 一、AR / XR 现状（2026）

### 1.1 WebXR 浏览器支持

| 平台 | 支持情况 |
|------|---------|
| Chrome / Edge（桌面 + Android） | ✅ 完整支持（Android 上 ARCore 加持的 AR 模块是主流真机路径） |
| Meta Quest Browser / Samsung Internet | ✅ 原生支持 |
| Safari（macOS / iOS / iPadOS） | ❌ 完全不支持 WebXR |
| Safari（visionOS 2.0+） | ⚠️ 仅 `immersive-vr`，AR 模块未启用 |
| Firefox | ❌ 未实现 |

**结论：浏览器 AR 的唯一主流真机路径是 Android Chrome；iPhone AR 只能靠 USDZ Quick Look 或纯 CV 方案（MindAR）。**[^1^][^2^]

### 1.2 候选库对比

| 库 | 类型 | 费用 | 维护 | 特点 |
|----|------|------|------|------|
| **@react-three/xr v6** | WebXR 封装 | 免费 | ✅ 活跃（2024 全面重写，pmndrs 官方） | `createXRStore` + `<XR>` 三行接入；hit-test / plane detection / anchors / DOM overlay 齐全[^3^] |
| **MindAR** | 纯 CV（不依赖 WebXR） | 免费 | ⚠️ 安静但可用（1.2.x） | 图像识别 AR + 人脸追踪 AR；**iOS Safari 也能跑**，与 three.js 集成成熟 |
| AR.js | 纯 CV | 免费 | ❌ 基本停更 | 被 MindAR 取代，不考虑 |
| 8th Wall / Zappar | 商业平台 | 付费 | 活跃 | 无预算，不考虑 |

### 1.3 选型

- **WebXR（@react-three/xr）**：面向 Android Chrome / Quest 的真机 AR+VR，桌面开发用官方 IWER 模拟器。
- **MindAR**：面向「扫图片出 3D」的图像识别 AR，覆盖 iOS——作为 WebXR 够不到 iOS 的补充。
- 两者互补，都做。

---

## 二、MediaPipe 现状（2026）

### 2.1 @mediapipe/tasks-vision

WASM + GPU delegate 纯浏览器推理，模型可按需从本地/CDN 加载[^4^]：

| Task | 输出 | 我们的用途 |
|------|------|-----------|
| **FaceLandmarker** | 478 个 3D 面部点 + **52 个 ARKit blendshapes** + 头部变换矩阵 | 面部表情驱动数字人 |
| **HandLandmarker** | 双手各 21 个 3D 关键点 | 手势交互、指尖粒子 |
| **PoseLandmarker** | 33 个全身关键点 + 分割掩码 | 火柴人、驱动机器人 |
| **GestureRecognizer** | 预定义手势（👍✌️等） | 手势控制 Demo |
| HolisticLandmarker | 脸+手+姿态一体 | 重型，备选 |
| ImageSegmenter | 像素级分割 | 人像背景替换，备选 |

### 2.2 重要变化：Kalidokit 已废弃

Kalidokit（MediaPipe 关键点 → VRM 姿态解算）官方已标记 deprecated，能力并入 MediaPipe 本体[^5^]。
**现在 FaceLandmarker 直接输出 ARKit blendshapes，可直接灌给 VRM / Ready Player Me 模型的 morph target，无需中间解算库。**

### 2.3 选型

直接用 `@mediapipe/tasks-vision`，不接 Kalidokit。模型文件（.tflite/.task，几 MB）按需动态加载。

---

## 三、数字人低成本方案（替代 Audio2Face）

用户思路验证可行：**3D 模型 + 音素口型 blendshapes 纯前端方案**是 2026 年的成熟路线，Audio2Face 属于离线/服务端重方案，不适合本平台。

### 3.1 候选对比

| 方案 | 形态 | 口型机制 | 中文 | 费用 |
|------|------|---------|------|------|
| **TalkingHead**（met4citizen） | 3D 全身 GLB（Mixamo rig + ARKit/Oculus viseme blendshapes） | 内置 viseme 生成（英/德/法/芬兰/立陶宛），支持 `speakAudio` 外接任意带词级时间戳的 TTS，支持流式 | ❌ 无现成中文模块，但可按附录规范自建 zh 拼音→viseme 模块 | 免费[^6^] |
| **three-vrm v3** | VRM 二次元模型 | VRM 自带 viseme（aa/ih/ou/E/oh），音量/音素驱动 | 需自映射 | 免费，且 v3 已兼容 WebGPURenderer[^7^] |
| **pixi-live2d-display** | 2D Live2D | 音量包络驱动 `ParamMouthOpenY`（够用的粗同步） | 天然无关语言 | 免费，维护偏安静[^8^] |

### 3.2 口型同步的三档精度（由简到繁）

1. **音量包络**（Web Audio AnalyserNode → jawOpen）：零成本，效果"够用"
2. **音素映射**（文本拼音 → Oculus viseme 序列 + TTS 词时间戳）：TalkingHead 架构，效果好
3. **音频实时 viseme 检测**（HeadAudio 模块，AudioWorklet 实时分析）：无需文本

### 3.3 选型

- **主线：TalkingHead + 自建中文 lipsync 模块**（拼音→15 个 Oculus viseme，工作量可控）
- **TTS 来源**：平台已有 audio_generation 能力可生成语音；浏览器内可用 Kokoro（HeadTTS，WebGPU 推理）
- **模型资产**：Ready Player Me 导出的 GLB 天然带 ARKit blendshapes + Mixamo 兼容骨骼，零标注成本——兑现"用户零负担"原则
- **备线**：three-vrm（若要二次元形象）；Live2D 暂不投入

---

## 四、WebGPU 现状（2026）

- **three.js r171（2025-09）起 WebGPURenderer 生产可用**，零配置 + 自动 WebGL2 回退；r183 后处理重写为 RenderPipeline 节点图[^9^][^10^]
- **浏览器支持约 95%**：Chrome/Edge 113+、Firefox 141+/145+、Safari 26+（2026 年 1 月达 Baseline）[^11^]
- **TSL**（Three Shading Language）：一份 JS 节点代码编译出 WGSL + GLSL 双后端[^10^]
- **注意**：手写 GLSL 的 `ShaderMaterial` **不会自动迁移**，需 TSL 重写——我们 Shader Lab 的旧 Demo 保持 WebGL2 不动，新 Demo 用 TSL
- Compute Shader 在粒子/物理场景有 10–100x 提升[^12^]

### 选型

新增 `webgpu` 分类，第一批就是把 GPU Particles（FBO ping-pong）用 compute 重写成百万粒子对照组。

---

## 五、代码示例规划（Demo 矩阵扩展）

> 原则沿用：算法是教学对象→自研+可视化；是工具→用库。模型资产我全量适配（CC0 / Ready Player Me），用户零负担。

### 第一批（无硬件依赖，桌面浏览器即可完整体验）

| # | Demo | 分类 | 技术 | 要点 |
|---|------|------|------|------|
| 1 | **手势追踪交互** | vision（新） | HandLandmarker | 摄像头 21 点 3D 手骨架 + 指尖发射粒子 / 捏合抓取物体；无摄像头时用录制视频流 fallback |
| 2 | **WebGPU Compute 粒子** | webgpu（新） | WebGPURenderer + TSL compute | 与现有 GPU Particles 同场景对照：10 万 FBO vs 100 万 compute，PerfHUD 直接看差距 |
| 3 | **数字人讲解员** | digital-human（新） | TalkingHead + 中文 lipsync 模块 + 音量包络兜底 | RPM 模型，讲解当前 Demo 的技术要点（与 docs 系统打通） |
| 4 | **面部驱动头像** | vision | FaceLandmarker 52 blendshapes | 你的脸驱动头像 morph target，和数字人 Demo 共用模型 |

### 第二批（部分需要真机）

| # | Demo | 分类 | 技术 | 要点 |
|---|------|------|------|------|
| 5 | **WebXR AR 放置** | xr（新） | @react-three/xr | hit-test 检测平面→点击放置机械臂（复用资产）；Android Chrome 真机，桌面 IWER 模拟器开发 |
| 6 | **MindAR 图像识别** | xr | MindAR | 扫一张图片浮出 3D 模型；iOS 也能跑，与 WebXR 路线对比 |
| 7 | **姿态驱动机器人** | vision | PoseLandmarker | 33 点姿态驱动六足行走方向/机械臂，串联 robotics 线 |

### 建议落地顺序

**1 → 2 → 3 → 4**（第一批全桌面可测）→ 5/6/7 看你手边设备情况。

### 工程注意

- headless 验证：MediaPipe 可用静态图片/视频文件代替摄像头输入做自动化验证；WebXR 用 IWER 模拟器
- 包体积：tasks-vision WASM + 模型按需动态 import，不进主 chunk
- TTS：中文 lipsync 模块（拼音→viseme）是本轮唯一需要自研的"算法即教学对象"组件

---

[^1^]: https://www.lambdatest.com/web-technologies/webxr — WebXR Browser Support 2026 Guide
[^2^]: https://www.utsubo.com/blog/frontier-web-apis-2026-production-ready — Frontier Web APIs in 2026
[^3^]: https://pmnd.rs/blog/reintroducing-react-three-xr/ — Reintroducing @react-three/xr v6.1
[^4^]: https://github.com/google-ai-edge/mediapipe-samples-web — MediaPipe Tasks 官方示例集
[^5^]: https://github.com/yeemachine/kalidokit — Kalidokit 官方废弃声明
[^6^]: https://github.com/met4citizen/talkinghead — TalkingHead: real-time lip-sync 3D avatars
[^7^]: https://github.com/pixiv/three-vrm — three-vrm v3（含 WebGPURenderer 兼容）
[^8^]: https://github.com/guansss/pixi-live2d-display — Live2D on Pixi.js
[^9^]: https://app.cinevva.com/guides/playcanvas-vs-threejs — Web 3D Compared (2026)：r171 生产可用
[^10^]: https://cuberoot.me/zh/code/stack/three — three.js 编年：TSL / WebGPU 主路径 / RenderPipeline
[^11^]: https://www.utsubo.com/ja/blog/webgpu-threejs-migration-guide — WebGPU 移行ガイド 2026（浏览器支持表）
[^12^]: https://www.utsubo.com/blog/threejs-best-practices-100-tips — 100 Three.js Tips (2026)

---

## 补充调研（2026-07-20 第二轮）：A-Frame / VRM / 微软 TTS

### A-Frame：不引入主栈

- A-Frame 仍在维护：1.8.0 于 2026-06 发布，追平 three r184、移除 WebVR、修复 WebXR Layers 特性请求 bug[^13^][^14^]
- 但它是 DOM 实体组件框架，自管 three.js 实例，与 React + R3F 架构冲突（两个框架争夺场景图所有权）
- 其 WebXR 能力已被 @react-three/xr 全覆盖；MindAR 官方同时提供 three.js 集成，无需借道 A-Frame
- **结论：不引入平台；仅适合独立快速原型场景**

### VRM：纳入数字人备线

- three-vrm v3：pixiv 官方维护、活跃、兼容 WebGPURenderer[^7^]
- VRM 规范自带 viseme 表情槽（aa/ih/ou/E/oh），FaceLandmarker 52 blendshapes → VRM expression 是标准映射
- R3F 集成：`GLTFLoader + VRMLoaderPlugin`
- **结论：作为数字人二次元形象选项 + vision 分类「面部驱动 VRM 头像」Demo**

### 微软 TTS：数字人一站式首选（但不是唯一有 viseme 的）

- 用户判断基本成立，修正：Amazon Polly 的 speech marks 也输出 viseme 时间戳[^15^]；但 Azure 完整度最高
- Azure 独家优势：实时 viseme 事件 + word boundary + mstts:express-as 情感 SSML + 第一梯队中文神经音色 + 浏览器 JS SDK 活跃维护（1.47，2025-11）[^16^][^17^]
- TalkingHead 原生支持 Azure（mstts WebSocket 通道），viseme 事件直驱口型[^18^]
- F0 免费层：每月 50 万字符神经语音，Demo 够用
- **工程坑（纯静态站 key 不能硬编码）三档方案**：
  1. 用户在 Demo 设置面板粘贴自己的 key（存 localStorage，TalkingHead 官方模式）——推荐
  2. serverless 代理转发（公开发布时）
  3. 零配置兜底：Web Speech API + 自建中文 lipsync 模块 + 音量包络

### 数字人最终技术栈

```
TalkingHead（3D 驱动核心，R3F 封装为 React 组件）
  ├─ 形象：Ready Player Me GLB（写实主线）/ three-vrm VRM（二次元备线）
  ├─ TTS 高配：Azure Speech SDK（viseme 事件直驱，用户自填 key）
  └─ TTS 兜底：Web Speech API + 自建中文拼音→viseme 模块 + 音量包络
```

[^13^]: https://vr.org/articles/aframe-1-8-0-webxr-open-source-june-2026 — A-Frame 1.8.0 Ships (2026-07)
[^14^]: https://github.com/aframevr/aframe/releases — A-Frame Releases
[^15^]: https://docs.aws.amazon.com/polly/latest/dg/speechmarks.html — Amazon Polly Speech Marks（viseme）
[^16^]: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/releasenotes — Azure Speech Release Notes
[^17^]: https://docs.azure.cn/en-us/ai-services/speech-service/releasenotes — Speech SDK 1.47（2025-11）
[^18^]: https://github.com/met4citizen/TalkingHead — TalkingHead（Azure Speech SDK 集成示例）
