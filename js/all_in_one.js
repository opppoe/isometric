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
/**
 * Piping Components Definition
 * 반도체 배관 훅업 컴포넌트 라이브러리
 */

import {
  drawIsoBox, drawIsoCylinder, drawIsoPipe,
  hexToFaceColors, adjustBrightness
} from './isometric.js';

// ── 컴포넌트 타입 정의 ──────────────────────────────────────────────
export const COMPONENT_TYPES = {
  // 파이프 & 연결
  PIPE_STRAIGHT:  'pipe_straight',
  PIPE_ELBOW:     'pipe_elbow',
  PIPE_TEE:       'pipe_tee',
  PIPE_REDUCER:   'pipe_reducer',
  PIPE_FLANGE:    'pipe_flange',

  // 밸브류
  VALVE_GATE:     'valve_gate',
  VALVE_BALL:     'valve_ball',
  VALVE_CHECK:    'valve_check',
  VALVE_CONTROL:  'valve_control',
  VALVE_RELIEF:   'valve_relief',
  VALVE_BUTTERFLY:'valve_butterfly',

  // 인스트루먼트
  INST_PRESSURE:  'inst_pressure',
  INST_FLOW:      'inst_flow',
  INST_TEMP:      'inst_temp',
  INST_LEVEL:     'inst_level',

  // 장비
  EQUIP_PUMP:     'equip_pump',
  EQUIP_TANK:     'equip_tank',
  EQUIP_FILTER:   'equip_filter',
  EQUIP_HX:       'equip_hx',

  // 구조물
  STRUCT_SUPPORT: 'struct_support',
  STRUCT_RACK:    'struct_rack',

  // 라벨
  LABEL:          'label',
};

// ── 카테고리 팔레트 구조 ──────────────────────────────────────────
export const PALETTE_CATEGORIES = [
  {
    id: 'piping',
    name: '배관 (Piping)',
    items: [
      { type: COMPONENT_TYPES.PIPE_STRAIGHT, name: '직관', defaultColor: '#5b8dee' },
      { type: COMPONENT_TYPES.PIPE_ELBOW,    name: '엘보', defaultColor: '#5b8dee' },
      { type: COMPONENT_TYPES.PIPE_TEE,      name: '티', defaultColor: '#5b8dee' },
      { type: COMPONENT_TYPES.PIPE_REDUCER,  name: '리듀서', defaultColor: '#5b8dee' },
      { type: COMPONENT_TYPES.PIPE_FLANGE,   name: '플랜지', defaultColor: '#778ca3' },
    ]
  },
  {
    id: 'valves',
    name: '밸브 (Valves)',
    items: [
      { type: COMPONENT_TYPES.VALVE_GATE,     name: '게이트밸브', defaultColor: '#fd9644' },
      { type: COMPONENT_TYPES.VALVE_BALL,     name: '볼밸브', defaultColor: '#fc5c65' },
      { type: COMPONENT_TYPES.VALVE_CHECK,    name: '체크밸브', defaultColor: '#a55eea' },
      { type: COMPONENT_TYPES.VALVE_CONTROL,  name: '조절밸브', defaultColor: '#45aaf2' },
      { type: COMPONENT_TYPES.VALVE_RELIEF,   name: '안전밸브', defaultColor: '#eb3b5a' },
      { type: COMPONENT_TYPES.VALVE_BUTTERFLY,name: '버터플라이', defaultColor: '#f7b731' },
    ]
  },
  {
    id: 'instruments',
    name: '계기 (Instruments)',
    items: [
      { type: COMPONENT_TYPES.INST_PRESSURE, name: '압력계', defaultColor: '#26de81' },
      { type: COMPONENT_TYPES.INST_FLOW,     name: '유량계', defaultColor: '#2bcbba' },
      { type: COMPONENT_TYPES.INST_TEMP,     name: '온도계', defaultColor: '#fd9644' },
      { type: COMPONENT_TYPES.INST_LEVEL,    name: '레벨계', defaultColor: '#45aaf2' },
    ]
  },
  {
    id: 'equipment',
    name: '장비 (Equipment)',
    items: [
      { type: COMPONENT_TYPES.EQUIP_PUMP,   name: '펌프', defaultColor: '#4b7bec' },
      { type: COMPONENT_TYPES.EQUIP_TANK,   name: '탱크', defaultColor: '#778ca3' },
      { type: COMPONENT_TYPES.EQUIP_FILTER, name: '필터', defaultColor: '#a55eea' },
      { type: COMPONENT_TYPES.EQUIP_HX,     name: '열교환기', defaultColor: '#fc5c65' },
    ]
  },
  {
    id: 'structure',
    name: '구조물 (Structure)',
    items: [
      { type: COMPONENT_TYPES.STRUCT_SUPPORT, name: '파이프서포트', defaultColor: '#596275' },
      { type: COMPONENT_TYPES.STRUCT_RACK,    name: '파이프랙', defaultColor: '#4b6fa1' },
    ]
  },
];

