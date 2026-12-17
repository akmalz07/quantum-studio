/**
 * Quantum Wave Mechanics Lab:
 *   1. Double-Slit Experiment (stochastic single-photon accumulation + which-way detector collapse)
 *   2. 1D Quantum Tunneling (exact unitary Radix-2 FFT Split-Operator TDSE solver)
 */

// ---------------- Exact In-Place Radix-2 Cooley-Tukey FFT ----------------
function fftInPlace(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let tr = re[i]; re[i] = re[j]; re[j] = tr;
      let ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (sign * 2 * Math.PI) / len;
    const wLenRe = Math.cos(ang);
    const wLenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

// ======================= 1. DOUBLE-SLIT EXPERIMENT =======================
function initDoubleSlit() {
  const canvas = document.getElementById("double-slit-canvas");
  const ctx = canvas.getContext("2d");

  const sepSlider = document.getElementById("ds-sep");
  const widthSlider = document.getElementById("ds-width");
  const lambdaSlider = document.getElementById("ds-lambda");
  const whichWayEl = document.getElementById("ds-which-way");
  const countEl = document.getElementById("ds-count");
  const autoBtn = document.getElementById("ds-auto");

  const sepVal = document.getElementById("ds-sep-val");
  const widthVal = document.getElementById("ds-width-val");
  const lambdaVal = document.getElementById("ds-lambda-val");

  let hits = [];
  let histBins = new Float64Array(120);
  let autoFire = true;
  let phaseAnim = 0;
  const screenDist = 20.0;
  const yMax = 10.5;

  function sinc(u) {
    if (Math.abs(u) < 1e-8) return 1.0;
    const x = Math.PI * u;
    return Math.sin(x) / x;
  }

  function intensityAt(y) {
    const d = parseFloat(sepSlider.value);
    const a = parseFloat(widthSlider.value);
    const lam = parseFloat(lambdaSlider.value);
    const whichWay = whichWayEl.checked;
    const sinTheta = y / Math.sqrt(y * y + screenDist * screenDist);
    const diff = sinc((a * sinTheta) / lam) ** 2;
    if (whichWay) return diff;
    const interf = Math.cos((Math.PI * d * sinTheta) / lam) ** 2;
    return interf * diff;
  }

  function samplePhotonY() {
    // Rejection sampling against exact Fraunhofer distribution
    for (let tries = 0; tries < 40; tries++) {
      const y = (Math.random() * 2 - 1) * yMax;
      if (Math.random() < intensityAt(y)) return y;
    }
    return 0;
  }

  function addPhotons(count) {
    for (let i = 0; i < count; i++) {
      const y = samplePhotonY();
      const xJitter = (Math.random() - 0.5) * 68;
      hits.push({ y, xJitter });
      if (hits.length > 3500) hits.shift();
      const bin = Math.floor(((y + yMax) / (2 * yMax)) * histBins.length);
      if (bin >= 0 && bin < histBins.length) histBins[bin]++;
    }
    countEl.textContent = String(hits.length);
  }

  function clearScreen() {
    hits = [];
    histBins.fill(0);
    countEl.textContent = "0";
  }

  function render() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (autoFire) {
      addPhotons(3);
    }
    phaseAnim += 0.08;

    const emitterX = 76;
    const barrierX = 310;
    const screenX = 720;
    const curveLeft = 795;
    const curveW = 245;
    const midY = h / 2;
    const d = parseFloat(sepSlider.value);
    const a = parseFloat(widthSlider.value);
    const whichWay = whichWayEl.checked;
    const slitOffsetPx = 10 + d * 7.5;
    const slitGapPx = Math.max(6, a * 11);

    // Draw wave propagation rings
    const slit1Y = midY - slitOffsetPx;
    const slit2Y = midY + slitOffsetPx;

    ctx.save();
    ctx.beginPath();
    ctx.rect(emitterX, 12, barrierX - emitterX, h - 24);
    ctx.clip();
    for (let r = (phaseAnim * 18) % 24; r < 270; r += 24) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(emitterX, midY, r, -0.7, 0.7);
      ctx.stroke();
    }
    ctx.restore();

    // Post-slit interfering circular waves (or faint rays if which-way detector active)
    ctx.save();
    ctx.beginPath();
    ctx.rect(barrierX, 12, screenX - 42 - barrierX, h - 24);
    ctx.clip();
    const waveColor = whichWay ? "rgba(251, 113, 133, 0.12)" : "rgba(56, 189, 248, 0.17)";
    for (let r = (phaseAnim * 20) % 22; r < 430; r += 22) {
      ctx.strokeStyle = waveColor;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(barrierX, slit1Y, r, -1.1, 1.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(barrierX, slit2Y, r, -1.1, 1.1);
      ctx.stroke();
    }
    ctx.restore();

    // Emitter gun
    ctx.fillStyle = "#16233d";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(22, midY - 22, 54, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#bae6fd";
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("LASER", 49, midY + 4);

    // Double-slit barrier wall
    ctx.fillStyle = "#334155";
    ctx.fillRect(barrierX - 4, 14, 8, Math.max(0, slit1Y - slitGapPx / 2 - 14));
    ctx.fillRect(
      barrierX - 4,
      slit1Y + slitGapPx / 2,
      8,
      Math.max(0, slit2Y - slitGapPx / 2 - (slit1Y + slitGapPx / 2))
    );
    ctx.fillRect(barrierX - 4, slit2Y + slitGapPx / 2, 8, h - 14 - (slit2Y + slitGapPx / 2));

    // Which-Way detector badge at upper slit
    if (whichWay) {
      ctx.fillStyle = "rgba(251, 113, 133, 0.25)";
      ctx.strokeStyle = "#fb7185";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(barrierX + 18, slit1Y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fda4af";
      ctx.font = '700 10px "Inter", sans-serif';
      ctx.textAlign = "left";
      ctx.fillText("WHICH-WAY SENSOR", barrierX + 36, slit1Y + 4);
    }

    // Phosphor Detector Screen Band
    ctx.fillStyle = "#091124";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(screenX - 38, 14, 76, h - 28);
    ctx.strokeRect(screenX - 38, 14, 76, h - 28);

    // Plot accumulated single-photon dots
    const dotColor = whichWay ? "rgba(251, 113, 133, 0.72)" : "rgba(56, 189, 248, 0.75)";
    ctx.fillStyle = dotColor;
    for (const hit of hits) {
      const py = midY + (hit.y / yMax) * (h / 2 - 20);
      ctx.fillRect(screenX + hit.xJitter, py, 2.2, 2.2);
    }

    // Right panel: Empirical histogram + Exact theoretical intensity curve
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    ctx.fillRect(curveLeft, 14, curveW, h - 28);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
    ctx.strokeRect(curveLeft, 14, curveW, h - 28);

    const maxBin = Math.max(1, ...histBins);
    const binH = (h - 36) / histBins.length;
    ctx.fillStyle = whichWay ? "rgba(251, 113, 133, 0.35)" : "rgba(56, 189, 248, 0.35)";
    for (let i = 0; i < histBins.length; i++) {
      const barLen = (histBins[i] / maxBin) * (curveW - 22);
      ctx.fillRect(curveLeft + 2, 18 + i * binH, barLen, Math.max(1.5, binH - 0.5));
    }

    // Theoretical curve overlay
    ctx.strokeStyle = whichWay ? "#fb7185" : "#38bdf8";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let py = 18; py <= h - 18; py += 2) {
      const y = ((py - midY) / (h / 2 - 20)) * yMax;
      const val = intensityAt(y);
      const px = curveLeft + 2 + val * (curveW - 22);
      if (py === 18) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Labels
    ctx.fillStyle = "#94a3b8";
    ctx.font = '600 11px "Inter", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("Detector Screen", screenX, h - 3);
    ctx.fillText(
      whichWay ? "Collapsed P(y) — No Fringes" : "Interference P(y) = |ψ₁+ψ₂|²",
      curveLeft + curveW / 2,
      h - 3
    );

    requestAnimationFrame(render);
  }

  const onParamChange = () => {
    sepVal.textContent = parseFloat(sepSlider.value).toFixed(2);
    widthVal.textContent = parseFloat(widthSlider.value).toFixed(1);
    lambdaVal.textContent = parseFloat(lambdaSlider.value).toFixed(2);
    clearScreen();
    addPhotons(160);
  };

  sepSlider.addEventListener("input", onParamChange);
  widthSlider.addEventListener("input", onParamChange);
  lambdaSlider.addEventListener("input", onParamChange);
  whichWayEl.addEventListener("change", onParamChange);

  document.getElementById("ds-fire-100").addEventListener("click", () => addPhotons(200));
  document.getElementById("ds-clear").addEventListener("click", clearScreen);
  autoBtn.addEventListener("click", () => {
    autoFire = !autoFire;
    autoBtn.textContent = autoFire ? "Pause Beam" : "Resume Beam";
  });

  addPhotons(180);
  render();
}

// ======================= 2. 1D QUANTUM TUNNELING (TDSE) =======================
function initQuantumTunneling() {
  const canvas = document.getElementById("tunnel-canvas");
  const ctx = canvas.getContext("2d");

  const v0Slider = document.getElementById("tunnel-v0");
  const wSlider = document.getElementById("tunnel-w");
  const k0Slider = document.getElementById("tunnel-k0");
  const v0Val = document.getElementById("tunnel-v0-val");
  const wVal = document.getElementById("tunnel-w-val");
  const k0Val = document.getElementById("tunnel-k0-val");
  const badge = document.getElementById("tunnel-regime-badge");
  const rEl = document.getElementById("tunnel-r");
  const tEl = document.getElementById("tunnel-t");
  const normEl = document.getElementById("tunnel-norm");
  const playBtn = document.getElementById("tunnel-play");
  const resetBtn = document.getElementById("tunnel-reset");

  const N = 512;
  const xMin = -25.0;
  const xMax = 25.0;
  const dx = (xMax - xMin) / N;
  const dt = 0.022;

  const x = new Float64Array(N);
  const k = new Float64Array(N);
  const V = new Float64Array(N);
  const psiRe = new Float64Array(N);
  const psiIm = new Float64Array(N);
  const expVRe = new Float64Array(N);
  const expVIm = new Float64Array(N);
  const expTRe = new Float64Array(N);
  const expTIm = new Float64Array(N);

  for (let i = 0; i < N; i++) {
    x[i] = xMin + i * dx;
    const freq = i < N / 2 ? i : i - N;
    k[i] = (2 * Math.PI * freq) / (N * dx);
    const phaseT = -0.5 * k[i] * k[i] * dt;
    expTRe[i] = Math.cos(phaseT);
    expTIm[i] = Math.sin(phaseT);
  }

  let running = true;
  let barrierLeft = -0.7;
  let barrierRight = 0.7;
  let stepsElapsed = 0;

  function resetSimulation() {
    const v0 = parseFloat(v0Slider.value);
    const bw = parseFloat(wSlider.value);
    const k0 = parseFloat(k0Slider.value);

    v0Val.textContent = v0.toFixed(1);
    wVal.textContent = bw.toFixed(1);
    k0Val.textContent = k0.toFixed(1);

    const eKin = 0.5 * k0 * k0;
    if (v0 === 0) {
      badge.className = "badge cyan mono";
      badge.textContent = `E_kin = ${eKin.toFixed(2)} · Free Space`;
    } else if (eKin < v0) {
      badge.className = "badge amber mono";
      badge.textContent = `E_kin = ${eKin.toFixed(2)} < V₀ = ${v0.toFixed(2)} (Quantum Tunneling!)`;
    } else {
      badge.className = "badge emerald mono";
      badge.textContent = `E_kin = ${eKin.toFixed(2)} ≥ V₀ = ${v0.toFixed(2)} (Over-Barrier)`;
    }

    barrierLeft = -0.5 * bw;
    barrierRight = 0.5 * bw;
    for (let i = 0; i < N; i++) {
      V[i] = x[i] >= barrierLeft && x[i] <= barrierRight ? v0 : 0;
      const pv = -0.5 * V[i] * dt;
      expVRe[i] = Math.cos(pv);
      expVIm[i] = Math.sin(pv);
    }

    const x0 = -10.5;
    const sigma = 1.65;
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const env = Math.exp(-((x[i] - x0) ** 2) / (4 * sigma * sigma));
      psiRe[i] = env * Math.cos(k0 * x[i]);
      psiIm[i] = env * Math.sin(k0 * x[i]);
      sum += (psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i]) * dx;
    }
    const invNorm = 1 / Math.sqrt(sum);
    for (let i = 0; i < N; i++) {
      psiRe[i] *= invNorm;
      psiIm[i] *= invNorm;
    }
    stepsElapsed = 0;
  }

  function stepTDSE(nSteps = 2) {
    for (let s = 0; s < nSteps; s++) {
      // Half potential step
      for (let i = 0; i < N; i++) {
        const r = psiRe[i];
        const im = psiIm[i];
        psiRe[i] = r * expVRe[i] - im * expVIm[i];
        psiIm[i] = r * expVIm[i] + im * expVRe[i];
      }
      // Kinetic step in momentum space
      fftInPlace(psiRe, psiIm, false);
      for (let i = 0; i < N; i++) {
        const r = psiRe[i];
        const im = psiIm[i];
        psiRe[i] = r * expTRe[i] - im * expTIm[i];
        psiIm[i] = r * expTIm[i] + im * expTRe[i];
      }
      fftInPlace(psiRe, psiIm, true);
      // Half potential step
      for (let i = 0; i < N; i++) {
        const r = psiRe[i];
        const im = psiIm[i];
        psiRe[i] = r * expVRe[i] - im * expVIm[i];
        psiIm[i] = r * expVIm[i] + im * expVRe[i];
      }
      stepsElapsed++;
    }
    // Auto-loop gracefully before periodic wrap-around hits edges
    if (stepsElapsed > 420) {
      resetSimulation();
    }
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (running) stepTDSE(2);

    const padL = 24;
    const padR = 24;
    const baseY = h - 42;
    const plotW = w - padL - padR;
    const plotH = h - 72;

    const xToPx = (xv) => padL + ((xv - xMin) / (xMax - xMin)) * plotW;

    // Subtle grid lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const gy = baseY - (g / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(w - padR, gy);
      ctx.stroke();
    }

    // Potential barrier V(x) shaded block
    const v0 = parseFloat(v0Slider.value);
    const k0 = parseFloat(k0Slider.value);
    const eKin = 0.5 * k0 * k0;
    const maxEnergyScale = 15.0;

    if (v0 > 0) {
      const bx1 = xToPx(barrierLeft);
      const bx2 = xToPx(barrierRight);
      const bh = Math.min(plotH, (v0 / maxEnergyScale) * plotH);
      ctx.fillStyle = "rgba(251, 191, 36, 0.16)";
      ctx.fillRect(bx1, baseY - bh, Math.max(4, bx2 - bx1), bh);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.8)";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx1, baseY - bh, Math.max(4, bx2 - bx1), bh);

      ctx.fillStyle = "#fcd34d";
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(`V₀=${v0.toFixed(1)}`, (bx1 + bx2) / 2, Math.max(22, baseY - bh - 8));
    }

    // Kinetic energy reference line
    const eY = baseY - Math.min(plotH, (eKin / maxEnergyScale) * plotH);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.32)";
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, eY);
    ctx.lineTo(w - padR, eY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(125, 211, 252, 0.8)";
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(`E_kin = ${eKin.toFixed(2)}`, padL + 6, eY - 5);

    // Compute metrics & plot |psi|^2 and Re(psi)
    let norm = 0;
    let reflected = 0;
    let transmitted = 0;

    // Fill area under |psi(x,t)|^2
    ctx.beginPath();
    ctx.moveTo(padL, baseY);
    const probScale = plotH * 2.7;
    for (let i = 0; i < N; i++) {
      const p = psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i];
      norm += p * dx;
      if (x[i] < barrierLeft) reflected += p * dx;
      else if (x[i] > barrierRight) transmitted += p * dx;
      const px = xToPx(x[i]);
      const py = baseY - Math.min(plotH, p * probScale);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(w - padR, baseY);
    ctx.closePath();

    const fillGrad = ctx.createLinearGradient(padL, 0, w - padR, 0);
    fillGrad.addColorStop(0, "rgba(56, 189, 248, 0.34)");
    fillGrad.addColorStop(0.5, "rgba(167, 139, 250, 0.34)");
    fillGrad.addColorStop(1, "rgba(52, 211, 153, 0.38)");
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Stroke |psi|^2 envelope
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const p = psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i];
      const px = xToPx(x[i]);
      const py = baseY - Math.min(plotH, p * probScale);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Overlay real part Re(psi) to show quantum phase oscillations
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const px = xToPx(x[i]);
      const py = baseY - 46 - psiRe[i] * 58;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "rgba(192, 132, 252, 0.55)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Legend & x-axis
    ctx.fillStyle = "#94a3b8";
    ctx.font = '600 11px "Inter", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("Reflected Region (x < 0)", padL + 8, h - 14);
    ctx.textAlign = "center";
    ctx.fillText("Blue Fill: |ψ(x,t)|² Probability Density   ·   Violet Wave: Re(ψ)", w / 2, h - 14);
    ctx.textAlign = "right";
    ctx.fillStyle = "#6ee7b7";
    ctx.fillText("Tunneled / Transmitted Region (x > 0)", w - padR - 8, h - 14);

    rEl.textContent = `${(reflected * 100).toFixed(1)}%`;
    tEl.textContent = `${(transmitted * 100).toFixed(1)}%`;
    normEl.textContent = norm.toFixed(4);

    requestAnimationFrame(draw);
  }

  v0Slider.addEventListener("input", resetSimulation);
  wSlider.addEventListener("input", resetSimulation);
  k0Slider.addEventListener("input", resetSimulation);
  resetBtn.addEventListener("click", resetSimulation);
  playBtn.addEventListener("click", () => {
    running = !running;
    playBtn.textContent = running ? "Pause" : "Resume";
  });

  resetSimulation();
  draw();
}

export function initPhysicsLab() {
  initDoubleSlit();
  initQuantumTunneling();
}
