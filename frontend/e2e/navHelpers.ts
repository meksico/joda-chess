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

export const EDITORIAL_DEV_ID_PATTERN =
  /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;

export interface EditorialContractOptions {
  rootSelector: string;
  hasBoard?: boolean;
  hasTopBar?: boolean;
  requireDisplayFont?: boolean;
  topbarVariant?: 'editorial-hub' | 'editorial-roadmap' | 'editorial-game';
  bottomNav?: 'visible' | 'hidden';
  hasActionBar?: boolean;
  checkVerticalOverflow?: boolean;
  label?: string;
}

export async function assertEditorialContract(
  page: Page,
  opts: EditorialContractOptions,
): Promise<void> {
  const ctx = opts.label ? ` [${opts.label}]` : ` [${opts.rootSelector}]`;
  const hasTopBar = opts.hasTopBar !== false;

  if (opts.hasBoard) {
    await expect
      .poll(
        () =>
          page.evaluate((sel) => {
            const img = document.querySelector<HTMLImageElement>(`${sel} .cboard-stage img.piece-img`);
            return Boolean(img && img.complete && img.naturalWidth === 216 && img.naturalHeight === 324);
          }, opts.rootSelector),
        { message: `Expected 216x324 satin WebP piece image inside ${opts.rootSelector}${ctx}` },
      )
      .toBe(true);
  }

  const snap = await page.evaluate(
    ({ rootSelector, hasBoard, bottomNavId }) => {
      const root = document.querySelector<HTMLElement>(rootSelector);
      if (!root) {
        return { missingRoot: true as const };
      }
      const isVisible = (el: Element): boolean => {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return false;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };

      const topbar = root.querySelector<HTMLElement>(
        '.arena-topbar.editorial-topbar, .editorial-signin-topbar',
      );
      const topbarRect = topbar && isVisible(topbar) ? topbar.getBoundingClientRect() : null;
      const topbarVariant = topbar?.getAttribute('data-topbar-variant') ?? null;
      const controlSelector =
        '.editorial-brand-mark, .editorial-back-btn, .editorial-avatar-btn, .editorial-menu-btn, .editorial-topbar-badge, .editorial-streak-pill';
      const squareSet = new Set([
        'editorial-brand-mark',
        'editorial-back-btn',
        'editorial-avatar-btn',
        'editorial-menu-btn',
      ]);
      const topbarControls = topbar
        ? Array.from(topbar.querySelectorAll<HTMLElement>(controlSelector))
            .filter(isVisible)
            .map((el) => {
              const r = el.getBoundingClientRect();
              const isSquare = Array.from(el.classList).some((c) => squareSet.has(c));
              return {
                cls: el.className,
                height: Math.round(r.height * 10) / 10,
                width: Math.round(r.width * 10) / 10,
                isSquare,
              };
            })
        : [];

      const bottomNav = root.querySelector<HTMLElement>(`#${bottomNavId}`);
      const bottomNavVisible = Boolean(bottomNav && isVisible(bottomNav));
      const bottomNavTabHeights = bottomNavVisible
        ? Array.from(bottomNav!.querySelectorAll<HTMLElement>('.editorial-bottom-nav__tab'))
            .filter(isVisible)
            .map((el) => Math.round(el.getBoundingClientRect().height * 10) / 10)
        : [];

      const actionBar = root.querySelector<HTMLElement>('.editorial-play-action-bar');
      const actionBarRect =
        actionBar && isVisible(actionBar) ? actionBar.getBoundingClientRect() : null;
      const actionBarInDesktopGrid = Boolean(actionBar?.closest('.editorial-play-desktop-grid'));
      const actionBarBtnHeights =
        actionBar && isVisible(actionBar)
          ? Array.from(actionBar.querySelectorAll<HTMLElement>('.editorial-play-action-btn'))
              .filter(isVisible)
              .map((el) => Math.round(el.getBoundingClientRect().height * 10) / 10)
          : [];

      const stripToggleHeights = Array.from(
        root.querySelectorAll<HTMLElement>('.editorial-play-coach-toggle'),
      )
        .filter(isVisible)
        .map((el) => Math.round(el.getBoundingClientRect().height * 10) / 10);

      const statusBar = root.querySelector<HTMLElement>('.editorial-play-status-bar');
      const statusBarVisible = Boolean(statusBar && isVisible(statusBar));
      const statusBarRect = statusBarVisible ? statusBar!.getBoundingClientRect() : null;
      const statusBarInDesktopGrid = Boolean(statusBar?.closest('.editorial-play-desktop-grid'));
      const statusBarHeight = statusBarRect
        ? Math.round(statusBarRect.height * 10) / 10
        : null;

      const uiFontFamily = window.getComputedStyle(root).fontFamily;
      const displaySelector =
        '.editorial-display, .editorial-brand-title, .editorial-header-title, .editorial-bottom-nav__tab, .editorial-play-action-btn, .editorial-play-coach-title';
      const displayFonts = Array.from(root.querySelectorAll<HTMLElement>(displaySelector))
        .filter(isVisible)
        .map((el) => ({
          cls: el.className,
          fontFamily: window.getComputedStyle(el).fontFamily,
        }));

      const nonZeroRadiusEls: Array<{ tag: string; cls: string; radius: string }> = [];
      for (const el of root.querySelectorAll<HTMLElement>('*')) {
        if (el.closest('.cboard-stage') || !isVisible(el)) {
          continue;
        }
        const radius = window.getComputedStyle(el).borderRadius;
        if (radius !== '0px') {
          nonZeroRadiusEls.push({
            tag: el.tagName.toLowerCase(),
            cls: el.className,
            radius,
          });
        }
      }

      const stage = hasBoard ? root.querySelector<HTMLElement>('.cboard-stage') : null;
      const stageRect = stage ? stage.getBoundingClientRect() : null;
      const canvas = hasBoard
        ? root.querySelector<HTMLElement>('.editorial-play-board-canvas')
        : null;
      const canvasRect = canvas ? canvas.getBoundingClientRect() : null;
      const portraitBody = root.querySelector<HTMLElement>('.editorial-play-portrait-body');
      const isPortraitArena = Boolean(portraitBody && isVisible(portraitBody));
      const boardEl = hasBoard
        ? root.querySelector<HTMLElement>('.cboard-stage .cboard, .cboard-stage')
        : null;
      const boardRect = boardEl ? boardEl.getBoundingClientRect() : null;
      const boardCols = Number.parseInt(boardEl?.getAttribute('data-board-cols') ?? '0', 10) || 0;
      const boardRows = Number.parseInt(boardEl?.getAttribute('data-board-rows') ?? '0', 10) || 0;
      const pieces = hasBoard
        ? Array.from(root.querySelectorAll<HTMLImageElement>('.cboard-stage img.piece-img'))
        : [];
      const pieceSrcRe = /\/pieces\/luxury-satin\/[wb][KQRBNP]\.webp$/;
      const invalidPieces = pieces
        .filter(
          (img) =>
            !img.complete ||
            img.naturalWidth !== 216 ||
            img.naturalHeight !== 324 ||
            !pieceSrcRe.test(img.getAttribute('src') ?? ''),
        )
        .map((img) => ({
          src: img.getAttribute('src') ?? '',
          w: img.naturalWidth,
          h: img.naturalHeight,
          complete: img.complete,
        }));

      return {
        missingRoot: false as const,
        vw: window.innerWidth,
        vh: window.innerHeight,
        topbarHeight: topbarRect ? Math.round(topbarRect.height * 10) / 10 : null,
        topbarVariant,
        topbarControls,
        bottomNavVisible,
        bottomNavTabHeights,
        actionBarInDesktopGrid,
        actionBarBottom: actionBarRect ? Math.round(actionBarRect.bottom * 10) / 10 : null,
        actionBarBtnHeights,
        stripToggleHeights,
        statusBarInDesktopGrid,
        statusBarTop: statusBarRect ? Math.round(statusBarRect.top * 10) / 10 : null,
        statusBarBottom: statusBarRect ? Math.round(statusBarRect.bottom * 10) / 10 : null,
        statusBarHeight,
        uiFontFamily,
        displayFonts,
        nonZeroRadiusEls,
        isPortraitArena,
        boardTop: boardRect ? Math.round(boardRect.top * 10) / 10 : null,
        boardWidth: boardRect ? Math.round(boardRect.width * 10) / 10 : 0,
        boardCanvasWidth: canvasRect ? Math.round(canvasRect.width * 10) / 10 : 0,
        boardCols,
        boardRows,
        boardStageWidth: stageRect ? Math.round(stageRect.width) : 0,
        boardStageHeight: stageRect ? Math.round(stageRect.height) : 0,
        pieceCount: pieces.length,
        invalidPieces,
        rootText: root.innerText,
      };
    },
    {
      rootSelector: opts.rootSelector,
      hasBoard: Boolean(opts.hasBoard),
      bottomNavId: ANCHORS.editorialBottomNav,
    },
  );

  expect(snap.missingRoot, `Missing root ${opts.rootSelector}${ctx}`).toBe(false);
  if (snap.missingRoot) {
    return;
  }

  if (hasTopBar) {
    const effectiveVariant = opts.topbarVariant ?? snap.topbarVariant;
    const expectedTopbar =
      snap.vh <= 360 && effectiveVariant === 'editorial-game' ? 38 : snap.vh <= 430 ? 42 : 52;
    expect(snap.topbarHeight, `topbar height${ctx}`).not.toBeNull();
    expect(snap.topbarHeight!, `topbar height${ctx}`).toBeGreaterThanOrEqual(expectedTopbar - 1);
    expect(snap.topbarHeight!, `topbar height${ctx}`).toBeLessThanOrEqual(expectedTopbar + 1);
    if (opts.topbarVariant) {
      expect(snap.topbarVariant, `topbar variant${ctx}`).toBe(opts.topbarVariant);
    }
    expect(snap.topbarControls.length, `topbar controls count${ctx}`).toBeGreaterThanOrEqual(1);
    for (const ctrl of snap.topbarControls) {
      expect(ctrl.height, `control height (${ctrl.cls})${ctx}`).toBeGreaterThanOrEqual(31);
      expect(ctrl.height, `control height (${ctrl.cls})${ctx}`).toBeLessThanOrEqual(33);
      if (ctrl.isSquare) {
        expect(ctrl.width, `square control width (${ctrl.cls})${ctx}`).toBeGreaterThanOrEqual(31);
        expect(ctrl.width, `square control width (${ctrl.cls})${ctx}`).toBeLessThanOrEqual(33);
      }
    }
  }

  if (opts.bottomNav === 'visible') {
    const expectedTabH = snap.vh <= 430 ? 36 : 46;
    expect(snap.bottomNavVisible, `bottom nav visible${ctx}`).toBe(true);
    expect(snap.bottomNavTabHeights.length, `bottom nav tabs${ctx}`).toBe(3);
    for (const h of snap.bottomNavTabHeights) {
      expect(h, `bottom nav tab height${ctx}`).toBeGreaterThanOrEqual(expectedTabH - 1);
      expect(h, `bottom nav tab height${ctx}`).toBeLessThanOrEqual(expectedTabH + 2);
    }
  } else if (opts.bottomNav === 'hidden') {
    expect(snap.bottomNavVisible, `bottom nav hidden${ctx}`).toBe(false);
  }

  if (opts.hasActionBar) {
    const expectedBtnH = snap.actionBarInDesktopGrid
      ? snap.vh <= 360
        ? 30
        : snap.vw <= 899 || snap.vh <= 430
          ? 34
          : 46
      : snap.vh <= 430
        ? 36
        : 46;
    expect(snap.actionBarBtnHeights.length, `action bar buttons${ctx}`).toBeGreaterThanOrEqual(2);
    for (const h of snap.actionBarBtnHeights) {
      expect(h, `action bar button height${ctx}`).toBeGreaterThanOrEqual(expectedBtnH - 1);
      expect(h, `action bar button height${ctx}`).toBeLessThanOrEqual(expectedBtnH + 2);
    }
  }

  for (const h of snap.stripToggleHeights) {
    expect(h, `strip toggle height${ctx}`).toBeGreaterThanOrEqual(35);
    expect(h, `strip toggle height${ctx}`).toBeLessThanOrEqual(38);
  }

  if (snap.statusBarHeight !== null) {
    const expectedStatusH = snap.statusBarInDesktopGrid
      ? snap.vh <= 360
        ? 24
        : snap.vw <= 899 || snap.vh <= 430
          ? 26
          : 34
      : 34;
    expect(snap.statusBarHeight, `status bar height${ctx}`).toBeGreaterThanOrEqual(
      expectedStatusH - 1,
    );
  }

  // REQ-UX-022: Status bar sits above the board everywhere; action bar sits above status bar in portrait.
  if (opts.hasBoard && opts.hasActionBar && snap.statusBarBottom !== null && snap.boardTop !== null) {
    expect(
      snap.statusBarBottom,
      `statusBar above board${ctx}`,
    ).toBeLessThanOrEqual(snap.boardTop + 1);
    if (!snap.actionBarInDesktopGrid && snap.actionBarBottom !== null && snap.statusBarTop !== null) {
      expect(
        snap.actionBarBottom,
        `actionBar above statusBar in portrait${ctx}`,
      ).toBeLessThanOrEqual(snap.statusBarTop + 1);
    }
  }

  expect(snap.uiFontFamily, `UI font family${ctx}`).toMatch(/inter/i);
  if (opts.requireDisplayFont !== false) {
    expect(snap.displayFonts.length, `display font elements${ctx}`).toBeGreaterThanOrEqual(1);
  }
  for (const df of snap.displayFonts) {
    expect(df.fontFamily, `display font (${df.cls})${ctx}`).toMatch(/barlow condensed/i);
  }

  expect(snap.nonZeroRadiusEls, `non-zero border-radius outside .cboard-stage${ctx}`).toEqual([]);

  if (opts.hasBoard) {
    expect(snap.boardStageWidth, `board stage width${ctx}`).toBeGreaterThan(100);
    expect(snap.boardStageHeight, `board stage height${ctx}`).toBeGreaterThan(100);
    if (snap.isPortraitArena && snap.boardCols > 0 && snap.boardCols === snap.boardRows) {
      const expectedColWidth = Math.min(snap.vw, 430) - (snap.vw > 430 ? 2 : 0);
      expect(
        snap.boardCanvasWidth,
        `portrait board canvas full width${ctx} (canvas=${snap.boardCanvasWidth}, expected>=${expectedColWidth - 2})`,
      ).toBeGreaterThanOrEqual(expectedColWidth - 2);
      expect(
        snap.boardWidth,
        `portrait square board 100% column width${ctx} (board=${snap.boardWidth}, expected>=${expectedColWidth - 2})`,
      ).toBeGreaterThanOrEqual(expectedColWidth - 2);
    }
    expect(snap.pieceCount, `piece image count${ctx}`).toBeGreaterThan(0);
    expect(snap.invalidPieces, `invalid satin WebP pieces${ctx}`).toEqual([]);
  }

  expect(snap.rootText, `visible dev IDs${ctx}`).not.toMatch(EDITORIAL_DEV_ID_PATTERN);
  await assertZeroOverflow(page, { checkVertical: Boolean(opts.checkVerticalOverflow) });
}

