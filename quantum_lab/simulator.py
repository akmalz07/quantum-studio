"""Exact N-qubit statevector simulator with Bloch vectors & entanglement metrics.

Convention:
    Big-endian qubit ordering: qubit 0 is the most-significant bit of the
    computational basis index, so |q0 q1 ... q_{n-1}> maps directly to binary
    strings read left-to-right.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import math
from typing import Dict, List, Optional, Sequence, Tuple
import numpy as np


# Single-qubit standard gate matrices
GATE_I = np.array([[1, 0], [0, 1]], dtype=np.complex128)
GATE_X = np.array([[0, 1], [1, 0]], dtype=np.complex128)
GATE_Y = np.array([[0, -1j], [1j, 0]], dtype=np.complex128)
GATE_Z = np.array([[1, 0], [0, -1]], dtype=np.complex128)
GATE_H = (1.0 / math.sqrt(2.0)) * np.array([[1, 1], [1, -1]], dtype=np.complex128)
GATE_S = np.array([[1, 0], [0, 1j]], dtype=np.complex128)
GATE_SDG = np.array([[1, 0], [0, -1j]], dtype=np.complex128)
GATE_T = np.array([[1, 0], [0, np.exp(1j * math.pi / 4.0)]], dtype=np.complex128)
GATE_TDG = np.array([[1, 0], [0, np.exp(-1j * math.pi / 4.0)]], dtype=np.complex128)

SINGLE_QUBIT_GATES: Dict[str, np.ndarray] = {
    "I": GATE_I,
    "X": GATE_X,
    "Y": GATE_Y,
    "Z": GATE_Z,
    "H": GATE_H,
    "S": GATE_S,
    "SDG": GATE_SDG,
    "T": GATE_T,
    "TDG": GATE_TDG,
}


def rx_matrix(theta: float) -> np.ndarray:
    c = math.cos(theta / 2.0)
    s = math.sin(theta / 2.0)
    return np.array([[c, -1j * s], [-1j * s, c]], dtype=np.complex128)


def ry_matrix(theta: float) -> np.ndarray:
    c = math.cos(theta / 2.0)
    s = math.sin(theta / 2.0)
    return np.array([[c, -s], [s, c]], dtype=np.complex128)


def rz_matrix(theta: float) -> np.ndarray:
    return np.array(
        [[np.exp(-0.5j * theta), 0.0], [0.0, np.exp(0.5j * theta)]],
        dtype=np.complex128,
    )


@dataclass(frozen=True)
class GateOp:
    """A single gate operation in a quantum circuit."""

    name: str
    targets: Tuple[int, ...]
    controls: Tuple[int, ...] = ()
    params: Tuple[float, ...] = ()
    label: str = ""

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "targets": list(self.targets),
            "controls": list(self.controls),
            "params": list(self.params),
            "label": self.label or self.name,
        }


def reduced_density_matrix(state: np.ndarray, num_qubits: int, qubit: int) -> np.ndarray:
    """Compute the 2x2 reduced density matrix rho_k by tracing out all other qubits."""
    if not (0 <= qubit < num_qubits):
        raise ValueError(f"Qubit index {qubit} out of range for {num_qubits} qubits.")
    tensor = state.reshape((2,) * num_qubits)
    axes_to_trace = tuple(i for i in range(num_qubits) if i != qubit)
    rho = np.tensordot(tensor, tensor.conj(), axes=(axes_to_trace, axes_to_trace))
    return rho


def bloch_vector(state: np.ndarray, num_qubits: int, qubit: int = 0) -> Tuple[float, float, float]:
    """Return the Bloch sphere coordinates (x, y, z) of a single qubit's reduced state."""
    rho = reduced_density_matrix(state, num_qubits, qubit)
    x = float(np.real(rho[0, 1] + rho[1, 0]))
    y = float(np.real(1j * (rho[0, 1] - rho[1, 0])))
    z = float(np.real(rho[0, 0] - rho[1, 1]))
    # Clean numerical dust near 0
    return (
        0.0 if abs(x) < 1e-12 else x,
        0.0 if abs(y) < 1e-12 else y,
        0.0 if abs(z) < 1e-12 else z,
    )


def entanglement_entropy(state: np.ndarray, num_qubits: int, qubit: int = 0) -> float:
    """Von Neumann entropy S(rho_k) in bits (0 = separable, 1 = maximally entangled)."""
    x, y, z = bloch_vector(state, num_qubits, qubit)
    r = min(1.0, math.sqrt(x * x + y * y + z * z))
    l1 = 0.5 * (1.0 + r)
    l2 = 0.5 * (1.0 - r)
    entropy = 0.0
    for lam in (l1, l2):
        if lam > 1e-15:
            entropy -= lam * math.log2(lam)
    return max(0.0, entropy)


