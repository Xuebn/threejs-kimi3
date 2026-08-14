# Web 3D Visualization Lab — 详细规划文档

> 版本：v1.0（规划稿）
> 技术栈：**React 18 + Vite + TypeScript + React Three Fiber + Drei + Zustand + Leva + @react-three/postprocessing + @react-three/rapier**
> 定位：可扩展的 3D 场景平台 + 大量 Shader / Effect / Performance Demo（对标：Omniverse 简化版 / Three.js Journey 高级版 / Shadertoy 3D 版）

---

## 0. 设计总原则

1. **平台先行，Demo 插件化**：不做"一页一个效果"的散点集合，所有效果都注册进统一的 Demo Registry，享受统一的画布、参数面板、性能监控、截图能力。
2. **引擎与 UI 解耦**：Three.js 场景逻辑（引擎层）不依赖 React 组件树，React 只负责布局与参数绑定；保证日后可迁移到原生 Three.js 或其他宿主。
3. **一切可调参**：每个 Demo 暴露 schema 化的参数定义（颜色/数值/布尔/枚举/着色器 uniform），由同一套 Leva 面板自动渲染。
4. **性能是功能**：FPS、DrawCalls、Triangles、内存常驻可见；每个 Demo 自带"压力模式"。
5. **渐进交付**：按「架构 → 引擎 → 注册表 → Shader 系统 → 20 个 Demo」的顺序推进，禁止一次性摊大饼。

---

## 1. 平台总体架构

```
┌──────────────────────────────────────────────────────────────────┐
│                        React App (UI Shell)                      │
│  ┌────────┬───────────────────────────────────────┬───────────┐  │
│  │ 侧边导航 │           R3F Canvas 视口             │ 右侧面板    │  │
│  │ (路由)  │   (Dashboard/Editor/Gallery/Lab...)   │ 参数/性能  │  │
│  └────────┴───────────────────────────────────────┴───────────┘  │
├──────────────────────────────────────────────────────────────────┤
│                    Engine Layer (与 React 解耦)                    │
│   SceneEngine │ DemoRegistry │ ShaderSystem │ AssetPipeline      │
│   PerformanceMonitor │ EventBus │ Serializer                     │
├──────────────────────────────────────────────────────────────────┤
│                    Infra / Vendor                                │
│   three │ R3F │ drei │ postprocessing │ rapier │ zustand │ leva  │
└──────────────────────────────────────────────────────────────────┘
```

### 1.1 六大模块与路由

| 路由 | 模块 | 职责 |
|---|---|---|
| `/` | Dashboard 首页 | 平台入口、Demo 精选卡片、最近打开、性能快照 |
| `/editor` | Scene Editor | 拖放组装场景：对象树、属性面板、资产面板、Transform Gizmo、场景序列化 |
| `/gallery` | Demo Gallery | 全部 Demo 的分类索引页（卡片 + 标签 + 搜索） |
| `/gallery/:demoId` | Demo 运行页 | 统一 Demo 容器：画布 + 参数面板 + 性能 HUD + 说明文档 |
| `/shader-lab` | Shader Playground | 类 Shadertoy：GLSL 编辑器 + 实时预览 + uniform 面板 |
| `/performance` | Performance Lab | 基准测试中心：压力按钮、指标图表、自动降级演示 |
| `/assets` | Asset Manager | 模型/贴图/HDRI 资产管理、拖拽上传、格式检查 |

### 1.2 全局布局（Demo/Editor 共用）

- **左侧**：导航栏（图标 + 折叠）；Editor 模式下为场景树 + 资产库双 Tab。
- **中间**：R3F `<Canvas>`，统一配置（相机、色调映射、色彩空间、dpr 策略）。
- **右侧**：上下文面板 —— Demo 参数（Leva）、性能 HUD（常驻）、Shader uniform；Editor 模式下为属性检查器。
- **顶部细条**：当前场景名、视图切换（透视/正交/顶视图）、截图、全屏、重置。

---

## 2. 引擎层设计（核心）

