// 连接已用 --remote-debugging-port 启动的 Etyon，截图并打印页面文字。
// 用法：node screenshot.cjs <端口> <输出.png>
const { chromium } = require("playwright")

const [port, output] = process.argv.slice(2)

const main = async () => {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
  const page = browser
    .contexts()
    .flatMap((context) => context.pages())
    .find((candidate) => candidate.url().startsWith("http://localhost"))

  if (!page) {
    throw new Error("没有找到 Etyon 窗口")
  }

  await page.screenshot({ path: output })
  const overlay = await page.locator("vite-error-overlay").count()
  const text = await page.locator("body").innerText()
  process.stdout.write(
    overlay > 0 ? "页面报错，请看截图\n" : `${text.slice(0, 1000)}\n`
  )
  process.exit(overlay > 0 ? 1 : 0)
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`)
  process.exit(1)
})
