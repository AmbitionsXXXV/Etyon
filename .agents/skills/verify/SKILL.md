---
name: verify
description: 安装、编译、运行并核对 Etyon，含云端 Linux 容器的做法和已知失败。改完代码要确认能用、准备提交或开 PR、或在新环境里装依赖时使用。
---

# 核对 Etyon

以下命令都在仓库根目录执行，2026-12-24 在云端 Linux 容器（Node 22、root 用户）里实际跑过。`rtk` 没装时直接运行原命令。

## 1. 安装

```bash
pnpm install --frozen-lockfile
export PATH="$PWD/node_modules/.bin:$PATH"   # 每个新 shell 都要执行
node node_modules/electron/install.js        # 提前下载 Electron，避免多个测试同时下载
```

- `vp` 用仓库自带的这一份。不要 `npm i -g vite-plus`：全局的 `vp` 会加载另一份 Vitest，所有测试文件都会报 `Cannot read properties of undefined (reading 'config')`。
- `@electron/node-gyp` 从 `codeload.github.com` 下载。安装卡在它时，是网络没放行这个域名，请用户放行，不要改 `package.json` 或锁文件。

### HeroUI Pro

`@heroui-pro/react` 是付费组件，npm 上只有引导包，安装时要用环境变量 `HEROUI_AUTH_TOKEN` 或本机登录换取真正的组件（见 `doc/heroui-upgrade.md`）。没有凭据时安装照样显示成功，用这条判断：

```bash
ls node_modules/@heroui-pro/react/dist/index.js
```

文件不存在，就是缺 Pro 组件，按下面各步的「缺 Pro 时」处理。不要伪造这个模块，也不要向用户索要 token 原文，请用户自己配到环境里。

## 2. 改动过程中：只跑相关的

```bash
vp check <改动的文件...>            # 格式和 lint
vp test run <测试文件或目录...>     # 相关测试
vp test related --run <源文件...>   # 不知道有哪些测试时，按引用关系找
```

只改 Markdown 时用 `vp fmt --check <文件...>`，`vp check` 会因为没有可 lint 的文件而报错。

## 3. 完成前：全量跑一次

```bash
vp check
turbo run typecheck --continue; tsc -p tsconfig.root.json
vp test run --maxWorkers 3
```

`vp run typecheck` 在桌面端失败后不会再检查根配置，所以这里分开跑。

改了 Rust（`crates/`）再加：

```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features -- -D warnings
cargo test --workspace              # 装了 cargo-nextest 时用 cargo nextest run --workspace
```

### 已知失败

下面是 `main` 在云端的结果。数量会随代码变化，拿不准时在 `main` 上跑同一条命令对比，不要直接当成已知失败。

| 命令                 | 失败                                                           | 原因              |
| -------------------- | -------------------------------------------------------------- | ----------------- |
| `vp test run`        | `browser-cookie-import.test.ts` 1 项                           | 只支持 macOS      |
| `vp test run`        | `checkpoints.test.ts` 的 `returns null without throwing…` 1 项 | root 不受权限限制 |
| `vp test run`        | `test/renderer/components/chat/` 下 5 个文件无法加载           | 缺 Pro            |
| `turbo run typecheck` | 14 个错误：12 个找不到 `@heroui-pro/react`，2 个由此引起的 `TS7006`（`token-savings-tab.tsx`） | 缺 Pro |
| `vp check`（不带文件） | 找不到 `@heroui-pro/react/css`，格式检查无法开始               | 缺 Pro            |

缺 Pro 时，用 `vp lint` 加 `vp check <改动的文件...>` 代替不带文件的 `vp check`。

## 4. 运行应用

macOS 上直接运行 `vp run @etyon/desktop#dev`。云端没有显示器，又是 root 用户，要这样启动：

```bash
cd apps/desktop
XDG_CONFIG_HOME=$(mktemp -d) timeout -s INT 90 xvfb-run -a \
  electron-forge start -- --no-sandbox --remote-debugging-port=9333 > /tmp/etyon-dev.log 2>&1 &
sleep 30
node ../../.agents/skills/verify/scripts/screenshot.cjs 9333 /tmp/etyon.png
```

打开截图看界面。日志里的 `dbus` 报错可以忽略。

- 缺 Pro 时，主进程和窗口能启动，但界面只显示 `Failed to resolve import "@heroui-pro/react/…"`。这时没有核对过界面，要如实说明。
- 液态玻璃、屏幕感知、浏览器 cookie 导入和打包只能在 macOS 上核对，留给用户。

## 5. 提交

安装依赖会顺带启用提交钩子，它会跑全量类型检查和 `cargo deny`。缺 Pro 或没装 `cargo-deny` 时，钩子必然失败。这种情况下：

1. 先跑完第 3 步，确认只剩上表里的失败。
2. 用 `echo "<提交信息>" | commitlint` 检查提交信息。
3. 用 `git commit --no-verify` 提交，并在 PR 里写明跳过了钩子和原因。

钩子因为别的原因失败时，修好再提交，不要跳过。

## 6. 汇报

写清跑了哪些命令、通过多少、失败的是哪几项、哪些没核对。没看过界面就写没看过。
