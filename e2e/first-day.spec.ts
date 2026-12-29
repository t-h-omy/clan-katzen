import { expect, test } from '@playwright/test'

test('shows the playable forest tutorial', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  await expect(page).toHaveTitle('Das Herz des DonnerClans')
  await expect(page.getByRole('heading', { name: 'Ein Pfad im Wald' })).toBeVisible()
  await expect(page.getByText('Fange eine Maus für den Clan')).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible()

  await page.keyboard.press('e')
  await expect(page.locator('.task').filter({ hasText: 'Lerne deine Mentorin kennen' }))
    .toHaveClass(/complete/)

  await page.getByRole('button', { name: 'Nach Norden gehen' }).click()
  for (let step = 0; step < 5; step += 1) {
    await page.getByRole('button', { name: 'Nach Osten gehen' }).click()
  }
  await page.getByRole('button', { name: 'Interagieren' }).click()

  await expect(page.locator('.task').filter({ hasText: 'Fange eine Maus für den Clan' }))
    .toHaveClass(/complete/)
})