### 2.1 SceneEngine

职责：场景生命周期的唯一入口。

```ts
interface SceneEngine {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera
  renderer: THREE.WebGLRenderer
  load(def: SceneDefinition): Promise<void>   // 由 JSON 定义重建场景
  dispose(): void                              // 严格释放：geometry/material/texture
  serialize(): SceneDefinition                 // 导出 JSON
}
```

要点：
- **SceneDefinition（JSON Schema）** 是 Editor 序列化、AI Agent 生成、Demo 场景复用三方的共同协议（见 §7 AI 接入）。
- 统一的 `dispose` 纪律：所有 Demo 必须实现清理函数，切换路由时引擎统一调用，防止 WebGL context 泄漏。

### 2.2 DemoRegistry（Demo 插件化的关键）

每个 Demo 是一个**自包含模块**，通过注册表挂载：

```ts
interface DemoDefinition {
  id: string                       // 'shader/dissolve'
  title: string
  category: 'shader' | 'particle' | 'postprocess' | 'physics' | 'rendering' | 'transition'
  tags: string[]
  description: string
  difficulty: 1 | 2 | 3
  component: React.ComponentType<DemoProps>   // R3F 场景组件
  params: ParamSchema[]            // 自动生成 Leva 面板
  stressTest?: () => void          // 可选：一键压测
  docs: string                     // Markdown 说明（原理 + 关键代码）
}
```

- 注册即得：路由、Gallery 卡片、参数面板、性能 HUD、文档侧栏 —— **新增一个 Demo 只需新增一个文件夹 + 一行注册**。
- Gallery 页根据 Registry 自动生成，分类/标签/搜索零成本。

### 2.3 ShaderSystem

- **ShaderMaterial 工厂**：统一注入 `uTime / uResolution / uMouse / uProgress` 等公共 uniform；支持 `#include` 片段复用（noise、fbm、hash 等公共库集中管理）。
- **three-custom-shader-material (CSM)**：需要"保留 PBR 光照 + 注入自定义效果"（如 Dissolve、Energy Shield）时用 CSM 挂钩 `MeshStandardMaterial`；全屏/程序化效果用纯 `ShaderMaterial`。
- **热更新**：Shader Lab 中 GLSL 编辑后防抖 300ms 重新编译，编译错误在面板内联显示行号。
- **代码展示**：每个 Shader Demo 附带 GLSL 源码查看器（只读高亮），呼应"Three.js 技术百科"定位。

### 2.4 AssetPipeline

- 统一入口 `useAsset(path)`：内部走 `GLTFLoader + DRACOLoader + KTX2Loader + MeshoptDecoder`，带缓存与加载进度事件。
- **占位策略（重要）**：第一阶段不依赖美术资产——所有 Demo 用**程序化几何体**（Box/Sphere/TorusKnot/RoundedBox）+ 程序化贴图（canvas 生成网格/文字/噪点）即可出彩；`building.glb / robot.glb` 等真实资产在 Phase 4 批量接入，接口不变。
- 资产清单 `assets.manifest.json`：名称、分类（工业/城市/科幻）、包围盒、面数，供 Asset Manager 与 AI Agent 检索。

### 2.5 PerformanceMonitor

- 常驻 HUD：FPS（滚动均值）、ms/frame、DrawCalls、Triangles、Geometries、Textures、JS Heap。
- 图表：最近 10 秒 FPS 折线（轻量 canvas 自绘，不引图表库）。
- **降级策略演示**：可开关的 AutoDegrade —— FPS 连续低于阈值时自动降 dpr → 关后处理 → 减实例数。

### 2.6 EventBus 与状态

- **Zustand** 管跨模块 UI 状态（当前 Demo、面板开关、性能数据快照、资产选中）。
- 高频数据（每帧 FPS）走 refs/事件直写 HUD，**不进 React 状态**，避免每帧渲染 React。
- EventBus（mitt 级别即可）用于引擎 → UI 的异步事件（加载完成、物理碰撞计数等）。

---

## 3. 模块详细规划

