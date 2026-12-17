"""Guided Quantum Algorithms: Bell States, Teleportation, Grover's Search, Deutsch-Jozsa."""

from __future__ import annotations

import math
from typing import Dict, List, Tuple
import numpy as np

from .simulator import QuantumCircuit, density_fidelity, reduced_density_matrix


def bell_state_circuit(variant: str = "phi+") -> QuantumCircuit:
    """Build one of the four maximally entangled 2-qubit Bell states.

    Variants:
        'phi+': (|00> + |11>) / sqrt(2)
        'phi-': (|00> - |11>) / sqrt(2)
        'psi+': (|01> + |10>) / sqrt(2)
        'psi-': (|01> - |10>) / sqrt(2)
    """
    variant = variant.lower()
    qc = QuantumCircuit(2, name=f"Bell State ({variant})")
    if variant in ("psi+", "psi-"):
        qc.x(1)
    if variant in ("phi-", "psi-"):
        qc.x(0)
    qc.h(0)
    qc.cx(0, 1)
    return qc


def teleportation_circuit(theta: float = math.pi / 3.0, phi: float = math.pi / 4.0) -> Tuple[QuantumCircuit, np.ndarray]:
    """3-qubit Quantum Teleportation using the principle of deferred measurement.

    Qubit 0: Alice's message qubit prepared in |psi> = cos(theta/2)|0> + e^{i phi} sin(theta/2)|1>
    Qubit 1: Alice's half of the shared Bell pair
    Qubit 2: Bob's half of the shared Bell pair (receives exact |psi> at the end)

    Returns:
        (circuit, expected_single_qubit_state)
    """
    qc = QuantumCircuit(3, name="Quantum Teleportation")
    # 1. Prepare arbitrary message state |psi> on q0
    qc.ry(0, theta)
    qc.rz(0, phi)
    # 2. Create Bell pair between q1 (Alice) and q2 (Bob)
    qc.h(1)
    qc.cx(1, 2)
    # 3. Bell-basis interaction on Alice's qubits (q0, q1)
    qc.cx(0, 1)
    qc.h(0)
    # 4. Coherent corrections (equivalent to classical feed-forward after measurement)
    qc.cx(1, 2)
    qc.cz(0, 2)

    # Expected single-qubit state on q0 before teleportation
    prep = QuantumCircuit(1)
    prep.ry(0, theta).rz(0, phi)
    expected_psi, _ = prep.run()
    return qc, expected_psi


def verify_teleportation(theta: float = math.pi / 3.0, phi: float = math.pi / 4.0) -> Dict[str, float]:
    """Run teleportation and return Bob's fidelity with Alice's original state."""
    qc, expected_psi = teleportation_circuit(theta, phi)
    final_state, _ = qc.run()
    bob_rho = reduced_density_matrix(final_state, 3, qubit=2)
    fid = density_fidelity(bob_rho, expected_psi)
    return {
        "theta": theta,
        "phi": phi,
        "bob_fidelity": fid,
    }


def grover_circuit(target: str = "101", iterations: int = 2) -> QuantumCircuit:
    """3-qubit Grover's Search over N = 8 states.

    Optimal iteration count for N = 8 is floor((pi/4) * sqrt(8)) = 2,
    yielding ~94.53% probability on the marked target state.
    """
    n = len(target)
    if n < 2 or n > 5 or any(ch not in "01" for ch in target):
        raise ValueError("target must be a binary string of length 2..5.")
    qc = QuantumCircuit(n, name=f"Grover's Search (|{target}>)")

    # Uniform superposition
    for q in range(n):
        qc.h(q)

    for _ in range(iterations):
        # Phase Oracle: flip sign of |target>
        for q, bit in enumerate(target):
            if bit == "0":
                qc.x(q)
        qc.mcz(list(range(n - 1)), n - 1)
        for q, bit in enumerate(target):
            if bit == "0":
                qc.x(q)

        # Diffusion operator: 2|s><s| - I
        for q in range(n):
            qc.h(q)
        for q in range(n):
            qc.x(q)
        qc.mcz(list(range(n - 1)), n - 1)
        for q in range(n):
            qc.x(q)
        for q in range(n):
            qc.h(q)

    return qc


def deutsch_jozsa_circuit(oracle_type: str = "balanced", num_inputs: int = 3) -> QuantumCircuit:
    """Deutsch-Jozsa algorithm distinguishing constant vs balanced Boolean functions in 1 query.

    Args:
        oracle_type: 'constant_0', 'constant_1', or 'balanced'
        num_inputs: number of input qubits (ancilla is the last qubit)
    """
    if oracle_type not in ("constant_0", "constant_1", "balanced"):
        raise ValueError("oracle_type must be 'constant_0', 'constant_1', or 'balanced'.")
    n = num_inputs + 1
    anc = num_inputs
    qc = QuantumCircuit(n, name=f"Deutsch-Jozsa ({oracle_type})")

    # Prepare ancilla in |-> = H|1> and inputs in |+>^n
    qc.x(anc)
    for q in range(n):
        qc.h(q)

    # Oracle U_f: |x>|y> -> |x>|y xor f(x)>
    if oracle_type == "constant_1":
        qc.x(anc)
    elif oracle_type == "balanced":
        # f(x) = x_0 XOR x_1 XOR ... (exact 50/50 split of 0s and 1s)
        for q in range(num_inputs):
            qc.cx(q, anc)

    # Final Hadamards on input register
    for q in range(num_inputs):
        qc.h(q)

    return qc
