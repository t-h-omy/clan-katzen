import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { button, heading, setScale, settled } from './helpers.ts';
import {
  atOnce,
  boxOf,
  fingersOn,
  hudOf,
  middle,
  spotOf,
  spotOn,
  stands,
  startWalk,
  walks,
} from './steering.ts';
import { test } from './test.ts';

const PANELS = [
  { opener: 'Karte', key: 'KeyM', title: 'Karte', exit: 'Schließen' },
  { opener: 'Pause', key: 'KeyP', title: 'Pause', exit: 'Fortsetzen' },
  { opener: /Schülerbau ansehen/, key: 'KeyE', title: 'Schülerbau', exit: 'Schließen' },
] as const;

for (const { key, title } of PANELS.slice(0, 2)) {
  test(`a key held over this steers only after a new press: ${title}`, async ({ page }) => {
    await startWalk(page);
    const panel = page.getByRole('dialog', { name: title });
    await page.keyboard.down('KeyW');
    await walks(page, 'north');
    await page.keyboard.press(key);
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    // The keyboard repeats a key that is still down.
    await page.keyboard.down('KeyW');
    await stands(page);
    await page.keyboard.up('KeyW');

    await page.keyboard.press(key);
    await expect(panel).toBeVisible();
    await page.keyboard.down('KeyS');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await page.keyboard.down('KeyS');
    await stands(page);
    await page.keyboard.up('KeyS');
    await page.keyboard.down('KeyS');
    await walks(page, 'south');
    await page.keyboard.up('KeyS');
    await stands(page);
  });
}

test('even the shortest press of a key moves the cat', async ({ page }) => {
  await startWalk(page);
  // Down and up again before the game has taken its next step.
  const tap = () => atOnce(page, () => page.keyboard.press('KeyW'));
  await walks(page, 'north', async () => {
    for (let count = 0; count < 12; count += 1) {
      await tap();
      await page.waitForTimeout(60);
    }
  });
  // And nothing of it is left over.
  await stands(page);
});

for (const { opener, key, title, exit } of PANELS) {
  test(`no held or quick second key opens this again: ${title}`, async ({ page }) => {
    await startWalk(page);
    const panel = page.getByRole('dialog', { name: title });
    await page.keyboard.press(key);
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(hudOf(page)).toBeFocused();

    const from = button(page, opener);
    const closeWith = async (press: () => Promise<void>) => {
      await settled(page);
      await from.press('Enter');
      await expect(panel).toBeVisible();
      await settled(page);
      await panel.getByRole('button', { name: exit }).focus();
      await press();
      await expect(panel).toBeHidden();
      await expect(from).toBeFocused();
    };
    await closeWith(async () => {
      await page.keyboard.down('Enter');
      // Keyboards wait about this long before they repeat a held key.
      await settled(page);
      for (let count = 0; count < 3; count += 1) await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
    });
    for (const again of ['Enter', 'Space']) {
      await closeWith(() =>
        atOnce(page, async () => {
          await page.keyboard.press(again);
          await page.keyboard.press(again);
        }),
      );
    }
  });
}

const doubleClick = (page: Page, { x, y }: { x: number; y: number }) =>
  atOnce(page, async () => {
    await page.mouse.click(x, y);
    await page.mouse.click(x, y);
  });

// In these sizes the buttons cover much of each other, whatever font the system has.
for (const [menu, width, height] of [
  ['title', 1280, 1120],
  ['pause', 640, 360],
] as const) {
  test(`a double click on the settings in the ${menu} menu changes none of them`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    if (menu === 'pause') {
      await startWalk(page);
      await page.keyboard.press('Escape');
    }
    const choices = () =>
      page
        .locator('.screen input')
        .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).checked));
    const settings = button(page, 'Einstellungen');
    await settled(page);
    const box = await boxOf(settings);
    await settings.click();
    await expect(heading(page, 'Einstellungen')).toBeVisible();
    const before = await choices();
    const spot = await spotOn(page, box, 'label:not(:has([type=radio]:checked))');
    await settled(page);
    await button(page, 'Zurück').click();
    await settled(page);
    await doubleClick(page, spot);
    await expect(heading(page, 'Einstellungen')).toBeVisible();
    expect(await choices()).toEqual(before);

    // On the same control both presses count.
    const contrast = page.getByText('Hoher Kontrast', { exact: true });
    await contrast.scrollIntoViewIfNeeded();
    const spotOnIt = await middle(contrast);
    await settled(page);
    await page.mouse.click(spotOnIt.x, spotOnIt.y);
    expect(await choices()).not.toEqual(before);
    await settled(page);
    await page.mouse.click(spotOnIt.x, spotOnIt.y);
    await settled(page);
    await doubleClick(page, spotOnIt);
    expect(await choices()).toEqual(before);
  });
}

