# GitSync Personal · Android

基于 ViscousPot/GitSync 的非官方个人构建方案，沿用上游 GPL-3.0。2026-12-12 首次适配 v1.8.66，提交 e8803a0f6ab777056341c0c5da1c3a9730be1ee3。此目录是需要加到 Fork 的文件，不是 APK，也不包含整个上游仓库。

## 部署到 SavingBigHead/GitSync

1. 在 GitHub 上 Fork `ViscousPot/GitSync` 为 `SavingBigHead/GitSync`。如果改名，先修改 `.github/workflows/personal-release.yml` 中的仓库条件。
2. 解压后把 `personal/` 和 `.github/workflows/personal-release.yml` 合并到 Fork 的默认分支根目录。保留上游其他文件。不要多套一层文件夹，也不需要把补丁另行应用在默认分支。用 Git 提交这两处内容即可。若使用 Windows，请保留 `local.patch` 的 LF 换行。
3. 在 Fork 的 Actions 页启用工作流，选择 **Personal GitSync releases → Run workflow**。提交个人版文件到默认分支会自动测试构建未签名的 ARM64 APK，不会公开发布 Release。如果首次提交时 Actions 尚未启用，启用后请手动勾选 `build_apk` 并运行。
4. 想验证编译时，手动勾选 `build_apk`。成功后下载 `personal-unsigned`，仅含 ARM64 未签名 APK，不可直接安装。无论自动发布开关如何，勾选此项的运行均不发布。已发布的同一版本不会重复构建。

## 更新策略

北京时间每天 08:00 触发轻量任务，从 2026-10-25 起每隔三天才访问官方 `/releases/latest`。手动运行和提交本方案文件会立即检查。定时任务可能因 GitHub 调度或 Fork 长期不活跃而延迟或停用。

只接受已发布且 `draft=false`、`prerelease=false`、标签为 `vX.Y.Z` 的版本。解析对应标签的提交，按 SHA 检出，核对 `pubspec.yaml`，不合并上游开发分支。只跟踪 latest，若间隔期有多个版本，不补发中间版本。个人版标签为 `personal-vX.Y.Z-r1`；补丁改版后可在 `check.mjs` 递增 `revision`。不回退，不覆盖已发布版本，遇到同名草稿、补丁冲突或工具链变更应先人工复核。默认定时任务只校验并归档源码，未发布的版本下次仍会被检查。

## 正式版源码同步

- 定时到期、手动运行或提交个人版文件后，先将默认分支 main 的源码同步到官方正式版。已发布同版也检查源码，但不重建 APK。无需点击 GitHub 的 Sync fork，也不跟随开发分支。
- 仅保留本 Fork 的 .github/ 和 personal/ 两个完整目录。其他路径按正式版 Git 树替换，包含新增、删除、重命名、文件模式和子模块指针。个人修改请只放在这两个目录内。
- 初次同步只接受本 Fork 创建时的官方源码（0cd3c812e24b8417225d1e77d00ffed17a7601d0），它比 v1.8.66 更新。后续以最近一次同步合并的第二父提交为基线。不能直接把此基线用于其他 Fork。
- 同步只使用 GitHub Actions 自带的 GITHUB_TOKEN，需允许 contents: write 和普通推送。若保留目录外有个人改动、版本回退、标签被移动、上游历史分叉、分支保护阻止推送或 main 在运行中发生变化，则停止；请先核查差异，不要强推。同步不执行新源码，且不读取签名配置。
- 同步成功后，构建仍单独检出同一官方 SHA 到临时目录，再应用 local.patch。补丁或编译失败不回滚已同步的官方源码，也不覆盖已发布的安装包。新版本标签指向同步后的 main，实际打补丁的源码请下载 Release 附件中的 -source.tar.gz。

## 可选：自动签名、公开发布

**默认关闭。** 若只需本地使用或只想跟踪更新，不必配置以下内容。启用后，符合条件的定时及非测试手动运行会在你的公开 Fork 发布 APK、对应源码与 SHA-256 清单。请先审查补丁和构建流程，确认仓库允许 Actions 写入 Releases。

在 Fork 的 Settings → Secrets and variables → Actions 中配置三个专用 Secrets，不要把密钥或密码写入 Git、聊天或日志：

- `PERSONAL_ANDROID_KEYSTORE`：自己生成的独立 Android 签名库（Base64）。请离线备份，后续覆盖安装要使用同一把密钥。
- `PERSONAL_ANDROID_PASSWORD`：签名库与密钥共用的密码。
- `PERSONAL_ANDROID_ALIAS`：该密钥的别名。

最后才添加 Actions **Variable** `PERSONAL_AUTO_RELEASE`，值设为 `true`。删除该变量或改为 `false` 即停止自动发布。构建任务不读取签名材料；独立签名任务不检出或运行上游源代码。若发布中断留下草稿，请手动核实，不会自动覆盖。

## 范围和验收

- Android 应用 ID 为 `io.github.savingbighead.gitsync.personal`，显示名 GitSync Personal，保留原生代码命名空间，回调 scheme 为 `gitsync-personal`。不复用官方签名、账号状态或服务。OAuth 模板不含客户端凭据，优先用 SSH 或 HTTPS。不要让两个应用同时写同一工作目录。
- `local.patch` 修改多仓库入口、子模块容器、备份导入和按赞助状态清理额外配置的逻辑。保留真实赞助状态检查和支持原作者的入口。没有实现 Git LFS、git-crypt、托管 AI 或 iOS 增强推送。不建议用依赖这些过滤器的仓库测试。
- 上线前用两个临时仓库测试：添加第二个仓库；断网重启后确认两个配置都保留；导出并在隔离环境恢复两份配置；用带子模块的仓库确认添加行为；检查不支持的 Git 属性提示仍保留。不要在唯一一份数据上测试恢复功能。
- 该方案沿用 v1.8.66 上游工作流的 Flutter 3.35.2、Rust 1.88.0、Java 21 等版本。个人版将预览版 NDK 替换为稳定版 r29（29.0.14206865），构建时按补丁后的 Gradle 配置校验 SDK 目录、版本及编译器，并让 Rust 使用同一份 NDK。若后续上游修改工具链，请对照该正式版自己的构建工作流调整。
- 本地可运行 `node --test personal/*.test.mjs`。用 `node personal/prepare.mjs <干净的正式版源码目录> v1.8.66` 会直接修改目标副本；请仅对临时检出运行一次。源码包中已应用补丁，不要再次应用。

核验来源：[上游正式版](https://github.com/ViscousPot/GitSync/releases/tag/v1.8.66) · [上游构建流程](https://github.com/ViscousPot/GitSync/blob/v1.8.66/.github/workflows/generate-apk-release.yml) · [Readest 参考工作流](https://github.com/SavingBigHead/readest/blob/main/.github/workflows/personal-release.yml)