def state_fidelity(state_a: np.ndarray, state_b: np.ndarray) -> float:
    """Compute |<a|b>|^2 fidelity between two pure statevectors."""
    overlap = np.vdot(state_a, state_b)
    return float(np.abs(overlap) ** 2)


def density_fidelity(rho: np.ndarray, pure_state: np.ndarray) -> float:
    """Compute <psi|rho|psi> fidelity between a 2x2 density matrix and a pure state."""
    psi = np.asarray(pure_state, dtype=np.complex128)
    val = np.vdot(psi, rho @ psi)
    return float(np.real(val))


class QuantumCircuit:
    """N-qubit gate-based quantum circuit and exact statevector simulator."""

    def __init__(self, num_qubits: int, name: str = "Circuit") -> None:
        if num_qubits < 1 or num_qubits > 12:
            raise ValueError("num_qubits must be between 1 and 12.")
        self.num_qubits = num_qubits
        self.name = name
        self.ops: List[GateOp] = []

    def _check_qubits(self, *qubits: int) -> None:
        seen = set()
        for q in qubits:
            if not (0 <= q < self.num_qubits):
                raise ValueError(f"Qubit {q} out of range [0, {self.num_qubits - 1}].")
            if q in seen:
                raise ValueError(f"Duplicate qubit index {q} in gate.")
            seen.add(q)

    # Single-qubit gates
    def i(self, q: int) -> "QuantumCircuit":
        return self._add_single("I", q)

    def x(self, q: int) -> "QuantumCircuit":
        return self._add_single("X", q)

    def y(self, q: int) -> "QuantumCircuit":
        return self._add_single("Y", q)

    def z(self, q: int) -> "QuantumCircuit":
        return self._add_single("Z", q)

    def h(self, q: int) -> "QuantumCircuit":
        return self._add_single("H", q)

    def s(self, q: int) -> "QuantumCircuit":
        return self._add_single("S", q)

    def sdg(self, q: int) -> "QuantumCircuit":
        return self._add_single("SDG", q)

    def t(self, q: int) -> "QuantumCircuit":
        return self._add_single("T", q)

    def tdg(self, q: int) -> "QuantumCircuit":
        return self._add_single("TDG", q)

    def rx(self, q: int, theta: float) -> "QuantumCircuit":
        self._check_qubits(q)
        self.ops.append(GateOp("RX", (q,), (), (float(theta),), f"Rx({theta:.2f})"))
        return self

    def ry(self, q: int, theta: float) -> "QuantumCircuit":
        self._check_qubits(q)
        self.ops.append(GateOp("RY", (q,), (), (float(theta),), f"Ry({theta:.2f})"))
        return self

    def rz(self, q: int, theta: float) -> "QuantumCircuit":
        self._check_qubits(q)
        self.ops.append(GateOp("RZ", (q,), (), (float(theta),), f"Rz({theta:.2f})"))
        return self

    # Multi-qubit gates
    def cx(self, control: int, target: int) -> "QuantumCircuit":
        self._check_qubits(control, target)
        self.ops.append(GateOp("CNOT", (target,), (control,), (), "CNOT"))
        return self

    cnot = cx

    def cz(self, control: int, target: int) -> "QuantumCircuit":
        self._check_qubits(control, target)
        self.ops.append(GateOp("CZ", (target,), (control,), (), "CZ"))
        return self

    def swap(self, q1: int, q2: int) -> "QuantumCircuit":
        self._check_qubits(q1, q2)
        self.ops.append(GateOp("SWAP", (q1, q2), (), (), "SWAP"))
        return self

    def ccx(self, c1: int, c2: int, target: int) -> "QuantumCircuit":
        self._check_qubits(c1, c2, target)
        self.ops.append(GateOp("CCX", (target,), (c1, c2), (), "Toffoli"))
        return self

    def mcz(self, controls: Sequence[int], target: int) -> "QuantumCircuit":
        self._check_qubits(*controls, target)
        self.ops.append(GateOp("MCZ", (target,), tuple(controls), (), "MCZ"))
        return self

    def _add_single(self, name: str, q: int) -> "QuantumCircuit":
        self._check_qubits(q)
        self.ops.append(GateOp(name, (q,), (), (), name))
        return self

    def _apply_op(self, state: np.ndarray, op: GateOp) -> np.ndarray:
        n = self.num_qubits
        if op.name in SINGLE_QUBIT_GATES or op.name in ("RX", "RY", "RZ"):
            if op.name == "RX":
                mat = rx_matrix(op.params[0])
            elif op.name == "RY":
                mat = ry_matrix(op.params[0])
            elif op.name == "RZ":
                mat = rz_matrix(op.params[0])
            else:
                mat = SINGLE_QUBIT_GATES[op.name]
            target = op.targets[0]
            tensor = state.reshape((2,) * n)
            updated = np.tensordot(mat, tensor, axes=([1], [target]))
            updated = np.moveaxis(updated, 0, target)
            return updated.reshape(1 << n)

        if op.name == "SWAP":
            q1, q2 = op.targets
            tensor = state.reshape((2,) * n)
            return np.swapaxes(tensor, q1, q2).reshape(1 << n).copy()

        if op.name in ("CNOT", "CCX"):
            target = op.targets[0]
            tensor = state.reshape((2,) * n).copy()
            slicer = [slice(None)] * n
            for c in op.controls:
                slicer[c] = 1
            sub = tensor[tuple(slicer)]
            # Find position of target in the sliced sub-tensor
            reduced_target = target - sum(1 for c in op.controls if c < target)
            tensor[tuple(slicer)] = np.flip(sub, axis=reduced_target)
            return tensor.reshape(1 << n)

        if op.name in ("CZ", "MCZ"):
            tensor = state.reshape((2,) * n).copy()
            slicer = [slice(None)] * n
            for c in op.controls:
                slicer[c] = 1
            slicer[op.targets[0]] = 1
            tensor[tuple(slicer)] *= -1.0
            return tensor.reshape(1 << n)

        raise ValueError(f"Unsupported gate: {op.name}")

    def run(
        self,
        initial_state: Optional[np.ndarray] = None,
        record_steps: bool = False,
    ) -> Tuple[np.ndarray, List[np.ndarray]]:
        """Execute circuit and return final statevector (and optional step history)."""
        dim = 1 << self.num_qubits
        if initial_state is None:
            state = np.zeros(dim, dtype=np.complex128)
            state[0] = 1.0 + 0.0j
        else:
            state = np.asarray(initial_state, dtype=np.complex128).copy()
            if state.shape != (dim,):
                raise ValueError(f"Expected statevector of length {dim}, got {state.shape}.")
            norm = np.linalg.norm(state)
            if norm == 0:
                raise ValueError("Initial statevector cannot be zero.")
            state /= norm

        history: List[np.ndarray] = [state.copy()] if record_steps else []
        for op in self.ops:
            state = self._apply_op(state, op)
            if record_steps:
                history.append(state.copy())
        return state, history

    def probabilities(self, state: Optional[np.ndarray] = None) -> Dict[str, float]:
        """Return computational basis measurement probabilities as {bitstring: prob}."""
        if state is None:
            state, _ = self.run()
        probs = np.abs(state) ** 2
        return {
            format(idx, f"0{self.num_qubits}b"): float(probs[idx])
            for idx in range(len(probs))
        }

    def sample(
        self,
        shots: int = 1024,
        seed: Optional[int] = None,
        state: Optional[np.ndarray] = None,
    ) -> Dict[str, int]:
        """Sample measurement outcomes in the computational basis."""
        if state is None:
            state, _ = self.run()
        rng = np.random.default_rng(seed)
        probs = np.abs(state) ** 2
        probs = probs / np.sum(probs)
        draws = rng.choice(len(probs), size=shots, p=probs)
        counts: Dict[str, int] = {}
        for idx in draws:
            key = format(int(idx), f"0{self.num_qubits}b")
            counts[key] = counts.get(key, 0) + 1
        return dict(sorted(counts.items()))

    def summary(self, state: Optional[np.ndarray] = None) -> dict:
        """Return a JSON-serializable snapshot of amplitudes, probs, Bloch vectors & entropy."""
        if state is None:
            state, _ = self.run()
        probs = np.abs(state) ** 2
        amplitudes = []
        for idx, amp in enumerate(state):
            amplitudes.append(
                {
                    "basis": format(idx, f"0{self.num_qubits}b"),
                    "real": round(float(np.real(amp)), 6),
                    "imag": round(float(np.imag(amp)), 6),
                    "prob": round(float(probs[idx]), 6),
                    "phase": round(float(np.angle(amp)), 6),
                }
            )
        qubits = []
        for q in range(self.num_qubits):
            bx, by, bz = bloch_vector(state, self.num_qubits, q)
            ent = entanglement_entropy(state, self.num_qubits, q)
            qubits.append(
                {
                    "qubit": q,
                    "bloch": [round(bx, 6), round(by, 6), round(bz, 6)],
                    "purity": round(0.5 * (1.0 + bx * bx + by * by + bz * bz), 6),
                    "entropy": round(ent, 6),
                }
            )
        return {
            "name": self.name,
            "num_qubits": self.num_qubits,
            "ops": [op.to_dict() for op in self.ops],
            "amplitudes": amplitudes,
            "qubits": qubits,
        }
