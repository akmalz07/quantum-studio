/**
 * Interactive Multi-Qubit Circuit Builder + Bloch Sphere + Statevector Inspector.
 */

import {
  formatAnglePi,
  formatKet,
  getAmplitudes,
  reducedBloch,
  sampleShots,
  simulateCircuit,
} from "./quantum-engine.js";
import { BlochSphereRenderer } from "./bloch.js";

const GATE_META = {
  H: { cls: "gate-cyan", desc: "Hadamard — creates equal superposition (|0⟩+|1⟩)/√2" },
  X: { cls: "gate-rose", desc: "Pauli-X — quantum NOT / bit flip" },
  Y: { cls: "gate-rose", desc: "Pauli-Y — bit + phase flip" },
  Z: { cls: "gate-rose", desc: "Pauli-Z — phase flip (|1⟩ → -|1⟩)" },
  S: { cls: "gate-amber", desc: "Phase S — π/2 rotation around Z axis" },
  T: { cls: "gate-amber", desc: "T gate — π/4 rotation around Z axis" },
  RX: { cls: "gate-amber", desc: "Rx(θ) — parametric rotation around X axis" },
  RY: { cls: "gate-amber", desc: "Ry(θ) — parametric rotation around Y axis" },
  RZ: { cls: "gate-amber", desc: "Rz(θ) — parametric rotation around Z axis" },
  CNOT: { cls: "gate-violet", desc: "CNOT — click CONTROL wire, then TARGET wire", multi: true },
  CZ: { cls: "gate-violet", desc: "CZ — click CONTROL wire, then TARGET wire", multi: true },
  SWAP: { cls: "gate-violet", desc: "SWAP — click first wire, then second wire", multi: true },
  CCX: { cls: "gate-violet", desc: "Toffoli (CCX)", multi: true },
  MCZ: { cls: "gate-violet", desc: "Multi-Controlled Z", multi: true },
  CP: { cls: "gate-violet", desc: "Controlled Phase", multi: true },
};

const PRESETS = {
  superposition: {
    numQubits: 1,
    ops: [
      { name: "H", targets: [0], controls: [], params: [] },
      { name: "T", targets: [0], controls: [], params: [] },
    ],
  },
  bell: {
    numQubits: 2,
    ops: [
      { name: "H", targets: [0], controls: [], params: [] },
      { name: "CNOT", targets: [1], controls: [0], params: [] },
    ],
  },
  ghz: {
    numQubits: 3,
    ops: [
      { name: "H", targets: [0], controls: [], params: [] },
      { name: "CNOT", targets: [1], controls: [0], params: [] },
      { name: "CNOT", targets: [2], controls: [1], params: [] },
    ],
  },
  interference: {
    numQubits: 1,
    ops: [
      { name: "H", targets: [0], controls: [], params: [] },
      { name: "Z", targets: [0], controls: [], params: [] },
      { name: "H", targets: [0], controls: [], params: [] },
    ],
  },
  qft3: {
    numQubits: 3,
    ops: [
      { name: "X", targets: [2], controls: [], params: [] },
      { name: "H", targets: [0], controls: [], params: [] },
      { name: "CP", targets: [0], controls: [1], params: [Math.PI / 2] },
      { name: "CP", targets: [0], controls: [2], params: [Math.PI / 4] },
      { name: "H", targets: [1], controls: [], params: [] },
      { name: "CP", targets: [1], controls: [2], params: [Math.PI / 2] },
      { name: "H", targets: [2], controls: [], params: [] },
      { name: "SWAP", targets: [0, 2], controls: [], params: [] },
    ],
  },
};

