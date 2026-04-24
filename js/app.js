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