export interface ModalTouchContractOptions {
  minGapPx?: number;
  label?: string;
}

export async function assertModalTouchContract(
  page: Page,
  dialogSelector: string,
  options?: ModalTouchContractOptions,
): Promise<void> {
  const ctx = options?.label ? ` [${options.label}]` : ` [${dialogSelector}]`;
  const minGapPx = options?.minGapPx ?? 7.5;

  const snap = await page.evaluate(
    ({ sel, gapFloor }) => {
      const dialog = document.querySelector<HTMLElement>(sel);
      if (!dialog) {
        return { missing: true as const };
      }
      const isVisible = (el: Element): boolean => {
        const s = window.getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden') {
          return false;
        }
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const expectedMin = vh <= 430 ? 40 : 44;
      const dialogRect = dialog.getBoundingClientRect();
      const dialogStyle = window.getComputedStyle(dialog);

      const backdrop = dialog.closest<HTMLElement>('[data-editorial-modal-backdrop="true"]');
      const backdropRect = backdrop?.getBoundingClientRect() ?? null;
      const backdropStyle = backdrop ? window.getComputedStyle(backdrop) : null;

      const controlSelector =
        'button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]';
      const smallControls: Array<{ label: string; w: number; h: number }> = [];
      for (const el of dialog.querySelectorAll<HTMLElement>(controlSelector)) {
        if (!isVisible(el)) {
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.width < expectedMin - 0.5 || r.height < expectedMin - 0.5) {
          smallControls.push({
            label: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40),
            w: Math.round(r.width * 10) / 10,
            h: Math.round(r.height * 10) / 10,
          });
        }
      }

      const getScrollContainer = (el: Element): Element | null => {
        let cur = el.parentElement;
        while (cur && cur !== dialog) {
          const s = window.getComputedStyle(cur);
          if (
            s.overflowY === 'auto' ||
            s.overflowY === 'scroll' ||
            s.overflowX === 'auto' ||
            s.overflowX === 'scroll'
          ) {
            return cur;
          }
          cur = cur.parentElement;
        }
        return dialog;
      };

      const buttons = Array.from(dialog.querySelectorAll<HTMLElement>('button')).filter(isVisible);
      const tightPairs: Array<{ a: string; b: string; gap: number }> = [];
      for (let i = 0; i < buttons.length; i++) {
        const scA = getScrollContainer(buttons[i]);
        const ar = buttons[i].getBoundingClientRect();
        const aLabel = (buttons[i].getAttribute('aria-label') || buttons[i].textContent || `btn${i}`)
          .trim()
          .slice(0, 28);
        for (let j = i + 1; j < buttons.length; j++) {
          // Skip pairs in separate scroll layers (e.g., scrolled body item behind sticky footer)
          if (scA !== getScrollContainer(buttons[j])) {
            continue;
          }
          const br = buttons[j].getBoundingClientRect();
          const dx = Math.max(0, br.left - ar.right, ar.left - br.right);
          const dy = Math.max(0, br.top - ar.bottom, ar.top - br.bottom);
          const sep = Math.max(dx, dy);
          if (sep < gapFloor) {
            const bLabel = (
              buttons[j].getAttribute('aria-label') ||
              buttons[j].textContent ||
              `btn${j}`
            )
              .trim()
              .slice(0, 28);
            tightPairs.push({
              a: aLabel,
              b: bLabel,
              gap: Math.round(sep * 10) / 10,
            });
          }
        }
      }

      return {
        missing: false as const,
        vw,
        vh,
        expectedMin,
        role: dialog.getAttribute('role'),
        ariaModal: dialog.getAttribute('aria-modal'),
        borderRadius: dialogStyle.borderRadius,
        dialogFits:
          dialogRect.left >= -0.5 &&
          dialogRect.right <= vw + 0.5 &&
          dialogRect.top >= -0.5 &&
          dialogRect.bottom <= vh + 0.5,
        hasBackdrop: Boolean(backdrop && backdropRect && backdropStyle),
        backdropWidth: backdropRect ? Math.round(backdropRect.width) : 0,
        backdropHeight: backdropRect ? Math.round(backdropRect.height) : 0,
        backdropZ: backdropStyle ? Number.parseInt(backdropStyle.zIndex || '0', 10) : 0,
        backdropBg: backdropStyle?.backgroundColor ?? '',
        smallControls,
        tightPairs,
      };
    },
    { sel: dialogSelector, gapFloor: minGapPx },
  );

  expect(snap.missing, `Missing modal${ctx}`).toBe(false);
  if (snap.missing) {
    return;
  }
  expect(snap.role, `modal role${ctx}`).toBe('dialog');
  expect(snap.ariaModal, `modal aria-modal${ctx}`).toBe('true');
  expect(snap.borderRadius, `modal border-radius${ctx}`).toBe('0px');
  expect(snap.dialogFits, `modal viewport fit${ctx}`).toBe(true);
  expect(snap.hasBackdrop, `modal backdrop present${ctx}`).toBe(true);
  expect(snap.backdropWidth, `backdrop width${ctx}`).toBeGreaterThanOrEqual(snap.vw - 1);
  expect(snap.backdropHeight, `backdrop height${ctx}`).toBeGreaterThanOrEqual(snap.vh - 1);
  expect(snap.backdropZ, `backdrop z-index${ctx}`).toBeGreaterThanOrEqual(200);
  expect(snap.backdropBg, `backdrop dimmed bg${ctx}`).not.toBe('rgba(0, 0, 0, 0)');
  expect(snap.backdropBg, `backdrop transparent${ctx}`).not.toBe('transparent');
  expect(snap.smallControls, `controls below ${snap.expectedMin}px${ctx}`).toEqual([]);
  expect(snap.tightPairs, `button pairs closer than ${minGapPx}px${ctx}`).toEqual([]);
  await assertZeroOverflow(page, { checkVertical: snap.vh <= 430 || snap.vw <= 768 });
}
