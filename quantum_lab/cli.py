"""Interactive CLI showcase for Quantum Studio (`python -m quantum_lab.cli`)."""

from __future__ import annotations

import math
from .algorithms import (
    bell_state_circuit,
    deutsch_jozsa_circuit,
    grover_circuit,
    verify_teleportation,
)
from .bb84 import run_bb84
from .physics import WavePacketTunneling1D, double_slit_intensity
from .simulator import bloch_vector, entanglement_entropy
import numpy as np


def run_demo() -> None:
    print("=" * 68)
    print("  QUANTUM STUDIO — Python/NumPy Simulation Suite")
    print("=" * 68)

    # 1. Bell State & Entanglement
    bell = bell_state_circuit("phi+")
    state, _ = bell.run()
    probs = bell.probabilities(state)
    bx, by, bz = bloch_vector(state, 2, 0)
    ent = entanglement_entropy(state, 2, 0)
    print("\n[1] Bell State |Phi+> = (|00> + |11>)/sqrt(2)")
    print(f"    Probabilities: |00>={probs['00']:.4f}, |11>={probs['11']:.4f}")
    print(f"    Reduced Bloch vector (q0): ({bx:.3f}, {by:.3f}, {bz:.3f})")
    print(f"    Entanglement Entropy S(rho_0): {ent:.4f} bits (max = 1.0)")

    # 2. Quantum Teleportation
    res = verify_teleportation(theta=math.pi / 3.0, phi=math.pi / 4.0)
    print("\n[2] Quantum Teleportation (theta=pi/3, phi=pi/4)")
    print(f"    Bob's reconstructed state fidelity: {res['bob_fidelity']:.6f}")

    # 3. Grover's Search
    target = "101"
    grover = grover_circuit(target=target, iterations=2)
    g_state, _ = grover.run()
    g_probs = grover.probabilities(g_state)
    print(f"\n[3] Grover's Search (3 qubits, 8 items, target=|{target}>, 2 iterations)")
    print(f"    P(|{target}>) = {g_probs[target]*100:.2f}% (vs 12.50% uniform)")

    # 4. Deutsch-Jozsa
    dj_const = deutsch_jozsa_circuit("constant_0", num_inputs=3)
    dj_bal = deutsch_jozsa_circuit("balanced", num_inputs=3)
    c_probs = dj_const.probabilities()
    b_probs = dj_bal.probabilities()
    p000_const = sum(p for k, p in c_probs.items() if k.startswith("000"))
    p000_bal = sum(p for k, p in b_probs.items() if k.startswith("000"))
    print("\n[4] Deutsch-Jozsa Algorithm (1 Oracle Query)")
    print(f"    Constant oracle -> P(inputs=000) = {p000_const:.4f} (CONSTANT)")
    print(f"    Balanced oracle -> P(inputs=000) = {p000_bal:.4f} (BALANCED)")

    # 5. BB84 QKD
    clean = run_bb84(n_qubits=256, eve_intercept_rate=0.0, seed=42)
    attacked = run_bb84(n_qubits=256, eve_intercept_rate=1.0, seed=42)
    print("\n[5] BB84 Quantum Key Distribution (256 qubits)")
    print(
        f"    No Eve  : sifted={clean['sifted_length']} bits, "
        f"QBER={clean['qber']*100:.2f}%, detected={clean['eavesdropper_detected']}"
    )
    print(
        f"    With Eve: sifted={attacked['sifted_length']} bits, "
        f"QBER={attacked['qber']*100:.2f}%, detected={attacked['eavesdropper_detected']}"
    )

    # 6. Wave Mechanics: Double-Slit & Quantum Tunneling
    y = np.linspace(-10, 10, 501)
    coh = double_slit_intensity(y, which_way_detector=False)
    incoh = double_slit_intensity(y, which_way_detector=True)
    # Check first dark fringe visibility
    tunnel = WavePacketTunneling1D(k0=3.5, barrier_height=7.0, barrier_width=1.4)
    tunnel.step(260)
    m = tunnel.metrics()
    print("\n[6] Wave Mechanics: Double-Slit & 1D Schrödinger Tunneling")
    print(
        f"    Double-slit interference zeros near minima: "
        f"coherent min={float(np.min(coh[200:300])):.4f} vs which-way min={float(np.min(incoh[200:300])):.4f}"
    )
    print(
        f"    1D Tunneling (E_kin={0.5*3.5**2:.2f} < V0=7.00): "
        f"Norm={m['norm']:.6f}, R={m['reflected']*100:.1f}%, T={m['transmitted']*100:.1f}%"
    )
    print("\nLaunch the interactive Web Studio with: python app.py\n")


if __name__ == "__main__":
    run_demo()
