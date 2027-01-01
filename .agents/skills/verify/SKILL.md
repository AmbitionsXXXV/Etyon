---
name: verify
description: 安装、编译、运行并核对 Etyon，含云端 Linux 容器的做法和已知失败。改完代码要确认能用、准备提交或开 PR、或在新环境里装依赖时使用。
---

# 核对 Etyon

以下命令都在仓库根目录执行，2026-12-24 在云端 Linux 容器（Node 22、root 用户）里实际跑过。`rtk` 没装时直接运行原命令。

## 1. 安装

```bash
NODE_USE_ENV_PROXY=1 pnpm install --frozen-lockfile
export PATH="$PWD/node_modules/.bin:$PATH"   # 每个新 shell 都要执行
node node_modules/electron/install.js        # 提前下载 Electron，避免多个测试同时下载
```

- `NODE_USE_ENV_PROXY=1` 让 Node 自带的 `fetch` 走云端代理。不加时，HeroUI Pro 的安装脚本连不上网，报 `Access denied … fetch failed`，看起来像令牌无效，其实不是。本机不需要加。
- `vp` 用仓库自带的这一份。不要 `npm i -g vite-plus`：全局的 `vp` 会加载另一份 Vitest，所有测试文件都会报 `Cannot read properties of undefined (reading 'config')`。
- `@electron/node-gyp` 从 `codeload.github.com` 下载。安装卡在它时，是网络没放行这个域名，请用户放行，不要改 `package.json` 或锁文件。

### HeroUI Pro

`@heroui-pro/react` 是付费组件，npm 上只有引导包，安装时要用环境变量 `HEROUI_AUTH_TOKEN` 或本机登录换取真正的组件（见 `doc/heroui-upgrade.md`）。云端环境已配好令牌，并放行了 `api.heroui.pro`。装完用这条确认：

```bash
ls node_modules/@heroui-pro/react/dist/index.js
```

文件不存在，就是缺 Pro 组件，按顺序查：

1. 变量在不在：`[ -n "$HEROUI_AUTH_TOKEN" ] && echo ok`。不要输出它的值。没有变量时安装照样显示成功。
2. 安装命令有没有带 `NODE_USE_ENV_PROXY=1`。
3. 代理有没有拒绝 `api.heroui.pro`（403）。拒绝了就请用户在云端环境里放行。

都没问题仍然失败，再怀疑令牌本身。不要伪造这个模块，也不要向用户索要 token 原文，请用户自己配到环境里。暂时解决不了时，类型检查、`test/renderer/components/chat/` 的测试、不带文件的 `vp check` 和界面都会因此失败，要如实说明。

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

| 命令          | 失败                                                           | 原因              |
| ------------- | -------------------------------------------------------------- | ----------------- |
| `vp test run` | `browser-cookie-import.test.ts` 1 项                           | 只支持 macOS      |
| `vp test run` | `checkpoints.test.ts` 的 `returns null without throwing…` 1 项 | root 不受权限限制 |

`vp check` 和类型检查应当全部通过。

## 4. 运行应用

macOS 上直接运行 `vp run @etyon/desktop#dev`。云端没有显示器，又是 root 用户，要这样启动：

```bash
cd apps/desktop
XDG_CONFIG_HOME=$(mktemp -d) timeout -s INT 90 xvfb-run -a \
  electron-forge start -- --no-sandbox --remote-debugging-port=9333 > /tmp/etyon-dev.log 2>&1 &
sleep 30
node ../../.agents/skills/verify/scripts/screenshot.cjs 9333 /tmp/etyon.png
```

打开截图看界面。正常时能看到首页的 Etyon 标志和「New Chat」按钮。日志里的 `dbus`、`CreatePlatformSocket` 报错可以忽略。

- 界面只显示 `Failed to resolve import "@heroui-pro/react/…"`，说明缺 Pro 组件，回到第 1 步排查。
- 液态玻璃、屏幕感知、浏览器 cookie 导入和打包只能在 macOS 上核对，留给用户。

## 5. 提交

安装依赖会顺带启用提交钩子，它会跑全量类型检查、Rust 检查和 `cargo deny`。云端没装 `cargo-deny`，钩子会在最后这一步失败。只有因为缺 `cargo-deny` 或缺 Pro 组件而失败时，才可以这样跳过：

1. 先跑完第 3 步，确认只剩上表里的失败。
2. 用 `echo "<提交信息>" | commitlint` 检查提交信息。
3. 用 `git commit --no-verify` 提交，并在 PR 里写明跳过了钩子和原因。

钩子因为别的原因失败时，修好再提交，不要跳过。

## 6. 汇报

写清跑了哪些命令、通过多少、失败的是哪几项、哪些没核对。没看过界面就写没看过。
