/**
 * Isometric Projection Engine
 * 반도체 배관 아이소메트릭 드로잉 - 투영 변환 모듈
 */

export class IsometricProjection {
  constructor(angleDeg = 30) {
    this.angle = angleDeg * Math.PI / 180;
    this._compute();
  }

  setAngle(deg) {
    this.angle = deg * Math.PI / 180;
    this._compute();
  }

  _compute() {
    const a = this.angle;
    this.cos = Math.cos(a);
    this.sin = Math.sin(a);
  }

  /**
   * 3D 월드 좌표 → 2D 화면 좌표 (아이소메트릭 투영)
   * x: 오른쪽, y: 위 (높이), z: 앞쪽
   */
  toScreen(x, y, z, tileW = 64, tileH = 32) {
    return {
      sx: (x - z) * (tileW / 2),
      sy: (x + z) * (tileH / 2) - y * tileH * 0.6
    };
  }

  /**
   * 2D 화면 좌표 → 3D 그리드 좌표 (y=0 평면)
   */
  toGrid(sx, sy, tileW = 64, tileH = 32) {
    const tw2 = tileW / 2;
    const th2 = tileH / 2;
    return {
      x: (sx / tw2 + sy / th2) / 2,
      z: (sy / th2 - sx / tw2) / 2
    };
  }

  /**
   * 아이소메트릭 그리드 스냅 (정수 좌표로)
   */
  snapToGrid(gx, gz) {
    return { x: Math.round(gx), z: Math.round(gz) };
  }
}

/**
 * 3D 바운딩 박스 → 화면 폴리곤 꼭짓점들
 */
export function isoBoxPoints(gx, gz, gy, w, d, h, proj, tileW = 64, tileH = 32) {
  // 박스의 8개 꼭짓점 좌표
  const verts = [
    [gx,     gy,     gz    ], // 앞-하-좌
    [gx + w, gy,     gz    ], // 앞-하-우
    [gx + w, gy,     gz + d], // 뒤-하-우
    [gx,     gy,     gz + d], // 뒤-하-좌
    [gx,     gy + h, gz    ], // 앞-상-좌
    [gx + w, gy + h, gz    ], // 앞-상-우
    [gx + w, gy + h, gz + d], // 뒤-상-우
    [gx,     gy + h, gz + d], // 뒤-상-좌
  ].map(([x, y, z]) => proj.toScreen(x, y, z, tileW, tileH));

  return verts;
}

/**
 * 아이소메트릭 박스의 3개 보이는 면 그리기
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawIsoBox(ctx, gx, gz, gy, w, d, h, colors, proj, tileW = 64, tileH = 32) {
  const p = (x, y, z) => proj.toScreen(x, y, z, tileW, tileH);

  const tl = p(gx,     gy + h, gz    );
  const tr = p(gx + w, gy + h, gz    );
  const br = p(gx + w, gy + h, gz + d);
  const bl = p(gx,     gy + h, gz + d);
  const fl = p(gx,     gy,     gz    );
  const fr = p(gx + w, gy,     gz    );
  const fb = p(gx + w, gy,     gz + d);

  // Top face
  ctx.beginPath();
  ctx.moveTo(tl.sx, tl.sy);
  ctx.lineTo(tr.sx, tr.sy);
  ctx.lineTo(br.sx, br.sy);
  ctx.lineTo(bl.sx, bl.sy);
  ctx.closePath();
  ctx.fillStyle = colors.top;
  ctx.fill();
  ctx.strokeStyle = colors.stroke;
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Left face (앞-왼쪽)
  ctx.beginPath();
  ctx.moveTo(tl.sx, tl.sy);
  ctx.lineTo(fl.sx, fl.sy);
  ctx.lineTo(fr.sx, fr.sy);
  ctx.lineTo(tr.sx, tr.sy);
  ctx.closePath();
  ctx.fillStyle = colors.left;
  ctx.fill();
  ctx.stroke();

  // Right face (앞-오른쪽)
  ctx.beginPath();
  ctx.moveTo(tr.sx, tr.sy);
  ctx.lineTo(fr.sx, fr.sy);
  ctx.lineTo(fb.sx, fb.sy);
  ctx.lineTo(br.sx, br.sy);
  ctx.closePath();
  ctx.fillStyle = colors.right;
  ctx.fill();
  ctx.stroke();
}

/**
 * 아이소메트릭 실린더 (파이프 단면, 밸브 등)
 */
export function drawIsoCylinder(ctx, gx, gz, gy, r, h, colors, proj, tileW = 64, tileH = 32) {
  const p = (x, y, z) => proj.toScreen(x, y, z, tileW, tileH);
  const center = p(gx, gy, gz);
  const top    = p(gx, gy + h, gz);

  const rsx = r * (tileW / 2);
  const rsy = r * (tileH / 4);

  // Body
  ctx.beginPath();
  ctx.moveTo(center.sx - rsx, center.sy);
  ctx.lineTo(top.sx - rsx, top.sy);
  ctx.ellipse(top.sx, top.sy, rsx, rsy, 0, Math.PI, 0);
  ctx.lineTo(center.sx + rsx, center.sy);
  ctx.fillStyle = colors.left;
  ctx.fill();
  ctx.strokeStyle = colors.stroke;
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Top ellipse
  ctx.beginPath();
  ctx.ellipse(top.sx, top.sy, rsx, rsy, 0, 0, Math.PI * 2);
  ctx.fillStyle = colors.top;
  ctx.fill();
  ctx.stroke();
}

/**
 * 아이소메트릭 파이프 선분 (직선)
 */
export function drawIsoPipe(ctx, x1, z1, y1, x2, z2, y2, pipeR, color, proj, tileW = 64, tileH = 32) {
  const p1 = proj.toScreen(x1, y1, z1, tileW, tileH);
  const p2 = proj.toScreen(x2, y2, z2, tileW, tileH);

  const dx = p2.sx - p1.sx;
  const dy = p2.sy - p1.sy;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 0.5) return;

  const nx = -dy / len * pipeR;
  const ny =  dx / len * pipeR;

  // Pipe body
  ctx.beginPath();
  ctx.moveTo(p1.sx + nx, p1.sy + ny);
  ctx.lineTo(p2.sx + nx, p2.sy + ny);
  ctx.lineTo(p2.sx - nx, p2.sy - ny);
  ctx.lineTo(p1.sx - nx, p1.sy - ny);
  ctx.closePath();
  ctx.fillStyle = color.body;
  ctx.fill();
  ctx.strokeStyle = color.stroke;
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

/**
 * 색상 밝기 변환 유틸
 */
export function adjustBrightness(hex, factor) {
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  const clamp = v => Math.max(0, Math.min(255, Math.round(v * factor)));
  return `rgb(${clamp(r)},${clamp(g)},${clamp(b)})`;
}

export function hexToFaceColors(hex, strokeAlpha = 0.6) {
  return {
    top:    adjustBrightness(hex, 1.25),
    left:   adjustBrightness(hex, 0.95),
    right:  adjustBrightness(hex, 0.70),
    stroke: `rgba(0,0,0,${strokeAlpha})`
  };
}

/**
 * 소트 키 (페인터 알고리즘 - 그리기 순서)
 */
export function sortKey(gx, gz, gy) {
  return gx + gz + gy * 0.01;
}
