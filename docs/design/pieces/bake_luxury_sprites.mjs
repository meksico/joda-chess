/**
 * Deterministic sprite baker for JodaChess Luxury 3D Satin chess figurines.
 *
 * Reproduces the 12 approved 216x324 transparent WebP sprites in `./luxury-satin/`
 * directly from `./source/chess_set_sprite_sheet_v3.jpg`.
 *
 * Usage (from repo root, reusing frontend's installed Playwright Chromium):
 *   node docs/design/pieces/bake_luxury_sprites.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(repoRoot, 'frontend/node_modules/playwright'));

const SRC_PATH = path.join(__dirname, 'source/chess_set_sprite_sheet_v3.jpg');
const OUT_DIR = path.join(__dirname, 'luxury-satin');

// Approved golden visual constants — do not alter without re-checking contact sheet!
const CONFIG = {
  outW: 216,
  outH: 324,
  bottomY: 288,
  scaleX: 0.94,
  scaleY: 0.82,
  strokeRadius: 4.5,
  strokeRGB: [17, 19, 24], // #111318
  shadowWideBlurPx: 9.5,
  shadowWideColor: 'rgba(10, 12, 16, 0.36)',
  shadowWideOffsetYFactor: 0.24,
  shadowWideRxFactor: 0.56,
  shadowWideRyFactor: 0.31,
  shadowAoBlurPx: 4.5,
  shadowAoColor: 'rgba(8, 10, 14, 0.44)',
  shadowAoOffsetYFactor: 0.26,
  shadowAoRxFactor: 0.525,
  shadowAoRyFactor: 0.285,
  webpQuality: 0.94,
};

async function main() {
  const b64 = fs.readFileSync(SRC_PATH).toString('base64');
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage();
    const result = await page.evaluate(async ({ imgB64, cfg }) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${imgB64}`;
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
      });

      const W = img.naturalWidth;
      const H = img.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, W, H);
      const d = imageData.data;

      const idxAt = (x, y) => (y * W + x) * 4;
      const corners = [idxAt(2, 2), idxAt(W - 3, 2), idxAt(2, H - 3), idxAt(W - 3, H - 3)];
      const bgR = Math.round(corners.reduce((s, i) => s + d[i], 0) / 4);
      const bgG = Math.round(corners.reduce((s, i) => s + d[i + 1], 0) / 4);
      const bgB = Math.round(corners.reduce((s, i) => s + d[i + 2], 0) / 4);

      const isBgLike = (i) => {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
        return dist < 82 || (g > r + 24 && g > b + 24 && g > 75);
      };

      const bgMask = new Uint8Array(W * H);
      const stack = new Int32Array(W * H);
      let sp = 0;
      const pushIf = (x, y) => {
        const p = y * W + x;
        if (!bgMask[p] && isBgLike(p * 4)) {
          bgMask[p] = 1;
          stack[sp++] = p;
        }
      };
      for (let x = 0; x < W; x++) {
        pushIf(x, 0);
        pushIf(x, H - 1);
      }
      for (let y = 0; y < H; y++) {
        pushIf(0, y);
        pushIf(W - 1, y);
      }
      while (sp > 0) {
        const p = stack[--sp];
        const x = p % W;
        const y = (p - x) / W;
        if (x > 0) pushIf(x - 1, y);
        if (x + 1 < W) pushIf(x + 1, y);
        if (y > 0) pushIf(x, y - 1);
        if (y + 1 < H) pushIf(x, y + 1);
      }

      // Alpha + neutral achromatic green despill (zero green halo on alabaster/graphite)
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = y * W + x;
          const i = p * 4;
          if (bgMask[p]) {
            d[i + 3] = 0;
            continue;
          }
          let r = d[i], g = d[i + 1], b = d[i + 2];
          let adjBg = 0;
          if (x > 0 && bgMask[p - 1]) adjBg++;
          if (x + 1 < W && bgMask[p + 1]) adjBg++;
          if (y > 0 && bgMask[p - W]) adjBg++;
          if (y + 1 < H && bgMask[p + W]) adjBg++;

          const maxRB = Math.max(r, b);
          if (g > maxRB) {
            const excess = g - maxRB;
            g = maxRB;
            if (adjBg > 0 && excess > 10) {
              d[i + 3] = Math.round(255 * Math.max(0.18, 1 - excess / 88));
              const lum = Math.min(r, g, b);
              r = Math.round(r * 0.4 + lum * 0.6);
              g = Math.round(g * 0.4 + lum * 0.6);
              b = Math.round(b * 0.4 + lum * 0.6);
            }
          }
          if (adjBg > 0 && g - Math.min(r, b) > 14) {
            const lum = Math.round((r + b) * 0.5);
            r = lum;
            g = lum;
            b = lum;
          }
          d[i] = r;
          d[i + 1] = g;
          d[i + 2] = b;
        }
      }
      ctx.putImageData(imageData, 0, 0);

      const seen = new Uint8Array(W * H);
      const islands = [];
      const q = new Int32Array(W * H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = y * W + x;
          if (seen[p] || d[p * 4 + 3] <= 40) continue;
          let head = 0, tail = 0;
          q[tail++] = p;
          seen[p] = 1;
          let minX = x, maxX = x, minY = y, maxY = y, area = 0;
          while (head < tail) {
            const cp = q[head++];
            const cx = cp % W;
            const cy = (cp - cx) / W;
            area++;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            if (cx > 0 && !seen[cp - 1] && d[(cp - 1) * 4 + 3] > 40) { seen[cp - 1] = 1; q[tail++] = cp - 1; }
            if (cx + 1 < W && !seen[cp + 1] && d[(cp + 1) * 4 + 3] > 40) { seen[cp + 1] = 1; q[tail++] = cp + 1; }
            if (cy > 0 && !seen[cp - W] && d[(cp - W) * 4 + 3] > 40) { seen[cp - W] = 1; q[tail++] = cp - W; }
            if (cy + 1 < H && !seen[cp + W] && d[(cp + W) * 4 + 3] > 40) { seen[cp + W] = 1; q[tail++] = cp + W; }
          }
          if (area >= 1500) {
            islands.push({
              minX, maxX, minY, maxY,
              w: maxX - minX + 1,
              h: maxY - minY + 1,
              cx: (minX + maxX) / 2,
              cy: (minY + maxY) / 2,
            });
          }
        }
      }
      if (islands.length !== 12) {
        return { ok: false, count: islands.length };
      }

      islands.sort((a, b) => a.cy - b.cy);
      const rowW = islands.slice(0, 6).sort((a, b) => a.cx - b.cx);
      const rowB = islands.slice(6, 12).sort((a, b) => a.cx - b.cx);
      const names = ['K', 'Q', 'R', 'B', 'N', 'P'];
      const ordered = [
        ...rowW.map((box, i) => ({ code: `w${names[i]}`, box })),
        ...rowB.map((box, i) => ({ code: `b${names[i]}`, box })),
      ];

      const { outW, outH, bottomY, scaleX, scaleY, strokeRadius: R, strokeRGB } = cfg;
      const Rceil = Math.ceil(R + 1.0);
      const offsets = [];
      for (let dy = -Rceil; dy <= Rceil; dy++) {
        for (let dx = -Rceil; dx <= Rceil; dx++) {
          const dist = Math.hypot(dx, dy);
          if (dist <= R + 0.9) offsets.push([dx, dy, dist]);
        }
      }
      offsets.sort((a, b) => a[2] - b[2]);

      const measureBase = (box) => {
        const yStart = Math.round(box.minY + box.h * 0.72);
        let bMinX = box.maxX, bMaxX = box.minX;
        for (let y = yStart; y <= box.maxY; y++) {
          for (let x = box.minX; x <= box.maxX; x++) {
            if (d[(y * W + x) * 4 + 3] > 120) {
              if (x < bMinX) bMinX = x;
              if (x > bMaxX) bMaxX = x;
            }
          }
        }
        return { baseW: bMaxX - bMinX + 1, baseCx: (bMinX + bMaxX) / 2 };
      };

      const sprites = {};
      for (const { code, box } of ordered) {
        const { baseW, baseCx } = measureBase(box);
        const drawW = Math.round(box.w * scaleX);
        const drawH = Math.round(box.h * scaleY);
        const scaledBaseW = baseW * scaleX;
        const drawX = Math.round(outW / 2 - (baseCx - box.minX) * scaleX);
        const drawY = bottomY - drawH;

        const rawC = document.createElement('canvas');
        rawC.width = outW;
        rawC.height = outH;
        const rCtx = rawC.getContext('2d');
        rCtx.imageSmoothingEnabled = true;
        rCtx.imageSmoothingQuality = 'high';
        rCtx.drawImage(canvas, box.minX, box.minY, box.w, box.h, drawX, drawY, drawW, drawH);
        const rd = rCtx.getImageData(0, 0, outW, outH).data;

        const stC = document.createElement('canvas');
        stC.width = outW;
        stC.height = outH;
        const stCtx = stC.getContext('2d');
        const stImg = stCtx.createImageData(outW, outH);
        const sd = stImg.data;
        const x0 = Math.max(0, drawX - Rceil - 1);
        const x1 = Math.min(outW - 1, drawX + drawW + Rceil + 1);
        const y0 = Math.max(0, drawY - Rceil - 1);
        const y1 = Math.min(outH - 1, drawY + drawH + Rceil + 1);
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const idx = (y * outW + x) * 4;
            if (rd[idx + 3] >= 220) {
              sd[idx] = strokeRGB[0];
              sd[idx + 1] = strokeRGB[1];
              sd[idx + 2] = strokeRGB[2];
              sd[idx + 3] = 255;
              continue;
            }
            let minDist = 999;
            for (let k = 0; k < offsets.length; k++) {
              const [dx, dy, dist] = offsets[k];
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < outW && ny >= 0 && ny < outH && rd[(ny * outW + nx) * 4 + 3] > 140) {
                minDist = dist;
                break;
              }
            }
            if (minDist <= R + 0.8) {
              const aa = minDist <= R - 0.65 ? 1 : Math.max(0, Math.min(1, (R + 0.8 - minDist) / 1.45));
              sd[idx] = strokeRGB[0];
              sd[idx + 1] = strokeRGB[1];
              sd[idx + 2] = strokeRGB[2];
              sd[idx + 3] = Math.round(aa * 255);
            }
          }
        }
        stCtx.putImageData(stImg, 0, 0);

        const pc = document.createElement('canvas');
        pc.width = outW;
        pc.height = outH;
        const pctx = pc.getContext('2d');

        pctx.save();
        pctx.filter = `blur(${cfg.shadowWideBlurPx}px)`;
        pctx.fillStyle = cfg.shadowWideColor;
        pctx.beginPath();
        pctx.ellipse(
          outW / 2,
          bottomY - scaledBaseW * cfg.shadowWideOffsetYFactor,
          scaledBaseW * cfg.shadowWideRxFactor,
          scaledBaseW * cfg.shadowWideRyFactor,
          0,
          0,
          Math.PI * 2,
        );
        pctx.fill();
        pctx.restore();

        pctx.save();
        pctx.filter = `blur(${cfg.shadowAoBlurPx}px)`;
        pctx.fillStyle = cfg.shadowAoColor;
        pctx.beginPath();
        pctx.ellipse(
          outW / 2,
          bottomY - scaledBaseW * cfg.shadowAoOffsetYFactor,
          scaledBaseW * cfg.shadowAoRxFactor,
          scaledBaseW * cfg.shadowAoRyFactor,
          0,
          0,
          Math.PI * 2,
        );
        pctx.fill();
        pctx.restore();

        pctx.filter = 'none';
        pctx.drawImage(stC, 0, 0);
        pctx.drawImage(rawC, 0, 0);

        sprites[code] = pc.toDataURL('image/webp', cfg.webpQuality);
      }

      return { ok: true, sprites };
    }, { imgB64: b64, cfg: CONFIG });

    if (!result.ok) {
      throw new Error(`Expected 12 piece islands, found ${result.count}`);
    }

    fs.mkdirSync(OUT_DIR, { recursive: true });
    let totalBytes = 0;
    for (const [code, dataUrl] of Object.entries(result.sprites)) {
      const buf = Buffer.from(dataUrl.slice('data:image/webp;base64,'.length), 'base64');
      fs.writeFileSync(path.join(OUT_DIR, `${code}.webp`), buf);
      totalBytes += buf.length;
    }
    console.log(`Baked 12 luxury WebP sprites to ${OUT_DIR} (${Math.round(totalBytes / 1024)} KB total).`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
