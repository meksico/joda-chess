import { expect, type Locator, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
export { resetDevProfilePrefs } from './resetDevPrefs';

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
