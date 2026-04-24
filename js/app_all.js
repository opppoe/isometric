/**
 * Isometric Piping Tool - All-in-one script v0.8.0
 * 훅업 배관사를 위한 치수 표시, 레이어, 언두/리두 기능 통합 버전
 */

// ── 1. Isometric Projection Engine ────────────────────────────────
class IsometricProjection {
  constructor(angleDeg = 30) {
    this.angle = angleDeg * Math.PI / 180;
    this.cos = Math.cos(this.angle);
    this.sin = Math.sin(this.angle);
  }

  toScreen(x, y, z, tileW = 64, tileH = 32) {
    return {
      sx: (x - z) * (tileW / 2),
      sy: (x + z) * (tileH / 2) - y * tileH * 0.6
    };
  }

  toGrid(sx, sy, tileW = 64, tileH = 32) {
    const tw2 = tileW / 2;
    const th2 = tileH / 2;
    // Accurate isometric inverse transformation with floating point precision
    const x = (sx / tw2 + sy / th2) / 2;
    const z = (sy / th2 - sx / tw2) / 2;
    return { x, z };
  }

  snapToGrid(gx, gz) {
    // Round to nearest 0.5 or 1.0 depending on desired precision, 
    // here we stick to 1.0 (integers) for standard piping grids
    return { x: Math.round(gx), z: Math.round(gz) };
  }
}

// ── 2. Utility Functions ──────────────────────────────────────────
function adjustBrightness(hex, factor) {
  if (!hex || hex === 'transparent') return hex;
  let r, g, b;
  if (hex.startsWith('rgb')) {
    const parts = hex.match(/\d+/g);
    r = parseInt(parts[0]); g = parseInt(parts[1]); b = parseInt(parts[2]);
  } else {
    // Handle short hex like #f00
    if (hex.length === 4) {
      r = parseInt(hex[1] + hex[1], 16);
      g = parseInt(hex[2] + hex[2], 16);
      b = parseInt(hex[3] + hex[3], 16);
    } else {
      r = parseInt(hex.slice(1,3), 16);
      g = parseInt(hex.slice(3,5), 16);
      b = parseInt(hex.slice(5,7), 16);
    }
  }
  const clamp = v => Math.max(0, Math.min(255, Math.round(v * factor)));
  return `rgb(${clamp(r)},${clamp(g)},${clamp(b)})`;
}

function hexToFaceColors(hex, strokeAlpha = 0.6) {
  return {
    top:    adjustBrightness(hex, 1.25),
    left:   adjustBrightness(hex, 0.95),
    right:  adjustBrightness(hex, 0.70),
    stroke: `rgba(0,0,0,${strokeAlpha})`
  };
}

