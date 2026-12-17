/**
 * Interactive BB84 Quantum Key Distribution (QKD) Simulator & Live Photon Channel.
 */

function stateLabel(bit, basis) {
  if (basis === "Z") return bit === 0 ? "|0⟩ (↑)" : "|1⟩ (→)";
  return bit === 0 ? "|+⟩ (↗)" : "|−⟩ (↖)";
}

function simulateBB84(nQubits, eveRate) {
  const bases = ["Z", "X"];
  const rows = [];
  const siftedAlice = [];
  const siftedBob = [];
  let errors = 0;

  for (let i = 0; i < nQubits; i++) {
    const aBit = Math.random() < 0.5 ? 0 : 1;
    const aBasis = bases[Math.random() < 0.5 ? 0 : 1];

    let curBit = aBit;
    let curBasis = aBasis;

    const eveIntercepted = Math.random() < eveRate;
    let eveBasis = null;
    let eveBit = null;
    if (eveIntercepted) {
      eveBasis = bases[Math.random() < 0.5 ? 0 : 1];
      eveBit = eveBasis === curBasis ? curBit : Math.random() < 0.5 ? 0 : 1;
      curBit = eveBit;
      curBasis = eveBasis;
    }

    const bBasis = bases[Math.random() < 0.5 ? 0 : 1];
    const bBit = bBasis === curBasis ? curBit : Math.random() < 0.5 ? 0 : 1;

    const match = aBasis === bBasis;
    const bitError = match && aBit !== bBit;
    if (match) {
      siftedAlice.push(aBit);
      siftedBob.push(bBit);
      if (bitError) errors++;
    }

    rows.push({
      index: i + 1,
      aBit,
      aBasis,
      label: stateLabel(aBit, aBasis),
      eveIntercepted,
      eveBasis,
      eveBit,
      bBasis,
      bBit,
      match,
      bitError,
    });
  }

  const qber = siftedAlice.length > 0 ? errors / siftedAlice.length : 0;
  return {
    rows,
    siftedAlice: siftedAlice.join(""),
    siftedBob: siftedBob.join(""),
    siftedLen: siftedAlice.length,
    errors,
    qber,
    detected: qber > 0.11,
  };
}

