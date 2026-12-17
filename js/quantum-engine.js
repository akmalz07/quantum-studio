/**
 * Exact client-side N-qubit complex statevector engine.
 * Mirrors quantum_lab/simulator.py (big-endian qubit ordering: q0 is MSB).
 */

export const SQRT1_2 = Math.SQRT1_2;

export function createZeroState(numQubits) {
  const dim = 1 << numQubits;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re[0] = 1.0;
  return { re, im, numQubits };
}

export function cloneState(state) {
  return {
    re: new Float64Array(state.re),
    im: new Float64Array(state.im),
    numQubits: state.numQubits,
  };
}

function getSingleQubitMatrix(name, angle = 0) {
  switch (name) {
    case "I":
      return [
        [1, 0, 0, 0],
        [0, 0, 1, 0],
      ];
    case "X":
      return [
        [0, 0, 1, 0],
        [1, 0, 0, 0],
      ];
    case "Y":
      return [
        [0, 0, 0, -1],
        [0, 1, 0, 0],
      ];
    case "Z":
      return [
        [1, 0, 0, 0],
        [0, 0, -1, 0],
      ];
    case "H":
      return [
        [SQRT1_2, 0, SQRT1_2, 0],
        [SQRT1_2, 0, -SQRT1_2, 0],
      ];
    case "S":
      return [
        [1, 0, 0, 0],
        [0, 0, 0, 1],
      ];
    case "SDG":
      return [
        [1, 0, 0, 0],
        [0, 0, 0, -1],
      ];
    case "T":
      return [
        [1, 0, 0, 0],
        [0, 0, SQRT1_2, SQRT1_2],
      ];
    case "TDG":
      return [
        [1, 0, 0, 0],
        [0, 0, SQRT1_2, -SQRT1_2],
      ];
    case "RX": {
      const c = Math.cos(angle / 2);
      const s = Math.sin(angle / 2);
      return [
        [c, 0, 0, -s],
        [0, -s, c, 0],
      ];
    }
    case "RY": {
      const c = Math.cos(angle / 2);
      const s = Math.sin(angle / 2);
      return [
        [c, 0, -s, 0],
        [s, 0, c, 0],
      ];
    }
    case "RZ": {
      const c = Math.cos(angle / 2);
      const s = Math.sin(angle / 2);
      return [
        [c, -s, 0, 0],
        [0, 0, c, s],
      ];
    }
    default:
      throw new Error(`Unknown single-qubit gate: ${name}`);
  }
}

export function applyGate(state, op) {
  const n = state.numQubits;
  const dim = 1 << n;
  const re = new Float64Array(state.re);
  const im = new Float64Array(state.im);

  const name = op.name.toUpperCase();
  if (
    ["I", "X", "Y", "Z", "H", "S", "SDG", "T", "TDG", "RX", "RY", "RZ"].includes(
      name
    )
  ) {
    const q = op.targets[0];
    const bit = 1 << (n - 1 - q);
    const [r0, r1] = getSingleQubitMatrix(name, op.params?.[0] ?? 0);
    const [u00r, u00i, u01r, u01i] = r0;
    const [u10r, u10i, u11r, u11i] = r1;

    for (let i = 0; i < dim; i++) {
      if ((i & bit) !== 0) continue;
      const j = i | bit;
      const aR = re[i];
      const aI = im[i];
      const bR = re[j];
      const bI = im[j];

      re[i] = u00r * aR - u00i * aI + (u01r * bR - u01i * bI);
      im[i] = u00r * aI + u00i * aR + (u01r * bI + u01i * bR);

      re[j] = u10r * aR - u10i * aI + (u11r * bR - u11i * bI);
      im[j] = u10r * aI + u10i * aR + (u11r * bI + u11i * bR);
    }
    return { re, im, numQubits: n };
  }

  if (name === "CNOT" || name === "CCX") {
    const targetBit = 1 << (n - 1 - op.targets[0]);
    let controlMask = 0;
    for (const c of op.controls) {
      controlMask |= 1 << (n - 1 - c);
    }
    for (let i = 0; i < dim; i++) {
      if ((i & controlMask) !== controlMask) continue;
      if ((i & targetBit) !== 0) continue;
      const j = i | targetBit;
      const tr = re[i];
      const ti = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = tr;
      im[j] = ti;
    }
    return { re, im, numQubits: n };
  }

  if (name === "CZ" || name === "MCZ") {
    let mask = 1 << (n - 1 - op.targets[0]);
    for (const c of op.controls) {
      mask |= 1 << (n - 1 - c);
    }
    for (let i = 0; i < dim; i++) {
      if ((i & mask) === mask) {
        re[i] = -re[i];
        im[i] = -im[i];
      }
    }
    return { re, im, numQubits: n };
  }

  if (name === "CP") {
    // Controlled phase rotation exp(i * phi)
    const phi = op.params?.[0] ?? Math.PI / 2;
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    let mask = 1 << (n - 1 - op.targets[0]);
    for (const ctrl of op.controls) {
      mask |= 1 << (n - 1 - ctrl);
    }
    for (let i = 0; i < dim; i++) {
      if ((i & mask) === mask) {
        const aR = re[i];
        const aI = im[i];
        re[i] = aR * c - aI * s;
        im[i] = aR * s + aI * c;
      }
    }
    return { re, im, numQubits: n };
  }

  if (name === "SWAP") {
    const b1 = 1 << (n - 1 - op.targets[0]);
    const b2 = 1 << (n - 1 - op.targets[1]);
    for (let i = 0; i < dim; i++) {
      const has1 = (i & b1) !== 0;
      const has2 = (i & b2) !== 0;
      if (!has1 && has2) {
        const j = (i | b1) & ~b2;
        const tr = re[i];
        const ti = im[i];
        re[i] = re[j];
        im[i] = im[j];
        re[j] = tr;
        im[j] = ti;
      }
    }
    return { re, im, numQubits: n };
  }

  throw new Error(`Unsupported gate: ${name}`);
}

