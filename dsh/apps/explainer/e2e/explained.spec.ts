/**
 * 图解页能打开、能逐条回放，和教程站点互相链接，主要界面没有严重的无障碍问题。
 * 运行前需要 `pnpm build`（它同时生成 apps/explainer/dist/index.html）。
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  return errors
}

test('从开场进入第一课，逐条回放', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/explained/')
  await expect(page.getByRole('heading', { level: 2, name: 'dsh 是什么？' })).toBeVisible()
  await page.getByRole('button', { name: '从第一课开始' }).click()
  await expect(page).toHaveURL(/\/explained\/#one-turn$/)
  await expect(page.locator('#ov-title')).toHaveText('一个 agent 在做什么')

  // 第一条是空的根；单步之后内核插件出现在结构图上。
  const rows = page.locator('#tbody tr')
  await expect(rows.first()).toHaveAttribute('aria-current', 'step')
  await page.getByRole('button', { name: '单步', exact: true }).click()
  await expect(rows.nth(1)).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('#viewnet svg')).toContainText('agent-loop')

  // 点“模型调用 add”那一段，消息流跳到那一步的开头。
  await page.locator('#list').getByRole('button', { name: /第 1 步 · 模型调用 add/ }).click()
  await expect(page.locator('#caption')).toContainText('第 1 步 · 模型调用 add')
  await expect(page.locator('#tbody tr[aria-current="step"]')).toContainText('system-prompt/assemble')

  // 播放会自己往下走；再按一次暂停。
  await page.getByRole('button', { name: '播放' }).click()
  await expect(page.locator('#tbody tr[aria-current="step"]')).toContainText('llm/stream', { timeout: 15_000 })
  await page.getByRole('button', { name: '暂停' }).click()
  await expect(page.locator('#insp')).toContainText('请求的要点')

  // 时序视图里用户排在最前；完整步骤把每条会话事件单独列出。
  const before = await rows.count()
  await page.getByRole('button', { name: '时序', exact: true }).click()
  await expect(page.locator('#seqwrap svg').first()).toContainText('用户')
  await page.getByRole('button', { name: '完整', exact: true }).click()
  expect(await rows.count()).toBeGreaterThan(before)
  await expect(page.locator('#tbody')).toContainText('turn/start')
  expect(errors).toEqual([])
})

test('地址里带课程和代码：起始代码少一个步骤', async ({ page }) => {
  await page.goto('/explained/#turns-and-steps')
  await expect(page.locator('#ov-title')).toHaveText('轮次与步骤')
  await expect(page.locator('#list .ps')).toContainText('第 3 步 · 模型回答')
  await page.getByRole('button', { name: '起始代码', exact: true }).click()
  await expect(page).toHaveURL(/#turns-and-steps:files$/)
  await expect(page.locator('#list .ps')).not.toContainText('第 3 步')
  // 右栏的链接回到教程里的同一课。
  await expect(page.getByRole('link', { name: '动手做这一课' })).toHaveAttribute('href', '/1-kernel/4-turns/1-turns-and-steps/')
})

test('教程顶栏有去图解页的链接', async ({ page }) => {
  await page.goto('/0-start/1-agent/1-one-turn/')
  await page.getByRole('link', { name: '图解' }).click()
  await expect(page).toHaveURL(/\/explained\/$/)
  await expect(page.getByRole('button', { name: '从第一课开始' })).toBeVisible()
})

for (const theme of ['浅色', '深色']) {
  test(`图解页没有严重的无障碍问题（${theme}）`, async ({ page }) => {
    await page.goto('/explained/#deny')
    await page.getByRole('button', { name: theme }).click()
    await page.locator('#list').getByRole('button', { name: /第 1 步/ }).click()
    for (const view of ['结构', '时序']) {
      await page.getByRole('button', { name: view, exact: true }).click()
      const result = await new AxeBuilder({ page }).analyze()
      const serious = result.violations
        .filter(item => item.impact === 'serious' || item.impact === 'critical')
        .flatMap(item => item.nodes.map(node => `${item.id} (${item.impact}): ${item.help} — ${node.target.join(' ')}`))
      expect(serious, view).toEqual([])
    }
  })
}