// ── 3. Main App Class ─────────────────────────────────────────────
class IsoApp {
  constructor() {
    this.canvas = document.getElementById('iso-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.proj = new IsometricProjection(30);
    this.tileW = 64; this.tileH = 32;
    
    this.state = {
      zoom: 1.0,
      offset: { x: 0, y: 0 },
      components: [],
      connections: [],
      layers: [
        { id: 'layer_1', name: 'Layer 1', visible: true, active: true }
      ],
      selectedId: null,
      hoverId: null,
      currentTool: 'select', // 'select', 'pipe', 'eraser', 'pan'
      isPanning: false,
      isDrawingPipe: false,
      isDraggingHandle: false,
      isSelecting: false,
      selectionStart: null,
      selectionEnd: null,
      dragHandleData: null,
      pipeStart: null,
      pipeCurrent: null,
      lastMouse: { x: 0, y: 0 },
      gridSize: 40, 
      unitScale: 300,
      showGrid: true,
      gridColor: '#2a2e39',
      gridWidth: 0.5,
      defaultColor: '#5b8dee',
      defaultWidth: 1,
      brushSize: 20,
      isMouseDown: false,
      needsHistorySave: false,
      renderRequested: false,
      lastErasePos: { x: -1000, y: -1000 },
      currentSymbolType: 'valve',
      symbols: [], // { id, type, gx, gy, gz, layerId, color }
      crossingOverrides: [] // { topId, bottomId }
    };

    // History for Undo/Redo
    this.history = [];
    this.redoStack = [];

    this.tileW = this.state.gridSize * 1.28;
    this.tileH = this.state.gridSize * 0.64;

    this.init();
  }

  init() {
    this.resize();
    // Use a named function to allow easier removal if needed, though window level is usually fine
    const handleResize = () => {
      this.resize();
      this.render();
    };
    window.removeEventListener('resize', handleResize);
    window.addEventListener('resize', handleResize);
    
    this.initEvents();
    
    // Center the initial view if no components exist
    if (this.state.components.length === 0 && this.state.symbols.length === 0) {
      this.state.offset = { x: this.canvas.width / 2, y: this.canvas.height / 2 };
    }
    
    this.render();
    this.updateLayerList();
    this.saveHistory();
  }

  saveHistory() {
    const snapshot = JSON.stringify({
      components: this.state.components,
      connections: this.state.connections,
      symbols: this.state.symbols,
      layers: this.state.layers
    });
    if (this.history.length > 0 && this.history[this.history.length - 1] === snapshot) return;
    this.history.push(snapshot);
    if (this.history.length > 50) this.history.shift();
    this.redoStack = [];
  }

  undo() {
    if (this.history.length <= 1) return;
    this.redoStack.push(this.history.pop());
    const snapshot = JSON.parse(this.history[this.history.length - 1]);
    this.state.components = snapshot.components;
    this.state.connections = snapshot.connections;
    this.state.symbols = snapshot.symbols || [];
    this.state.layers = snapshot.layers;
    this.render();
    this.updateLayerList();
    this.showNotification('Undo', 'info');
  }

  redo() {
    if (this.redoStack.length === 0) return;
    const snapshotStr = this.redoStack.pop();
    this.history.push(snapshotStr);
    const snapshot = JSON.parse(snapshotStr);
    this.state.components = snapshot.components;
    this.state.connections = snapshot.connections;
    this.state.symbols = snapshot.symbols || [];
    this.state.layers = snapshot.layers;
    this.render();
    this.updateLayerList();
    this.showNotification('Redo', 'info');
  }

  resize() {
    this.canvas.width = this.canvas.parentElement.clientWidth;
    this.canvas.height = this.canvas.parentElement.clientHeight;
  }

  initEvents() {
    this.canvas.addEventListener('mousedown', e => this.onMouseDown(e));
    window.addEventListener('mousemove', e => this.onMouseMove(e));
    window.addEventListener('mouseup', e => this.onMouseUp(e));
    
    // Touch Events for Mobile (iPhone/Android)
    this.canvas.addEventListener('touchstart', e => { e.preventDefault(); this.onMouseDown(this.getTouchPos(e)); }, { passive: false });
    window.addEventListener('touchmove', e => { e.preventDefault(); this.onMouseMove(this.getTouchPos(e)); }, { passive: false });
    window.addEventListener('touchend', e => { this.onMouseUp(); }, { passive: false });

    this.canvas.addEventListener('dblclick', e => this.onDblClick(e));
    this.canvas.addEventListener('wheel', e => this.onWheel(e), { passive: false });

    const setClick = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.onclick = fn;
    };

    setClick('tool-select', () => this.setTool('select'));
    setClick('tool-pipe', () => this.setTool('pipe'));
    setClick('tool-eraser', () => this.setTool('eraser'));
    setClick('tool-area-eraser', () => this.setTool('area-eraser'));
    setClick('tool-pan', () => this.setTool('pan'));
    setClick('tool-crossing', () => this.setTool('crossing'));

    // Symbol tools
    document.querySelectorAll('#symbol-tools .tb-btn').forEach(btn => {
      btn.onclick = () => {
        this.state.currentSymbolType = btn.dataset.symbol;
        this.setTool('symbol');
        document.querySelectorAll('#symbol-tools .tb-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.showNotification(`Tool: Symbol (${this.state.currentSymbolType})`, 'info');
      };
    });
    
    setClick('btn-undo', () => this.undo());
    setClick('btn-redo', () => this.redo());
    setClick('btn-clear', () => {
      if(confirm('정말 모두 지우시겠습니까?')) {
        this.state.components = [];
        this.state.connections = [];
        this.saveHistory();
        this.render();
      }
    });
    setClick('btn-export', () => this.exportJSON());
    setClick('btn-import', () => document.getElementById('input-import').click());
    const importInput = document.getElementById('input-import');
    if (importInput) {
      importInput.onchange = e => {
        const file = e.target.files[0];
        if (file) this.importJSON(file);
        e.target.value = ''; // Reset for next time
      };
    }

    // Left Panel Settings Tabs
    const tabs = document.querySelectorAll('.palette-tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        tab.classList.add('active');
        const targetId = tab.getAttribute('data-tab');
        const targetEl = document.getElementById(targetId);
        if (targetEl) targetEl.classList.add('active');
      });
    });

    const defaultColor = document.getElementById('default-color');
    if (defaultColor) defaultColor.oninput = e => this.state.defaultColor = e.target.value;
    
    const updateDefaultWidth = (val) => {
      this.state.defaultWidth = parseInt(val) || 1;
      const el1 = document.getElementById('default-width');
      const el2 = document.getElementById('slider-default-width');
      if (el1) el1.value = this.state.defaultWidth;
      if (el2) el2.value = this.state.defaultWidth;
    };
    const defaultWidth = document.getElementById('default-width');
    const sliderDefaultWidth = document.getElementById('slider-default-width');
    if (defaultWidth) defaultWidth.oninput = e => updateDefaultWidth(e.target.value);
    if (sliderDefaultWidth) sliderDefaultWidth.oninput = e => updateDefaultWidth(e.target.value);
    
    const gridCheck = document.getElementById('check-grid');
    if (gridCheck) {
      gridCheck.onclick = () => { 
        this.state.showGrid = gridCheck.checked; 
        this.render(); 
      };
    }

    const updateGrid = (val) => {
      val = parseInt(val);
      if (val >= 10 && val <= 200) {
        this.state.gridSize = val;
        this.tileW = val * 1.28;
        this.tileH = val * 0.64;
        const inputG = document.getElementById('input-grid-size');
        const sliderG = document.getElementById('slider-grid-size');
        if (inputG) inputG.value = val;
        if (sliderG) sliderG.value = val;
        this.render(); 
      }
    };

    const inputGrid = document.getElementById('input-grid-size');
    if (inputGrid) inputGrid.oninput = e => updateGrid(e.target.value);
    
    const sliderGrid = document.getElementById('slider-grid-size');
    if (sliderGrid) sliderGrid.oninput = e => updateGrid(e.target.value);
    
    const inputUnit = document.getElementById('input-unit-scale');
    if (inputUnit) inputUnit.oninput = e => {
      this.state.unitScale = parseInt(e.target.value) || 1000;
      this.render();
    };
    
    const inputGridColor = document.getElementById('input-grid-color');
    if (inputGridColor) inputGridColor.oninput = e => {
      this.state.gridColor = e.target.value;
      this.render();
    };

    const updateGridWidth = (val) => {
      this.state.gridWidth = parseFloat(val) || 0.5;
      const el1 = document.getElementById('input-grid-width');
      const el2 = document.getElementById('slider-grid-width');
      if (el1) el1.value = this.state.gridWidth;
      if (el2) el2.value = this.state.gridWidth;
      this.render();
    };
    const inputGridWidth = document.getElementById('input-grid-width');
    const sliderGridWidth = document.getElementById('slider-grid-width');
    if (inputGridWidth) inputGridWidth.oninput = e => updateGridWidth(e.target.value);
    if (sliderGridWidth) sliderGridWidth.oninput = e => updateGridWidth(e.target.value);

    const updateBrushSize = (val) => {
      this.state.brushSize = parseInt(val) || 20;
      const el1 = document.getElementById('eraser-brush-size');
      const el2 = document.getElementById('slider-eraser-brush-size');
      if (el1) el1.value = this.state.brushSize;
      if (el2) el2.value = this.state.brushSize;
    };
    const brushSize = document.getElementById('eraser-brush-size');
    const sliderBrushSize = document.getElementById('slider-eraser-brush-size');
    if (brushSize) brushSize.oninput = e => updateBrushSize(e.target.value);
    if (sliderBrushSize) sliderBrushSize.oninput = e => updateBrushSize(e.target.value);

    setClick('btn-add-layer', () => this.addLayer());

    // Zoom Slider
    const zoomSlider = document.getElementById('zoom-slider');
    if (zoomSlider) {
      zoomSlider.oninput = e => {
        this.state.zoom = parseFloat(e.target.value);
        this.updateZoomDisplay();
        this.render();
      };
    }

    const statusZoomEl = document.getElementById('status-zoom');
    if (statusZoomEl) {
      statusZoomEl.style.cursor = 'pointer';
      statusZoomEl.title = '클릭하여 100%로 초기화';
      statusZoomEl.addEventListener('click', () => {
        const cx = this.canvas.width / 2;
        const cy = this.canvas.height / 2;
        const oldZoom = this.state.zoom;
        const world = { x: (cx - this.state.offset.x) / oldZoom, y: (cy - this.state.offset.y) / oldZoom };
        this.state.zoom = 1.0;
        this.state.offset.x = cx - world.x * this.state.zoom;
        this.state.offset.y = cy - world.y * this.state.zoom;
        this.updateZoomDisplay();
        if (zoomSlider) zoomSlider.value = 1.0;
        this.render();
      });
    }

    window.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z') { e.preventDefault(); this.undo(); }
        if (e.key === 'y') { e.preventDefault(); this.redo(); }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') this.deleteSelected();
      if (e.key === 'v') this.setTool('select');
      if (e.key === 'p') this.setTool('pipe');
      if (e.key === 'e') this.setTool('eraser');
      if (e.key === 'h') this.setTool('pan');
    });
  }

  updateZoomDisplay() {
    const pct = Math.round(this.state.zoom * 100) + '%';
    const zoomValEl = document.getElementById('zoom-value');
    if (zoomValEl) zoomValEl.innerText = pct;
    const statusZoomEl = document.getElementById('status-zoom');
    if (statusZoomEl) statusZoomEl.innerText = pct;
  }

  setTool(tool) {
    this.state.currentTool = tool;
    document.querySelectorAll('.tb-btn').forEach(b => b.classList.remove('active'));
    const toolBtn = document.getElementById('tool-' + tool);
    if (toolBtn) toolBtn.classList.add('active');
    this.canvas.className = 'tool-' + tool;
    this.state.isDrawingPipe = false;
    this.render();
  }

  requestRender() {
    if (!this.state.renderRequested) {
      this.state.renderRequested = true;
      requestAnimationFrame(() => {
        this.render();
        this.state.renderRequested = false;
      });
    }
  }

  getTouchPos(e) {
    if (!e.touches || e.touches.length === 0) return this.state.lastMouse;
    const touch = e.touches[0];
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top,
      button: 0
    };
  }

  onMouseDown(e) {
    const m = this.getMousePos(e);
    this.state.lastMouse = m;
    this.state.isMouseDown = true;
    if (this.state.currentTool === 'pan' || e.button === 1) { this.state.isPanning = true; return; }
    
    const world = this.screenToWorld(m.x, m.y);

    if (this.state.selectedId && this.state.rotateHandleBounds) {
      const b = this.state.rotateHandleBounds;
      const dist = Math.sqrt((world.x - b.x)**2 + (world.y - b.y)**2);
      if (dist <= b.r && b.symbolId === this.state.selectedId) {
        const sym = this.state.symbols.find(s => s.id === b.symbolId);
        if (sym) {
          sym.rotation = (sym.rotation || 0) + Math.PI / 2;
          this.saveHistory();
          this.render();
          return;
        }
      }
    }

    const grid = this.proj.toGrid(world.x, world.y, this.tileW, this.tileH);
    const snap = this.proj.snapToGrid(grid.x, grid.z);

    if (this.state.currentTool === 'symbol') {
      const activeLayer = this.state.layers.find(l => l.active) || this.state.layers[0];
      
      let axis = 'x';
      let minBoardDist = 20;
      const isUnion = this.state.currentSymbolType === 'union';
      
      this.state.connections.forEach(c => {
        const s1 = this.proj.toScreen(c.from.x, c.from.y, c.from.z, this.tileW, this.tileH);
        const s2 = this.proj.toScreen(c.to.x, c.to.y, c.to.z, this.tileW, this.tileH);
        const p1 = { x: s1.sx * this.state.zoom + this.state.offset.x, y: s1.sy * this.state.zoom + this.state.offset.y };
        const p2 = { x: s2.sx * this.state.zoom + this.state.offset.x, y: s2.sy * this.state.zoom + this.state.offset.y };
        
        const d = this.distToSegment(m, p1, p2);
        if (d < minBoardDist) {
          minBoardDist = d;
          
          const dx_screen = Math.abs(p1.x - p2.x);
          const dy_screen = Math.abs(p1.y - p2.y);
          
          const dx_grid = Math.abs(c.from.x - c.to.x);
          const dz_grid = Math.abs(c.from.z - c.to.z);

          let pipeAxis;
          if (dy_screen > dx_screen * 3 || (dx_grid > 0 && dx_grid === dz_grid)) {
            pipeAxis = 'y';
          } else if (dx_grid >= dz_grid) {
            pipeAxis = 'x';
          } else {
            pipeAxis = 'z';
          }

          // Union is drawn PERPENDICULAR to pipe; all other symbols align WITH pipe
          if (isUnion) {
            axis = pipeAxis === 'x' ? 'z' : (pipeAxis === 'z' ? 'x' : 'y');
          } else {
            axis = pipeAxis;
          }
        }
      });

      const newSym = {
        id: 'sym_' + Date.now(),
        type: this.state.currentSymbolType,
        gx: snap.x, gy: 0, gz: snap.z,
        layerId: activeLayer.id,
        color: this.state.defaultColor,
        axis: axis,
        rotation: 0
      };
      this.state.symbols.push(newSym);
      // Split any pipe that runs through this point
      this.splitConnectionAtPoint(snap.x, 0, snap.z);
      this.saveHistory();
      this.requestRender();
      return;
    }

    if (this.state.currentTool === 'select') {
      if (this.state.selectedId) {
        const handle = this.findHandleAt(m.x, m.y);
        if (handle) {
          this.state.isDraggingHandle = true;
          this.state.dragHandleData = handle;
          return;
        }
      }

      const hit = this.findAt(m.x, m.y);
      if (hit) {
        this.state.selectedId = hit.id;
        this.updatePropsPanel();
      } else {
        this.state.isSelecting = true;
        this.state.selectionStart = m;
        this.state.selectionEnd = m;
        this.state.selectedId = null;
      }
      this.render();
    } else if (this.state.currentTool === 'eraser') {
      const hit = this.findAt(m.x, m.y);
      if (hit) {
        this.state.components = this.state.components.filter(c => c.id !== hit.id);
        this.state.connections = this.state.connections.filter(c => c.id !== hit.id);
        this.state.symbols = this.state.symbols.filter(s => s.id !== hit.id);
        this.saveHistory();
        this.render();
      }
    } else if (this.state.currentTool === 'area-eraser') {
      this.deleteAtPoint(m.x, m.y, this.state.brushSize);
      this.requestRender();
    } else if (this.state.currentTool === 'crossing') {
      if (this.state.hoveredIntersection) {
        const h = this.state.hoveredIntersection;
        const existsIdx = this.state.crossingOverrides.findIndex(o => 
          (o.topId === h.c1.id && o.bottomId === h.c2.id) || 
          (o.topId === h.c2.id && o.bottomId === h.c1.id)
        );
        if (existsIdx >= 0) {
          // Swap the existing override
          const ext = this.state.crossingOverrides[existsIdx];
          const newTop = ext.bottomId;
          const newBottom = ext.topId;
          this.state.crossingOverrides[existsIdx] = { topId: newTop, bottomId: newBottom };
        } else {
          // Create new override swapping the default order
          this.state.crossingOverrides.push({ topId: h.defaultBottom.id, bottomId: h.defaultTop.id });
        }
        this.saveHistory();
        this.render();
      }
    } else if (this.state.currentTool === 'pipe') {
      if (!this.state.isDrawingPipe) {
        this.state.isDrawingPipe = true;
        this.state.pipeStart = { ...snap, y: 0 };
        this.state.pipeCurrent = { ...snap, y: 0 };
      } else {
        const newTo = { x: snap.x, y: this.state.pipeStart.y, z: snap.z };
        
        if (newTo.x === this.state.pipeStart.x && newTo.y === this.state.pipeStart.y && newTo.z === this.state.pipeStart.z) {
          return;
        }

        const activeLayer = this.state.layers.find(l => l.active) || this.state.layers[0];
        const newConn = {
          id: 'conn_' + Math.random().toString(36).substr(2, 9),
          from: { ...this.state.pipeStart },
          to: newTo,
          color: this.state.defaultColor,
          width: this.state.defaultWidth,
          layerId: activeLayer.id,
          fontSize: 10,
          textColor: '#ffffff',
          showDim: true
        };
        this.state.connections.push(newConn);
        this.state.pipeStart = newTo;
        this.saveHistory();
      }
      this.render();
    }
  }

  onMouseMove(e) {
    const m = this.getMousePos(e);
    if (this.state.isPanning) {
      this.state.offset.x += m.x - this.state.lastMouse.x;
      this.state.offset.y += m.y - this.state.lastMouse.y;
      this.requestRender();
    }
    this.state.lastMouse = m;
    const world = this.screenToWorld(m.x, m.y);
    const grid = this.proj.toGrid(world.x, world.y, this.tileW, this.tileH);
    const snap = this.proj.snapToGrid(grid.x, grid.z);
    document.getElementById('status-pos').innerText = `${snap.x}, 0, ${snap.z}`;

    if (this.state.isDraggingHandle) {
      this.moveHandle(this.state.dragHandleData, snap);
      this.requestRender();
    } else if (this.state.isSelecting) {
      this.state.selectionEnd = m;
      this.requestRender();
    } else if (this.state.currentTool === 'area-eraser' && this.state.isMouseDown) {
      const dErase = Math.hypot(m.x - this.state.lastErasePos.x, m.y - this.state.lastErasePos.y);
      if (dErase > this.state.brushSize / 2) {
        this.deleteAtPoint(m.x, m.y, this.state.brushSize);
        this.state.lastErasePos = { ...m };
        this.requestRender();
      }
    } else if (this.state.currentTool === 'pipe' && this.state.isDrawingPipe) {
      this.state.pipeCurrent = { ...snap, y: this.state.pipeStart.y };
      this.requestRender();
    }
    
    if (this.state.currentTool === 'crossing') {
      const intersections = this.getAllIntersections();
      const worldMouse = this.screenToWorld(m.x, m.y);
      let closest = null;
      let minDist = 20 / this.state.zoom; // Hit radius in world space
      intersections.forEach(ix => {
        const dx = worldMouse.x - ix.x;
        const dy = worldMouse.y - ix.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < minDist) {
          minDist = dist;
          closest = ix;
        }
      });
      if (this.state.hoveredIntersection !== closest) {
        this.state.hoveredIntersection = closest;
        this.render();
      }
    } else {
      const hit = this.findAt(m.x, m.y);
      if (this.state.hoverId !== (hit ? hit.id : null)) {
        this.state.hoverId = hit ? hit.id : null;
        this.render();
      }
    }

    this.state.lastMouse = m;
  }

  onMouseUp() { 
    if (this.state.isDraggingHandle || this.state.needsHistorySave) {
      this.saveHistory();
      this.state.needsHistorySave = false;
    }
    if (this.state.isSelecting) {
      if (this.state.currentTool === 'area-eraser') {
        this.deleteItemsInRect(this.state.selectionStart, this.state.selectionEnd);
      } else if (this.state.currentTool === 'select') {
        this.selectItemsInRect(this.state.selectionStart, this.state.selectionEnd);
      }
    }
    this.state.isPanning = false; 
    this.state.isDraggingHandle = false;
    this.state.isSelecting = false;
    this.state.isMouseDown = false;
    this.state.dragHandleData = null;
    this.render();
  }


  onDblClick() {
    if (this.state.isDrawingPipe) {
      this.state.isDrawingPipe = false;
      this.render();
    }
  }

  onWheel(e) {
    e.preventDefault();
    const oldZoom = this.state.zoom;
    
    // Proportional smooth zoom based on scroll amount, lowered sensitivity for standard mouse wheels
    const zoomFactor = Math.pow(0.999, e.deltaY);
    this.state.zoom = Math.max(0.1, Math.min(3, this.state.zoom * zoomFactor));
    
    const m = this.getMousePos(e);
    const world = { x: (m.x - this.state.offset.x) / oldZoom, y: (m.y - this.state.offset.y) / oldZoom };
    this.state.offset.x = m.x - world.x * this.state.zoom;
    this.state.offset.y = m.y - world.y * this.state.zoom;
    
    this.updateZoomDisplay();
    const zoomSlider = document.getElementById('zoom-slider');
    if (zoomSlider) zoomSlider.value = this.state.zoom;
    
    if (!this.renderPending) {
      this.renderPending = true;
      requestAnimationFrame(() => {
        this.render();
        this.renderPending = false;
      });
    }
  }

  getMousePos(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  screenToWorld(sx, sy) {
    return { x: (sx - this.state.offset.x) / this.state.zoom, y: (sy - this.state.offset.y) / this.state.zoom };
  }

  findAt(mx, my) {
    const zoom = this.state.zoom;
    const off = this.state.offset;
    const tolerance = 10 * zoom;

    for (const c of this.state.connections) {
      const layer = this.state.layers.find(l => l.id === c.layerId);
      if (layer && !layer.visible) continue;

      const s1 = this.proj.toScreen(c.from.x, c.from.y, c.from.z, this.tileW, this.tileH);
      const s2 = this.proj.toScreen(c.to.x, c.to.y, c.to.z, this.tileW, this.tileH);
      const x1 = s1.sx * zoom + off.x;
      const y1 = s1.sy * zoom + off.y;
      const x2 = s2.sx * zoom + off.x;
      const y2 = s2.sy * zoom + off.y;

      // Quick bounding box check
      const minX = Math.min(x1, x2) - tolerance;
      const maxX = Math.max(x1, x2) + tolerance;
      const minY = Math.min(y1, y2) - tolerance;
      const maxY = Math.max(y1, y2) + tolerance;

      if (mx >= minX && mx <= maxX && my >= minY && my <= maxY) {
        const dist = this.distToSegment({ x: mx, y: my }, { x: x1, y: y1 }, { x: x2, y: y2 });
        if (dist < tolerance) return c;
      }
    }
    
    for (const s of this.state.symbols) {
      const layer = this.state.layers.find(l => l.id === s.layerId);
      if (layer && !layer.visible) continue;
      
      const p = this.proj.toScreen(s.gx, s.gy, s.gz, this.tileW, this.tileH);
      const sx = p.sx * zoom + off.x;
      const sy = p.sy * zoom + off.y;
      
      // Fast distance check
      if (Math.abs(mx - sx) < 15 * zoom && Math.abs(my - sy) < 15 * zoom) {
        const d = Math.hypot(mx - sx, my - sy);
        if (d < 15 * zoom) return s;
      }
    }
    
    return null;
  }

  findHandleAt(mx, my) {
    const sel = this.state.connections.find(c => c.id === this.state.selectedId);
    if (!sel) return null;

    const points = [
      { p: sel.from, key: 'from' },
      { p: sel.to, key: 'to' }
    ];

    for (const pt of points) {
      const s = this.proj.toScreen(pt.p.x, pt.p.y, pt.p.z, this.tileW, this.tileH);
      const sx = s.sx * this.state.zoom + this.state.offset.x;
      const sy = s.sy * this.state.zoom + this.state.offset.y;
      if (Math.hypot(mx - sx, my - sy) < 12 * this.state.zoom) {
        return { itemId: sel.id, key: pt.key, oldPos: { ...pt.p } };
      }
    }
    return null;
  }

  moveHandle(handleData, newSnap) {
    const { oldPos } = handleData;
    const targetX = oldPos.x;
    const targetZ = oldPos.z;
    const targetY = oldPos.y || 0;

    this.state.connections.forEach(c => {
      if (c.from.x === targetX && c.from.z === targetZ && Math.abs((c.from.y || 0) - targetY) < 0.01) {
        c.from.x = newSnap.x;
        c.from.z = newSnap.z;
        if (newSnap.y !== undefined) c.from.y = newSnap.y;
      }
      if (c.to.x === targetX && c.to.z === targetZ && Math.abs((c.to.y || 0) - targetY) < 0.01) {
        c.to.x = newSnap.x;
        c.to.z = newSnap.z;
        if (newSnap.y !== undefined) c.to.y = newSnap.y;
      }
    });
    handleData.oldPos.x = newSnap.x;
    handleData.oldPos.z = newSnap.z;
    if (newSnap.y !== undefined) handleData.oldPos.y = newSnap.y;
  }


  // clipOverlapping removed to prevent accidental deletion

  getClippedSegments(old, n) {
    const axis = this.getCollinearAxis(old, n);
    if (!axis) return [old];

    const rOld = { min: Math.min(old.from[axis], old.to[axis]), max: Math.max(old.from[axis], old.to[axis]) };
    const rNew = { min: Math.min(n.from[axis], n.to[axis]), max: Math.max(n.from[axis], n.to[axis]) };

    if (rNew.min >= rOld.max || rNew.max <= rOld.min) return [old];

    const results = [];
    if (rOld.min < rNew.min) {
      results.push(this.cloneWithRange(old, axis, rOld.min, rNew.min));
    }
    if (rOld.max > rNew.max) {
      results.push(this.cloneWithRange(old, axis, rNew.max, rOld.max));
    }
    
    return results;
  }

  getCollinearAxis(a, b) {
    const axes = ['x', 'y', 'z'];
    for (let i = 0; i < 3; i++) {
      const ax1 = axes[i];
      const ax2 = axes[(i+1)%3];
      const ax3 = axes[(i+2)%3];
      
      const aChanging = a.from[ax1] !== a.to[ax1];
      const bChanging = b.from[ax1] !== b.to[ax1];
      
      if (aChanging && bChanging && 
          a.from[ax2] === b.from[ax2] && a.to[ax2] === b.from[ax2] &&
          a.from[ax3] === b.from[ax3] && a.to[ax3] === b.from[ax3]) {
        return ax1;
      }
    }
    return null;
  }

  cloneWithRange(c, axis, min, max) {
    const from = { ...c.from, [axis]: min };
    const to = { ...c.to, [axis]: max };
    return { ...c, id: 'conn_' + Math.random().toString(36).substr(2, 9), from, to };
  }

  deleteAtPoint(mx, my, radius) {
    const newConnections = [];
    let changed = false;
    const zoom = this.state.zoom;
    const off = this.state.offset;

    this.state.connections.forEach(c => {
      const s1 = this.proj.toScreen(c.from.x, c.from.y, c.from.z, this.tileW, this.tileH);
      const s2 = this.proj.toScreen(c.to.x, c.to.y, c.to.z, this.tileW, this.tileH);
      const p1 = { x: s1.sx * zoom + off.x, y: s1.sy * zoom + off.y };
      const p2 = { x: s2.sx * zoom + off.x, y: s2.sy * zoom + off.y };
      
      // Fast Bounding Box check for eraser
      const minX = Math.min(p1.x, p2.x) - radius;
      const maxX = Math.max(p1.x, p2.x) + radius;
      const minY = Math.min(p1.y, p2.y) - radius;
      const maxY = Math.max(p1.y, p2.y) + radius;

      if (mx >= minX && mx <= maxX && my >= minY && my <= maxY) {
        const dist = this.distToSegment({ x: mx, y: my }, p1, p2);
        if (dist < radius) {
          changed = true;
          const outsideSegments = this.getOutsideSegments(p1, p2, { x: mx, y: my }, radius);
          outsideSegments.forEach(seg => {
            newConnections.push(this.cloneWithT(c, seg.t1, seg.t2));
          });
          return;
        }
      }
      newConnections.push(c);
    });

    if (changed) {
      this.state.connections = newConnections;
      this.state.needsHistorySave = true;
    }

    const initialSymCount = this.state.symbols.length;
    this.state.symbols = this.state.symbols.filter(s => {
      const p = this.proj.toScreen(s.gx, s.gy, s.gz, this.tileW, this.tileH);
      const sx = p.sx * zoom + off.x;
      const sy = p.sy * zoom + off.y;
      return Math.hypot(mx - sx, my - sy) > radius;
    });
    if (this.state.symbols.length !== initialSymCount) {
      this.state.needsHistorySave = true;
    }
  }

  getCircleSegmentIntersection(p1, p2, center, r) {
    const d = { x: p2.x - p1.x, y: p2.y - p1.y };
    const f = { x: p1.x - center.x, y: p1.y - center.y };
    const a = d.x * d.x + d.y * d.y;
    const b = 2 * (f.x * d.x + f.y * d.y);
    const c = f.x * f.x + f.y * f.y - r * r;
    let discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return [];
    discriminant = Math.sqrt(discriminant);
    const t1 = (-b - discriminant) / (2 * a);
    const t2 = (-b + discriminant) / (2 * a);
    const result = [];
    if (t1 > 0 && t1 < 1) result.push(t1);
    if (t2 > 0 && t2 < 1) result.push(t2);
    return result;
  }

  getOutsideSegments(p1, p2, center, r) {
    const params = this.getCircleSegmentIntersection(p1, p2, center, r);
    params.push(0, 1);
    params.sort((a, b) => a - b);
    const results = [];
    for (let i = 0; i < params.length - 1; i++) {
      const tMid = (params[i] + params[i+1]) / 2;
      const x = p1.x + tMid * (p2.x - p1.x);
      const y = p1.y + tMid * (p2.y - p1.y);
      if (Math.hypot(x - center.x, y - center.y) > r + 0.5) {
        results.push({ t1: params[i], t2: params[i+1] });
      }
    }
    return results;
  }

  cloneWithT(c, t1, t2) {
    const from = {
      x: c.from.x + t1 * (c.to.x - c.from.x),
      y: c.from.y + t1 * (c.to.y - c.from.y),
      z: c.from.z + t1 * (c.to.z - c.from.z)
    };
    const to = {
      x: c.from.x + t2 * (c.to.x - c.from.x),
      y: c.from.y + t2 * (c.to.y - c.from.y),
      z: c.from.z + t2 * (c.to.z - c.from.z)
    };
    return { ...c, id: 'conn_' + Math.random().toString(36).substr(2, 9), from, to };
  }

  deleteItemsInRect(s, e) {
    const rect = this.getNormalizedRect(s, e);
    const toDelete = this.state.connections.filter(c => this.isPipeInRect(c, rect));
    const symsToDelete = this.state.symbols.filter(s => {
      const p = this.proj.toScreen(s.gx, s.gy, s.gz, this.tileW, this.tileH);
      const sx = p.sx * this.state.zoom + this.state.offset.x;
      const sy = p.sy * this.state.zoom + this.state.offset.y;
      return sx >= rect.x && sx <= rect.x + rect.w && sy >= rect.y && sy <= rect.y + rect.h;
    });

    if (toDelete.length > 0 || symsToDelete.length > 0) {
      const ids = new Set([...toDelete.map(c => c.id), ...symsToDelete.map(s => s.id)]);
      this.state.connections = this.state.connections.filter(c => !ids.has(c.id));
      this.state.symbols = this.state.symbols.filter(s => !ids.has(s.id));
      this.saveHistory();
      this.render();
    }
  }

  selectItemsInRect(s, e) {
    const rect = this.getNormalizedRect(s, e);
    const hit = this.state.connections.find(c => this.isPipeInRect(c, rect)) ||
                this.state.symbols.find(s => {
                  const p = this.proj.toScreen(s.gx, s.gy, s.gz, this.tileW, this.tileH);
                  const sx = p.sx * this.state.zoom + this.state.offset.x;
                  const sy = p.sy * this.state.zoom + this.state.offset.y;
                  return sx >= rect.x && sx <= rect.x + rect.w && sy >= rect.y && sy <= rect.y + rect.h;
                });
    this.state.selectedId = hit ? hit.id : null;
    this.updatePropsPanel();
  }

  getNormalizedRect(s, e) {
    return {
      x: Math.min(s.x, e.x),
      y: Math.min(s.y, e.y),
      w: Math.abs(s.x - e.x),
      h: Math.abs(s.y - e.y)
    };
  }

  isPipeInRect(c, rect) {
    const s1 = this.proj.toScreen(c.from.x, c.from.y, c.from.z, this.tileW, this.tileH);
    const s2 = this.proj.toScreen(c.to.x, c.to.y, c.to.z, this.tileW, this.tileH);
    const x1 = s1.sx * this.state.zoom + this.state.offset.x;
    const y1 = s1.sy * this.state.zoom + this.state.offset.y;
    const x2 = s2.sx * this.state.zoom + this.state.offset.x;
    const y2 = s2.sy * this.state.zoom + this.state.offset.y;
    
    return (x1 >= rect.x && x1 <= rect.x + rect.w && y1 >= rect.y && y1 <= rect.y + rect.h) ||
           (x2 >= rect.x && x2 <= rect.x + rect.w && y2 >= rect.y && y2 <= rect.y + rect.h);
  }

  distToSegment(p, v, w) {
    const l2 = (v.x - w.x)**2 + (v.y - w.y)**2;
    if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
  }

  deleteSelected() {
    if (!this.state.selectedId) return;
    this.deleteObject(this.state.selectedId);
    this.state.selectedId = null;
    this.saveHistory();
    this.render();
    this.updatePropsPanel();
  }

  deleteObject(id) {
    this.state.components = this.state.components.filter(c => c.id !== id);
    this.state.connections = this.state.connections.filter(c => c.id !== id);
    this.state.symbols = this.state.symbols.filter(s => s.id !== id);
  }

  addLayer() {
    const id = 'layer_' + Date.now();
    this.state.layers.forEach(l => l.active = false);
    this.state.layers.push({ id, name: 'New Layer ' + (this.state.layers.length + 1), visible: true, active: true });
    this.updateLayerList();
    this.saveHistory();
  }

  deleteLayer(id) {
    if (this.state.layers.length <= 1) {
      this.showNotification('최소 하나 이상의 레이어가 필요합니다.', 'error');
      return;
    }
    if (!confirm('이 레이어와 포함된 모든 내용을 삭제하시겠습니까?')) return;

    this.state.layers = this.state.layers.filter(l => l.id !== id);
    this.state.components = this.state.components.filter(c => c.layerId !== id);
    this.state.connections = this.state.connections.filter(c => c.layerId !== id);
    this.state.symbols = this.state.symbols.filter(s => s.layerId !== id);

    if (!this.state.layers.find(l => l.active)) {
      this.state.layers[0].active = true;
    }

    this.updateLayerList();
    this.saveHistory();
    this.render();
    this.showNotification('Layer Deleted', 'info');
  }

  updateLayerList() {
    const list = document.getElementById('layer-list');
    list.innerHTML = '';
    this.state.layers.forEach(l => {
      const item = document.createElement('div');
      item.className = 'ctx-item' + (l.active ? ' active' : '');
      item.style.display = 'flex';
      item.style.alignItems = 'center';
      item.style.gap = '8px';
      item.style.padding = '4px 8px';
      
      item.innerHTML = `
        <span class="layer-toggle" style="cursor: pointer; opacity: ${l.visible ? 1 : 0.3}">${l.visible ? '👁️' : '🕶️'}</span>
        <span class="layer-name" style="flex: 1; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 11px;">${l.name}</span>
        <span class="layer-delete" style="cursor: pointer; opacity: 0.5; font-size: 10px;">❌</span>
      `;
      
      item.querySelector('.layer-name').onclick = () => {
        this.state.layers.forEach(ly => ly.active = false);
        l.active = true;
        this.updateLayerList();
        this.render();
      };
      
      item.querySelector('.layer-toggle').onclick = (e) => {
        e.stopPropagation();
        l.visible = !l.visible;
        this.updateLayerList();
        this.render();
      };

      item.querySelector('.layer-delete').onclick = (e) => {
        e.stopPropagation();
        this.deleteLayer(l.id);
      };
      
      list.appendChild(item);
    });
  }

  updatePropsPanel() {
    const content = document.getElementById('props-content');
    const item = this.state.components.find(c => c.id === this.state.selectedId) || 
                 this.state.connections.find(c => c.id === this.state.selectedId) ||
                 this.state.symbols.find(s => s.id === this.state.selectedId);
    
    if (!item) {
      content.innerHTML = '<div class="props-empty"><div class="icon">📋</div>Select an item to view properties</div>';
      return;
    }

    const isConn = !!item.from;
    let html = '';
    if (['valve', 'flange', 'cap', 'tee', 'blind-flange', 'union', 'regulator', 'filter', 'reducer', 'socket'].includes(item.type)) {
      html = `
        <div class="prop-group">
          <label>Type</label>
          <div class="prop-val" style="text-transform: capitalize;">${item.type}</div>
        </div>
        <div class="prop-group">
          <label>Color</label>
          <input type="color" id="prop-color" value="${item.color || '#ffffff'}">
        </div>
        <div class="prop-group">
          <button class="tb-btn danger" id="prop-delete">🗑️ Delete Object</button>
        </div>
      `;
    } else {
      html = `
        <div class="prop-group">
          <div class="prop-group-header">Object: ${isConn ? 'Connection' : 'Component'}</div>
          <div class="prop-row"><div class="prop-label">ID</div><div class="prop-value">${item.id}</div></div>
          <div class="prop-row">
            <div class="prop-label">Color</div>
            <div class="prop-value"><input type="color" value="${item.color}" id="prop-color"></div>
          </div>
          ${isConn ? `
          <div class="prop-row">
            <div class="prop-label">Width</div>
            <div class="prop-value"><input type="number" value="${item.width}" id="prop-width" style="width: 50px;"></div>
          </div>
          <div class="prop-row">
            <div class="prop-label">Length</div>
            <div class="prop-value">
              <input type="number" value="${item.overrideDist !== undefined ? item.overrideDist : Math.round(this.getGridDist(item.from, item.to) * this.state.unitScale)}" id="prop-length" style="width: 70px;">
            </div>
          </div>
          <div class="prop-group" style="border-top: 1px solid var(--border); margin-top: 6px; padding-top: 6px;">
            <div class="prop-group-header" style="font-size:10px; color: var(--accent);">▶ 평행 라인 자동 유니온</div>
            <div class="prop-row">
              <div class="prop-label" style="font-size:10px;">유니온 간격</div>
              <div class="prop-value"><input type="number" id="parallel-union-gap" value="100" style="width:55px;"> <span style="font-size:10px; color:var(--text-muted);">mm</span></div>
            </div>
            <div class="prop-row">
              <div class="prop-label" style="font-size:10px;">라인 간격</div>
              <div class="prop-value"><input type="number" id="parallel-line-gap" value="25" style="width:55px;"> <span style="font-size:10px; color:var(--text-muted);">mm</span></div>
            </div>
            <div class="prop-row">
              <div class="prop-value">
                <button id="btn-apply-parallel" style="width:100%; padding:5px 8px; background: var(--accent); color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:11px; font-weight:600;">
                  아래라인들도 적용
                </button>
              </div>
            </div>
          </div>
          <div class="prop-group-header">Dimensions</div>
          <div class="prop-row">
            <div class="prop-label">Show Dim</div>
            <div class="prop-value"><input type="checkbox" ${item.showDim ? 'checked' : ''} id="prop-show-dim"></div>
          </div>
          <div class="prop-row">
            <div class="prop-label">Font Size</div>
            <div class="prop-value"><input type="number" value="${item.fontSize || 12}" id="prop-font-size" style="width: 50px;"></div>
          </div>
          <div class="prop-row">
            <div class="prop-label">Text Color</div>
            <div class="prop-value"><input type="color" value="${item.textColor || '#ffffff'}" id="prop-text-color"></div>
          </div>
          ` : ''}
          <div class="prop-row">
            <div class="prop-label">Layer</div>
            <div class="prop-value">
              <select id="prop-layer">
                ${this.state.layers.map(l => `<option value="${l.id}" ${l.id === item.layerId ? 'selected' : ''}>${l.name}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>
      `;
    }

    content.innerHTML = html;

    const rotateBtn = document.getElementById('btn-rotate-sym');
    if (rotateBtn) {
      rotateBtn.onclick = () => {
        item.rotation = (item.rotation || 0) + 1;
        this.saveHistory();
        this.render();
      };
    }

    const propColor = document.getElementById('prop-color');
    if (propColor) propColor.oninput = e => { item.color = e.target.value; this.render(); };
    
    const propLayer = document.getElementById('prop-layer');
    if (propLayer) propLayer.onchange = e => { item.layerId = e.target.value; this.render(); };
    
    const propWidth = document.getElementById('prop-width');
    if (propWidth) propWidth.oninput = e => { item.width = parseInt(e.target.value); this.render(); };

    const propLength = document.getElementById('prop-length');
    if (propLength) {
      propLength.onchange = e => {
        const newDist = parseFloat(e.target.value);
        this.updateConnectionLength(item, newDist);

        // If this segment is part of a split pair, update the sibling automatically
        if (item.splitGroupId) {
          const sibling = this.state.connections.find(
            c => c.id !== item.id && c.splitGroupId === item.splitGroupId
          );
          if (sibling) {
            const total = item.splitTotal || (item.overrideDist + (sibling.overrideDist || 0));
            const siblingDist = total - newDist;
            sibling.overrideDist = Math.max(0, siblingDist);
            // Keep splitTotal consistent
            item.splitTotal = total;
            sibling.splitTotal = total;
          }
        }

        this.saveHistory();
        this.render();
      };
    }

    const propShowDim = document.getElementById('prop-show-dim');
    if (propShowDim) propShowDim.onchange = e => { item.showDim = e.target.checked; this.render(); };

    const propFontSize = document.getElementById('prop-font-size');
    if (propFontSize) propFontSize.oninput = e => { item.fontSize = parseInt(e.target.value); this.render(); };

    const propTextColor = document.getElementById('prop-text-color');
    if (propTextColor) propTextColor.oninput = e => { item.textColor = e.target.value; this.render(); };

    const btnDel = document.getElementById('prop-delete');
    if (btnDel) {
      btnDel.onclick = () => {
        this.deleteObject(item.id);
        this.state.selectedId = null;
        this.updatePropsPanel();
        this.saveHistory();
        this.render();
      };
    }

    const btnApplyParallel = document.getElementById('btn-apply-parallel');
    if (btnApplyParallel) {
      btnApplyParallel.onclick = () => {
        const unionGap = parseInt(document.getElementById('parallel-union-gap')?.value || 100);
        const lineGap  = parseInt(document.getElementById('parallel-line-gap')?.value  || 25);
        // Re-read current length from the input
        const curLen = parseFloat(document.getElementById('prop-length')?.value || item.overrideDist || 0);
        item.overrideDist = curLen;
        this.applyParallelUnions(item, unionGap, lineGap);
      };
    }
  }

  showNotification(msg, type) {
    const area = document.getElementById('notification');
    const n = document.createElement('div');
    n.className = `notif ${type}`;
    n.innerText = msg;
    area.appendChild(n);
    setTimeout(() => n.remove(), 2000);
  }

  /**
   * 선택된 세그먼트(anchor)를 기준으로 평행한 파이프들에 자동으로 유니온을 삽입합니다.
   *
   * anchor : 이미 유니온으로 잘려 짧아진 세그먼트 (overrideDist가 확정된 쪽)
   * unionGap : 각 라인마다 유니온 위치를 얼마나 더 이동시킬지 (mm 단위)
   * lineGap  : 라인 간격 (mm 단위, 25 or 20)
   *
   * 탐색 방향: anchor의 "잘린 쪽" 끝점(splitPt)을 공유하는 또 다른 세그먼트를 찾아
   * 전체 파이프(pair)를 구성한 뒤, 그 전체 파이프와 평행하고 lineGap 간격으로
   * 떨어진 파이프들을 탐색합니다.
   */
  applyParallelUnions(anchor, unionGapMm, lineGapMm) {
    const S = this.state;
    const unitScale = S.unitScale || 300; // mm per grid unit

    // 1) anchor의 "split point" 를 찾는다 (이미 분할된 경우 to 또는 from 이 다른 세그먼트와 공유됨)
    //    anchor의 두 끝 중 다른 세그먼트와 연결된 쪽 = split point
    const ptEq = (a, b) => Math.abs(a.x - b.x) < 0.001 && Math.abs(a.y - b.y) < 0.001 && Math.abs(a.z - b.z) < 0.001;

    // anchor와 split point를 공유하는 형제 세그먼트 찾기
    let splitPt = null;
    let siblingConn = null;
    for (const c of S.connections) {
      if (c.id === anchor.id) continue;
      if (ptEq(c.from, anchor.to)) { splitPt = anchor.to; siblingConn = c; break; }
      if (ptEq(c.to, anchor.from)) { splitPt = anchor.from; siblingConn = c; break; }
      if (ptEq(c.from, anchor.from)) { splitPt = anchor.from; siblingConn = c; break; }
      if (ptEq(c.to, anchor.to)) { splitPt = anchor.to; siblingConn = c; break; }
    }

    if (!splitPt || !siblingConn) {
      this.showNotification('split point를 찾을 수 없습니다. 먼저 유니온으로 라인을 나눠주세요.', 'error');
      return;
    }

    // 2) 전체 파이프의 두 끝점을 구한다 (anchor + sibling 합산)
    //    anchor.splitPt 쪽이 가운데이므로 바깥쪽 두 끝점을 찾는다
    const anchorOuter = ptEq(anchor.to, splitPt) ? anchor.from : anchor.to;
    const siblingOuter = ptEq(siblingConn.from, splitPt) ? siblingConn.to : siblingConn.from;

    // 3) 전체 치수
    const anchorDist   = anchor.overrideDist   !== undefined ? anchor.overrideDist   : Math.round(this.getGridDist(anchor.from, anchor.to) * unitScale);
    const siblingDist  = siblingConn.overrideDist !== undefined ? siblingConn.overrideDist : Math.round(this.getGridDist(siblingConn.from, siblingConn.to) * unitScale);
    const totalDist = anchorDist + siblingDist;

    // 4) 파이프 방향 벡터 (정규화)
    const fullDx = siblingOuter.x - anchorOuter.x;
    const fullDy = siblingOuter.y - anchorOuter.y;
    const fullDz = siblingOuter.z - anchorOuter.z;
    const fullLen = Math.sqrt(fullDx*fullDx + fullDy*fullDy + fullDz*fullDz);
    if (fullLen < 0.001) return;
    const dirX = fullDx / fullLen, dirY = fullDy / fullLen, dirZ = fullDz / fullLen;

    // 4.5) Find the TRUE corner of this pipe bundle
    // The true corner is the end that connects to other non-parallel pipes (the L-shape elbow)
    let trueCorner = anchorOuter; // fallback
    const pipesAtAnchor = S.connections.filter(c => c.id !== anchor.id && c.id !== siblingConn.id && (ptEq(c.from, anchorOuter) || ptEq(c.to, anchorOuter)));
    const pipesAtSibling = S.connections.filter(c => c.id !== anchor.id && c.id !== siblingConn.id && (ptEq(c.from, siblingOuter) || ptEq(c.to, siblingOuter)));
    
    if (pipesAtSibling.length > pipesAtAnchor.length) {
      trueCorner = siblingOuter;
    } else if (pipesAtAnchor.length > pipesAtSibling.length) {
      trueCorner = anchorOuter;
    } else {
      // If no connections, fallback to whatever end is closer to the splitPt to make it act like a corner
      const d1 = Math.hypot(anchorOuter.x - splitPt.x, anchorOuter.z - splitPt.z);
      const d2 = Math.hypot(siblingOuter.x - splitPt.x, siblingOuter.z - splitPt.z);
      trueCorner = d1 < d2 ? anchorOuter : siblingOuter;
    }

    // 5) 평행 파이프 탐색 (같은 방향, lineGap 간격으로 떨어진 것들)
    //    탐색 기준: anchorOuter 를 기준으로 수직(perpendicular) 방향으로 lineGap 씩 이동한 위치에 파이프가 있는지 확인
    //    등각투영 파이프는 xz 평면에서 수직이 다름. 여기서는 단순히 전 파이프를 검색해서 방향이 같은것을 찾는다.

    const isParallel = (c) => {
      const cdx = c.to.x - c.from.x;
      const cdy = c.to.y - c.from.y;
      const cdz = c.to.z - c.from.z;
      const cLen = Math.sqrt(cdx*cdx + cdy*cdy + cdz*cdz);
      if (cLen < 0.001) return false;
      const dot = Math.abs((cdx*dirX + cdy*dirY + cdz*dirZ) / cLen); // 1이면 평행
      return dot > 0.99;
    };

    // 이미 유니온으로 분할된 파이프는 anchor+sibling 쌍을 가리키므로
    // 그것과 유사한 "분할되지 않은 단일 파이프"를 찾는다
    const parallelPipes = S.connections.filter(c => {
      if (c.id === anchor.id || c.id === siblingConn.id) return false;
      if (!isParallel(c)) return false;
      // 전체 길이가 비슷한지 확인 (±30% 허용)
      const cDist = c.overrideDist !== undefined ? c.overrideDist : Math.round(this.getGridDist(c.from, c.to) * unitScale);
      const ratio = cDist / totalDist;
      return ratio > 0.5 && ratio < 2.0;
    });

    if (parallelPipes.length === 0) {
      this.showNotification('평행한 파이프를 찾을 수 없습니다.', 'error');
      return;
    }

    // 6) 각 평행 파이프에 유니온 삽입
    //    유니온 위치: anchor의 split point 에서 unionGapMm/unitScale 씩 더 이동
    //    lineGap/unitScale 씩 떨어진 순서로 정렬해서 순번(k)을 매긴다
    
    // anchor의 split point 에서 anchorOuter 방향의 반대쪽(siblingOuter 방향)으로 anchorDist 만큼이 split 위치
    // 각 평행 파이프의 split 위치 = anchorDist + unionGap*(k) where k=1,2,...
    // 각 평행 파이프의 short segment = anchorDist + lineGap*(k)

    // 거리에 따라 정렬
    const sorted = [...parallelPipes].sort((a, b) => {
      // anchorOuter 와 각 파이프의 한 끝 사이의 수직 거리로 정렬
      const distA = Math.hypot(a.from.x - anchorOuter.x, a.from.y - anchorOuter.y, a.from.z - anchorOuter.z);
      const distB = Math.hypot(b.from.x - anchorOuter.x, b.from.y - anchorOuter.y, b.from.z - anchorOuter.z);
      return distA - distB;
    });

    let appliedCount = 0;
    sorted.forEach((pipe, idx) => {
      const k = idx + 1;

      // 1. Project the first union's location (splitPt) to find the exact "red line" perpendicular alignment
      const sp_anchor = splitPt;
      const dx = pipe.to.x - pipe.from.x;
      const dz = pipe.to.z - pipe.from.z;
      const lenSq = dx*dx + dz*dz;
      if (lenSq < 0.0001) return;

      const t_proj = ((sp_anchor.x - pipe.from.x) * dx + (sp_anchor.z - pipe.from.z) * dz) / lenSq;
      const sp_proj = {
        x: pipe.from.x + t_proj * dx,
        y: pipe.from.y,
        z: pipe.from.z + t_proj * dz
      };

      // Determine which end of the pipe is the "corner" (trueCorner)
      const dFromCorner = Math.hypot(pipe.from.x - trueCorner.x, pipe.from.z - trueCorner.z);
      const dToCorner   = Math.hypot(pipe.to.x   - trueCorner.x, pipe.to.z   - trueCorner.z);
      const pipeCorner = dFromCorner < dToCorner ? pipe.from : pipe.to;
      const pipeFarEnd = dFromCorner < dToCorner ? pipe.to   : pipe.from;

      // 2. Physical Placement (Decoupled from Dimension, but scaled by user input)
      // The user wants 100mm gap to physically mean 1 grid unit ahead for the zigzag.
      const staggerGridUnits = (k % 2 === 1) ? (unionGapMm / 100) : 0.0;
      
      // Stagger direction ALWAYS points AWAY from the true corner!
      const pDirX = pipeFarEnd.x - pipeCorner.x;
      const pDirZ = pipeFarEnd.z - pipeCorner.z;
      const pDirLen = Math.hypot(pDirX, pDirZ);
      if (pDirLen < 0.001) return;
      
      const sp = {
        x: sp_proj.x + (pDirX / pDirLen) * staggerGridUnits,
        y: sp_proj.y,
        z: sp_proj.z + (pDirZ / pDirLen) * staggerGridUnits
      };

      // 3. Dimension Calculation (Purely Numerical)
      // "치수를 그리드크기로 계산하지마" -> Dimensions are purely arithmetic based on user inputs.
      const staggerMm = (k % 2 === 1) ? unionGapMm : 0;
      const shortDist = anchorDist + staggerMm + (lineGapMm * k);

      // 4. Split the pipe at the physical point, but assign the numerical dimension
      // If the user selected the segment connected to the far end, anchorDist is from the far end!
      // But we just split the pipe with shortDist applied to the anchorOuter side to match selection
      const pipeTotalLen_grid = this.getGridDist(pipe.from, pipe.to);
      
      // Calculate distance from pipe.from to sp to check if out of bounds physically
      const physicalDist_grid = Math.hypot(sp.x - pipe.from.x, sp.z - pipe.from.z);
      if (physicalDist_grid >= pipeTotalLen_grid - 0.001 || physicalDist_grid <= 0.001) return; // Out of bounds

      const pipeTotalDist = pipe.overrideDist !== undefined ? pipe.overrideDist
        : Math.round(pipeTotalLen_grid * unitScale);
      const longDist = pipeTotalDist - shortDist;
      const splitGroupId = 'sg_' + Date.now() + '_' + k;

      const base = { layerId: pipe.layerId, color: pipe.color, width: pipe.width,
        showDim: pipe.showDim, fontSize: pipe.fontSize, textColor: pipe.textColor };
        
      // Ensure conn1 is attached to anchorOuter side (to preserve the dimension logic)
      const dFromOuter = Math.hypot(pipe.from.x - anchorOuter.x, pipe.from.z - anchorOuter.z);
      const dToOuter   = Math.hypot(pipe.to.x   - anchorOuter.x, pipe.to.z   - anchorOuter.z);
      const pipeOuterEnd = dFromOuter < dToOuter ? pipe.from : pipe.to;
      const pipeOtherEnd = dFromOuter < dToOuter ? pipe.to : pipe.from;

      const conn1 = { ...base, id: 'conn_' + Date.now() + '_p' + k + 'a',
        from: { ...pipeOuterEnd }, to: { ...sp }, overrideDist: shortDist,
        splitGroupId, splitTotal: pipeTotalDist };
      const conn2 = { ...base, id: 'conn_' + (Date.now()+1) + '_p' + k + 'b',
        from: { ...sp }, to: { ...pipeOtherEnd }, overrideDist: longDist,
        splitGroupId, splitTotal: pipeTotalDist };

      const idx2 = S.connections.indexOf(pipe);
      if (idx2 >= 0) S.connections.splice(idx2, 1, conn1, conn2);

      // Determine union axis perpendicular to pipe direction
      const adx = Math.abs(pipeEnd.x - pipeStart.x);
      const adz = Math.abs(pipeEnd.z - pipeStart.z);
      const pipeAxis = adx >= adz ? 'x' : 'z';
      const unionAxis = pipeAxis === 'x' ? 'z' : 'x';

      const activeLayer = S.layers.find(l => l.active) || S.layers[0];
      S.symbols.push({
        id: 'sym_' + Date.now() + '_p' + k,
        type: 'union', gx: sp.x, gy: sp.y, gz: sp.z,
        layerId: activeLayer.id,
        color: anchor.color || '#ffffff',
        axis: unionAxis, rotation: 0
      });

      appliedCount++;
    });

    this.saveHistory();
    this.render();
    this.showNotification(`${appliedCount}개 라인에 유니온 적용 완료`, 'success');
  }


  exportJSON() {
    const data = JSON.stringify({ 
      components: this.state.components, 
      connections: this.state.connections, 
      layers: this.state.layers, 
      symbols: this.state.symbols,
      unitScale: this.state.unitScale,
      gridSize: this.state.gridSize
    }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `piping-iso-${Date.now()}.json`; a.click();
    this.showNotification('Exported', 'success');
  }

  importJSON(file) {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = JSON.parse(e.target.result);
        if (data.layers) this.state.layers = data.layers;
        if (data.connections) this.state.connections = data.connections;
        if (data.symbols) this.state.symbols = data.symbols;
        if (data.components) this.state.components = data.components;
        if (data.unitScale) this.state.unitScale = data.unitScale;
        if (data.gridSize) {
          this.state.gridSize = data.gridSize;
          this.tileW = data.gridSize * 1.28;
          this.tileH = data.gridSize * 0.64;
        }
        
        this.updateLayerList();
        this.saveHistory();
        this.render();
        this.showNotification('Data Imported Successfully', 'success');
      } catch (err) {
        console.error(err);
        this.showNotification('Failed to import JSON', 'error');
      }
    };
    reader.readAsText(file);
  }

  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.save();
    this.ctx.translate(this.state.offset.x, this.state.offset.y);
    this.ctx.scale(this.state.zoom, this.state.zoom);

    if (this.state.showGrid) {
      this.ctx.beginPath();
      // Use hex color or variable. Using the state directly, we assume it's a valid hex like #2a2e39.
      this.ctx.strokeStyle = this.state.gridColor || '#2a2e39';
      this.ctx.lineWidth = this.state.gridWidth || 1;
      
      // Dynamic Grid: Calculate visible bounds in grid space
      const padding = 2; // Extra buffer
      const tl = this.screenToWorld(0, 0);
      const tr = this.screenToWorld(this.canvas.width, 0);
      const bl = this.screenToWorld(0, this.canvas.height);
      const br = this.screenToWorld(this.canvas.width, this.canvas.height);

      const bounds = [tl, tr, bl, br].map(p => this.proj.toGrid(p.x, p.y, this.tileW, this.tileH));
      const minX = Math.floor(Math.min(...bounds.map(b => b.x))) - padding;
      const maxX = Math.ceil(Math.max(...bounds.map(b => b.x))) + padding;
      const minZ = Math.floor(Math.min(...bounds.map(b => b.z))) - padding;
      const maxZ = Math.ceil(Math.max(...bounds.map(b => b.z))) + padding;

      // Limit grid lines to reasonable amount for performance
      const totalLines = (maxX - minX) + (maxZ - minZ);
      if (totalLines < 1000) {
        for (let i = minX; i <= maxX; i++) {
          let p1 = this.proj.toScreen(i, 0, minZ, this.tileW, this.tileH);
          let p2 = this.proj.toScreen(i, 0, maxZ, this.tileW, this.tileH);
          this.ctx.moveTo(p1.sx, p1.sy); this.ctx.lineTo(p2.sx, p2.sy);
        }
        for (let i = minZ; i <= maxZ; i++) {
          let p1 = this.proj.toScreen(minX, 0, i, this.tileW, this.tileH);
          let p2 = this.proj.toScreen(maxX, 0, i, this.tileW, this.tileH);
          this.ctx.moveTo(p1.sx, p1.sy); this.ctx.lineTo(p2.sx, p2.sy);
        }
      }
      this.ctx.stroke();
    }

    // Connections - Sequence-based rendering for perfect joints
    const sequences = this.groupConnections(this.state.connections);
    sequences.forEach(seq => {
      const activeConns = seq.filter(c => {
        const layer = this.state.layers.find(l => l.id === c.layerId);
        return !layer || layer.visible;
      });
      if (activeConns.length === 0) return;

      // 1. Draw Combined Halo for the sequence
      this.ctx.save();
      this.ctx.beginPath();
      activeConns.forEach((c, i) => {
        const s1 = this.proj.toScreen(c.from.x, c.from.y, c.from.z, this.tileW, this.tileH);
        const s2 = this.proj.toScreen(c.to.x, c.to.y, c.to.z, this.tileW, this.tileH);
        if (i === 0) this.ctx.moveTo(s1.sx, s1.sy);
        this.ctx.lineTo(s2.sx, s2.sy);
      });
      const first = activeConns[0];
      const baseWidth = first.width || 1;
      this.ctx.strokeStyle = '#0f1117';
      this.ctx.lineWidth = baseWidth + 8;
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';
      this.ctx.stroke();
      this.ctx.restore();

      // 2. Draw Pipes individually (to handle selection/hover/dimensions)
      activeConns.forEach(c => this.drawPipeBody(c));
    });

    // 3. Apply Crossing Overrides
    if (this.state.crossingOverrides.length > 0) {
      const intersections = this.getAllIntersections();
      this.state.crossingOverrides.forEach(override => {
        const ix = intersections.find(i => 
          (i.c1.id === override.topId && i.c2.id === override.bottomId) ||
          (i.c2.id === override.topId && i.c1.id === override.bottomId)
        );
        if (!ix) return; // Intersection no longer exists (e.g. pipe deleted/moved)
        const topConn = ix.c1.id === override.topId ? ix.c1 : ix.c2;
        
        this.ctx.save();
        this.ctx.beginPath();
        // Clip radius: large enough to cover the gap halo
        const baseWidth = topConn.width || 1;
        this.ctx.arc(ix.x, ix.y, baseWidth + 12, 0, Math.PI * 2);
        this.ctx.clip();
        
        // Redraw halo for the top connection
        const s1 = this.proj.toScreen(topConn.from.x, topConn.from.y, topConn.from.z, this.tileW, this.tileH);
        const s2 = this.proj.toScreen(topConn.to.x, topConn.to.y, topConn.to.z, this.tileW, this.tileH);
        this.ctx.beginPath();
        this.ctx.moveTo(s1.sx, s1.sy);
        this.ctx.lineTo(s2.sx, s2.sy);
        this.ctx.strokeStyle = '#0f1117';
        this.ctx.lineWidth = baseWidth + 8;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.stroke();
        
        // Redraw body
        this.drawPipeBody(topConn);
        this.ctx.restore();
      });
    }

    // 4. Crossing Tool UI
    if (this.state.currentTool === 'crossing') {
      const intersections = this.getAllIntersections();
      intersections.forEach(ix => {
        this.ctx.beginPath();
        this.ctx.arc(ix.x, ix.y, 6, 0, Math.PI*2);
        this.ctx.fillStyle = 'rgba(253, 203, 110, 0.8)';
        this.ctx.fill();
        this.ctx.strokeStyle = '#fff';
        this.ctx.lineWidth = 1.5;
        this.ctx.stroke();
      });
      if (this.state.hoveredIntersection) {
        this.ctx.beginPath();
        this.ctx.arc(this.state.hoveredIntersection.x, this.state.hoveredIntersection.y, 10, 0, Math.PI*2);
        this.ctx.strokeStyle = '#00cec9';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
      }
    }

    // Preview
    if (this.state.isDrawingPipe) {
      const p = {
        from: this.state.pipeStart, to: this.state.pipeCurrent,
        color: this.state.defaultColor, width: this.state.defaultWidth,
        isPreview: true, showDim: true, fontSize: 10, textColor: 'rgba(255,255,255,0.5)'
      };
      this.drawPipeBody(p);
    }

    // Symbols
    this.state.symbols.forEach(s => {
      const layer = this.state.layers.find(l => l.id === s.layerId);
      if (layer && !layer.visible) return;
      this.drawSymbol(s);
    });

    // Components
    this.state.components.sort((a,b) => (a.gx+a.gz) - (b.gx+b.gz)).forEach(c => {
      const layer = this.state.layers.find(l => l.id === c.layerId);
      if (layer && !layer.visible) return;
      const colors = hexToFaceColors(c.color);
      if (c.id === this.state.selectedId) colors.stroke = '#4e8ef7';
      else if (c.id === this.state.hoverId) colors.stroke = '#ffffff';
      drawIsoBox(this.ctx, c.gx, c.gz, c.gy, c.w, c.d, c.h, colors, this.proj, this.tileW, this.tileH);
    });

    this.ctx.restore();

    // Selection Box (Screen Space)
    if (this.state.isSelecting && this.state.selectionStart && this.state.selectionEnd) {
      const s = this.state.selectionStart;
      const e = this.state.selectionEnd;
      this.ctx.save();
      this.ctx.strokeStyle = this.state.currentTool === 'area-eraser' ? 'rgba(225,112,85,0.8)' : 'rgba(78,142,247,0.8)';
      this.ctx.lineWidth = 1;
      this.ctx.setLineDash([4, 4]);
      this.ctx.strokeRect(s.x, s.y, e.x - s.x, e.y - s.y);
      this.ctx.fillStyle = this.state.currentTool === 'area-eraser' ? 'rgba(225,112,85,0.1)' : 'rgba(78,142,247,0.1)';
      this.ctx.fillRect(s.x, s.y, e.x - s.x, e.y - s.y);
      this.ctx.restore();
    }

    // Brush Preview for Area Eraser
    if (this.state.currentTool === 'area-eraser') {
      const m = this.state.lastMouse;
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(m.x, m.y, this.state.brushSize, 0, Math.PI * 2);
      this.ctx.strokeStyle = 'rgba(225,112,85,0.5)';
      this.ctx.lineWidth = 1;
      this.ctx.stroke();
      this.ctx.fillStyle = 'rgba(225,112,85,0.1)';
      this.ctx.fill();
      this.ctx.restore();
    }

    document.getElementById('status-count').innerText = this.state.connections.length + this.state.components.length + this.state.symbols.length;
  }

  groupConnections(conns) {
    if (conns.length === 0) return [];
    
    let remaining = [...conns];
    const sequences = [];
    const isMatch = (p1, p2) => (p1.x === p2.x && p1.y === p2.y && p1.z === p2.z);

    while (remaining.length > 0) {
      let currentSeq = [remaining.shift()];
      let added = true;

      while (added) {
        added = false;
        for (let i = 0; i < remaining.length; i++) {
          const candidate = remaining[i];
          const first = currentSeq[0];
          const last = currentSeq[currentSeq.length - 1];

          if (candidate.color !== first.color || candidate.layerId !== first.layerId) {
            continue;
          }

          if (isMatch(last.to, candidate.from)) {
            currentSeq.push(candidate);
            remaining.splice(i, 1);
            added = true; break;
          } else if (isMatch(candidate.to, first.from)) {
            currentSeq.unshift(candidate);
            remaining.splice(i, 1);
            added = true; break;
          } else if (isMatch(last.to, candidate.to)) {
            currentSeq.push({ ...candidate, from: candidate.to, to: candidate.from });
            remaining.splice(i, 1);
            added = true; break;
          } else if (isMatch(candidate.from, first.from)) {
            currentSeq.unshift({ ...candidate, from: candidate.to, to: candidate.from });
            remaining.splice(i, 1);
            added = true; break;
          }
        }
      }
      sequences.push(currentSeq);
    }
    return sequences;
  }
  getSegmentIntersection(p0, p1, p2, p3) {
    let s1_x = p1.x - p0.x, s1_y = p1.y - p0.y;
    let s2_x = p3.x - p2.x, s2_y = p3.y - p2.y;
    let denom = -s2_x * s1_y + s1_x * s2_y;
    if (denom === 0) return null;
    let s = (-s1_y * (p0.x - p2.x) + s1_x * (p0.y - p2.y)) / denom;
    let t = ( s2_x * (p0.y - p2.y) - s2_y * (p0.x - p2.x)) / denom;
    if (s >= 0 && s <= 1 && t >= 0 && t <= 1) {
        return { x: p0.x + (t * s1_x), y: p0.y + (t * s1_y) };
    }
    return null;
  }

  getAllIntersections() {
    const activeConns = this.state.connections.filter(c => {
      const l = this.state.layers.find(ly => ly.id === c.layerId);
      return !l || l.visible;
    });
    const seqs = this.groupConnections(this.state.connections); // needed to determine order
    const getSeqIdx = (c) => seqs.findIndex(s => s.includes(c));

    const intersections = [];
    for (let i = 0; i < activeConns.length; i++) {
      for (let j = i + 1; j < activeConns.length; j++) {
        const c1 = activeConns[i];
        const c2 = activeConns[j];
        // skip if they share a vertex in 3D
        if ((c1.from.x === c2.from.x && c1.from.y === c2.from.y && c1.from.z === c2.from.z) ||
            (c1.from.x === c2.to.x && c1.from.y === c2.to.y && c1.from.z === c2.to.z) ||
            (c1.to.x === c2.from.x && c1.to.y === c2.from.y && c1.to.z === c2.from.z) ||
            (c1.to.x === c2.to.x && c1.to.y === c2.to.y && c1.to.z === c2.to.z)) {
          continue;
        }

        const s1_0 = this.proj.toScreen(c1.from.x, c1.from.y, c1.from.z, this.tileW, this.tileH);
        const s1_1 = this.proj.toScreen(c1.to.x, c1.to.y, c1.to.z, this.tileW, this.tileH);
        const s2_0 = this.proj.toScreen(c2.from.x, c2.from.y, c2.from.z, this.tileW, this.tileH);
        const s2_1 = this.proj.toScreen(c2.to.x, c2.to.y, c2.to.z, this.tileW, this.tileH);

        const ix = this.getSegmentIntersection({x: s1_0.sx, y: s1_0.sy}, {x: s1_1.sx, y: s1_1.sy}, {x: s2_0.sx, y: s2_0.sy}, {x: s2_1.sx, y: s2_1.sy});
        if (ix) {
          const sIdx1 = getSeqIdx(c1);
          const sIdx2 = getSeqIdx(c2);
          // Determine which is naturally on top (drawn later)
          const defaultTop = sIdx1 > sIdx2 ? c1 : c2;
          const defaultBottom = sIdx1 > sIdx2 ? c2 : c1;
          intersections.push({ x: ix.x, y: ix.y, c1, c2, defaultTop, defaultBottom });
        }
      }
    }
    return intersections;
  }


  drawPipeBody(c) {
    const s1 = this.proj.toScreen(c.from.x, c.from.y, c.from.z, this.tileW, this.tileH);
    const s2 = this.proj.toScreen(c.to.x, c.to.y, c.to.z, this.tileW, this.tileH);
    
    const baseWidth = c.width || 1;
    const isSelected = (c.id === this.state.selectedId);
    const isHovered = (c.id === this.state.hoverId);
    const drawWidth = isSelected ? baseWidth + 2 : (isHovered ? baseWidth + 1 : baseWidth);

    this.ctx.beginPath();
    this.ctx.moveTo(s1.sx, s1.sy);
    this.ctx.lineTo(s2.sx, s2.sy);
    
    this.ctx.strokeStyle = isSelected ? '#4e8ef7' : (isHovered ? '#ffffff' : c.color);
    this.ctx.lineWidth = drawWidth;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    
    if (c.isPreview) this.ctx.setLineDash([5, 5]);
    else this.ctx.setLineDash([]);
    this.ctx.stroke();

    if (isSelected && !c.isPreview) {
      this.drawHandle(s1);
      this.drawHandle(s2);
    }
    if (c.showDim) this.drawDimensions(c, s1, s2);
  }

  drawDimensions(c, s1, s2) {
    const dx = c.to.x - c.from.x;
    const dz = c.to.z - c.from.z;
    const dy = c.to.y - c.from.y;
    const gridDist = Math.sqrt(dx*dx + dz*dz + dy*dy);
    const dist = c.overrideDist !== undefined ? c.overrideDist : Math.round(gridDist * this.state.unitScale);
    
    if (dist > 0) {
      const mx = (s1.sx + s2.sx) / 2;
      const my = (s1.sy + s2.sy) / 2;
      let angle = Math.atan2(s2.sy - s1.sy, s2.sx - s1.sx);
      if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;

      this.ctx.save();
      this.ctx.translate(mx, my);
      this.ctx.rotate(angle);
      this.ctx.font = `bold ${c.fontSize || 10}px JetBrains Mono, monospace`;
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      
      const txt = dist.toString();
      const tw = this.ctx.measureText(txt).width + 6;
      const th = (c.fontSize || 10) + 2;
      
      this.ctx.fillStyle = 'rgba(15,17,23,0.8)';
      this.ctx.beginPath();
      this.ctx.roundRect(-tw/2, -th - 2, tw, th, 3);
      this.ctx.fill();
      
      this.ctx.fillStyle = c.textColor || '#ffffff';
      this.ctx.fillText(txt, 0, -th - 2);
      this.ctx.restore();
    }
  }

  updateConnectionLength(c, newLen) {
    // Override visual dimension text instead of changing geometry
    c.overrideDist = newLen;
  }

  getGridDist(p1, p2) {
    return Math.sqrt((p1.x - p2.x)**2 + (p1.y - p2.y)**2 + (p1.z - p2.z)**2);
  }

  /**
   * Splits any connection passing through (px, py, pz) into two segments.
   * Each sub-segment inherits the original's properties and gets proportional overrideDist.
   */
  splitConnectionAtPoint(px, py, pz) {
    const EPSILON = 0.01;
    for (let i = 0; i < this.state.connections.length; i++) {
      const c = this.state.connections[i];
      const fx = c.from.x, fy = c.from.y, fz = c.from.z;
      const tx = c.to.x,   ty = c.to.y,   tz = c.to.z;

      const dx = tx - fx, dy = ty - fy, dz = tz - fz;
      const lenSq = dx*dx + dy*dy + dz*dz;
      if (lenSq < EPSILON) continue;

      const ex = px - fx, ey = py - fy, ez = pz - fz;
      const dot = ex*dx + ey*dy + ez*dz;
      const t = dot / lenSq;

      if (t <= EPSILON || t >= 1 - EPSILON) continue;

      const crossX = ey*dz - ez*dy;
      const crossY = ez*dx - ex*dz;
      const crossZ = ex*dy - ey*dx;
      const crossMag = Math.sqrt(crossX*crossX + crossY*crossY + crossZ*crossZ);
      if (crossMag > EPSILON * Math.sqrt(lenSq)) continue;

      const origDist = c.overrideDist !== undefined
        ? c.overrideDist
        : Math.round(Math.sqrt(lenSq) * this.state.unitScale);

      const dist1 = Math.round(origDist * t);
      const dist2 = origDist - dist1;

      // splitGroupId links the two halves so editing one auto-adjusts the other
      const splitGroupId = 'sg_' + Date.now();

      const splitPt = { x: px, y: py, z: pz };
      const base = { layerId: c.layerId, color: c.color, width: c.width, showDim: c.showDim,
                     fontSize: c.fontSize, textColor: c.textColor };

      const conn1 = { ...base, id: 'conn_' + Date.now() + '_a',
        from: { ...c.from }, to: { ...splitPt }, overrideDist: dist1,
        splitGroupId, splitTotal: origDist };
      const conn2 = { ...base, id: 'conn_' + (Date.now()+1) + '_b',
        from: { ...splitPt }, to: { ...c.to }, overrideDist: dist2,
        splitGroupId, splitTotal: origDist };

      this.state.connections.splice(i, 1, conn1, conn2);
      return true;
    }
    return false;
  }

  drawSymbol(s) {
    const layer = this.state.layers.find(l => l.id === s.layerId);
    if (layer && !layer.visible) return;

    this.ctx.save();
    const isSelected = (s.id === this.state.selectedId);
    const isHovered = (s.id === this.state.hoverId);
    
    // Default symbol color is often white, so use a light cyan for hover to make it visible
    this.ctx.strokeStyle = isSelected ? '#4e8ef7' : (isHovered ? '#aaccff' : (s.color || '#ffffff'));
    this.ctx.lineWidth = isSelected ? 3.5 : (isHovered ? 3 : 2);
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    const axis = s.axis || 'x';
    // Union is drawn perpendicular to the pipe axis so it appears as a connector cross-cut.
    // Other symbols use an optional per-symbol rotation offset.
    const rotBase = s.type === 'union' ? 0 : Math.PI / 2;
    const rot = (s.rotation || 0) + rotBase;
    const size = 0.45;
    const g = { gx: s.gx, gy: s.gy, gz: s.gz };

    const mapUV = (u, v) => {
      let x = 0, y = 0, z = 0;
      if (axis === 'x') { x = u; y = v; z = 0; }
      else if (axis === 'z') { x = 0; y = v; z = u; }
      else if (axis === 'y') { x = v; y = u; z = 0; }
      return { x: g.gx + x, y: g.gy + y, z: g.gz + z };
    };

    const applyRot = (p) => {
      let rx = p.x - g.gx, ry = p.y - g.gy, rz = p.z - g.gz;
      if (rot !== 0) {
        const cos = Math.cos(rot); const sin = Math.sin(rot);
        if (axis === 'y') { const tx = rx*cos - rz*sin; const tz = rx*sin + rz*cos; rx = tx; rz = tz; }
        else if (axis === 'x') { const ty = ry*cos - rz*sin; const tz = ry*sin + rz*cos; ry = ty; rz = tz; }
        else if (axis === 'z') { const tx = rx*cos - ry*sin; const ty = rx*sin + ry*cos; rx = tx; ry = ty; }
      }
      return { x: g.gx + rx, y: g.gy + ry, z: g.gz + rz };
    };

    const drawPoly2D = (uvPts, isFilled = true) => {
      const pts = uvPts.map(pt => applyRot(mapUV(pt[0], pt[1])));
      this.ctx.beginPath();
      pts.forEach((pt, i) => {
        const sp = this.proj.toScreen(pt.x, pt.y, pt.z, this.tileW, this.tileH);
        if (i === 0) this.ctx.moveTo(sp.sx, sp.sy);
        else this.ctx.lineTo(sp.sx, sp.sy);
      });
      this.ctx.closePath();
      if (isFilled) {
        this.ctx.fillStyle = s.id === this.state.selectedId ? 'rgba(78,142,247,0.2)' : 'rgba(15,17,23,0.8)';
        this.ctx.fill();
      }
      this.ctx.stroke();
    };

    const drawLine2D = (uv1, uv2) => {
      const p1 = applyRot(mapUV(uv1[0], uv1[1]));
      const p2 = applyRot(mapUV(uv2[0], uv2[1]));
      const s1 = this.proj.toScreen(p1.x, p1.y, p1.z, this.tileW, this.tileH);
      const s2 = this.proj.toScreen(p2.x, p2.y, p2.z, this.tileW, this.tileH);
      this.ctx.beginPath();
      this.ctx.moveTo(s1.sx, s1.sy);
      this.ctx.lineTo(s2.sx, s2.sy);
      this.ctx.stroke();
    };

    const drawText2D = (text) => {
      const sc = this.proj.toScreen(g.gx, g.gy, g.gz, this.tileW, this.tileH);
      this.ctx.beginPath(); 
      this.ctx.arc(sc.sx, sc.sy, 12, 0, Math.PI*2); 
      this.ctx.fillStyle = 'rgba(15,17,23,0.8)';
      this.ctx.fill();
      this.ctx.stroke();
      this.ctx.fillStyle = s.id === this.state.selectedId ? '#4e8ef7' : (s.color || '#ffffff');
      this.ctx.font = 'bold 14px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText(text, sc.sx, sc.sy + 1);
    };

    const drawCircle2D = (r, fill = false, fillColor = null) => {
      const sc = this.proj.toScreen(g.gx, g.gy, g.gz, this.tileW, this.tileH);
      this.ctx.beginPath(); 
      this.ctx.arc(sc.sx, sc.sy, r, 0, Math.PI*2);
      if (fill) {
        this.ctx.fillStyle = fillColor || (s.id === this.state.selectedId ? 'rgba(78,142,247,0.2)' : 'rgba(15,17,23,0.8)');
        this.ctx.fill();
      }
      this.ctx.stroke();
    };

    switch (s.type) {
      case 'valve':
        drawPoly2D([[size, size*0.8], [size, -size*0.8], [-size, size*0.8], [-size, -size*0.8]]);
        break;
      case 'reducer':
        drawPoly2D([[size, 0], [-size, size*0.8], [-size, -size*0.8]]);
        break;
      case 'socket':
        drawPoly2D([[-size*0.5, -size*0.6], [size*0.5, -size*0.6], [size*0.5, size*0.6], [-size*0.5, size*0.6]], false);
        break;
      case 'regulator':
        drawText2D('R');
        break;
      case 'filter':
        drawText2D('F');
        break;
      case 'flange':
        drawLine2D([0, -size], [0, size]);
        break;
      case 'blind-flange':
        drawLine2D([0, -size], [0, size]);
        drawLine2D([size*0.3, -size], [size*0.3, size]);
        break;
      case 'union': {
        // Draw union marks directly in 3D so they always visually cross the pipe.
        // axis stored = 'z' means pipe goes in X → marks go in Z direction
        // axis stored = 'x' means pipe goes in Z → marks go in X direction
        const spreads = [-size * 0.3, 0, size * 0.3];
        const halfLen = [size * 0.6, size, size * 0.6]; // middle line longest
        spreads.forEach((sp, i) => {
          let c1, c2;
          if (axis === 'z') {
            // pipe in X → marks go in Z, spread along X
            c1 = { x: g.gx + sp, y: g.gy, z: g.gz - halfLen[i] };
            c2 = { x: g.gx + sp, y: g.gy, z: g.gz + halfLen[i] };
          } else {
            // pipe in Z → marks go in X, spread along Z
            c1 = { x: g.gx - halfLen[i], y: g.gy, z: g.gz + sp };
            c2 = { x: g.gx + halfLen[i], y: g.gy, z: g.gz + sp };
          }
          const sc1 = this.proj.toScreen(c1.x, c1.y, c1.z, this.tileW, this.tileH);
          const sc2 = this.proj.toScreen(c2.x, c2.y, c2.z, this.tileW, this.tileH);
          this.ctx.beginPath();
          this.ctx.moveTo(sc1.sx, sc1.sy);
          this.ctx.lineTo(sc2.sx, sc2.sy);
          this.ctx.stroke();
        });
        break;
      }
      case 'cap':
        drawPoly2D([[0, -size], [size*0.8, -size*0.6], [size, 0], [size*0.8, size*0.6], [0, size]]);
        break;
      case 'damper':
        drawLine2D([-size, -size*0.6], [size, -size*0.6]);
        drawLine2D([-size, size*0.6], [size, size*0.6]);
        drawLine2D([-size, size*0.8], [size, -size*0.8]);
        drawCircle2D(4, false);
        break;
      case 'beam-clamp':
        drawLine2D([-size*0.5, -size], [-size*0.5, size]);
        drawLine2D([-size*0.5, -size], [size*0.5, -size]);
        drawLine2D([-size*0.5, 0], [size*0.5, 0]);
        drawLine2D([-size*0.5, size], [size*0.5, size]);
        break;
      case 'female-nut':
        drawLine2D([-size*0.5, -size], [size*0.5, -size]);
        drawLine2D([size*0.5, -size], [size*0.5, size]);
        drawLine2D([size*0.5, size], [-size*0.5, size]);
        break;
      case 'male-nut':
        drawLine2D([size*0.5, -size], [-size*0.5, -size]);
        drawLine2D([-size*0.5, -size], [-size*0.5, size]);
        drawLine2D([-size*0.5, size], [size*0.5, size]);
        break;
      case 'weld':
        this.ctx.strokeStyle = '#c0392b';
        drawCircle2D(5, true, '#e74c3c');
        break;
      case 'tee':
        this.ctx.beginPath();
        const scT = this.proj.toScreen(g.gx, g.gy, g.gz, this.tileW, this.tileH);
        this.ctx.arc(scT.sx, scT.sy, 4, 0, Math.PI * 2);
        this.ctx.fillStyle = s.id === this.state.selectedId ? '#4e8ef7' : s.color;
        this.ctx.fill();
        this.ctx.stroke();
        break;
    }
    this.ctx.restore();

    if (s.id === this.state.selectedId) {
      const sc = this.proj.toScreen(s.gx, s.gy, s.gz, this.tileW, this.tileH);
      const zoom = this.state.zoom || 1;
      const hx = sc.sx + 24 / zoom;
      const hy = sc.sy - 24 / zoom;
      const r = 12 / zoom;

      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(hx, hy, r, 0, Math.PI * 2);
      this.ctx.fillStyle = '#ffffff';
      this.ctx.fill();
      this.ctx.strokeStyle = '#333333';
      this.ctx.lineWidth = 1.5 / zoom;
      this.ctx.stroke();

      // Draw a circular arrow icon inside
      this.ctx.beginPath();
      this.ctx.arc(hx, hy, r * 0.5, Math.PI * -0.5, Math.PI * 0.5);
      this.ctx.stroke();
      this.ctx.beginPath();
      this.ctx.moveTo(hx, hy + r * 0.5);
      this.ctx.lineTo(hx - r * 0.25, hy + r * 0.25);
      this.ctx.lineTo(hx + r * 0.25, hy + r * 0.25);
      this.ctx.fillStyle = '#333333';
      this.ctx.fill();
      this.ctx.restore();

      this.state.rotateHandleBounds = { x: hx, y: hy, r: r, symbolId: s.id };
    }
  }

  drawHandle(s) {
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.arc(s.sx, s.sy, 5, 0, Math.PI * 2);
    this.ctx.fillStyle = '#4e8ef7';
    this.ctx.fill();
    this.ctx.strokeStyle = '#ffffff';
    this.ctx.lineWidth = 2;
    this.ctx.stroke();
    this.ctx.restore();
  }
}

window.onload = () => new IsoApp();
