/**
 * Guided Quantum Algorithms Lab:
 *   1. Bell States (4 maximally entangled EPR pairs)
 *   2. Quantum Teleportation (dual Bloch spheres + fidelity = 100%)
 *   3. Grover's Search (3-qubit, 8-item amplitude amplification)
 *   4. Deutsch-Jozsa (1-query constant vs balanced oracle)
 */

import {
  formatKet,
  getAmplitudes,
  reducedBloch,
  simulateCircuit,
} from "./quantum-engine.js";
import { BlochSphereRenderer } from "./bloch.js";
import { renderCircuitDiagram, renderProbabilityBars } from "./circuit-ui.js";

function buildBell(variant) {
  const ops = [];
  const notes = ["Start in computational ground state |00⟩."];
  if (variant === "psi+" || variant === "psi-") {
    ops.push({ name: "X", targets: [1], controls: [], params: [] });
    notes.push("Apply X to q1 to flip into |01⟩ (creating anti-correlated pairs).");
  }
  if (variant === "phi-" || variant === "psi-") {
    ops.push({ name: "X", targets: [0], controls: [], params: [] });
    notes.push("Apply X to q0 so Hadamard introduces a relative minus (-) phase.");
  }
  ops.push({ name: "H", targets: [0], controls: [], params: [] });
  notes.push("Hadamard on q0 puts q0 into an equal superposition of |0⟩ and |1⟩.");
  ops.push({ name: "CNOT", targets: [1], controls: [0], params: [] });
  notes.push("CNOT entangles q0 and q1! Measuring either qubit instantaneously determines the other—entanglement entropy reaches 1.000 bit.");
  return {
    numQubits: 2,
    title: `Bell State (${variant.replace("phi", "Φ").replace("psi", "Ψ")})`,
    desc: "Bell states are the four maximally entangled 2-qubit basis states used in teleportation, superdense coding, and Bell inequality tests.",
    ops,
    notes,
  };
}

function buildTeleport(theta, phi) {
  const ops = [
    { name: "RY", targets: [0], controls: [], params: [theta] },
    { name: "RZ", targets: [0], controls: [], params: [phi] },
    { name: "H", targets: [1], controls: [], params: [] },
    { name: "CNOT", targets: [2], controls: [1], params: [] },
    { name: "CNOT", targets: [1], controls: [0], params: [] },
    { name: "H", targets: [0], controls: [], params: [] },
    { name: "CNOT", targets: [2], controls: [1], params: [] },
    { name: "CZ", targets: [2], controls: [0], params: [] },
  ];
  const notes = [
    "Initial 3-qubit register |000⟩: q0 = Alice's message, q1 = Alice's EPR half, q2 = Bob's EPR half.",
    `Prepare unknown state |ψ⟩ on q0 via Ry(${theta.toFixed(2)}).`,
    `Add azimuthal phase via Rz(${phi.toFixed(2)}). Alice's state |ψ⟩ is ready on q0.`,
    "Create shared entanglement: apply Hadamard to q1.",
    "Apply CNOT(q1 → q2): Alice (q1) and Bob (q2) now share a Bell pair |Φ+⟩.",
    "Alice begins Bell-basis measurement: CNOT(q0 → q1).",
    "Alice completes Bell-basis rotation: Hadamard on q0.",
    "Bob applies X correction controlled on q1 (deferred measurement principle).",
    "Bob applies Z correction controlled on q0. Bob's qubit q2 now holds Alice's exact state |ψ⟩ with 100.00% fidelity!",
  ];
  return {
    numQubits: 3,
    title: "Quantum Teleportation (3 Qubits)",
    desc: "Transfers an arbitrary unknown quantum state |ψ⟩ from q0 (Alice) to q2 (Bob) using a shared Bell pair—without physically moving the qubit or violating no-cloning.",
    ops,
    notes,
  };
}

