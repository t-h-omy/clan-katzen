import { expect } from '@playwright/test';
import { before } from '../fixtures/day.ts';
import { atDen } from '../fixtures/den.ts';
import { button, dialog, heading, settled, sleepTillMorning } from './helpers.ts';
import { hudOf, reach, start } from './steering.ts';
import { test } from './test.ts';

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

test('the morning takes back what nobody has read the evening before', async ({ page }) => {
  await start(page, before('evening').now());
  await reach(page, /Schülerbau ansehen/);
  const choose = async (rest: string, after: string) => {
    await page.keyboard.press('KeyE');
    const den = dialog(page, 'Schülerbau');
    await expect(den).toBeVisible();
    await settled(page);
    await den.getByRole('button', { name: rest }).click();
    const report = dialog(page, after);
    await expect(report).toBeVisible();
    await settled(page);
    await page.keyboard.press('Enter');
    await expect(report).toBeHidden();
  };
  await choose('Bis zum Abend warten', 'Es ist Abend');
  // The cat still stands at its den. Once it is closed, there is time for what has happened.
  await settled(page);
  await page.keyboard.press('Escape');
  const old = page.getByText(/^Die Jäger bringen/);
  await expect(old).toBeVisible();
  await settled(page);
  await choose('Bis zum Morgen schlafen', 'Ausgeschlafen');
  await expect(hudOf(page)).toBeFocused();
  await expect(hudOf(page)).toContainText(/06:0\d/);
  await expect(old).toBeHidden();
});