### 3.1 Dashboard

- 顶部：平台名 + 一句话定位 + 全局搜索（搜 Demo/资产）。
- 精选区：6 张大卡片（Dissolve、GPU 粒子、布料转场、Performance 压测、Shader Lab、Scene Editor）。
- "最近打开"与"随机一个 Demo"按钮（逛展体验）。
- 右下角：当前 GPU 信息卡片（renderer 自动检测 WebGL2 / 扩展 / 显存启发值）。

### 3.2 Scene Editor（Omniverse Composer 简化版）

- **左栏**：场景树（Objects/Lights/Cameras/Effects 分组，支持拖拽重排、显隐、删除）+ 资产面板（分类缩略图，拖入视口生成实例）。
- **视口**：`TransformControls`（平移/旋转/缩放切换）、网格地面、点选高亮（Outline 后处理复用 Demo 成果）。
- **右栏**：属性检查器（transform、材质颜色/粗糙度/金属度、灯光参数）。
- **顶栏**：保存/导出 SceneDefinition JSON、导入、清空。
- 一期范围：**程序化几何体 + 灯光 + 后处理开关**即可；真实 GLB 资产 Phase 4 接入。
- 不做（明确砍掉的范围）：多选框选、撤销重做栈留接口但一期只支持单步、无协作编辑。

### 3.3 Demo Gallery

- 索引页：按 6 大分类分区的卡片流，每张卡片 = 实时渲染的缩略图（低成本方案：预渲染 webm/截图，悬停播放）+ 标题 + 难度 + 标签。
- 运行页布局：左文档（原理/关键代码/参数说明，可折叠）、中画布、右参数 + 性能 HUD。
- 每个 Demo 页 URL 可分享（`/gallery/shader/dissolve`）。

### 3.4 Shader Lab（Playground）

- 左：Monaco Editor（GLSL 语法高亮、错误标记）；模板下拉（全屏 shader / 材质注入 / 粒子顶点）。
- 右：实时预览（默认作用于 TorusKnot + 地面，可切换几何体）。
- uniform 面板：从代码中解析 `uniform float uSpeed; // range: 0..10` 风格的注释约定，自动生成滑杆。
- 支持导出：把当前 shader 一键"另存为新 Demo"（生成注册代码骨架）。

### 3.5 Performance Lab

- 指标面板：FPS / DrawCalls / Triangles / 内存 / 帧时间分布直方图。
- 压测按钮组：
  - `Add 1000 models`（克隆 glb 或实例化 Box 阵列）
  - `Add 10000 particles`（切换 CPU/GPU 粒子实现，直观对比）
  - `Toggle Bloom / SSAO / Shadows / MotionBlur`（逐项叠加，观察帧率曲线）
- 对照实验卡片：「InstancedMesh vs 普通 Mesh（10000 个）」「Draco 压缩前后加载耗时」「LOD 开/关」—— 每项一键运行、结论自动写在卡片上。

### 3.6 Asset Manager

- 列表/网格视图，按工业/城市/科幻分类。
- 详情：面数、材质数、贴图尺寸、包围盒、3D 预览（复用 Demo 容器）。
- 上传：拖入 `.glb/.gltf/.hdr/.exr/.ktx2`，本地 IndexedDB 持久化，导出清单。

---

## 4. Demo 清单与分期（共 20+ 个）

> 标注：★ = 一期必做（MVP），☆ = 二期，○ = 三期。每个 Demo 都含参数面板 + 压力模式 + 文档。

### 4.1 Shader 类（6 个）

| Demo | 分期 | 技术要点 | 可调参数 |
|---|---|---|---|
| Fresnel Rim Light | ★ | viewDir·normal、CSM 注入 PBR | 颜色、强度、pow |
| Dissolve 消融 | ★ | 3D noise 阈值裁剪 + 边缘发光带 + `discard` | 进度、边缘宽度、发光色、噪声尺度 |
| Hologram 全息 | ★ | scanline + glitch 位移 + fresnel 透明 + 闪断 | 扫描频率、故障强度、颜色 |
| Water 水面 | ☆ | 顶点波浪 + 法线扰动 + 平面反射（Reflector） | 波速、波长、扰动强度 |
| Fire 火焰 | ☆ | FBM + 域扭曲（domain warping）+ 颜色梯度 LUT | 湍流度、色温、速度 |
| Energy Shield 护盾 | ○ | fresnel + 六边形网格 + 受击波纹扩散 | 六边形密度、受击点 |