test('a double click on the way out of the map opens nothing below', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startWalk(page);
  await page.keyboard.press('KeyM');
  const exit = await boxOf(page.getByRole('dialog').getByRole('button', { name: 'Schließen' }));
  await page.keyboard.press('Escape');
  const spot = await spotOn(page, exit, '.prompt');
  await page.keyboard.press('KeyM');
  await settled(page);
  await doubleClick(page, spot);
  await settled(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // A quick press elsewhere is meant.
  const pause = await middle(button(page, 'Pause'));
  await page.keyboard.press('KeyM');
  await settled(page);
  await atOnce(page, async () => {
    await page.mouse.click(spot.x, spot.y);
    await page.mouse.click(pause.x, pause.y);
  });
  await expect(page.getByRole('dialog', { name: 'Pause' })).toBeVisible();
});

test('a double click on the way into the game opens nothing there', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startWalk(page);
  await page.reload();
  const start = button(page, 'Fortsetzen');
  await expect(start).toBeEnabled();
  const box = await boxOf(start);
  await start.click();
  await expect(hudOf(page)).toBeFocused();
  const spot = await spotOn(page, box, '.to-map');
  await page.reload();
  await expect(start).toBeEnabled();
  await atOnce(page, async () => {
    await page.mouse.click(spot.x, spot.y);
    await expect(hudOf(page)).toBeFocused();
    await page.mouse.click(spot.x, spot.y);
  });
  await settled(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.mouse.click(spot.x, spot.y);
  await expect(page.getByRole('dialog', { name: 'Karte' })).toBeVisible();
});

test('a right click opens no browser menu over the game, so no key gets stuck', async ({
  page,
}) => {
  await startWalk(page);
  await page.evaluate(() => {
    window.addEventListener('contextmenu', (event) => {
      document.title = event.defaultPrevented ? 'no menu' : 'menu';
    });
  });
  await page.keyboard.down('KeyW');
  await walks(page, 'north');
  const screen = page.viewportSize();
  if (!screen) throw new Error('no screen');
  await page.mouse.click(screen.width / 2, screen.height / 2, { button: 'right' });
  await expect(page).toHaveTitle('no menu');
  await page.keyboard.up('KeyW');
  await stands(page);
});

test('changed keys work at once, swap on a conflict and survive a reload', async ({ page }) => {
  await startWalk(page);
  const map = page.getByRole('dialog', { name: 'Karte' });
  const den = page.getByRole('dialog', { name: 'Schülerbau' });
  const openSettings = async () => {
    await page.keyboard.press('Escape');
    await settled(page);
    await button(page, 'Einstellungen').click();
  };
  await openSettings();
  await button(page, 'Nach oben: W').click();
  await page.keyboard.press('KeyU');
  await expect(button(page, 'Nach oben: U')).toBeVisible();
  // Escape gives up the change, but stays in the settings.
  await button(page, 'Karte: M').click();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Karte: M')).toBeVisible();
  await button(page, 'Handeln: E').click();
  await page.keyboard.press('KeyM');
  await settled(page);
  await button(page, 'Tauschen').click();
  await expect(button(page, 'Handeln: M')).toBeVisible();
  await expect(button(page, 'Karte: E')).toBeVisible();
  await button(page, 'Zurück').click();
  await page.keyboard.press('Escape');

  await page.keyboard.press('KeyM');
  await expect(den).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyE');
  await expect(map).toBeVisible();
  await page.keyboard.press('KeyE');
  await expect(map).toBeHidden();
  await page.keyboard.down('KeyW');
  await stands(page);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyU');
  await walks(page, 'north');
  await page.keyboard.up('KeyU');

  await page.reload();
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();
  await page.keyboard.press('KeyM');
  await expect(den).toBeVisible();
  await page.keyboard.press('Escape');
  await openSettings();
  await button(page, 'Standardtasten wiederherstellen').click();
  await button(page, 'Zurück').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyM');
  await expect(map).toBeVisible();
});