function buildGrover(target) {
  const n = 3;
  const ops = [];
  const notes = ["Start in |000⟩. Goal: locate hidden target |" + target + "⟩ among N = 8 states."];

  for (let q = 0; q < n; q++) {
    ops.push({ name: "H", targets: [q], controls: [], params: [] });
    notes.push(
      q === n - 1
        ? "Uniform superposition |s⟩ ready: all 8 states have equal 12.5% probability."
        : `Hadamard on q${q} expands the uniform superposition.`
    );
  }

  for (let iter = 1; iter <= 2; iter++) {
    // Phase Oracle
    for (let q = 0; q < n; q++) {
      if (target[q] === "0") {
        ops.push({ name: "X", targets: [q], controls: [], params: [] });
        notes.push(`Iter ${iter} Oracle: flip q${q} (target bit is 0) to align |${target}⟩ with |111⟩.`);
      }
    }
    ops.push({ name: "MCZ", targets: [2], controls: [0, 1], params: [] });
    notes.push(`Iter ${iter} Oracle: multi-controlled Z flips the phase of |${target}⟩ to negative (-1)!`);
    for (let q = 0; q < n; q++) {
      if (target[q] === "0") {
        ops.push({ name: "X", targets: [q], controls: [], params: [] });
        notes.push(`Iter ${iter} Oracle: uncompute X on q${q}.`);
      }
    }

    // Diffusion
    for (let q = 0; q < n; q++) {
      ops.push({ name: "H", targets: [q], controls: [], params: [] });
      notes.push(`Iter ${iter} Diffusion: H on q${q} maps |s⟩ → |000⟩.`);
    }
    for (let q = 0; q < n; q++) {
      ops.push({ name: "X", targets: [q], controls: [], params: [] });
      notes.push(`Iter ${iter} Diffusion: X on q${q} maps |000⟩ → |111⟩.`);
    }
    ops.push({ name: "MCZ", targets: [2], controls: [0, 1], params: [] });
    notes.push(`Iter ${iter} Diffusion: reflect around |000⟩ via MCZ.`);
    for (let q = 0; q < n; q++) {
      ops.push({ name: "X", targets: [q], controls: [], params: [] });
      notes.push(`Iter ${iter} Diffusion: uncompute X on q${q}.`);
    }
    for (let q = 0; q < n; q++) {
      ops.push({ name: "H", targets: [q], controls: [], params: [] });
      notes.push(
        q === n - 1
          ? `End of Iteration ${iter}! Inversion-about-the-mean amplifies |${target}⟩ to ${iter === 1 ? "78.1%" : "94.53%"}!`
          : `Iter ${iter} Diffusion: final H on q${q}.`
      );
    }
  }

  return {
    numQubits: 3,
    title: `Grover's Search — Target |${target}⟩`,
    desc: "Classically searching 8 unsorted items takes ~4.5 queries on average. Grover's amplitude amplification reaches 94.53% success in just 2 oracle queries (O(√N)).",
    ops,
    notes,
  };
}

function buildDeutschJozsa(oracleType) {
  const ops = [];
  const notes = ["Start in |0000⟩ (q0–q2 are input qubits; q3 is the phase-kickback ancilla)."];

  ops.push({ name: "X", targets: [3], controls: [], params: [] });
  notes.push("Flip ancilla q3 to |1⟩.");
  for (let q = 0; q < 4; q++) {
    ops.push({ name: "H", targets: [q], controls: [], params: [] });
    notes.push(
      q === 3
        ? "Ancilla q3 is now in |−⟩ = (|0⟩−|1⟩)/√2, enabling phase kickback!"
        : `Put input q${q} into uniform superposition |+⟩.`
    );
  }

  if (oracleType === "constant_1") {
    ops.push({ name: "X", targets: [3], controls: [], params: [] });
    notes.push("Oracle f(x) = 1: flips ancilla |−⟩ → −|−⟩ (global phase only).");
  } else if (oracleType === "balanced") {
    for (let q = 0; q < 3; q++) {
      ops.push({ name: "CNOT", targets: [3], controls: [q], params: [] });
      notes.push(`Balanced oracle f(x) = x₀⊕x₁⊕x₂: CNOT(q${q} → q3) kicks back a (−1) phase whenever x_${q}=1.`);
    }
  } else {
    notes[notes.length - 1] += " Oracle f(x) = 0 is the identity (leaves phases untouched).";
  }

  for (let q = 0; q < 3; q++) {
    ops.push({ name: "H", targets: [q], controls: [], params: [] });
    notes.push(
      q === 2
        ? oracleType === "balanced"
          ? "Final Hadamards destructively cancel |000⟩ completely → P(inputs=000) = 0% ⇒ BALANCED!"
          : "Final Hadamards constructively recombine onto |000⟩ → P(inputs=000) = 100% ⇒ CONSTANT!"
        : `Final Hadamard on input q${q} interferes amplitudes.`
    );
  }

  return {
    numQubits: 4,
    title: `Deutsch-Jozsa (${oracleType.replace("_", " ")})`,
    desc: "Determines with 100% certainty whether a hidden Boolean function f:{0,1}³ → {0,1} is Constant or Balanced using just ONE oracle query (vs up to 5 classically).",
    ops,
    notes,
  };
}