export function renderCircuitDiagram(container, numQubits, ops, options = {}) {
  const {
    activeStep = ops.length,
    pendingControl = null,
    onWireClick = null,
    onGateClick = null,
  } = options;

  container.innerHTML = "";
  const colSpacing = 62;
  const startX = 96;
  const totalWidth = Math.max(container.clientWidth - 20, startX + (ops.length + 1) * colSpacing);
  const grid = document.createElement("div");
  grid.className = "circuit-grid";
  grid.style.width = `${totalWidth}px`;

  // Vertical connectors for multi-qubit gates
  ops.forEach((op, idx) => {
    const involved = [...(op.controls || []), ...(op.targets || [])];
    if (involved.length >= 2) {
      const minQ = Math.min(...involved);
      const maxQ = Math.max(...involved);
      const line = document.createElement("div");
      line.className = "connector-line";
      line.style.left = `${startX + idx * colSpacing}px`;
      line.style.top = `${minQ * 54 + 27}px`;
      line.style.height = `${(maxQ - minQ) * 54}px`;
      if (idx >= activeStep) line.style.opacity = "0.28";
      grid.appendChild(line);
    }
  });

  // Wire rows
  for (let q = 0; q < numQubits; q++) {
    const row = document.createElement("div");
    row.className = "wire-row" + (pendingControl === q ? " pending-control" : "");
    row.dataset.qubit = String(q);

    const lbl = document.createElement("div");
    lbl.className = "wire-label";
    lbl.textContent = `q${q} |0⟩`;
    row.appendChild(lbl);

    const wire = document.createElement("div");
    wire.className = "wire-line";
    row.appendChild(wire);

    if (onWireClick) {
      row.addEventListener("click", (e) => {
        if (e.target.closest(".gate-node, .control-dot, .target-plus, .swap-x")) return;
        onWireClick(q);
      });
    }

    grid.appendChild(row);
  }

  // Gate badges placed on absolute positions
  ops.forEach((op, idx) => {
    const x = startX + idx * colSpacing;
    const isInactive = idx >= activeStep;
    const isLatest = idx === activeStep - 1;
    const name = op.name.toUpperCase();

    const attachDelete = (el) => {
      if (!onGateClick) return;
      el.title = `Click to remove ${name} (step ${idx + 1})`;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onGateClick(idx);
      });
    };

    if (name === "CNOT" || name === "CCX") {
      for (const c of op.controls) {
        const dot = document.createElement("div");
        dot.className = "control-dot";
        dot.style.left = `${x}px`;
        dot.style.top = `${c * 54 + 27}px`;
        if (isInactive) dot.style.opacity = "0.3";
        attachDelete(dot);
        grid.appendChild(dot);
      }
      const target = document.createElement("div");
      target.className = "target-plus" + (isLatest ? " active-step" : "");
      target.textContent = "⊕";
      target.style.left = `${x}px`;
      target.style.top = `${op.targets[0] * 54 + 27}px`;
      if (isInactive) target.style.opacity = "0.3";
      attachDelete(target);
      grid.appendChild(target);
      return;
    }

    if (name === "CZ" || name === "MCZ") {
      const dots = [...op.controls, ...op.targets];
      for (const q of dots) {
        const dot = document.createElement("div");
        dot.className = "control-dot";
        dot.style.left = `${x}px`;
        dot.style.top = `${q * 54 + 27}px`;
        if (isInactive) dot.style.opacity = "0.3";
        attachDelete(dot);
        grid.appendChild(dot);
      }
      return;
    }

    if (name === "CP") {
      for (const c of op.controls) {
        const dot = document.createElement("div");
        dot.className = "control-dot";
        dot.style.left = `${x}px`;
        dot.style.top = `${c * 54 + 27}px`;
        if (isInactive) dot.style.opacity = "0.3";
        attachDelete(dot);
        grid.appendChild(dot);
      }
      const box = document.createElement("div");
      box.className = `gate-node gate-violet${isInactive ? " inactive" : ""}${isLatest ? " active-step" : ""}`;
      box.textContent = `P(${formatAnglePi(op.params?.[0] ?? 0)})`;
      box.style.left = `${x}px`;
      box.style.top = `${op.targets[0] * 54 + 27}px`;
      attachDelete(box);
      grid.appendChild(box);
      return;
    }

    if (name === "SWAP") {
      for (const q of op.targets) {
        const xEl = document.createElement("div");
        xEl.className = "swap-x";
        xEl.textContent = "✕";
        xEl.style.left = `${x}px`;
        xEl.style.top = `${q * 54 + 27}px`;
        if (isInactive) xEl.style.opacity = "0.3";
        attachDelete(xEl);
        grid.appendChild(xEl);
      }
      return;
    }

    // Single-qubit gate box
    const meta = GATE_META[name] || { cls: "gate-cyan" };
    const box = document.createElement("div");
    box.className = `gate-node ${meta.cls}${isInactive ? " inactive" : ""}${isLatest ? " active-step" : ""}`;
    if (["RX", "RY", "RZ"].includes(name)) {
      box.textContent = `${name[0]}${name[1].toLowerCase()}(${formatAnglePi(op.params?.[0] ?? 0)})`;
    } else {
      box.textContent = name;
    }
    box.style.left = `${x}px`;
    box.style.top = `${op.targets[0] * 54 + 27}px`;
    attachDelete(box);
    grid.appendChild(box);
  });

  container.appendChild(grid);
}