// ── 기본 컴포넌트 크기 ──────────────────────────────────────────────
export const DEFAULT_SIZES = {
  [COMPONENT_TYPES.PIPE_STRAIGHT]:  { w: 3, d: 1, h: 1 },
  [COMPONENT_TYPES.PIPE_ELBOW]:     { w: 1, d: 1, h: 1 },
  [COMPONENT_TYPES.PIPE_TEE]:       { w: 3, d: 1, h: 1 },
  [COMPONENT_TYPES.PIPE_REDUCER]:   { w: 2, d: 1, h: 1 },
  [COMPONENT_TYPES.PIPE_FLANGE]:    { w: 1, d: 1, h: 1.2 },
  [COMPONENT_TYPES.VALVE_GATE]:     { w: 1, d: 1, h: 1.5 },
  [COMPONENT_TYPES.VALVE_BALL]:     { w: 1, d: 1, h: 1.2 },
  [COMPONENT_TYPES.VALVE_CHECK]:    { w: 1.5, d: 1, h: 1.2 },
  [COMPONENT_TYPES.VALVE_CONTROL]:  { w: 1, d: 1.5, h: 2 },
  [COMPONENT_TYPES.VALVE_RELIEF]:   { w: 1, d: 1, h: 2.5 },
  [COMPONENT_TYPES.VALVE_BUTTERFLY]:{ w: 0.7, d: 1.2, h: 1.2 },
  [COMPONENT_TYPES.INST_PRESSURE]:  { w: 0.8, d: 0.8, h: 1.5 },
  [COMPONENT_TYPES.INST_FLOW]:      { w: 1.5, d: 1, h: 0.8 },
  [COMPONENT_TYPES.INST_TEMP]:      { w: 0.5, d: 0.5, h: 2 },
  [COMPONENT_TYPES.INST_LEVEL]:     { w: 0.8, d: 0.8, h: 2 },
  [COMPONENT_TYPES.EQUIP_PUMP]:     { w: 2, d: 2, h: 2 },
  [COMPONENT_TYPES.EQUIP_TANK]:     { w: 2, d: 2, h: 4 },
  [COMPONENT_TYPES.EQUIP_FILTER]:   { w: 1.5, d: 1.5, h: 3 },
  [COMPONENT_TYPES.EQUIP_HX]:       { w: 3, d: 2, h: 2 },
  [COMPONENT_TYPES.STRUCT_SUPPORT]: { w: 0.4, d: 0.4, h: 3 },
  [COMPONENT_TYPES.STRUCT_RACK]:    { w: 4, d: 0.3, h: 3 },
};

// ── 컴포넌트 인스턴스 팩토리 ──────────────────────────────────────
let _idCounter = 1;
export function createComponent(type, gx, gz, color) {
  const defColor = color || PALETTE_CATEGORIES
    .flatMap(c => c.items).find(i => i.type === type)?.defaultColor || '#5b8dee';
  const size = DEFAULT_SIZES[type] || { w: 1, d: 1, h: 1 };
  return {
    id: `comp_${_idCounter++}`,
    type,
    gx, gz, gy: 0,
    w: size.w, d: size.d, h: size.h,
    color: defColor,
    label: '',
    tag: '',        // TAG No (P-101, etc.)
    spec: '',       // 배관사양 (예: 150#)
    material: '',   // 재질 (예: SS316L)
    selected: false,
    connections: [], // 연결된 파이프 ID 배열
    direction: 'x', // 'x' | 'z' (파이프 방향)
  };
}

// ── 연결선(파이프 라인) 생성 ──────────────────────────────────────
export function createConnection(from, to, color = '#5b8dee') {
  return {
    id: `conn_${_idCounter++}`,
    from: from.id ? { id: from.id } : { x: from.x, z: from.z, y: from.y || 0 },
    to: to.id ? { id: to.id } : { x: to.x, z: to.z, y: to.y || 0 },
    color,
    lineNo: '',
    spec: '',
    insulation: false,
    selected: false,
  };
}

// ── 컴포넌트 & 연결 렌더러 ───────────────────────────────────────────
export function drawConnection(ctx, conn, components, proj, tileW, tileH, hover = false, selected = false) {
  const getPos = (p) => {
    if (p.id) {
      const comp = components.find(c => c.id === p.id);
      return comp ? { x: comp.gx + comp.w/2, z: comp.gz + comp.d/2, y: comp.gy + comp.h/2 } : null;
    }
    return p;
  };

  const p1 = getPos(conn.from);
  const p2 = getPos(conn.to);
  if (!p1 || !p2) return;

  const s1 = proj.toScreen(p1.x, p1.y, p1.z, tileW, tileH);
  const s2 = proj.toScreen(p2.x, p2.y, p2.z, tileW, tileH);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s1.sx, s1.sy);
  ctx.lineTo(s2.sx, s2.sy);
  
  ctx.strokeStyle = selected ? '#4e8ef7' : (hover ? '#ffffff' : conn.color);
  ctx.lineWidth = selected ? 4 : 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  
  if (conn.insulation) {
    ctx.setLineDash([5, 5]);
  }
  
  ctx.stroke();
  ctx.restore();
}

