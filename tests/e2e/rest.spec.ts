import { expect, test } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { button, heading, sleepTillMorning } from './helpers.ts';

test('sleep ends in a saved morning, and a quick second or held press does not skip the report', async ({
  page,
}) => {
  await sleepTillMorning(page, atDen(9, 21 * 60), 'Space');

  const report = page.getByRole('dialog', { name: 'Ausgeschlafen' });
  await expect(report).toContainText('Tag 10, 06:00 Uhr');
  await expect(report).toContainText('Tagesbericht für Tag 9');
  await expect(report).toContainText('Der Morgen ist gespeichert.');
  await expect(report.getByRole('button', { name: 'Neuen Tag beginnen' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(report).toBeHidden();
  const hud = page.getByRole('main', { name: 'Mondpfote', exact: true });
  await expect(hud).toBeFocused();
  await expect(hud).toContainText(/06:0\d/);

  await page.goto('./');
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await button(page, 'Spielstände').click();
  await expect(page.getByRole('listitem').first()).toContainText('Tag 10');
});
