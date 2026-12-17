/**
 * Quantum Studio main entry point: tab navigation & cross-module orchestration.
 */

import { initCircuitStudio } from "./circuit-ui.js";
import { initAlgorithmsLab } from "./algorithms-ui.js";
import { initBB84Lab } from "./bb84-ui.js";
import { initPhysicsLab } from "./physics-ui.js";

function activateTab(tabId) {
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    const isTarget = btn.dataset.tab === tabId;
    btn.classList.toggle("active", isTarget);
    btn.setAttribute("aria-selected", String(isTarget));
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabId}`);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const circuitStudio = initCircuitStudio();

  initAlgorithmsLab((numQubits, ops) => {
    circuitStudio.loadCircuit(numQubits, ops);
    activateTab("circuit");
  });

  initBB84Lab();
  initPhysicsLab();

  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });
});