### 4.2 粒子类（4 个）

| Demo | 分期 | 技术要点 |
|---|---|---|
| Galaxy 星系 | ★ | BufferGeometry + 顶点着色器螺旋分布 + 大小/颜色衰减；参数：数量/半径/分支/自旋 |
| GPU Particles 10 万 | ★ | 位置写入 DataTexture / FBO ping-pong，全 GPU 更新；对照 CPU 版本一键切换 |
| Flow Field 流场 | ☆ | curl noise 流场驱动粒子拖尾（afterimage 或 trail buffer） |
| Particle Morph | ○ | 两组目标形状（球↔文字点云）间插值变形，配合 Dissolve 即"传送"效果 |

### 4.3 后期处理类（5 个，基于 @react-three/postprocessing）

| Demo | 分期 | 要点 |
|---|---|---|
| Bloom 发光 | ★ | 阈值/强度/半径参数化，配合自发光材质 |
| Outline 选中高亮 | ★ | 点选任意物体高亮 —— Editor 复用 |
| SSAO 环境光遮蔽 | ☆ | 法线半球采样，室内场景对比开关 |
| DOF 景深 | ☆ | 焦点距离/光圈参数，自动对焦演示 |
| Motion Blur 运动模糊 | ○ | 速度缓冲，旋转场景演示 |

### 4.4 物理类（@react-three/rapier，4 个）

| Demo | 分期 | 要点 |
|---|---|---|
| Falling Objects 千球下落 | ★ | InstancedMesh 与刚体同步、休眠策略、一键 1000 球压测 |
| Cloth 布料 | ★ | verlet 自积分（距离约束）或 rapier 绳关节阵；顶点数/风力/固定点可调 |
| Rope/Chain 摆链 | ☆ | 关节链 + 拖拽交互 |
| Vehicle 小车 | ○ | 射线轮悬挂（rapier vehicle controller 简化版），WASD 驾驶 |

### 4.5 高级渲染类（3 个）

| Demo | 分期 | 要点 |
|---|---|---|
| Instancing 万级实例 | ★ | InstancedMesh + 每实例颜色/矩阵；同数量普通 Mesh 对照，DrawCalls 对比 |
| LOD 多级细节 | ☆ | THREE.LOD 三档模型 + 距离过渡（抖动溶解过渡衔接 Dissolve） |
| Frustum/Occlusion Culling | ○ | 视锥剔除可视化 + 手动遮挡剔除演示，HUD 显示被剔除数量 |

### 4.6 转场动画专题（承接原始需求，4 个，一期核心卖点）

以"大量 Box 图片墙"为统一载体（如 20×12 的 Box 阵列，正面贴图片/视频纹理），实现四类页面/内容转场：

| 转场 | 分期 | 技术要点 |
|---|---|---|
| Box 网格翻转转场 | ★ | 每 Box 延迟波（按到波源距离排序），绕轴翻转两面贴图 A/B；方向、波速、弹性可调 |
| 布料撕裂转场 | ★ | Cloth 模拟的整张图片被"风"掀起飘走，露出下一张；风力/湍流/刚度参数 |
| 粒子消散转场 | ★ | 图片像素采样为点云 → 粒子四散/上飘/汇聚成下一张（复用 Particle Morph 内核） |
| Shader 故障转场 | ☆ | 全屏 pass：RGB 错位 + 块位移 + scanline 的 glitch wipe，progress 驱动 |

> 这 4 个 Demo 同时是布料/物理/粒子/Shader 四个系统的"实战验收"，也直接对应你上一轮的转场动画需求。

