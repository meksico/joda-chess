import { expect, type Locator, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
export { resetDevProfilePrefs } from './resetDevPrefs';

export interface ViewportSpec {
  name: string;
  width: number;
  height: number;
  isPortrait: boolean;
}

export const NINE_VIEWPORTS: readonly ViewportSpec[] = [
  { name: 'SE Portrait', width: 320, height: 568, isPortrait: true },
  { name: 'Phone Portrait 375', width: 375, height: 667, isPortrait: true },
  { name: 'Phone Portrait 390', width: 390, height: 844, isPortrait: true },
  { name: 'Tablet Portrait', width: 768, height: 1024, isPortrait: true },
  { name: 'SE Landscape', width: 568, height: 320, isPortrait: false },
  { name: 'Phone Landscape 667', width: 667, height: 375, isPortrait: false },
  { name: 'Phone Landscape 844', width: 844, height: 390, isPortrait: false },
  { name: 'Tablet Landscape', width: 1024, height: 768, isPortrait: false },
  { name: 'Desktop', width: 1280, height: 800, isPortrait: false },
] as const;

export async function assertZeroOverflow(
  page: Page,
  options?: { checkVertical?: boolean },
): Promise<void> {
  const checkVertical = Boolean(options?.checkVertical);
  const audit = await page.evaluate((verifyVertical) => {
    const isDescendantOfHorizontalScrollStrip = (el: Element): boolean => {
      let parent = el.parentElement;
      while (parent) {
        if (parent.getAttribute('data-scroll-x') === 'true') {
          const pStyle = window.getComputedStyle(parent);
          if (
            pStyle.flexDirection === 'row' &&
            (pStyle.overflowX === 'auto' || pStyle.overflowX === 'scroll')
          ) {
            return true;
          }
        }
        parent = parent.parentElement;
      }
      return false;
    };

    const vw = window.innerWidth;
    const outOfBounds: Array<{ tag: string; id: string; left: number; right: number }> = [];
    for (const el of document.querySelectorAll('*')) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') {
        continue;
      }
      if (isDescendantOfHorizontalScrollStrip(el)) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        continue;
      }
      if (rect.right > vw + 0.5 || rect.left < -0.5) {
        outOfBounds.push({
          tag: el.tagName.toLowerCase(),
          id: el.id,
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        });
      }
    }

    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
      verifyVertical,
      outOfBounds,
    };
  }, checkVertical);

  expect(
    audit.scrollWidth,
    `Horizontal overflow: scrollWidth=${audit.scrollWidth} > clientWidth=${audit.clientWidth}`,
  ).toBeLessThanOrEqual(audit.clientWidth);
  if (audit.verifyVertical) {
    expect(
      audit.scrollHeight,
      `Vertical overflow: scrollHeight=${audit.scrollHeight} > clientHeight=${audit.clientHeight}`,
    ).toBeLessThanOrEqual(audit.clientHeight);
  }
  expect(audit.outOfBounds, JSON.stringify(audit.outOfBounds)).toEqual([]);
}

export async function openAccountMenu(page: Page): Promise<Locator> {
  const popover = page.locator(`#${ANCHORS.accountMenuPopover}`);
  if (await popover.isVisible()) {
    return popover;
  }
  await page.getByRole('button', { name: /account menu|меню акаунта/i }).click();
  await expect(popover).toBeVisible();
  return popover;
}

export async function switchMenuLanguage(
  page: Page,
  targetLang: 'en' | 'uk',
  options?: { close?: boolean },
): Promise<void> {
  const popover = await openAccountMenu(page);
  const langBtn = popover.getByRole('button', {
    name: targetLang.toUpperCase(),
    exact: true,
  });
  await langBtn.click();
  await expect(langBtn).toHaveAttribute('aria-pressed', 'true');
  if (options?.close !== false) {
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
  }
}

export async function openSettingsFromMenu(page: Page): Promise<Locator> {
  const popover = await openAccountMenu(page);
  await popover.getByRole('button', { name: /settings|налаштування/i }).click();
  const modal = page.locator(`#${ANCHORS.settingsModal}`);
  await expect(modal).toBeVisible();
  return modal;
}

export async function navigateViaMenu(page: Page, nameRegex: RegExp): Promise<void> {
  const popover = await openAccountMenu(page);
  await popover.getByRole('button', { name: nameRegex }).click();
}