export function simulateCircuit(numQubits, ops, upToStep = ops.length) {
  let state = createZeroState(numQubits);
  const limit = Math.min(upToStep, ops.length);
  for (let i = 0; i < limit; i++) {
    state = applyGate(state, ops[i]);
  }
  return state;
}

export function getAmplitudes(state) {
  const dim = state.re.length;
  const out = [];
  for (let i = 0; i < dim; i++) {
    const r = state.re[i];
    const im = state.im[i];
    const prob = r * r + im * im;
    const phase = Math.atan2(im, r);
    out.push({
      index: i,
      basis: i.toString(2).padStart(state.numQubits, "0"),
      re: r,
      im,
      prob,
      phase,
    });
  }
  return out;
}

export function reducedBloch(state, qubit) {
  const n = state.numQubits;
  const dim = 1 << n;
  const bit = 1 << (n - 1 - qubit);
  let rho00 = 0;
  let rho11 = 0;
  let rho01Re = 0;
  let rho01Im = 0;

  for (let i = 0; i < dim; i++) {
    if ((i & bit) !== 0) continue;
    const j = i | bit;
    const aR = state.re[i];
    const aI = state.im[i];
    const bR = state.re[j];
    const bI = state.im[j];

    rho00 += aR * aR + aI * aI;
    rho11 += bR * bR + bI * bI;
    // psi_i * conj(psi_j) = (aR + i aI)(bR - i bI)
    rho01Re += aR * bR + aI * bI;
    rho01Im += aI * bR - aR * bI;
  }

  let x = 2 * rho01Re;
  let y = -2 * rho01Im;
  let z = rho00 - rho11;
  if (Math.abs(x) < 1e-10) x = 0;
  if (Math.abs(y) < 1e-10) y = 0;
  if (Math.abs(z) < 1e-10) z = 0;

  const r2 = Math.min(1, x * x + y * y + z * z);
  const r = Math.sqrt(r2);
  const purity = 0.5 * (1 + r2);
  const l1 = 0.5 * (1 + r);
  const l2 = 0.5 * (1 - r);
  let entropy = 0;
  if (l1 > 1e-12) entropy -= l1 * Math.log2(l1);
  if (l2 > 1e-12) entropy -= l2 * Math.log2(l2);
  if (entropy < 1e-10) entropy = 0;

  return { x, y, z, r, purity, entropy };
}

export function formatKet(state, maxTerms = 8) {
  const amps = getAmplitudes(state).filter((a) => a.prob > 1e-5);
  if (amps.length === 0) return "|ψ⟩ = 0";
  const shown = amps.slice(0, maxTerms).map((a, idx) => {
    const r = Math.abs(a.re) < 1e-4 ? 0 : a.re;
    const im = Math.abs(a.im) < 1e-4 ? 0 : a.im;
    let coeff;
    if (im === 0) {
      coeff = `${r >= 0 && idx > 0 ? "+ " : r < 0 ? (idx > 0 ? "- " : "-") : ""}${Math.abs(r).toFixed(2)}`;
    } else if (r === 0) {
      coeff = `${im >= 0 && idx > 0 ? "+ " : im < 0 ? (idx > 0 ? "- " : "-") : ""}${Math.abs(im).toFixed(2)}i`;
    } else {
      const signIm = im >= 0 ? "+" : "-";
      coeff = `${idx > 0 ? "+ " : ""}(${r.toFixed(2)}${signIm}${Math.abs(im).toFixed(2)}i)`;
    }
    return `${coeff}|${a.basis}⟩`;
  });
  const suffix = amps.length > maxTerms ? ` + … (${amps.length - maxTerms} more)` : "";
  return `|ψ⟩ = ${shown.join(" ")}${suffix}`;
}

export function sampleShots(state, shots = 1024) {
  const amps = getAmplitudes(state);
  const cdf = [];
  let acc = 0;
  for (const a of amps) {
    acc += a.prob;
    cdf.push(acc);
  }
  const counts = {};
  for (let s = 0; s < shots; s++) {
    const u = Math.random() * acc;
    let lo = 0;
    let hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    const key = amps[lo].basis;
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export function formatAnglePi(rad) {
  const ratio = rad / Math.PI;
  const presets = [
    [0, "0"],
    [0.25, "π/4"],
    [-0.25, "-π/4"],
    [0.5, "π/2"],
    [-0.5, "-π/2"],
    [0.75, "3π/4"],
    [-0.75, "-3π/4"],
    [1, "π"],
    [-1, "-π"],
  ];
  for (const [val, label] of presets) {
    if (Math.abs(ratio - val) < 0.03) return label;
  }
  return `${rad.toFixed(2)}`;
}