---

## 5. 目录结构

```
src/
├── app/                     # 路由、布局、导航
│   ├── layouts/
│   └── routes.tsx
├── core/                    # 引擎层（与 React 解耦）
│   ├── engine/SceneEngine.ts
│   ├── registry/DemoRegistry.ts
│   ├── shader/ShaderSystem.ts
│   │   └── chunks/          # noise.glsl, fbm.glsl, hash.glsl...
│   ├── assets/AssetPipeline.ts
│   ├── performance/PerformanceMonitor.ts
│   ├── events/EventBus.ts
│   └── serialization/SceneDefinition.ts
├── effects/                 # 可复用效果组件
│   ├── post/  (BloomFX, OutlineFX...)
│   ├── particle/ (GPUParticles, FlowField...)
│   └── transition/ (BoxFlip, ClothTear, ParticleDissolve, Glitch)
├── shaders/                 # 各效果 GLSL 源（.glsl 文件，vite-plugin-glsl 引入）
│   ├── water/ fire/ hologram/ dissolve/ shield/ glitch/
├── demos/                   # 按分类的 Demo 模块（每个 = 文件夹 + index.ts 注册）
│   ├── shader/  particle/  postprocess/  physics/  rendering/  transition/
├── editor/
│   ├── SceneTree.tsx  PropertyPanel.tsx  AssetPanel.tsx  EditorCanvas.tsx
├── lab/
│   ├── ShaderPlayground/    # Monaco + 预览 + uniform 解析
│   └── PerformanceLab/      # 压测按钮 + 图表
├── assets-manager/
├── store/                   # zustand stores
├── ui/                      # 布局组件、HUD、卡片、文档渲染
└── workers/                 # 物理/粒子可选 worker 化
```

依赖一览：`three` `@react-three/fiber` `@react-three/drei` `@react-three/postprocessing` `@react-three/rapier` `three-custom-shader-material` `zustand` `leva` `monaco-editor`（Shader Lab）`vite-plugin-glsl`。

---

## 6. 分阶段路线图

### Phase 0 — 工程脚手架（0.5 天）
- Vite + TS + R3F 模板，GLSL 插件、路径别名、代码规范。
- 全局布局（导航 + 画布 + 右栏）与路由骨架，空页面全部可达。
- **验收**：六个路由可切换，画布内默认场景（网格 + 灯 + Box）渲染正常。

### Phase 1 — 引擎三件套（1.5 天）
1. SceneEngine（生命周期 + dispose 纪律 + SceneDefinition 协议定稿）
2. DemoRegistry + Demo 运行页容器 + 参数 schema → Leva 自动面板
3. PerformanceMonitor 常驻 HUD
- **验收**：用一个临时 Demo（旋转 Box）走通「注册 → Gallery 出现 → 打开 → 调参 → HUD 显示」全链路。

### Phase 2 — Shader 系统 + 首批 Demo（2~3 天）
- ShaderSystem（公共 uniform、chunk 库、CSM 集成、源码查看器）
- 完成 ★ 级 Demo：Fresnel / Dissolve / Hologram / Galaxy / GPU 粒子 / Bloom / Outline / Instancing（8 个）
- **验收**：每个 Demo 60 FPS（中端设备 dpr≤2），参数面板即时生效，文档齐备。

### Phase 3 — 物理与转场专题（2~3 天）
- rapier 集成 + Falling Objects / Cloth
- 转场四连：Box 翻转、布料撕裂、粒子消散、Glitch（★ 级全部完成）
- **验收**：转场 Demo 支持传入任意两张图片（含用户上传），循环播放稳定，内存无泄漏（连续切换 50 次）。

### Phase 4 — Editor 与资产（2 天）
- Scene Editor（场景树/属性/Gizmo/序列化）+ Asset Manager + 真实 GLB 资产接入（DRACO/KTX2）
- **验收**：拖拽组装一个"工厂小场景"（≥10 对象 + 2 灯 + Bloom），保存 JSON 刷新后完整还原。