export function initAlgorithmsLab(onOpenInCircuit) {
  let activeAlgo = "bell";
  let bellVariant = "phi+";
  let teleTheta = 1.05;
  let telePhi = 0.78;
  let groverTarget = "101";
  let djOracle = "balanced";

  let currentData = null;
  let currentStep = 0;
  let playTimer = null;

  const titleEl = document.getElementById("algo-title");
  const descEl = document.getElementById("algo-desc");
  const paramsEl = document.getElementById("algo-params");
  const sliderEl = document.getElementById("algo-step-slider");
  const narrationEl = document.getElementById("algo-narration");
  const previewEl = document.getElementById("algo-circuit-preview");
  const ketEl = document.getElementById("algo-ket");
  const probsEl = document.getElementById("algo-probs");
  const metricEl = document.getElementById("algo-highlight-metric");
  const playBtn = document.getElementById("algo-play");
  const dualBlochWrap = document.getElementById("algo-teleport-blochs");

  const aliceBloch = new BlochSphereRenderer(document.getElementById("algo-bloch-alice"), {
    accentColor: "#38bdf8",
  });
  const bobBloch = new BlochSphereRenderer(document.getElementById("algo-bloch-bob"), {
    accentColor: "#34d399",
  });

  function stopPlayback() {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      playBtn.textContent = "▶ Animate";
    }
  }

  function renderParams() {
    paramsEl.innerHTML = "";
    if (activeAlgo === "bell") {
      const sel = document.createElement("select");
      sel.className = "control-select";
      [
        ["phi+", "|Φ+⟩ = (|00⟩+|11⟩)/√2"],
        ["phi-", "|Φ−⟩ = (|00⟩−|11⟩)/√2"],
        ["psi+", "|Ψ+⟩ = (|01⟩+|10⟩)/√2"],
        ["psi-", "|Ψ−⟩ = (|01⟩−|10⟩)/√2"],
      ].forEach(([val, lbl]) => {
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = lbl;
        if (val === bellVariant) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", () => {
        bellVariant = sel.value;
        rebuild(true);
      });
      paramsEl.appendChild(sel);
    } else if (activeAlgo === "teleport") {
      const wrap = document.createElement("div");
      wrap.className = "toolbar-inline";
      wrap.innerHTML = `
        <label class="angle-slider-wrap"><span>θ=<strong id="tp-th-lbl">${teleTheta.toFixed(2)}</strong></span>
          <input id="tp-th" type="range" min="0.1" max="3.04" step="0.05" value="${teleTheta}" />
        </label>
        <label class="angle-slider-wrap"><span>φ=<strong id="tp-ph-lbl">${telePhi.toFixed(2)}</strong></span>
          <input id="tp-ph" type="range" min="-3.14" max="3.14" step="0.05" value="${telePhi}" />
        </label>
      `;
      paramsEl.appendChild(wrap);
      wrap.querySelector("#tp-th").addEventListener("input", (e) => {
        teleTheta = parseFloat(e.target.value);
        wrap.querySelector("#tp-th-lbl").textContent = teleTheta.toFixed(2);
        rebuild(false);
      });
      wrap.querySelector("#tp-ph").addEventListener("input", (e) => {
        telePhi = parseFloat(e.target.value);
        wrap.querySelector("#tp-ph-lbl").textContent = telePhi.toFixed(2);
        rebuild(false);
      });
    } else if (activeAlgo === "grover") {
      const sel = document.createElement("select");
      sel.className = "control-select";
      ["000", "001", "010", "011", "100", "101", "110", "111"].forEach((t) => {
        const opt = document.createElement("option");
        opt.value = t;
        opt.textContent = `Target |${t}⟩`;
        if (t === groverTarget) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", () => {
        groverTarget = sel.value;
        rebuild(true);
      });
      paramsEl.appendChild(sel);
    } else if (activeAlgo === "dj") {
      const sel = document.createElement("select");
      sel.className = "control-select";
      [
        ["balanced", "Oracle: Balanced (x₀⊕x₁⊕x₂)"],
        ["constant_0", "Oracle: Constant f(x) = 0"],
        ["constant_1", "Oracle: Constant f(x) = 1"],
      ].forEach(([val, lbl]) => {
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = lbl;
        if (val === djOracle) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", () => {
        djOracle = sel.value;
        rebuild(true);
      });
      paramsEl.appendChild(sel);
    }
  }

  function rebuild(resetToEnd = true) {
    stopPlayback();
    if (activeAlgo === "bell") currentData = buildBell(bellVariant);
    else if (activeAlgo === "teleport") currentData = buildTeleport(teleTheta, telePhi);
    else if (activeAlgo === "grover") currentData = buildGrover(groverTarget);
    else currentData = buildDeutschJozsa(djOracle);

    titleEl.textContent = currentData.title;
    descEl.textContent = currentData.desc;
    sliderEl.max = String(currentData.ops.length);
    if (resetToEnd) currentStep = currentData.ops.length;
    currentStep = Math.min(currentStep, currentData.ops.length);
    sliderEl.value = String(currentStep);
    renderStep();
  }

  function renderStep() {
    const state = simulateCircuit(currentData.numQubits, currentData.ops, currentStep);
    narrationEl.innerHTML = `<strong>Step ${currentStep} / ${currentData.ops.length}:</strong> ${
      currentData.notes[Math.min(currentStep, currentData.notes.length - 1)]
    }`;

    renderCircuitDiagram(previewEl, currentData.numQubits, currentData.ops, {
      activeStep: currentStep,
    });
    ketEl.textContent = formatKet(state);
    renderProbabilityBars(probsEl, state);

    // Highlight metric + special Teleportation dual Bloch spheres
    if (activeAlgo === "teleport") {
      dualBlochWrap.classList.remove("hidden");
      const aliceOrig = simulateCircuit(1, [
        { name: "RY", targets: [0], controls: [], params: [teleTheta] },
        { name: "RZ", targets: [0], controls: [], params: [telePhi] },
      ]);
      const av = reducedBloch(aliceOrig, 0);
      const bv = reducedBloch(state, 2);
      aliceBloch.setVector(av);
      bobBloch.setVector(bv);
      // Fidelity between pure Alice Bloch vector a and Bob reduced Bloch vector b is (1 + a.b)/2
      const fid = 0.5 * (1 + av.x * bv.x + av.y * bv.y + av.z * bv.z);
      metricEl.textContent = `Bob Fidelity: ${(Math.max(0, Math.min(1, fid)) * 100).toFixed(2)}%`;
    } else {
      dualBlochWrap.classList.add("hidden");
      if (activeAlgo === "bell") {
        const bv = reducedBloch(state, 0);
        metricEl.textContent = `Entanglement: ${bv.entropy.toFixed(3)} bits`;
      } else if (activeAlgo === "grover") {
        const amps = getAmplitudes(state);
        const tAmp = amps.find((a) => a.basis === groverTarget);
        metricEl.textContent = `P(|${groverTarget}⟩) = ${((tAmp?.prob ?? 0) * 100).toFixed(2)}%`;
      } else if (activeAlgo === "dj") {
        const amps = getAmplitudes(state);
        const p000 = amps.filter((a) => a.basis.startsWith("000")).reduce((s, a) => s + a.prob, 0);
        const verdict = currentStep < currentData.ops.length ? "Running..." : p000 > 0.5 ? "CONSTANT" : "BALANCED";
        metricEl.textContent = `P(000)=${(p000 * 100).toFixed(0)}% · ${verdict}`;
      }
    }
  }

  document.querySelectorAll("#algo-cards .algo-card").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll("#algo-cards .algo-card").forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      activeAlgo = card.dataset.algo;
      renderParams();
      rebuild(true);
    });
  });

  sliderEl.addEventListener("input", () => {
    stopPlayback();
    currentStep = parseInt(sliderEl.value, 10);
    renderStep();
  });

  document.getElementById("algo-prev").addEventListener("click", () => {
    stopPlayback();
    currentStep = Math.max(0, currentStep - 1);
    sliderEl.value = String(currentStep);
    renderStep();
  });

  document.getElementById("algo-next").addEventListener("click", () => {
    stopPlayback();
    currentStep = Math.min(currentData.ops.length, currentStep + 1);
    sliderEl.value = String(currentStep);
    renderStep();
  });

  playBtn.addEventListener("click", () => {
    if (playTimer) {
      stopPlayback();
      return;
    }
    if (currentStep >= currentData.ops.length) currentStep = 0;
    sliderEl.value = String(currentStep);
    renderStep();
    playBtn.textContent = "⏸ Pause";
    playTimer = setInterval(() => {
      if (currentStep >= currentData.ops.length) {
        stopPlayback();
        return;
      }
      currentStep++;
      sliderEl.value = String(currentStep);
      renderStep();
    }, 520);
  });

  document.getElementById("btn-open-in-circuit").addEventListener("click", () => {
    if (onOpenInCircuit && currentData) {
      onOpenInCircuit(currentData.numQubits, currentData.ops);
    }
  });

  renderParams();
  rebuild(true);
}