export function drawComponent(ctx, comp, proj, tileW, tileH, hover = false, selected = false) {
  const { gx, gz, gy, w, d, h, color, type } = comp;
  const colors = hexToFaceColors(color);

  if (hover || selected) {
    const sc = selected ? '#4e8ef7' : '#ffffff';
    colors.stroke = sc;
    if (selected) {
      colors.top   = blendColor(colors.top,   sc, 0.15);
      colors.left  = blendColor(colors.left,  sc, 0.15);
      colors.right = blendColor(colors.right, sc, 0.15);
    }
  }

  const { toScreen: p } = { toScreen: (x,y,z) => proj.toScreen(x,y,z,tileW,tileH) };

  switch(type) {
    case COMPONENT_TYPES.PIPE_STRAIGHT:
    case COMPONENT_TYPES.PIPE_REDUCER:
      _drawPipeBody(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.PIPE_ELBOW:
      _drawElbow(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.PIPE_TEE:
      _drawTee(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.PIPE_FLANGE:
      _drawFlange(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.VALVE_GATE:
    case COMPONENT_TYPES.VALVE_BALL:
    case COMPONENT_TYPES.VALVE_CHECK:
    case COMPONENT_TYPES.VALVE_BUTTERFLY:
      _drawValveBasic(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.VALVE_CONTROL:
      _drawControlValve(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.VALVE_RELIEF:
      _drawReliefValve(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.INST_PRESSURE:
    case COMPONENT_TYPES.INST_FLOW:
    case COMPONENT_TYPES.INST_TEMP:
    case COMPONENT_TYPES.INST_LEVEL:
      _drawInstrument(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.EQUIP_PUMP:
      _drawPump(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.EQUIP_TANK:
    case COMPONENT_TYPES.EQUIP_FILTER:
      _drawCylEquip(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.EQUIP_HX:
      _drawHeatExchanger(ctx, comp, colors, proj, tileW, tileH);
      break;
    case COMPONENT_TYPES.STRUCT_SUPPORT:
    case COMPONENT_TYPES.STRUCT_RACK:
      _drawStructure(ctx, comp, colors, proj, tileW, tileH);
      break;
    default:
      drawIsoBox(ctx, gx, gz, gy, w, d, h, colors, proj, tileW, tileH);
  }

  // 선택 핸들 (상단)
  if (selected) {
    _drawSelectionHandle(ctx, comp, proj, tileW, tileH);
  }

  // 라벨
  if (comp.label || comp.tag) {
    _drawLabel(ctx, comp, proj, tileW, tileH);
  }
}

function _drawPipeBody(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  // 파이프는 얇은 사각형 박스
  drawIsoBox(ctx, gx, gz, gy, w, d * 0.5, h * 0.5, {
    ...colors,
    top: adjustBrightness(colors.top, 0.95),
  }, proj, tileW, tileH);

  // 양쪽 플랜지 링
  _drawFlangeRing(ctx, { ...comp, w: 0.15, d: d * 0.6, h: h * 0.6, gx: gx },
    colors, proj, tileW, tileH);
  _drawFlangeRing(ctx, { ...comp, w: 0.15, d: d * 0.6, h: h * 0.6, gx: gx + w - 0.15 },
    colors, proj, tileW, tileH);
}

function _drawFlangeRing(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  drawIsoBox(ctx, gx, gz - 0.05, gy - 0.05, w, d + 0.1, h + 0.1,
    { ...colors, top: adjustBrightness(colors.top, 1.1) }, proj, tileW, tileH);
}

function _drawElbow(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  drawIsoBox(ctx, gx, gz, gy, w * 0.5, d * 0.5, h * 0.5, colors, proj, tileW, tileH);
  drawIsoBox(ctx, gx, gz + d * 0.5, gy, w * 0.5, d * 0.5, h * 0.5, colors, proj, tileW, tileH);
}

function _drawTee(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  // 수평 파이프
  drawIsoBox(ctx, gx, gz + d * 0.25, gy, w, d * 0.5, h * 0.5, colors, proj, tileW, tileH);
  // 수직 분기
  drawIsoBox(ctx, gx + w * 0.4, gz, gy, w * 0.2, d, h * 0.5, {
    ...colors, top: adjustBrightness(colors.top, 0.9)
  }, proj, tileW, tileH);
}

function _drawFlange(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  drawIsoBox(ctx, gx, gz - 0.1, gy - 0.1, w * 0.4, d + 0.2, h + 0.2, colors, proj, tileW, tileH);
  drawIsoBox(ctx, gx + w * 0.4, gz, gy, w * 0.6, d, h, {
    ...colors, top: adjustBrightness(colors.top, 0.85)
  }, proj, tileW, tileH);
}

function _drawValveBasic(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  // 몸체
  drawIsoBox(ctx, gx, gz, gy, w, d, h * 0.6, colors, proj, tileW, tileH);
  // 스템 (밸브 핸들 기둥)
  const sc = adjustBrightness(comp.color, 1.3);
  const stemColors = hexToFaceColors(sc.replace('rgb(','#').replace(')',''));
  drawIsoBox(ctx, gx + w * 0.3, gz + d * 0.3, gy + h * 0.6,
    w * 0.4, d * 0.4, h * 0.35,
    { top: '#c8d6e5', left: '#8395a7', right: '#576574', stroke: 'rgba(0,0,0,0.5)' },
    proj, tileW, tileH);

  // 핸드휠 (수평 박스로 표현)
  drawIsoBox(ctx, gx + w * 0.05, gz + d * 0.05, gy + h * 0.85,
    w * 0.9, d * 0.9, h * 0.1,
    { top: '#dfe6e9', left: '#b2bec3', right: '#636e72', stroke: 'rgba(0,0,0,0.5)' },
    proj, tileW, tileH);
}

function _drawControlValve(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  drawIsoBox(ctx, gx, gz, gy, w, d, h * 0.4, colors, proj, tileW, tileH);
  // Actuator body
  drawIsoBox(ctx, gx - 0.05, gz - 0.05, gy + h * 0.4, w + 0.1, d + 0.1, h * 0.5,
    { top: '#dfe6e9', left: '#b2bec3', right: '#636e72', stroke: 'rgba(0,0,0,0.5)' },
    proj, tileW, tileH);
  // Yoke
  drawIsoBox(ctx, gx + w * 0.4, gz + d * 0.4, gy + h * 0.9, 0.2, 0.2, h * 0.15,
    { top: '#a29bfe', left: '#6c5ce7', right: '#4a3ab5', stroke: 'rgba(0,0,0,0.5)' },
    proj, tileW, tileH);
}

function _drawReliefValve(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  drawIsoBox(ctx, gx, gz, gy, w, d, h * 0.4, colors, proj, tileW, tileH);
  // Bonnet
  drawIsoBox(ctx, gx + w * 0.1, gz + d * 0.1, gy + h * 0.4,
    w * 0.8, d * 0.8, h * 0.35,
    { top: '#fd79a8', left: '#e84393', right: '#b5155e', stroke: 'rgba(0,0,0,0.5)' },
    proj, tileW, tileH);
  // Outlet nozzle (위쪽)
  drawIsoBox(ctx, gx + w * 0.3, gz + d * 0.3, gy + h * 0.75,
    w * 0.4, d * 0.4, h * 0.25,
    { top: '#fdcb6e', left: '#e17055', right: '#b33a00', stroke: 'rgba(0,0,0,0.5)' },
    proj, tileW, tileH);
}

function _drawInstrument(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  // 연결 스터브
  drawIsoBox(ctx, gx + w * 0.3, gz + d * 0.3, gy,
    w * 0.4, d * 0.4, h * 0.3,
    { top: '#dfe6e9', left: '#b2bec3', right: '#636e72', stroke: 'rgba(0,0,0,0.4)' },
    proj, tileW, tileH);
  // 게이지 몸체
  drawIsoBox(ctx, gx, gz, gy + h * 0.3, w, d, h * 0.7, colors, proj, tileW, tileH);
  // 전면 디스플레이 (약간 밝게)
  const fc = { ...colors, top: adjustBrightness(comp.color, 1.5) };
  drawIsoBox(ctx, gx + 0.05, gz, gy + h * 0.5, w * 0.9, 0.1, h * 0.4, fc, proj, tileW, tileH);
}

function _drawPump(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  // Pump casing
  drawIsoBox(ctx, gx, gz, gy, w * 0.6, d, h * 0.5, colors, proj, tileW, tileH);
  // Motor
  drawIsoBox(ctx, gx + w * 0.6, gz + d * 0.1, gy + 0.1, w * 0.4, d * 0.8, h * 0.7,
    { top: '#a29bfe', left: '#6c5ce7', right: '#4a3ab5', stroke: 'rgba(0,0,0,0.5)' },
    proj, tileW, tileH);
  // Baseplate
  drawIsoBox(ctx, gx - 0.1, gz - 0.1, gy - 0.2, w + 0.2, d + 0.2, 0.2,
    { top: '#636e72', left: '#2d3436', right: '#1a1d1e', stroke: 'rgba(0,0,0,0.6)' },
    proj, tileW, tileH);
}

function _drawCylEquip(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  // Skirt/base
  drawIsoBox(ctx, gx + 0.1, gz + 0.1, gy, w - 0.2, d - 0.2, h * 0.05,
    { top: '#636e72', left: '#2d3436', right: '#1a1d1e', stroke: 'rgba(0,0,0,0.6)' },
    proj, tileW, tileH);
  // Main shell
  drawIsoBox(ctx, gx, gz, gy + h * 0.05, w, d, h * 0.9, colors, proj, tileW, tileH);
  // Top head (dome 근사)
  drawIsoBox(ctx, gx + 0.05, gz + 0.05, gy + h * 0.95, w - 0.1, d - 0.1, h * 0.07,
    { ...colors, top: adjustBrightness(comp.color, 1.3) }, proj, tileW, tileH);
  // Nozzles
  drawIsoBox(ctx, gx - 0.3, gz + d * 0.4, gy + h * 0.2, 0.3, d * 0.2, d * 0.2,
    { ...colors, top: '#dfe6e9' }, proj, tileW, tileH);
}

function _drawHeatExchanger(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  drawIsoBox(ctx, gx, gz, gy, w * 0.8, d, h, colors, proj, tileW, tileH);
  // Channel head
  drawIsoBox(ctx, gx + w * 0.8, gz - 0.05, gy - 0.05, w * 0.2, d + 0.1, h + 0.1,
    { top: '#fd79a8', left: '#e84393', right: '#b5155e', stroke: 'rgba(0,0,0,0.5)' },
    proj, tileW, tileH);
  // Shell nozzles
  drawIsoBox(ctx, gx + w * 0.3, gz - 0.3, gy + h * 0.3, d * 0.3, 0.3, d * 0.3,
    { top: '#dfe6e9', left: '#b2bec3', right: '#636e72', stroke: 'rgba(0,0,0,0.4)' },
    proj, tileW, tileH);
}

function _drawStructure(ctx, comp, colors, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  drawIsoBox(ctx, gx, gz, gy, w, d, h,
    { top: '#b2bec3', left: '#636e72', right: '#2d3436', stroke: 'rgba(0,0,0,0.7)' },
    proj, tileW, tileH);
}

function _drawSelectionHandle(ctx, comp, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h } = comp;
  const top = proj.toScreen(gx + w / 2, gy + h + 0.3, gz + d / 2, tileW, tileH);

  ctx.beginPath();
  ctx.arc(top.sx, top.sy, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#4e8ef7';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function _drawLabel(ctx, comp, proj, tileW, tileH) {
  const { gx, gz, gy, w, d, h, label, tag } = comp;
  const pos = proj.toScreen(gx + w / 2, gy + h + 0.5, gz + d / 2, tileW, tileH);
  const text = tag || label;
  if (!text) return;

  ctx.save();
  ctx.font = '600 10px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const tw = ctx.measureText(text).width + 8;
  const th = 14;

  // Background
  ctx.fillStyle = 'rgba(15,17,23,0.85)';
  ctx.beginPath();
  ctx.roundRect(pos.sx - tw / 2, pos.sy - th / 2, tw, th, 3);
  ctx.fill();

  ctx.fillStyle = '#e8eaf6';
  ctx.fillText(text, pos.sx, pos.sy);
  ctx.restore();
}

// ── 팔레트 썸네일 그리기 ──────────────────────────────────────────
export function drawPaletteThumbnail(canvas, type, color) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const proj = { toScreen: (x, y, z) => ({
    sx: W / 2 + (x - z) * 14,
    sy: H / 2 + (x + z) * 8 - y * 14
  })};

  const comp = createComponent(type, 0, 0, color);
  const sz = DEFAULT_SIZES[type] || { w: 1, d: 1, h: 1 };
  const scale = Math.min(1.2 / sz.w, 1.2 / sz.d, 1.8 / sz.h);

  const sc = { ...comp, w: sz.w * scale, d: sz.d * scale, h: sz.h * scale,
    gx: -sz.w * scale / 2, gz: -sz.d * scale / 2, gy: -sz.h * scale / 2 };

  const colors = hexToFaceColors(color);
  try {
    drawIsoBox(ctx, sc.gx, sc.gz, sc.gy, sc.w, sc.d, sc.h, colors, proj, 28, 14);
  } catch(e) {}
}

function blendColor(color, hex, t) {
  const r1 = parseInt(color.match(/\d+/g)[0]);
  const g1 = parseInt(color.match(/\d+/g)[1]);
  const b1 = parseInt(color.match(/\d+/g)[2]);
  const r2 = parseInt(hex.slice(1,3),16);
  const g2 = parseInt(hex.slice(3,5),16);
  const b2 = parseInt(hex.slice(5,7),16);
  return `rgb(${Math.round(r1+(r2-r1)*t)},${Math.round(g1+(g2-g1)*t)},${Math.round(b1+(b2-b1)*t)})`;
}
/**
 * Main Application Logic
 * Isometric Piping Tool - app.js
 */

import { IsometricProjection } from './isometric.js';
import { 
  PALETTE_CATEGORIES, 
  createComponent, 
  drawComponent,
  drawPaletteThumbnail,
  COMPONENT_TYPES,
  createConnection,
  drawConnection
} from './components.js';

class IsoApp {
  constructor() {
    this.canvas = document.getElementById('iso-canvas');
    this.ctx = this.canvas.getContext('2d');
    
    this.proj = new IsometricProjection(30);
    this.tileW = 64;
    this.tileH = 32;
    
    this.state = {
      zoom: 1.0,
      offset: { x: 0, y: 0 },
      components: [],
      connections: [],
      selectedId: null,
      hoverId: null,
      currentTool: 'select', // 'select', 'pan', 'pipe'
      isPanning: false,
      isDrawingPipe: false,
      pipeStart: null,
      pipeCurrent: null,
      lastMouse: { x: 0, y: 0 },
      draggedItem: null,
      gridSize: 50,
      showGrid: true
    };

    this.init();
  }

  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize());
    
    this.initPalette();
    this.initEvents();
    this.render();
    
    console.log('IsoApp initialized');
  }

  resize() {
    const parent = this.canvas.parentElement;
    this.canvas.width = parent.clientWidth;
    this.canvas.height = parent.clientHeight;
    
    // Center the initial view
    if (this.state.offset.x === 0 && this.state.offset.y === 0) {
      this.state.offset.x = this.canvas.width / 2;
      this.state.offset.y = this.canvas.height / 2;
    }
  }

  initPalette() {
    const paletteContent = document.getElementById('palette-content');
    
    PALETTE_CATEGORIES.forEach(cat => {
      const catEl = document.createElement('div');
      catEl.className = 'palette-category';
      
      const header = document.createElement('div');
      header.className = 'palette-cat-header';
      header.innerHTML = `<span>${cat.name}</span><span class="cat-arrow">▼</span>`;
      
      const itemsContainer = document.createElement('div');
      itemsContainer.className = 'palette-items';
      
      cat.items.forEach(item => {
        const itemEl = document.createElement('div');
        itemEl.className = 'palette-item';
        itemEl.draggable = true;
        itemEl.dataset.type = item.type;
        
        const thumb = document.createElement('canvas');
        thumb.width = 40;
        thumb.height = 40;
        drawPaletteThumbnail(thumb, item.type, item.defaultColor);
        
        itemEl.appendChild(thumb);
        itemEl.innerHTML += `<div class="item-name">${item.name}</div>`;
        
        itemEl.addEventListener('dragstart', (e) => {
          this.state.draggedItem = { type: item.type, color: item.defaultColor };
          e.dataTransfer.setData('text/plain', item.type);
        });
        
        itemsContainer.appendChild(itemEl);
      });
      
      header.addEventListener('click', () => {
        header.classList.toggle('collapsed');
        itemsContainer.classList.toggle('hidden');
      });
      
      catEl.appendChild(header);
      catEl.appendChild(itemsContainer);
      paletteContent.appendChild(catEl);
    });
  }

  initEvents() {
    this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
    window.addEventListener('mousemove', (e) => this.handleMouseMove(e));
    window.addEventListener('mouseup', (e) => this.handleMouseUp(e));
    this.canvas.addEventListener('wheel', (e) => this.handleWheel(e));
    
    this.canvas.addEventListener('dragover', (e) => e.preventDefault());
    this.canvas.addEventListener('drop', (e) => this.handleDrop(e));
    
    // Toolbar buttons
    document.getElementById('tool-select').addEventListener('click', () => this.setTool('select'));
    document.getElementById('tool-pan').addEventListener('click', () => this.setTool('pan'));
    document.getElementById('tool-pipe').addEventListener('click', () => this.setTool('pipe'));
    
    document.getElementById('zoom-slider').addEventListener('input', (e) => {
      this.state.zoom = parseFloat(e.target.value);
      this.updateZoomDisplay();
    });

    document.getElementById('btn-clear').addEventListener('click', () => {
      if (confirm('모든 드로잉을 삭제하시겠습니까?')) {
        this.state.components = [];
        this.state.selectedId = null;
        this.render();
      }
    });

    document.getElementById('btn-export').addEventListener('click', () => {
      this.exportJSON();
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        this.deleteSelected();
      } else if (e.key === 'v') {
        this.setTool('select');
      } else if (e.key === 'h') {
        this.setTool('pan');
      } else if (e.key === 'p') {
        this.setTool('pipe');
      } else if (e.key === 'r') {
        this.rotateSelected();
      }
    });
  }

  setTool(tool) {
    this.state.currentTool = tool;
    document.querySelectorAll('.tb-btn').forEach(btn => btn.classList.remove('active'));
    const toolBtn = document.getElementById(`tool-${tool}`);
    if (toolBtn) toolBtn.classList.add('active');
    
    this.canvas.className = `tool-${tool}`;
  }

  updateZoomDisplay() {
    const zoomPct = Math.round(this.state.zoom * 100) + '%';
    document.getElementById('zoom-value').innerText = zoomPct;
    document.getElementById('status-zoom').innerText = zoomPct;
  }

  handleMouseDown(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    
    this.state.lastMouse = { x: mx, y: my };

    if (this.state.currentTool === 'pan' || e.button === 1) {
      this.state.isPanning = true;
      this.canvas.classList.add('panning');
      return;
    }

    if (this.state.currentTool === 'select') {
      const hitId = this.findComponentAt(mx, my);
      this.state.selectedId = hitId;
      this.updatePropsPanel();
      this.render();
    } else if (this.state.currentTool === 'pipe') {
      const world = this.screenToWorld(mx, my);
      const grid = this.proj.toGrid(world.x, world.y, this.tileW, this.tileH);
      const snap = this.proj.snapToGrid(grid.x, grid.z);
      
      if (!this.state.isDrawingPipe) {
        this.state.isDrawingPipe = true;
        this.state.pipeStart = { ...snap, y: 0 };
        this.state.pipeCurrent = { ...snap, y: 0 };
      } else {
        // Complete pipe segment
        const conn = createConnection(this.state.pipeStart, snap);
        this.state.connections.push(conn);
        this.state.pipeStart = { ...snap, y: 0 };
      }
      this.render();
    }
  }

  handleMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (this.state.isPanning) {
      this.state.offset.x += mx - this.state.lastMouse.x;
      this.state.offset.y += my - this.state.lastMouse.y;
      this.state.lastMouse = { x: mx, y: my };
      this.render();
      return;
    }

    // Update status bar position
    const world = this.screenToWorld(mx, my);
    const grid = this.proj.toGrid(world.x, world.y, this.tileW, this.tileH);
    const snap = this.proj.snapToGrid(grid.x, grid.z);
    document.getElementById('status-pos').innerText = `${snap.x}, 0, ${snap.z}`;

    if (this.state.isDrawingPipe) {
      this.state.pipeCurrent = { ...snap, y: 0 };
      this.render();
    }

    // Hover detection
    if (this.state.currentTool === 'select') {
      const hitId = this.findComponentAt(mx, my);
      if (this.state.hoverId !== hitId) {
        this.state.hoverId = hitId;
        this.render();
      }
    }
    
    this.state.lastMouse = { x: mx, y: my };
  }

  handleMouseUp(e) {
    if (this.state.isPanning) {
      this.state.isPanning = false;
      this.canvas.classList.remove('panning');
    }
    
    // If it's a right click or ESC, cancel pipe drawing
    if (e.button === 2) {
      this.state.isDrawingPipe = false;
      this.render();
    }
  }

  handleWheel(e) {
    e.preventDefault();
    const zoomSpeed = 0.1;
    const delta = e.deltaY > 0 ? -zoomSpeed : zoomSpeed;
    const oldZoom = this.state.zoom;
    this.state.zoom = Math.max(0.1, Math.min(3, this.state.zoom + delta));
    
    if (oldZoom !== this.state.zoom) {
      // Zoom relative to mouse position
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      
      const world = this.screenToWorld(mx, my, oldZoom);
      
      this.state.offset.x = mx - world.x * this.state.zoom;
      this.state.offset.y = my - world.y * this.state.zoom;
      
      this.updateZoomDisplay();
      document.getElementById('zoom-slider').value = this.state.zoom;
      this.render();
    }
  }

  handleDrop(e) {
    e.preventDefault();
    if (!this.state.draggedItem) return;

    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const world = this.screenToWorld(mx, my);
    const grid = this.proj.toGrid(world.x, world.y, this.tileW, this.tileH);
    const snap = this.proj.snapToGrid(grid.x, grid.z);

    const newComp = createComponent(this.state.draggedItem.type, snap.x, snap.z, this.state.draggedItem.color);
    this.state.components.push(newComp);
    this.state.selectedId = newComp.id;
    
    this.state.draggedItem = null;
    this.updatePropsPanel();
    this.render();
  }

  screenToWorld(sx, sy, zoom = this.state.zoom) {
    return {
      x: (sx - this.state.offset.x) / zoom,
      y: (sy - this.state.offset.y) / zoom
    };
  }

  findComponentAt(mx, my) {
    // Check components in reverse order (drawn last = on top)
    for (let i = this.state.components.length - 1; i >= 0; i--) {
      const comp = this.state.components[i];
      // Simple bounding box hit test for now
      // This needs a more accurate isometric hit test in the future
      const screenPos = this.proj.toScreen(comp.gx, comp.gy, comp.gz, this.tileW, this.tileH);
      const sx = screenPos.sx * this.state.zoom + this.state.offset.x;
      const sy = screenPos.sy * this.state.zoom + this.state.offset.y;
      
      const dist = Math.sqrt((mx - sx) ** 2 + (my - sy) ** 2);
      if (dist < 30 * this.state.zoom) return comp.id;
    }
    return null;
  }

  exportJSON() {
    const data = JSON.stringify({
      components: this.state.components,
      connections: this.state.connections
    }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `piping-iso-${new Date().getTime()}.json`;
    a.click();
    this.showNotification('Drawing exported as JSON', 'success');
  }

  showNotification(message, type = 'info') {
    const notifArea = document.getElementById('notification');
    const notif = document.createElement('div');
    notif.className = `notif ${type}`;
    notif.innerText = message;
    notifArea.appendChild(notif);
    setTimeout(() => notif.remove(), 3000);
  }

  deleteSelected() {
    if (this.state.selectedId) {
      this.state.components = this.state.components.filter(c => c.id !== this.state.selectedId);
      this.state.selectedId = null;
      this.updatePropsPanel();
      this.render();
    }
  }

  rotateSelected() {
    const comp = this.state.components.find(c => c.id === this.state.selectedId);
    if (comp) {
      // Toggle between x and z direction
      comp.direction = comp.direction === 'x' ? 'z' : 'x';
      // Swap width and depth
      const temp = comp.w;
      comp.w = comp.d;
      comp.d = temp;
      this.render();
    }
  }

  updatePropsPanel() {
    const propsContent = document.getElementById('props-content');
    const comp = this.state.components.find(c => c.id === this.state.selectedId);
    
    if (!comp) {
      propsContent.innerHTML = `
        <div class="props-empty">
          <div class="icon">📋</div>
          Select an item to view properties
        </div>`;
      return;
    }

    propsContent.innerHTML = `
      <div class="prop-group">
        <div class="prop-group-header">General</div>
        <div class="prop-row">
          <div class="prop-label">ID</div>
          <div class="prop-value">${comp.id}</div>
        </div>
        <div class="prop-row">
          <div class="prop-label">Type</div>
          <div class="prop-value">${comp.type}</div>
        </div>
        <div class="prop-row">
          <div class="prop-label">Tag No</div>
          <div class="prop-value">
            <input type="text" class="prop-input" value="${comp.tag || ''}" data-prop="tag">
          </div>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-group-header">Position</div>
        <div class="prop-row">
          <div class="prop-label">Grid X</div>
          <div class="prop-value">
            <input type="number" class="prop-input" value="${comp.gx}" data-prop="gx">
          </div>
        </div>
        <div class="prop-row">
          <div class="prop-label">Grid Z</div>
          <div class="prop-value">
            <input type="number" class="prop-input" value="${comp.gz}" data-prop="gz">
          </div>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-group-header">Style</div>
        <div class="prop-row">
          <div class="prop-label">Color</div>
          <div class="prop-value">
            <input type="color" class="prop-color" value="${comp.color}" data-prop="color">
          </div>
        </div>
      </div>
    `;

    // Add event listeners to inputs
    propsContent.querySelectorAll('.prop-input, .prop-color').forEach(input => {
      input.addEventListener('input', (e) => {
        const prop = e.target.dataset.prop;
        let value = e.target.value;
        if (e.target.type === 'number') value = parseFloat(value);
        comp[prop] = value;
        this.render();
      });
    });
  }

  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.ctx.save();
    this.ctx.translate(this.state.offset.x, this.state.offset.y);
    this.ctx.scale(this.state.zoom, this.state.zoom);

    if (this.state.showGrid) {
      this.drawGrid();
    }

    // Create a combined list for depth sorting
    const renderableItems = [
      ...this.state.components.map(c => ({ type: 'comp', item: c, sortKey: c.gx + c.gz + c.gy * 0.1 })),
      ...this.state.connections.map(c => {
        // Simple midpoint sort key for connections
        const p1 = c.from.id ? this.findCompById(c.from.id) : c.from;
        const p2 = c.to.id ? this.findCompById(c.to.id) : c.to;
        if (!p1 || !p2) return null;
        const midX = ((p1.gx ?? p1.x) + (p2.gx ?? p2.x)) / 2;
        const midZ = ((p1.gz ?? p1.z) + (p2.gz ?? p2.z)) / 2;
        return { type: 'conn', item: c, sortKey: midX + midZ };
      }).filter(Boolean)
    ];

    renderableItems.sort((a, b) => a.sortKey - b.sortKey);

    renderableItems.forEach(ri => {
      if (ri.type === 'comp') {
        drawComponent(
          this.ctx, 
          ri.item, 
          this.proj, 
          this.tileW, 
          this.tileH, 
          ri.item.id === this.state.hoverId, 
          ri.item.id === this.state.selectedId
        );
      } else {
        drawConnection(this.ctx, ri.item, this.state.components, this.proj, this.tileW, this.tileH);
      }
    });

    // Draw active pipe preview
    if (this.state.isDrawingPipe && this.state.pipeStart && this.state.pipeCurrent) {
      const p1 = this.state.pipeStart;
      const p2 = this.state.pipeCurrent;
      
      if (p1.x !== p2.x && p1.z !== p2.z) {
        const mid = { x: p2.x, z: p1.z, y: 0 };
        drawConnection(this.ctx, { from: p1, to: mid, color: 'rgba(78, 142, 247, 0.5)' }, [], this.proj, this.tileW, this.tileH);
        drawConnection(this.ctx, { from: mid, to: p2, color: 'rgba(78, 142, 247, 0.5)' }, [], this.proj, this.tileW, this.tileH);
      } else {
        drawConnection(this.ctx, { from: p1, to: p2, color: 'rgba(78, 142, 247, 0.5)' }, [], this.proj, this.tileW, this.tileH);
      }
    }

    sortedComps.forEach(comp => {
      drawComponent(
        this.ctx, 
        comp, 
        this.proj, 
        this.tileW, 
        this.tileH, 
        comp.id === this.state.hoverId, 
        comp.id === this.state.selectedId
      );
    });

    this.ctx.restore();
    
    document.getElementById('status-count').innerText = this.state.components.length;
  }

  drawGrid() {
    const size = this.state.gridSize;
    this.ctx.beginPath();
    this.ctx.strokeStyle = 'rgba(78, 142, 247, 0.15)';
    this.ctx.lineWidth = 1 / this.state.zoom;

    for (let x = -size; x <= size; x++) {
      const p1 = this.proj.toScreen(x, 0, -size, this.tileW, this.tileH);
      const p2 = this.proj.toScreen(x, 0, size, this.tileW, this.tileH);
      this.ctx.moveTo(p1.sx, p1.sy);
      this.ctx.lineTo(p2.sx, p2.sy);
    }
    
    for (let z = -size; z <= size; z++) {
      const p1 = this.proj.toScreen(-size, 0, z, this.tileW, this.tileH);
      const p2 = this.proj.toScreen(size, 0, z, this.tileW, this.tileH);
      this.ctx.moveTo(p1.sx, p1.sy);
      this.ctx.lineTo(p2.sx, p2.sy);
    }
    
    this.ctx.stroke();

    // Center axis
    this.ctx.beginPath();
    this.ctx.strokeStyle = 'rgba(78, 142, 247, 0.4)';
    const ox = this.proj.toScreen(0,0,0, this.tileW, this.tileH);
    const px = this.proj.toScreen(5,0,0, this.tileW, this.tileH);
    const pz = this.proj.toScreen(0,0,5, this.tileW, this.tileH);
    
    this.ctx.moveTo(ox.sx, ox.sy);
    this.ctx.lineTo(px.sx, px.sy);
    this.ctx.moveTo(ox.sx, ox.sy);
    this.ctx.lineTo(pz.sx, pz.sy);
    this.ctx.stroke();
  }

  findCompById(id) {
    return this.state.components.find(c => c.id === id);
  }
}

// Start the app
window.addEventListener('DOMContentLoaded', () => {
  new IsoApp();
});