### Phase 5 — Lab 双间 + 收尾（2 天）
- Shader Playground（Monaco + 热编译 + uniform 解析 + 导出为新 Demo）
- Performance Lab（压测按钮组 + 对照实验卡片 + AutoDegrade）
- 补齐 ☆ 级 Demo，整体打磨（加载态、空态、移动端降级、分享图）
- **验收**：20 个 Demo 全部上线；Performance Lab 四项对照实验结论可复现；构建产物首屏 < 2s（不含 Demo 按需 chunk）。

> 总计约 8~11 个工作日；○ 级 Demo 与 AI Agent 模块作为后续迭代。

---

## 7. AI Agent 接入预留（高级模块）

- **协议即 SceneDefinition**：Agent 输出 JSON → `engine.load()` 直接重建场景，无需新增概念。
- 工具函数面（function calling 形态）草案：`createScene(theme)` / `addAsset(id, transform)` / `addShader(type, target)` / `addEffect(type)` / `setCamera(preset)`。
- 输入示例「创建一个未来科技工厂」→ Agent 检索 `assets.manifest.json` 选择 robot/machine → 生成布局（网格占位 + 随机朝向）→ 附加 hologram 效果 → 载入。
- 一期只定义协议与工具签名，UI 入口（聊天面板）留在 Phase 5 之后。

---

## 8. 性能预算与优化策略

| 项 | 预算 | 手段 |
|---|---|---|
| 首屏 JS（不含路由懒加载 chunk） | < 500KB gzip | 路由级 code-splitting，three 按需引入，monaco 仅 Shader Lab 加载 |
| Demo 页帧率（中端设备） | ≥ 60 FPS | dpr 钳制 [1,2]、Instancing、后处理按需、AutoDegrade |
| DrawCalls（典型 Demo 页） | < 100 | 合并静态几何、实例化、图集 |
| 纹理 | 单张 ≤ 2K，KTX2 优先 | AssetPipeline 统一压缩管线 |
| 内存 | Demo 切换后回落 | 严格 dispose + 切换 50 次回归测试 |

关键策略：
- **dpr 动态调整**是最划算的降级旋钮（drei `AdaptiveDpr` 可直接用）。
- 粒子/物理大数量场景优先 GPU/FBO 或 worker，主线程只做同步回写。
- 阴影默认 PCFSoft + 单方向光 + 紧凑 shadow camera；压测中作为可关项。

---

## 9. 风险与应对

| 风险 | 影响 | 应对 |
|---|---|---|
| rapier WASM 包体与加载 | 物理页首屏慢 | 按需动态 import，WASM 单独 chunk + 加载动画 |
| Monaco 编辑器包体 | Shader Lab 慢 | 路由内懒加载，只注册 GLSL 语言 |
| CSM 与 postprocessing 版本耦合 | 升级断裂 | 锁版本 + 引擎层封装，Demo 不直接依赖三方细节 |
| 移动端性能/触控 | 体验差 | 检测后默认降 dpr、关 SSAO/MotionBlur，转场 Demo 提供"轻量模式" |
| 真实 GLB 资产版权 | 法务风险 | 仅使用 CC0/Khronos 示例/Poly Haven 资产，清单内记录来源 |
| 范围膨胀 | 延期 | 严格执行 ★→☆→○ 分期；每期结束锁定 Registry 快照再进下一期 |

---

## 10. 成功度量

- 平台指标：20+ Demo 全注册可访问；新增一个 Demo 的成本 < 30 分钟（只写场景代码）。
- 性能指标：§8 预算全部达标；Performance Lab 对照实验数据可复现。
- 展示指标：转场四连可录屏直接作为作品集素材；Gallery 首页"随手点开即好看"。

---

## 附：一期 Demo 完成清单（MVP 勾选表）

