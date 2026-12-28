import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UICON_NAMES, UiIcon, type UiIconSize } from './UiIcon';

describe('UiIcon (#178, REQ-UX-017)', () => {
  it('renders decorative icon by default with aria-hidden and zero editorial-display class', () => {
    const { container } = render(<UiIcon name="palette" />);
    const icon = container.querySelector('i');

    expect(icon).not.toBeNull();
    expect(icon).toHaveClass('ui-icon', 'ui-icon--md', 'fi', 'fi-ts-palette');
    expect(icon).not.toHaveClass('editorial-display');
    expect(icon).toHaveAttribute('data-uicon', 'palette');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).not.toHaveAttribute('role');
    expect(icon).not.toHaveAttribute('aria-label');
  });

  it('renders labeled icon with role="img" and aria-label without aria-hidden', () => {
    render(<UiIcon name="trophy" size="lg" label="Trophy icon" className="custom-icon" />);
    const icon = screen.getByRole('img', { name: 'Trophy icon' });

    expect(icon).toHaveClass('ui-icon', 'ui-icon--lg', 'fi', 'fi-ts-trophy', 'custom-icon');
    expect(icon).toHaveAttribute('data-uicon', 'trophy');
    expect(icon).not.toHaveAttribute('aria-hidden');
  });

  it('supports all four size modifiers (xs, sm, md, lg)', () => {
    const sizes: readonly UiIconSize[] = ['xs', 'sm', 'md', 'lg'];
    for (const size of sizes) {
      const { container, unmount } = render(<UiIcon name="shield" size={size} />);
      const icon = container.querySelector('i');
      expect(icon).toHaveClass(`ui-icon--${size}`, 'fi', 'fi-ts-shield');
      unmount();
    }
  });

  it('maintains 100% bidirectional parity between UICON_NAMES and uicons-thin-straight.css', () => {
    const assetsDir = path.resolve(__dirname, '..', 'assets', 'uicons');
    const cssPath = path.join(assetsDir, 'uicons-thin-straight.css');
    const woff2Path = path.join(assetsDir, 'uicons-thin-straight.woff2');
    const css = fs.readFileSync(cssPath, 'utf-8');

    const uniqueNames = new Set<string>(UICON_NAMES);
    expect(uniqueNames.size).toBe(46);
    expect(UICON_NAMES).toHaveLength(46);

    const ruleMatches = Array.from(css.matchAll(/\.fi-ts-([a-z0-9-]+):before\s*\{/g)).map(
      (match) => match[1],
    );
    const cssNames = new Set<string>(ruleMatches);

    expect(ruleMatches).toHaveLength(cssNames.size);
    expect([...cssNames].sort()).toEqual([...uniqueNames].sort());

    const fontFaceMatch = css.match(/@font-face\s*\{[^}]*\}/);
    expect(fontFaceMatch).not.toBeNull();
    expect(fontFaceMatch?.[0]).toContain('./uicons-thin-straight.woff2');
    expect(fontFaceMatch?.[0]).not.toMatch(/https?:\/\//);

    const woff2Bytes = fs.readFileSync(woff2Path);
    expect(woff2Bytes.length).toBe(528928);
    expect(woff2Bytes.subarray(0, 4).toString('ascii')).toBe('wOF2');
  });
});