export function renderProbabilityBars(container, state) {
  const amps = getAmplitudes(state);
  container.innerHTML = "";
  for (const a of amps) {
    const row = document.createElement("div");
    row.className = "prob-row";

    const ket = document.createElement("span");
    ket.className = "mono";
    ket.textContent = `|${a.basis}⟩`;

    const wheel = document.createElement("span");
    wheel.className = "phase-wheel";
    wheel.title = `Phase φ = ${(a.phase * 180 / Math.PI).toFixed(1)}°`;
    if (a.prob > 1e-5) {
      const needle = document.createElement("span");
      needle.className = "phase-needle";
      needle.style.transform = `rotate(${-a.phase}rad)`;
      wheel.appendChild(needle);
    } else {
      wheel.style.opacity = "0.25";
    }

    const track = document.createElement("div");
    track.className = "prob-track";
    const fill = document.createElement("div");
    fill.className = "prob-fill";
    fill.style.width = `${(a.prob * 100).toFixed(2)}%`;
    track.appendChild(fill);

    const ampTxt = document.createElement("span");
    ampTxt.className = "prob-amp";
    ampTxt.innerHTML = `<strong>${(a.prob * 100).toFixed(1)}%</strong> (${a.re.toFixed(2)}${a.im >= 0 ? "+" : ""}${a.im.toFixed(2)}i)`;

    row.append(ket, wheel, track, ampTxt);
    container.appendChild(row);
  }
}