- [ ] 引擎：SceneEngine / DemoRegistry / PerformanceMonitor / ShaderSystem
- [ ] Shader：Fresnel、Dissolve、Hologram
- [ ] 粒子：Galaxy、GPU Particles 10 万
- [ ] 后期：Bloom、Outline
- [ ] 渲染：Instancing 万级实例
- [ ] 物理：Falling Objects、Cloth
- [ ] 转场：Box 翻转、布料撕裂、粒子消散、Glitch
- [ ] 框架：Dashboard、Gallery 索引页、Demo 运行页、文档侧栏


---

## 11. 后续迭代方案（Post-MVP Roadmap）

### 11.0 迭代机制

- **节奏**：双周迭代。每个迭代 = 1 个主题 + 一批 Demo + 固定 20% 容量的工程质量项。
- **收尾纪律**：每个迭代结束锁定 Registry 快照、更新 Changelog、为新增 Demo 录制演示 GIF（直接就是作品集素材）。
- **优先级框架**：backlog 按「展示价值 × 技术复用度 × 实现成本」打分；**转场专题**与 **AI Agent** 为两条主线，享有最高权重。
- **版本语义**：v1.x = 内容与体验迭代；v2.0 = 平台化（用户系统 / 云端 / 社区）。

### 版本总览

| 版本 | 主题 | 周期 | 关键交付 |
|---|---|---|---|
| v1.1 | ☆ 级 Demo 补全 + 体验打磨 | 2 周 | 7 个 Demo、实时缩略图、URL 参数分享、移动端适配 |
| v1.2 | ○ 级 Demo + 编辑器增强 | 2 周 | 5 个 Demo、undo/redo、场景模板、材质编辑雏形、30+ 真实资产 |
| v1.3 | AI Agent 接入 | 2~3 周 | 聊天面板、工具函数集 v1、prompt → 场景生成闭环 |
| v1.4 | 转场专题深化（可插队） | 2 周 | 转场编辑器、6 种新转场、webm/gif 导出管线 |
| v2.0 | 平台化 | 4~6 周 | 用户系统、云端场景与分享、Demo 插件规范、WebGPU 试点 |

---

### 11.1 v1.1 —— ☆ 级补全 + 体验打磨

**Demo（7 个）**：Water 水面、Fire 火焰、Flow Field 流场、SSAO、DOF 景深、Rope/Chain 摆链、LOD 多级细节。

**体验项**：
- Gallery 卡片**实时缩略图**：离屏渲染 256px 短循环动画，懒生成 + IndexedDB 缓存，替代静态截图。
- **参数状态进 URL**：`?params={...}` 序列化，分享链接即分享配置（演示与投稿场景刚需）。
- 移动端适配：触控 OrbitControls、移动端默认降级配置（dpr 1.5、关 SSAO）、右栏改抽屉。
- 文档侧栏支持「复制关键代码片段」按钮，强化"技术百科"属性。

**验收**：20 个 ★+☆ Demo 全部在线；手机中端机打开转场 Demo ≥ 30 FPS。

---

### 11.2 v1.2 —— ○ 级 Demo + 编辑器增强

**Demo（5 个）**：Energy Shield 护盾、Particle Morph 变形、Motion Blur、Vehicle 小车、Occlusion Culling 遮挡剔除。

**Editor 2.0**：
- undo/redo 栈（command 模式，基于 SceneDefinition diff，≥50 步）
- 多选/框选、复制粘贴、对齐与分布工具
- **场景模板库**：「工厂」「城市街区」「科幻展台」一键生成（也是 AI Agent 的 few-shot 示例来源）
- 材质编辑雏形：颜色/粗糙度/金属度/emissive + 贴图槽位替换

**资产**：
- 真实 GLB 扩充至 30+（仅 CC0 / Khronos 官方示例，清单内记录来源）
- 批量压缩脚本（gltf-transform：DRACO + KTX2 + 贴图 ≤2K）
- HDRI 环境库接入（Poly Haven），IBL 一键切换并记入 SceneDefinition

**验收**：Editor 可完整复刻 Phase 4 的工厂场景且全程可撤销；资产页加载 30 个模型清单 < 1s。

---

### 11.3 v1.3 —— AI Agent 接入（主线一）

