import { useId } from 'react';

export const ROADMAP_TOPO_TILE_SIZE = 360;

/**
 * Seamless 360x360 horizontal-edge ridge group rendered at (0, 0) and (-360, 0)
 * so closed organic contour rings wrap across the left/right tile seam smoothly.
 */
function HorizontalWrappedRidge() {
  return (
    <g
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.78"
    >
      <path
        strokeWidth="1.05"
        d="M 314 196 C 312 162 332 132 362 128 C 392 124 416 150 412 184 C 408 214 396 244 374 260 C 350 278 320 264 316 236 C 314 222 315 208 314 196 Z"
      />
      <path
        strokeWidth="0.85"
        d="M 326 196 C 325 168 340 146 362 143 C 384 140 398 158 396 184 C 394 206 384 228 368 240 C 350 253 330 242 328 220 C 327 211 327 203 326 196 Z"
      />
      <path
        strokeWidth="0.8"
        d="M 340 194 C 340 176 349 162 362 160 C 374 159 382 170 381 186 C 380 202 372 216 362 220 C 351 224 341 214 340 194 Z"
      />
    </g>
  );
}

/**
 * Seamless 360x360 vertical-edge ridge group rendered at (0, 0) and (0, -360)
 * so closed organic contour rings wrap across the top/bottom tile seam smoothly.
 */
function VerticalWrappedRidge() {
  return (
    <g
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.78"
    >
      <path
        strokeWidth="1.05"
        d="M 118 352 C 118 322 142 302 176 304 C 210 306 238 322 238 350 C 238 380 218 408 186 410 C 154 412 128 396 120 374 C 118 366 118 359 118 352 Z"
      />
      <path
        strokeWidth="0.85"
        d="M 134 352 C 134 330 152 316 176 318 C 200 320 220 332 220 352 C 220 374 206 392 184 394 C 160 396 140 384 136 366 C 134 361 134 356 134 352 Z"
      />
      <path
        strokeWidth="0.8"
        d="M 152 352 C 152 339 163 332 178 333 C 193 334 204 342 204 354 C 204 366 194 376 180 377 C 165 378 152 368 152 352 Z"
      />
    </g>
  );
}

/**
 * Decorative seamless vector topographic map backdrop for RoadmapZigzagMap.
 * Tinted purely via CSS `currentColor` (`--roadmap-topo-ink`) across all 9 themes.
 */