export function initBB84Lab() {
  const nSlider = document.getElementById("bb84-n");
  const nVal = document.getElementById("bb84-n-val");
  const eveSlider = document.getElementById("bb84-eve");
  const eveVal = document.getElementById("bb84-eve-val");
  const banner = document.getElementById("bb84-security-banner");
  const statusTitle = document.getElementById("bb84-status-title");
  const statusSub = document.getElementById("bb84-status-sub");
  const siftedLenEl = document.getElementById("bb84-sifted-len");
  const errorsEl = document.getElementById("bb84-errors");
  const qberEl = document.getElementById("bb84-qber");
  const qberFill = document.getElementById("bb84-qber-fill");
  const keysEl = document.getElementById("bb84-keys");
  const tbody = document.getElementById("bb84-tbody");
  const canvas = document.getElementById("bb84-canvas");
  const ctx = canvas.getContext("2d");

  let lastResult = null;
  let flyingPhotons = [];

  function runProtocol() {
    const n = parseInt(nSlider.value, 10);
    const eveRate = parseInt(eveSlider.value, 10) / 100;
    lastResult = simulateBB84(n, eveRate);

    // Update metrics
    siftedLenEl.textContent = `${lastResult.siftedLen} bits`;
    errorsEl.textContent = String(lastResult.errors);
    const pct = lastResult.qber * 100;
    qberEl.textContent = `${pct.toFixed(1)}%`;
    qberFill.style.width = `${Math.min(100, pct * 2)}%`;
    qberFill.classList.toggle("danger", lastResult.detected);

    banner.classList.toggle("alert", lastResult.detected);
    if (lastResult.detected) {
      statusTitle.textContent = "EAVESDROPPER DETECTED — ABORT KEY";
      statusSub.textContent = `QBER ${pct.toFixed(1)}% exceeds 11% Shor-Preskill bound!`;
    } else {
      statusTitle.textContent = "CHANNEL SECURE — KEY ESTABLISHED";
      statusSub.textContent = `QBER ${pct.toFixed(1)}% is safely below 11% bound.`;
    }

    keysEl.textContent =
      lastResult.siftedLen > 0
        ? `Alice: ${lastResult.siftedAlice}  |  Bob: ${lastResult.siftedBob}`
        : "No basis matches.";

    // Render table
    tbody.innerHTML = "";
    for (const r of lastResult.rows) {
      const tr = document.createElement("tr");
      if (r.bitError) tr.className = "row-error";
      else if (r.match) tr.className = "row-match";

      const eveCell = r.eveIntercepted
        ? `<span style="color:#fda4af">YES (${r.eveBasis}:${r.eveBit})</span>`
        : `<span class="muted">—</span>`;
      const outcomeCell = !r.match
        ? `<span class="muted">Discard</span>`
        : r.bitError
        ? `<span style="color:#fb7185;font-weight:700">ERROR!</span>`
        : `<span style="color:#34d399;font-weight:700">KEEP (${r.aBit})</span>`;

      tr.innerHTML = `
        <td>${r.index}</td>
        <td>${r.aBit}</td>
        <td>${r.aBasis === "Z" ? "Z (+)" : "X (×)"}</td>
        <td>${r.label}</td>
        <td>${eveCell}</td>
        <td>${r.bBasis === "Z" ? "Z (+)" : "X (×)"}</td>
        <td>${r.bBit}</td>
        <td>${outcomeCell}</td>
      `;
      tbody.appendChild(tr);
    }

    // Spawn animated photons along the fiber channel
    flyingPhotons = lastResult.rows.slice(0, 20).map((r, idx) => ({
      row: r,
      progress: -idx * 0.14,
      speed: 0.0085,
    }));
  }

  function drawChannel() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const aliceX = 110;
    const eveX = w / 2;
    const bobX = w - 110;
    const midY = h / 2;
    const eveActive = parseInt(eveSlider.value, 10) > 0;

    // Quantum fiber optic cable
    const fiberGrad = ctx.createLinearGradient(aliceX, midY, bobX, midY);
    fiberGrad.addColorStop(0, "rgba(56, 189, 248, 0.5)");
    fiberGrad.addColorStop(0.5, eveActive ? "rgba(251, 113, 133, 0.65)" : "rgba(167, 139, 250, 0.5)");
    fiberGrad.addColorStop(1, "rgba(52, 211, 153, 0.5)");
    ctx.strokeStyle = fiberGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(aliceX, midY);
    ctx.lineTo(bobX, midY);
    ctx.stroke();

    // Subtle channel glow
    ctx.strokeStyle = "rgba(56, 189, 248, 0.12)";
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(aliceX, midY);
    ctx.lineTo(bobX, midY);
    ctx.stroke();

    // Nodes: Alice, Eve, Bob
    const drawNode = (x, label, sub, color, dashed = false) => {
      ctx.save();
      ctx.fillStyle = "#0e172a";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.roundRect(x - 56, midY - 46, 112, 92, 14);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = color;
      ctx.font = '700 15px "Inter", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(label, x, midY - 8);

      ctx.fillStyle = "#94a3b8";
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(sub, x, midY + 16);
      ctx.restore();
    };

    drawNode(aliceX, "ALICE", "Photon TX", "#38bdf8");
    drawNode(
      eveX,
      "EVE",
      eveActive ? `Intercept ${eveSlider.value}%` : "Inactive",
      eveActive ? "#fb7185" : "rgba(148,163,184,0.35)",
      !eveActive
    );
    drawNode(bobX, "BOB", "Detector RX", "#34d399");

    // Animate photons
    for (const p of flyingPhotons) {
      p.progress += p.speed;
      if (p.progress > 1.35) p.progress = -0.35;
      if (p.progress < 0 || p.progress > 1) continue;

      const x = aliceX + 56 + p.progress * (bobX - aliceX - 112);
      const disturbed = p.row.eveIntercepted && p.progress > 0.5;
      const color = disturbed ? "#fb7185" : p.row.aBasis === "Z" ? "#38bdf8" : "#c084fc";

      // Photon wave packet halo
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(x, midY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Polarization vector inside photon
      const basis = disturbed ? p.row.eveBasis : p.row.aBasis;
      const bit = disturbed ? p.row.eveBit : p.row.aBit;
      let angle = 0;
      if (basis === "Z") angle = bit === 0 ? -Math.PI / 2 : 0;
      else angle = bit === 0 ? -Math.PI / 4 : (-3 * Math.PI) / 4;

      ctx.strokeStyle = "#040814";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(angle) * 6, midY - Math.sin(angle) * 6);
      ctx.lineTo(x + Math.cos(angle) * 6, midY + Math.sin(angle) * 6);
      ctx.stroke();

      // Eve flash ring when crossing center
      if (p.row.eveIntercepted && Math.abs(p.progress - 0.5) < 0.05) {
        ctx.strokeStyle = "rgba(251, 113, 133, 0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(eveX, midY, 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    requestAnimationFrame(drawChannel);
  }

  nSlider.addEventListener("input", () => {
    nVal.textContent = nSlider.value;
    runProtocol();
  });
  eveSlider.addEventListener("input", () => {
    eveVal.textContent = `${eveSlider.value}%`;
    runProtocol();
  });
  document.getElementById("btn-bb84-run").addEventListener("click", runProtocol);
  document.getElementById("btn-bb84-no-eve").addEventListener("click", () => {
    eveSlider.value = "0";
    eveVal.textContent = "0%";
    runProtocol();
  });
  document.getElementById("btn-bb84-full-eve").addEventListener("click", () => {
    eveSlider.value = "100";
    eveVal.textContent = "100%";
    runProtocol();
  });

  runProtocol();
  drawChannel();
}