- **聊天面板**：右侧栏新 Tab，流式输出，可展示 Agent 的思考步骤（检索了哪些资产、生成了什么 JSON）。
- **工具函数集 v1**（function calling）：`createScene(theme)` / `addAsset(id, transform)` / `addShader(type, target)` / `addEffect(type)` / `setCamera(preset)` / `queryAssets(keyword)`。
- **资产语义检索**：`assets.manifest.json` 增加自然语言描述，embedding 召回 Top-K 供 Agent 选择。
- **生成闭环**：prompt → Agent 输出 SceneDefinition → 引擎载入 → 用户手动微调 → 一键存为模板 → 模板反哺示例库。
- **安全边界**：Agent 只允许写 SceneDefinition 白名单字段，**不执行任意代码**；非法字段引擎侧拒绝并回报。
- **可选增强**：语音输入 prompt；Agent 生成自定义 GLSL（编译失败自动携带错误信息重试 ≤3 次）。

**验收**：输入「创建一个未来科技工厂，给所有机器加蓝色能量流」，30s 内得到可交互场景且参数面板可调；非法 prompt 不崩溃。

---

### 11.4 v1.4 —— 转场专题深化（主线二，作品集核心）

- **新增 6 种转场**：翻页卷曲（page curl，圆柱面弯曲变形）、像素化溶解、漩涡吸入、水波纹扩散、3D 卡片洗牌、百叶窗 —— 累计 10 种，全部支持任意图片/视频纹理。
- **转场编辑器**：时间轴 + 缓动曲线可视化编辑（cubic-bezier 拖拽）、图片序列管理、参数预设保存。
- **导出管线**：确定性逐帧渲染（固定 dt）+ 离屏 capture → webm/gif，保证导出视频帧率稳定、与预览一致 —— 录屏作品集正式化。
- **转场预设 JSON 化**：可导出/导入/分享，为 v2.0 社区铺垫。

**验收**：10 种转场均可一键导出 1080p webm；编辑器可复现任意预设的效果。

---

### 11.5 v2.0 —— 平台化

- **后端**（tRPC + Drizzle + Hono 路线）：用户系统、场景与转场预设云端存储、版本历史。
- **分享与嵌入**：只读分享链接、`<iframe>` / SDK 嵌入（一行代码把 3D 场景嵌进课件或博客）。
- **Demo 插件规范 v1**：外部贡献者按 Registry 协议提交 Demo；CI 自动验收（类型检查 + 构建 + 性能预算扫描）。
- **性能基准榜**：匿名上报同设备跑分，展示分布与排行（Performance Lab 的自然延伸）。
- **WebGPU 试点**：three WebGPURenderer / TSL 评估，先在 Galaxy 与 GPU 粒子两个 Demo 做 WebGL/WebGPU 双渲染器对照。

---

### 11.6 工程质量线（每迭代固定 20% 容量）

| 项 | 内容 |
|---|---|
| 视觉回归 | 关键 Demo 截图基线对比（Playwright + pixelmatch），shader 改动防劣化 |
| 性能回归 | benchmark 场景 CI 跑分，超预算（§8）即报警 |
| 文档沉淀 | 每个 Demo 的原理文章沉淀为「Three.js 技术百科」专栏 |
| 依赖治理 | three / R3F 生态每季度一个升级窗口，引擎层封装隔离 breaking changes |

---

### 11.7 远期方向（v2.0 之后）

- **WebGPU + Compute Shader**：百万级粒子、GPU 布料，全面替代 FBO ping-pong 方案。
- **云渲染串流**：超重场景（城市级）服务端渲染 + WebRTC 推流，浏览器只做交互层 —— 与云渲染经验直接衔接。
- **数字人导览**：3D 场景内嵌数字人讲解员，串联数字人方向，形成「场景 + 人 + 讲解」的演示形态。
- **课件/低代码 SDK**：`<SceneViewer scene="factory" />` 一行嵌入，输出到课件平台。
- **多人协作编辑**：SceneDefinition 天然适合 CRDT（操作即 JSON diff）。
