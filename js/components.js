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
