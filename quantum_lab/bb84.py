"""BB84 Quantum Key Distribution (QKD) protocol simulator with optional Eve eavesdropping."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional
import numpy as np


@dataclass
class BB84Transmission:
    index: int
    alice_bit: int
    alice_basis: str  # "Z" (+) or "X" (x)
    state_label: str  # "|0>", "|1>", "|+>", "|->"
    eve_intercepted: bool
    eve_basis: Optional[str]
    eve_bit: Optional[int]
    bob_basis: str
    bob_bit: int
    basis_match: bool
    bit_error: bool


def _state_label(bit: int, basis: str) -> str:
    if basis == "Z":
        return "|0>" if bit == 0 else "|1>"
    return "|+>" if bit == 0 else "|->"


def run_bb84(
    n_qubits: int = 64,
    eve_intercept_rate: float = 0.0,
    qber_threshold: float = 0.11,
    seed: Optional[int] = None,
) -> Dict[str, object]:
    """Simulate a full BB84 Quantum Key Distribution exchange.

    Args:
        n_qubits: Number of photonic qubits sent by Alice.
        eve_intercept_rate: Fraction of qubits [0.0, 1.0] Eve intercepts & resends.
        qber_threshold: QBER above which Alice & Bob abort (default 11% Shor-Preskill bound).
        seed: Optional RNG seed for reproducibility.

    Returns:
        Dictionary containing detailed transmission records, sifted key, QBER,
        and whether an eavesdropper was detected.
    """
    if n_qubits < 4:
        raise ValueError("n_qubits must be at least 4.")
    if not (0.0 <= eve_intercept_rate <= 1.0):
        raise ValueError("eve_intercept_rate must be in [0.0, 1.0].")

    rng = np.random.default_rng(seed)
    bases = ("Z", "X")

    records: List[dict] = []
    sifted_alice: List[int] = []
    sifted_bob: List[int] = []
    error_count = 0

    for idx in range(n_qubits):
        a_bit = int(rng.integers(0, 2))
        a_basis = bases[int(rng.integers(0, 2))]

        # Travelling qubit state (bit, basis)
        curr_bit, curr_basis = a_bit, a_basis

        # Optional Eve intercept-resend attack
        eve_intercepted = bool(rng.random() < eve_intercept_rate)
        eve_basis: Optional[str] = None
        eve_bit: Optional[int] = None
        if eve_intercepted:
            eve_basis = bases[int(rng.integers(0, 2))]
            if eve_basis == curr_basis:
                eve_bit = curr_bit
            else:
                eve_bit = int(rng.integers(0, 2))
            # Eve resends the collapsed state in her basis
            curr_bit, curr_basis = eve_bit, eve_basis

        # Bob measures in a random basis
        b_basis = bases[int(rng.integers(0, 2))]
        if b_basis == curr_basis:
            b_bit = curr_bit
        else:
            b_bit = int(rng.integers(0, 2))

        basis_match = a_basis == b_basis
        bit_error = basis_match and (a_bit != b_bit)
        if basis_match:
            sifted_alice.append(a_bit)
            sifted_bob.append(b_bit)
            if bit_error:
                error_count += 1

        records.append(
            {
                "index": idx,
                "alice_bit": a_bit,
                "alice_basis": a_basis,
                "state_label": _state_label(a_bit, a_basis),
                "eve_intercepted": eve_intercepted,
                "eve_basis": eve_basis,
                "eve_bit": eve_bit,
                "bob_basis": b_basis,
                "bob_bit": b_bit,
                "basis_match": basis_match,
                "bit_error": bit_error,
            }
        )

    sifted_len = len(sifted_alice)
    qber = (error_count / sifted_len) if sifted_len > 0 else 0.0
    eavesdropper_detected = qber > qber_threshold

    return {
        "n_qubits": n_qubits,
        "eve_intercept_rate": eve_intercept_rate,
        "sifted_length": sifted_len,
        "error_count": error_count,
        "qber": qber,
        "qber_threshold": qber_threshold,
        "eavesdropper_detected": eavesdropper_detected,
        "alice_sifted_key": "".join(str(b) for b in sifted_alice),
        "bob_sifted_key": "".join(str(b) for b in sifted_bob),
        "transmissions": records,
    }