/** The cat stands beside the den, so both lie in the middle of the world. */
async function tapDen(page: Page) {
  const screen = page.viewportSize();
  if (!screen) throw new Error('no screen');
  const den = page.getByRole('dialog', { name: 'Schülerbau' });
  await expect(async () => {
    // The world takes no tap before its first picture.
    await page.touchscreen.tap(screen.width / 2, screen.height / 2);
    await expect(den).toBeVisible({ timeout: 1000 });
  }).toPass();
}

test.describe('with touch', () => {
  test.use({ hasTouch: true });

  test('taps reach the prompt and places in the world, also right after the mouse', async ({
    page,
  }) => {
    await startWalk(page);
    const den = page.getByRole('dialog', { name: 'Schülerbau' });
    await expect(page.locator('.stick')).toBeHidden();
    await button(page, /Schülerbau ansehen/).tap();
    await expect(den).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.stick')).toBeVisible();
    await tapDen(page);
  });

  test('the touch buttons make way for keys and the mouse until the next touch', async ({
    page,
  }) => {
    await startWalk(page, 'tap');
    const stick = page.locator('.stick');
    const key = button(page, /Schülerbau ansehen/).locator('kbd');
    // Beside everything that takes a press.
    const touch = () => page.touchscreen.tap(8, 300);
    const byTouch = async () => {
      await expect(stick).toBeVisible();
      await expect(key).toHaveCount(0);
    };
    const byHand = async () => {
      await expect(stick).toBeHidden();
      await expect(key).toHaveText('E');
    };
    await byTouch();
    await page.keyboard.press('KeyS');
    await byHand();
    await touch();
    await byTouch();
    await page.keyboard.press('KeyS');
    await byHand();
    await touch();
    await page.mouse.click(8, 300);
    await byHand();
    await touch();
    await byTouch();
    // A button waits for the click, or it might move away from under the press.
    await button(page, 'Karte').click();
    await page.keyboard.press('Escape');
    await byHand();
    await touch();
    // No key takes the controls away while a finger is down, whichever it is. The browser may
    // never tell how its touch has ended. The next one shows it.
    await page
      .locator('.stage')
      .dispatchEvent('pointerdown', { pointerId: 99, pointerType: 'touch' });
    await page.keyboard.press('KeyS');
    await byTouch();
    await touch();
    await page.keyboard.press('KeyS');
    await byHand();
    await touch();
    await byTouch();
    // Neither a key that the game does not know nor a mouse that only moves. Escape closes a
    // panel in the same way as the button on it.
    await page.keyboard.press('KeyZ');
    await page.mouse.move(400, 300);
    await button(page, 'Karte').tap();
    await expect(page.getByRole('dialog', { name: 'Karte' })).toBeVisible();
    await page.keyboard.press('Escape');
    await byTouch();
  });

  test('a double tap on a hint that goes away opens nothing below', async ({ page }) => {
    await startWalk(page, 'tap');
    await tapDen(page);
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 360, height: 560 });
    const { x, y, height } = await boxOf(button(page, 'Trotzdem spielen'));
    await settled(page);
    // The left end of the button covers the den.
    const tap = () => page.touchscreen.tap(x + 8, y + height / 2);
    await atOnce(page, async () => {
      await tap();
      await tap();
    });
    await settled(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await tap();
    await expect(page.getByRole('dialog', { name: 'Schülerbau' })).toBeVisible();
  });

  test('a button that comes up under the finger waits for the next press', async ({ page }) => {
    await startWalk(page, 'tap');
    const sneak = button(page, 'Schleichen');
    const den = page.getByRole('dialog', { name: 'Schülerbau' });
    const onSneak = await middle(sneak);
    const onPrompt = await middle(button(page, /Schülerbau ansehen/));
    const touchFirst = async ({ x, y }: { x: number; y: number }) => {
      // After a start with the mouse there are no touch buttons, and the prompt lies lower.
      await page.reload();
      await button(page, 'Fortsetzen').click();
      await expect(hudOf(page)).toBeFocused();
      await expect(sneak).toBeHidden();
      await page.touchscreen.tap(x, y);
      await expect(sneak).toBeVisible();
      await settled(page);
    };
    await touchFirst(onSneak);
    await expect(sneak).toHaveAttribute('aria-pressed', 'false');
    await page.touchscreen.tap(onSneak.x, onSneak.y);
    await expect(sneak).toHaveAttribute('aria-pressed', 'true');

    await touchFirst(onPrompt);
    await expect(den).toBeHidden();
    await page.touchscreen.tap(onPrompt.x, onPrompt.y);
    await expect(den).toBeVisible();
  });

  test('touch buttons also take presses that no finger makes', async ({ page }) => {
    await startWalk(page, 'tap');
    const sneak = button(page, 'Schleichen');
    const isOn = async (on: boolean) => {
      await settled(page);
      await expect(sneak).toHaveAttribute('aria-pressed', String(on));
    };
    await sneak.press('Enter');
    await isOn(true);
    // Firefox lets screen readers click like a mouse, but without a pointer.
    await sneak.dispatchEvent('click', { detail: 1 });
    await isOn(false);
    // Voice control and the like imitate a pointer as well.
    const { x: clientX, y: clientY } = await middle(sneak);
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      await sneak.dispatchEvent(type, { detail: 1, clientX, clientY });
    }
    await isOn(true);
    await sneak.tap();
    await isOn(false);
  });

  test('the second half of a double tap reaches no touch button', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('./');
    await setScale(page, 150);
    await startWalk(page, 'tap');
    await button(page, 'Karte').tap();
    await settled(page);
    const exit = await boxOf(page.getByRole('dialog').getByRole('button', { name: 'Schließen' }));
    await page.keyboard.press('Escape');
    const nose = button(page, 'Wittern');
    const { x, y, height } = await boxOf(nose);
    // A thumb never hits the same spot exactly, so it may slip onto the next button.
    const first = { x: exit.x + exit.width - 6, y: exit.y + exit.height / 2 };
    const second = { x: Math.max(first.x, x + 6), y: Math.min(first.y, y + height - 6) };
    await button(page, 'Karte').tap();
    await settled(page);
    await atOnce(page, async () => {
      await page.touchscreen.tap(first.x, first.y);
      await page.touchscreen.tap(second.x, second.y);
    });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(nose).toHaveAttribute('aria-pressed', 'false');
    await settled(page);
    await page.touchscreen.tap(second.x, second.y);
    await expect(nose).toHaveAttribute('aria-pressed', 'true');
  });

  test.describe('and several fingers', () => {
    test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium takes real fingers.');

    test('stick, sprint and action work together until a panel opens', async ({ page }) => {
      await startWalk(page, 'tap');
      const hand = await fingersOn(page);
      const { x, y } = await middle(page.locator('.stick'));
      const sprint = button(page, 'Sprinten');
      // Towards the wall beside the den, or a slow machine would run past it.
      await hand.press(1, { x: x + 50, y });
      await hand.press(2, await middle(sprint));
      await expect(sprint).toHaveAttribute('aria-pressed', 'true');
      await hand.press(3, await middle(button(page, 'Handeln')));
      await expect(page.getByRole('dialog', { name: 'Schülerbau' })).toBeVisible();

      // The fingers stay down and count only after a new press.
      await page.keyboard.press('Escape');
      await expect(sprint).toHaveAttribute('aria-pressed', 'false');
      await hand.move(1, { x, y: y - 50 });
      await stands(page);
      await hand.lift();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      await walks(page, 'north', async () => {
        await hand.press(1, { x, y: y - 50 });
        await hand.press(2, await middle(sprint));
      });
      await expect(page.getByRole('meter', { name: 'Ausdauer' })).not.toHaveAttribute(
        'aria-valuenow',
        '100',
      );
    });

    test('a finger that the system takes away releases only what it held', async ({ page }) => {
      await startWalk(page, 'tap');
      await page.evaluate(() => {
        window.addEventListener('pointerdown', ({ pointerId }) => {
          document.title = String(pointerId);
        });
      });
      const hand = await fingersOn(page);
      const { x, y } = await middle(page.locator('.stick'));
      const sprint = button(page, 'Sprinten');
      await hand.press(1, { x, y });
      await hand.press(2, await middle(sprint));
      await expect(sprint).toHaveAttribute('aria-pressed', 'true');
      const pointerId = Number(await page.title());
      await sprint.dispatchEvent('pointercancel', { pointerId, pointerType: 'touch' });
      await expect(sprint).toHaveAttribute('aria-pressed', 'false');
      await hand.move(1, { x, y: y - 50 });
      await walks(page, 'north');
      await hand.cancel();
      await stands(page);
    });

    test('keys and stick take turns, and the one moved last steers', async ({ page }) => {
      await startWalk(page, 'tap');
      const hand = await fingersOn(page);
      const { x, y } = await middle(page.locator('.stick'));
      // A slow computer would walk all the way in the meantime.
      await button(page, 'Schleichen').tap();
      await page.keyboard.down('KeyW');
      await walks(page, 'north');
      // The key has sent the stick away. A touch brings it back, and the key goes on.
      await page.touchscreen.tap(8, 300);
      await expect(page.locator('.stick')).toBeVisible();
      await walks(page, 'north');
      await hand.press(1, { x, y: y + 50 });
      await walks(page, 'south');
      // No other key takes the stick away from under the thumb.
      await page.keyboard.press('KeyC');
      await expect(page.locator('.stick')).toBeVisible();
      await page.keyboard.press('KeyC');
      await walks(page, 'south');
      await hand.lift();
      await walks(page, 'north');
      await page.keyboard.up('KeyW');
      await stands(page);
    });

    test('a second finger presses buttons and places while the first one steers', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      const state = atDen(9, 1260);
      state.world.discoveries.push('leaderDen');
      await startWalk(page, 'tap', state);
      const hand = await fingersOn(page);
      const stick = await middle(page.locator('.stick'));
      const tap = (at: { x: number; y: number }, to = at) =>
        atOnce(page, async () => {
          await hand.press(9, stick);
          await hand.press(1, at);
          await hand.move(1, to);
          await hand.lift();
        });
      const hint = button(page, 'Trotzdem spielen');
      await tap(await middle(hint));
      await expect(hint).toBeHidden();
      for (const { opener, title } of PANELS) {
        await tap(await middle(button(page, opener)));
        await expect(page.getByRole('dialog', { name: title })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
      // The other way round, the one that presses is down first.
      const onMap = await middle(button(page, 'Karte'));
      await atOnce(page, async () => {
        await hand.press(1, onMap);
        await hand.press(9, stick);
        await hand.lift();
      });
      await expect(page.getByRole('dialog', { name: 'Karte' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // It is no press to rest a finger on a button.
      await hand.press(1, onMap);
      await page.waitForTimeout(1200);
      await hand.press(9, stick);
      await hand.lift();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      // Neither is it to slip from one button onto the next.
      const map = await boxOf(button(page, 'Karte'));
      const next = await boxOf(button(page, 'Pause'));
      const y = map.y + map.height / 2;
      await tap({ x: map.x + map.width - 6, y }, { x: next.x + 6, y });
      await expect(page.getByRole('dialog')).toHaveCount(0);
      // Or from the stick into the world.
      await page.evaluate(() => {
        document.querySelector('.stage')?.addEventListener('click', () => {
          document.title = 'world';
        });
      });
      const { x: left, width } = await boxOf(page.locator('.stick'));
      const rim = left + width;
      await tap({ x: rim - 8, y: stick.y }, { x: rim + 12, y: stick.y });
      await expect(page).not.toHaveTitle('world');
      // Nor is a swipe over the world.
      const den = await spotOf(page, state, 'apprenticeDen');
      await tap({ x: den.x, y: den.y - 80 }, den);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await tap(den);
      await expect(page.getByRole('dialog', { name: 'Schülerbau' })).toBeVisible();
      await expect(page).toHaveTitle('world');
      await page.keyboard.press('Escape');

      // In a menu each finger presses as well, but not what has moved below it by then. Where
      // the whole map fits, its answer moves the list.
      await page.setViewportSize({ width: 360, height: 1600 });
      await button(page, 'Karte').tap();
      const list = page.getByRole('dialog', { name: 'Karte' });
      await expect(list).toBeVisible();
      await settled(page);
      const { x: start, y: top } = await boxOf(list.getByRole('button', { name: /Kriegerbau/ }));
      const edge = { x: start + 20, y: top + 4 };
      const onWood = await middle(list.getByRole('button', { name: /Eichenwald/ }));
      await atOnce(page, async () => {
        await hand.press(1, onWood);
        await hand.press(9, edge);
        await hand.lift();
      });
      await settled(page);
      await expect(list.getByRole('status')).toHaveText('Route nach Eichenwald gesetzt.');
      await spotOn(page, { ...edge, width: 1, height: 1 }, '[aria-label*=Anführerbau]');
    });

    test('a swipe takes nothing from the next press without a finger', async ({ page }) => {
      await startWalk(page, 'tap');
      const hand = await fingersOn(page);
      const { x, y } = await middle(page.locator('.stick'));
      await hand.press(1, { x, y });
      await hand.move(1, { x, y: y + 50 });
      await hand.lift();
      await page.waitForTimeout(1200);
      const sneak = button(page, 'Schleichen');
      await sneak.dispatchEvent('click', { detail: 1 });
      await expect(sneak).toHaveAttribute('aria-pressed', 'true');
    });

    test('a thumb that rests while a panel opens or closes presses nothing there', async ({
      page,
    }) => {
      // Here the menu lies over the button.
      await page.setViewportSize({ width: 460, height: 500 });
      await startWalk(page, 'tap');
      const hand = await fingersOn(page);
      // This button opens the den at once. When the den closes, it comes back below the thumb.
      const act = button(page, 'Handeln');
      await hand.press(1, await middle(act));
      await expect(page.getByRole('dialog', { name: 'Schülerbau' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(act).toBeVisible();
      await hand.lift();
      await settled(page);
      await expect(page.getByRole('dialog')).toHaveCount(0);

      const pause = page.getByRole('dialog', { name: 'Pause' });
      const sneak = button(page, 'Schleichen');
      const box = await boxOf(sneak);
      await page.keyboard.press('Escape');
      await expect(pause).toBeVisible();
      const spot = await spotOn(page, box, 'dialog button');
      await page.keyboard.press('Escape');
      await expect(pause).toBeHidden();
      await page.evaluate(() => {
        const note = ({ target }: Event) => {
          if (target instanceof Element && target.closest('dialog button')) document.title = 'hit';
        };
        window.addEventListener('click', note, { capture: true });
      });

      await hand.press(1, spot);
      await expect(sneak).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      await expect(pause).toBeVisible();
      await settled(page);
      await hand.lift();
      // The browser does send this click, although the finger went down elsewhere.
      await expect(page).toHaveTitle('hit');
      await expect(pause).toBeVisible();
      await page.touchscreen.tap(spot.x, spot.y);
      await expect(pause).toBeHidden();

      // The other way round it rests on the menu while that closes.
      await page.keyboard.press('Escape');
      await expect(pause).toBeVisible();
      await settled(page);
      await hand.press(1, spot);
      await page.keyboard.press('Escape');
      await expect(pause).toBeHidden();
      await settled(page);
      await hand.lift();
      await settled(page);
      await expect(sneak).toHaveAttribute('aria-pressed', 'false');
      await page.touchscreen.tap(spot.x, spot.y);
      await expect(sneak).toHaveAttribute('aria-pressed', 'true');
    });

    test('turning the device takes the stick away until a new press', async ({ page }) => {
      await page.setViewportSize({ width: 640, height: 360 });
      await startWalk(page, 'tap');
      const hand = await fingersOn(page);
      const before = await middle(page.locator('.stick'));
      await hand.press(1, { x: before.x, y: before.y - 50 });
      await walks(page, 'north');
      await page.setViewportSize({ width: 360, height: 640 });
      await stands(page);
      await hand.move(1, { x: before.x + 5, y: before.y - 40 });
      await stands(page);
      await expect(page.locator('.knob')).toHaveAttribute('style', /translate\(0px(, 0px)?\)/);
      // The old finger may stay where it is.
      const { x, y } = await middle(page.locator('.stick'));
      await hand.press(2, { x, y: y - 50 });
      await walks(page, 'north');
      // It need not even move.
      await page.setViewportSize({ width: 640, height: 360 });
      await stands(page);
      await hand.press(3, { x: before.x, y: before.y - 50 });
      await walks(page, 'north');
    });
  });
});
