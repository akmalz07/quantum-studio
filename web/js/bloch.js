/**
 * Interactive 3D Bloch Sphere Canvas Renderer (draggable orbit camera).
 */

export class BlochSphereRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.yaw = options.yaw ?? 0.62;
    this.pitch = options.pitch ?? 0.36;
    this.vector = { x: 0, y: 0, z: 1, r: 1, purity: 1, entropy: 0 };
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.interactive = options.interactive ?? true;
    this.accentColor = options.accentColor ?? "#38bdf8";

    if (this.interactive) {
      this._bindEvents();
    }
    this.draw();
  }

  _bindEvents() {
    const down = (e) => {
      this.dragging = true;
      const pt = e.touches ? e.touches[0] : e;
      this.lastX = pt.clientX;
      this.lastY = pt.clientY;
    };
    const move = (e) => {
      if (!this.dragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const dx = pt.clientX - this.lastX;
      const dy = pt.clientY - this.lastY;
      this.lastX = pt.clientX;
      this.lastY = pt.clientY;
      this.yaw += dx * 0.01;
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch + dy * 0.01));
      this.draw();
    };
    const up = () => {
      this.dragging = false;
    };

    this.canvas.addEventListener("mousedown", down);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    this.canvas.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
  }

  setVector(vec) {
    this.vector = vec;
    this.draw();
  }

  // Convert Bloch (x, y, z) where z is up, x is front-left, y is right into 2D screen coords
  _project(bx, by, bz, radius, cx, cy) {
    // Rotate around Z (vertical) by yaw
    const cyaw = Math.cos(this.yaw);
    const syaw = Math.sin(this.yaw);
    const x1 = bx * cyaw - by * syaw;
    const y1 = bx * syaw + by * cyaw;
    const z1 = bz;

    // Tilt camera by pitch around horizontal screen axis (y1)
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const depth = x1 * cp + z1 * sp;
    const screenY = -(-x1 * sp + z1 * cp);
    const screenX = y1;

    const perspective = 3.4 / (3.4 - depth * 0.55);
    return {
      x: cx + screenX * radius * perspective,
      y: cy + screenY * radius * perspective,
      depth,
    };
  }

  draw() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.36;

    ctx.clearRect(0, 0, w, h);

    // Subtle radial sphere glow
    const grad = ctx.createRadialGradient(
      cx - radius * 0.25,
      cy - radius * 0.28,
      radius * 0.1,
      cx,
      cy,
      radius * 1.15
    );
    grad.addColorStop(0, "rgba(56, 189, 248, 0.14)");
    grad.addColorStop(0.65, "rgba(30, 41, 78, 0.22)");
    grad.addColorStop(1, "rgba(6, 10, 22, 0.0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.08, 0, Math.PI * 2);
    ctx.fill();

    // Outer silhouette circle
    ctx.strokeStyle = "rgba(148, 179, 255, 0.36)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Draw equator and two great-circle meridians
    this._drawCircle((t) => [Math.cos(t), Math.sin(t), 0], radius, cx, cy, "rgba(56, 189, 248, 0.28)", true);
    this._drawCircle((t) => [Math.cos(t), 0, Math.sin(t)], radius, cx, cy, "rgba(148, 163, 184, 0.18)", true);
    this._drawCircle((t) => [0, Math.cos(t), Math.sin(t)], radius, cx, cy, "rgba(148, 163, 184, 0.18)", true);

    // Draw Axes
    const axes = [
      { from: [-1, 0, 0], to: [1, 0, 0], posLabel: "|+⟩ (X)", negLabel: "|-⟩", color: "rgba(251, 113, 133, 0.55)" },
      { from: [0, -1, 0], to: [0, 1, 0], posLabel: "|+i⟩ (Y)", negLabel: "|-i⟩", color: "rgba(251, 191, 36, 0.55)" },
      { from: [0, 0, -1], to: [0, 0, 1], posLabel: "|0⟩ (+Z)", negLabel: "|1⟩ (-Z)", color: "rgba(56, 189, 248, 0.65)" },
    ];

    for (const ax of axes) {
      const p1 = this._project(...ax.from, radius, cx, cy);
      const p2 = this._project(...ax.to, radius, cx, cy);
      ctx.strokeStyle = ax.color;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Axis endpoint labels
      const lp = this._project(ax.to[0] * 1.18, ax.to[1] * 1.18, ax.to[2] * 1.18, radius, cx, cy);
      const ln = this._project(ax.from[0] * 1.18, ax.from[1] * 1.18, ax.from[2] * 1.18, radius, cx, cy);
      ctx.font = `600 ${Math.max(10, Math.round(radius * 0.115))}px "JetBrains Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#dbeafe";
      ctx.fillText(ax.posLabel, lp.x, lp.y);
      ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
      ctx.fillText(ax.negLabel, ln.x, ln.y);
    }

    // Draw Bloch State Vector
    const { x, y, z, r } = this.vector;
    const origin = this._project(0, 0, 0, radius, cx, cy);
    const tip = this._project(x, y, z, radius, cx, cy);
    const projEq = this._project(x, y, 0, radius, cx, cy);

    // Drop line to equator (visualizes azimuth phi & polar theta)
    if (r > 0.05) {
      ctx.strokeStyle = "rgba(167, 139, 250, 0.35)";
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(projEq.x, projEq.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Center dot
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, 3, 0, Math.PI * 2);
    ctx.fill();

    if (r < 0.04) {
      // Maximally entangled / mixed state at center of sphere
      ctx.strokeStyle = "#a78bfa";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(167, 139, 250, 0.35)";
      ctx.fill();

      ctx.font = '600 11px "Inter", sans-serif';
      ctx.fillStyle = "#d8b4fe";
      ctx.textAlign = "center";
      ctx.fillText("Maximally Entangled (r = 0)", cx, h - 14);
    } else {
      // Vector arrow shaft
      ctx.strokeStyle = this.accentColor;
      ctx.lineWidth = 3.2;
      ctx.shadowColor = this.accentColor;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Tip sphere
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.accentColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  _drawCircle(fn, radius, cx, cy, color, depthFade) {
    const ctx = this.ctx;
    const steps = 72;
    for (let i = 0; i < steps; i++) {
      const t0 = (i / steps) * Math.PI * 2;
      const t1 = ((i + 1) / steps) * Math.PI * 2;
      const p0 = this._project(...fn(t0), radius, cx, cy);
      const p1 = this._project(...fn(t1), radius, cx, cy);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = depthFade && (p0.depth + p1.depth) < 0 ? 0.7 : 1.25;
      ctx.globalAlpha = depthFade && (p0.depth + p1.depth) < 0 ? 0.35 : 0.95;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