export function initCircuitStudio() {
  let numQubits = 2;
  let ops = [
    { name: "H", targets: [0], controls: [], params: [] },
    { name: "CNOT", targets: [1], controls: [0], params: [] },
  ];
  let selectedGate = "H";
  let pendingControl = null;
  let activeBlochQubit = 0;
  let currentStep = ops.length;

  const blochCanvas = document.getElementById("bloch-canvas");
  const bloch = new BlochSphereRenderer(blochCanvas);

  const qubitsSelect = document.getElementById("circuit-qubits");
  const presetSelect = document.getElementById("circuit-preset");
  const rotSlider = document.getElementById("rot-angle-slider");
  const rotVal = document.getElementById("rot-angle-val");
  const gateHint = document.getElementById("gate-hint");
  const wiresEl = document.getElementById("circuit-wires");
  const stepSlider = document.getElementById("circuit-step-slider");
  const stepLabel = document.getElementById("circuit-step-label");
  const blochTabs = document.getElementById("bloch-qubit-tabs");
  const probBars = document.getElementById("probability-bars");
  const ketBanner = document.getElementById("ket-expression");
  const shotBox = document.getElementById("shot-results");
  const shotBars = document.getElementById("shot-bars");

  function updateHint() {
    const meta = GATE_META[selectedGate];
    if (pendingControl !== null) {
      gateHint.innerHTML = `<strong>${selectedGate}</strong>: Control/first wire locked on <strong>q${pendingControl}</strong> — now click a different target wire!`;
    } else {
      gateHint.innerHTML = `Selected: <strong>${selectedGate}</strong> (${meta.desc}) — Click any qubit wire below to add. Click an existing gate to delete it.`;
    }
  }

  function renderAll() {
    currentStep = Math.min(currentStep, ops.length);
    stepSlider.max = String(ops.length);
    stepSlider.value = String(currentStep);
    stepLabel.textContent = `Step ${currentStep} / ${ops.length}`;

    renderCircuitDiagram(wiresEl, numQubits, ops, {
      activeStep: currentStep,
      pendingControl,
      onWireClick: handleWireClick,
      onGateClick: (idx) => {
        ops.splice(idx, 1);
        currentStep = ops.length;
        pendingControl = null;
        shotBox.classList.add("hidden");
        renderAll();
      },
    });

    const state = simulateCircuit(numQubits, ops, currentStep);
    ketBanner.textContent = formatKet(state);
    renderProbabilityBars(probBars, state);

    // Bloch qubit tabs
    if (activeBlochQubit >= numQubits) activeBlochQubit = 0;
    blochTabs.innerHTML = "";
    for (let q = 0; q < numQubits; q++) {
      const btn = document.createElement("button");
      btn.className = "qubit-pill" + (q === activeBlochQubit ? " active" : "");
      btn.textContent = `q${q}`;
      btn.addEventListener("click", () => {
        activeBlochQubit = q;
        renderAll();
      });
      blochTabs.appendChild(btn);
    }

    const bv = reducedBloch(state, activeBlochQubit);
    bloch.setVector(bv);
    document.getElementById("bloch-xyz").textContent = `(${bv.x.toFixed(2)}, ${bv.y.toFixed(2)}, ${bv.z.toFixed(2)})`;
    document.getElementById("bloch-purity").textContent = bv.purity.toFixed(3);
    document.getElementById("bloch-entropy").textContent = `${bv.entropy.toFixed(3)} bits`;
    updateHint();
  }

  function handleWireClick(q) {
    const meta = GATE_META[selectedGate];
    if (meta.multi) {
      if (numQubits < 2) {
        gateHint.innerHTML = `Switch to at least <strong>2 Qubits</strong> to place ${selectedGate}.`;
        return;
      }
      if (pendingControl === null) {
        pendingControl = q;
        renderAll();
        return;
      }
      if (pendingControl === q) {
        pendingControl = null;
        renderAll();
        return;
      }
      if (selectedGate === "SWAP") {
        ops.push({ name: "SWAP", targets: [pendingControl, q], controls: [], params: [] });
      } else {
        ops.push({ name: selectedGate, targets: [q], controls: [pendingControl], params: [] });
      }
      pendingControl = null;
      currentStep = ops.length;
      shotBox.classList.add("hidden");
      renderAll();
      return;
    }

    const params = ["RX", "RY", "RZ"].includes(selectedGate) ? [parseFloat(rotSlider.value)] : [];
    ops.push({ name: selectedGate, targets: [q], controls: [], params });
    currentStep = ops.length;
    shotBox.classList.add("hidden");
    renderAll();
  }

  // Gate palette buttons
  document.querySelectorAll(".gate-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".gate-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedGate = btn.dataset.gate;
      pendingControl = null;
      renderAll();
    });
  });

  rotSlider.addEventListener("input", () => {
    rotVal.textContent = formatAnglePi(parseFloat(rotSlider.value));
  });

  qubitsSelect.addEventListener("change", () => {
    numQubits = parseInt(qubitsSelect.value, 10);
    ops = ops.filter((op) => {
      const qs = [...(op.targets || []), ...(op.controls || [])];
      return qs.every((q) => q < numQubits);
    });
    pendingControl = null;
    currentStep = ops.length;
    shotBox.classList.add("hidden");
    renderAll();
  });

  presetSelect.addEventListener("change", () => {
    const key = presetSelect.value;
    if (!key || !PRESETS[key]) return;
    loadCircuit(PRESETS[key].numQubits, PRESETS[key].ops);
    presetSelect.value = "";
  });

  stepSlider.addEventListener("input", () => {
    currentStep = parseInt(stepSlider.value, 10);
    renderAll();
  });

  document.getElementById("btn-undo-gate").addEventListener("click", () => {
    ops.pop();
    pendingControl = null;
    currentStep = ops.length;
    shotBox.classList.add("hidden");
    renderAll();
  });

  document.getElementById("btn-clear-circuit").addEventListener("click", () => {
    ops = [];
    pendingControl = null;
    currentStep = 0;
    shotBox.classList.add("hidden");
    renderAll();
  });

  document.getElementById("btn-sample-shots").addEventListener("click", () => {
    const state = simulateCircuit(numQubits, ops, currentStep);
    const counts = sampleShots(state, 1024);
    shotBars.innerHTML = "";
    Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .forEach(([basis, cnt]) => {
        const chip = document.createElement("div");
        chip.className = "shot-chip";
        chip.textContent = `|${basis}⟩: ${cnt} (${((cnt / 1024) * 100).toFixed(1)}%)`;
        shotBars.appendChild(chip);
      });
    shotBox.classList.remove("hidden");
  });

  document.getElementById("btn-clear-shots").addEventListener("click", () => {
    shotBox.classList.add("hidden");
  });

  function loadCircuit(n, newOps) {
    numQubits = Math.min(4, Math.max(1, n));
    qubitsSelect.value = String(numQubits);
    ops = newOps.map((o) => ({
      name: o.name,
      targets: [...(o.targets || [])],
      controls: [...(o.controls || [])],
      params: [...(o.params || [])],
    }));
    pendingControl = null;
    currentStep = ops.length;
    shotBox.classList.add("hidden");
    renderAll();
  }

  renderAll();
  return { loadCircuit, refresh: renderAll };
}