export function RoadmapTopoBackdrop() {
  const rawId = useId();
  const patternId = `roadmap-topo-tile-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      className="roadmap-zigzag-topo"
      data-testid="roadmap-topo-backdrop"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={patternId}
          x="0"
          y="0"
          width={ROADMAP_TOPO_TILE_SIZE}
          height={ROADMAP_TOPO_TILE_SIZE}
          patternUnits="userSpaceOnUse"
        >
          {/* Dashed survey grid (period 9 divides 360 evenly for seamless joins) */}
          <g fill="none" stroke="currentColor" strokeWidth="0.7" opacity="0.45">
            <line x1="90" y1="0" x2="90" y2="360" strokeDasharray="3 6" />
            <line x1="270" y1="0" x2="270" y2="360" strokeDasharray="3 6" />
            <line x1="0" y1="90" x2="360" y2="90" strokeDasharray="3 6" />
            <line x1="0" y1="270" x2="360" y2="270" strokeDasharray="3 6" />
          </g>

          {/* Survey crosshairs (+) */}
          <g fill="none" stroke="currentColor" strokeWidth="0.9" opacity="0.72">
            <path d="M 85 90 H 95 M 90 85 V 95" />
            <path d="M 265 90 H 275 M 270 85 V 95" />
            <path d="M 85 270 H 95 M 90 265 V 275" />
          </g>

          {/* Delicate benchmark ticks (x) */}
          <g fill="none" stroke="currentColor" strokeWidth="0.85" opacity="0.62">
            <path d="M 180.5 42.5 L 187.5 49.5 M 187.5 42.5 L 180.5 49.5" />
            <path d="M 36.5 190.5 L 43.5 197.5 M 43.5 190.5 L 36.5 197.5" />
            <path d="M 318.5 142.5 L 325.5 149.5 M 325.5 142.5 L 318.5 149.5" />
          </g>

          {/* Primary diagonal twin-peak ridge (SW -> NE) */}
          <g
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.78"
          >
            <path
              strokeWidth="1.05"
              d="M 42 152 C 30 124 58 96 86 78 C 110 62 126 36 160 32 C 194 28 218 52 212 84 C 206 114 176 122 158 140 C 138 160 126 196 86 198 C 58 200 50 172 42 152 Z"
            />
            <path
              strokeWidth="0.85"
              d="M 56 148 C 48 126 70 104 94 88 C 114 74 132 50 158 46 C 184 43 200 62 195 84 C 190 104 166 114 148 130 C 130 146 118 178 88 180 C 68 182 62 164 56 148 Z"
            />
            <path
              strokeWidth="0.85"
              d="M 70 142 C 66 124 84 112 104 96 C 122 82 138 62 156 60 C 174 58 182 72 178 86 C 174 100 154 108 138 122 C 122 136 112 162 90 162 C 76 162 72 152 70 142 Z"
            />
            {/* Lower-left summit contour & oval */}
            <path
              strokeWidth="0.8"
              d="M 76 140 C 74 128 84 120 96 122 C 106 124 110 136 102 146 C 94 156 78 152 76 140 Z"
            />
            {/* Upper-right summit contour & oval */}
            <path
              strokeWidth="0.8"
              d="M 136 80 C 136 70 146 66 156 68 C 166 70 170 80 162 88 C 154 96 136 92 136 80 Z"
            />
          </g>

          {/* Secondary organic saddle knoll (lower-left quadrant) */}
          <g
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.76"
          >
            <path
              strokeWidth="1"
              d="M 18 318 C 12 292 32 272 58 266 C 82 260 112 268 114 290 C 116 310 92 316 76 328 C 60 340 42 350 28 340 C 20 334 20 326 18 318 Z"
            />
            <path
              strokeWidth="0.8"
              d="M 32 314 C 28 296 42 282 62 278 C 80 274 98 281 98 294 C 98 306 78 312 64 322 C 50 332 36 330 32 314 Z"
            />
            <path
              strokeWidth="0.75"
              d="M 52 302 C 52 292 64 286 76 289 C 86 291 88 300 80 306 C 72 312 52 312 52 302 Z"
            />
          </g>

          {/* Seamlessly wrapped horizontal ridge (right <-> left) */}
          <g>
            <HorizontalWrappedRidge />
          </g>
          <g transform={`translate(-${ROADMAP_TOPO_TILE_SIZE}, 0)`}>
            <HorizontalWrappedRidge />
          </g>

          {/* Seamlessly wrapped vertical ridge (bottom <-> top) */}
          <g>
            <VerticalWrappedRidge />
          </g>
          <g transform={`translate(0, -${ROADMAP_TOPO_TILE_SIZE})`}>
            <VerticalWrappedRidge />
          </g>

          {/* Dashed cartographic footpaths winding through open valleys */}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="0.85"
            strokeDasharray="4 5"
            strokeLinecap="round"
            opacity="0.62"
          >
            <path d="M 222 10 C 242 38 228 74 252 104 C 276 134 256 176 286 198 C 304 210 292 228 282 238" />
            <path d="M 18 226 C 48 214 82 236 118 218 C 154 200 186 228 212 206 C 232 188 232 152 214 134" />
          </g>

          {/* Intact 8-point Cartographic Compass Rose centered at (270, 270) */}
          <g
            data-topo-compass="true"
            transform="translate(270, 270)"
            opacity="0.82"
          >
            {/* Concentric hairline rings */}
            <circle cx="0" cy="0" r="24" fill="none" stroke="currentColor" strokeWidth="0.9" />
            <circle cx="0" cy="0" r="18.5" fill="none" stroke="currentColor" strokeWidth="0.7" />

            {/* 4 intercardinal diamond points (r=21) */}
            <g fill="none" stroke="currentColor" strokeWidth="0.8" strokeLinejoin="round">
              <polygon points="14.85,-14.85 3.5,-6.5 0,0 6.5,-3.5" />
              <polygon points="14.85,14.85 6.5,3.5 0,0 3.5,6.5" />
              <polygon points="-14.85,14.85 -3.5,6.5 0,0 -6.5,3.5" />
              <polygon points="-14.85,-14.85 -6.5,-3.5 0,0 -3.5,-6.5" />
            </g>

            {/* 4 cardinal diamond points (r=33) with alternating shaded half-facets */}
            <g stroke="currentColor" strokeWidth="0.95" strokeLinejoin="round">
              {/* North */}
              <polygon points="0,-33 5.5,-7.5 0,0" fill="currentColor" fillOpacity="0.24" />
              <polygon points="0,-33 -5.5,-7.5 0,0" fill="none" />
              {/* East */}
              <polygon points="33,0 7.5,5.5 0,0" fill="currentColor" fillOpacity="0.24" />
              <polygon points="33,0 7.5,-5.5 0,0" fill="none" />
              {/* South */}
              <polygon points="0,33 -5.5,7.5 0,0" fill="currentColor" fillOpacity="0.24" />
              <polygon points="0,33 5.5,7.5 0,0" fill="none" />
              {/* West */}
              <polygon points="-33,0 -7.5,-5.5 0,0" fill="currentColor" fillOpacity="0.24" />
              <polygon points="-33,0 -7.5,5.5 0,0" fill="none" />
            </g>

            {/* Center pin ring */}
            <circle cx="0" cy="0" r="2.5" fill="none" stroke="currentColor" strokeWidth="0.9" />
          </g>
        </pattern>
      </defs>

      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}
