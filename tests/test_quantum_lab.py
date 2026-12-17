"""Unit tests verifying mathematical correctness of Quantum Studio modules."""

import math
import unittest
import numpy as np

from quantum_lab.simulator import (
    QuantumCircuit,
    bloch_vector,
    entanglement_entropy,
    state_fidelity,
)
from quantum_lab.algorithms import (
    bell_state_circuit,
    deutsch_jozsa_circuit,
    grover_circuit,
    verify_teleportation,
)
from quantum_lab.bb84 import run_bb84
from quantum_lab.physics import WavePacketTunneling1D, double_slit_intensity


class TestQuantumSimulator(unittest.TestCase):
    def test_single_qubit_bloch_cardinals(self) -> None:
        # |0> -> (0, 0, 1)
        qc = QuantumCircuit(1)
        s, _ = qc.run()
        self.assertEqual(bloch_vector(s, 1, 0), (0.0, 0.0, 1.0))

        # |1> -> (0, 0, -1)
        s, _ = QuantumCircuit(1).x(0).run()
        self.assertEqual(bloch_vector(s, 1, 0), (0.0, 0.0, -1.0))

        # |+> = H|0> -> (1, 0, 0)
        s, _ = QuantumCircuit(1).h(0).run()
        bx, by, bz = bloch_vector(s, 1, 0)
        self.assertAlmostEqual(bx, 1.0, places=6)
        self.assertAlmostEqual(by, 0.0, places=6)
        self.assertAlmostEqual(bz, 0.0, places=6)

        # |+i> = S H|0> -> (0, 1, 0)
        s, _ = QuantumCircuit(1).h(0).s(0).run()
        bx, by, bz = bloch_vector(s, 1, 0)
        self.assertAlmostEqual(bx, 0.0, places=6)
        self.assertAlmostEqual(by, 1.0, places=6)
        self.assertAlmostEqual(bz, 0.0, places=6)

    def test_bell_state_entanglement(self) -> None:
        qc = bell_state_circuit("phi+")
        state, _ = qc.run()
        probs = qc.probabilities(state)
        self.assertAlmostEqual(probs["00"], 0.5, places=6)
        self.assertAlmostEqual(probs["11"], 0.5, places=6)
        self.assertAlmostEqual(probs["01"], 0.0, places=6)
        # Reduced Bloch vector sits at origin for maximally entangled state
        self.assertEqual(bloch_vector(state, 2, 0), (0.0, 0.0, 0.0))
        self.assertAlmostEqual(entanglement_entropy(state, 2, 0), 1.0, places=6)

    def test_swap_and_toffoli(self) -> None:
        qc = QuantumCircuit(3).x(0).swap(0, 2)
        probs = qc.probabilities()
        self.assertAlmostEqual(probs["001"], 1.0, places=6)

        tof = QuantumCircuit(3).x(0).x(1).ccx(0, 1, 2)
        self.assertAlmostEqual(tof.probabilities()["111"], 1.0, places=6)

    def test_gate_unitarity_reversibility(self) -> None:
        qc = (
            QuantumCircuit(2)
            .ry(0, 1.23)
            .rz(1, 0.77)
            .cx(0, 1)
            .h(0)
            .t(1)
            # Invert
            .tdg(1)
            .h(0)
            .cx(0, 1)
            .rz(1, -0.77)
            .ry(0, -1.23)
        )
        state, _ = qc.run()
        expected = np.array([1, 0, 0, 0], dtype=np.complex128)
        self.assertAlmostEqual(state_fidelity(state, expected), 1.0, places=6)


class TestQuantumAlgorithms(unittest.TestCase):
    def test_teleportation_exact_fidelity(self) -> None:
        for theta, phi in [(0.7, 1.1), (math.pi / 2, math.pi), (2.3, -0.4)]:
            res = verify_teleportation(theta=theta, phi=phi)
            self.assertAlmostEqual(res["bob_fidelity"], 1.0, places=6)

    def test_grover_amplification(self) -> None:
        for target in ("000", "101", "110"):
            qc = grover_circuit(target=target, iterations=2)
            probs = qc.probabilities()
            # Theoretical exact probability for N=8, k=2 is 121/128 = 0.9453125
            self.assertAlmostEqual(probs[target], 121.0 / 128.0, places=6)

    def test_deutsch_jozsa(self) -> None:
        for oracle, expect_zero in [("constant_0", 1.0), ("constant_1", 1.0), ("balanced", 0.0)]:
            qc = deutsch_jozsa_circuit(oracle, num_inputs=3)
            probs = qc.probabilities()
            p000 = sum(p for k, p in probs.items() if k.startswith("000"))
            self.assertAlmostEqual(p000, expect_zero, places=6)


class TestBB84(unittest.TestCase):
    def test_bb84_without_eve_zero_qber(self) -> None:
        res = run_bb84(n_qubits=400, eve_intercept_rate=0.0, seed=123)
        self.assertEqual(res["error_count"], 0)
        self.assertEqual(res["qber"], 0.0)
        self.assertFalse(res["eavesdropper_detected"])
        self.assertEqual(res["alice_sifted_key"], res["bob_sifted_key"])

    def test_bb84_with_eve_detects_eavesdropper(self) -> None:
        res = run_bb84(n_qubits=800, eve_intercept_rate=1.0, seed=123)
        # Expected QBER ~ 0.25
        self.assertGreater(res["qber"], 0.18)
        self.assertLess(res["qber"], 0.32)
        self.assertTrue(res["eavesdropper_detected"])


class TestQuantumPhysics(unittest.TestCase):
    def test_double_slit_collapse(self) -> None:
        y = np.linspace(-6.0, 6.0, 1001)
        coh = double_slit_intensity(y, which_way_detector=False)
        incoh = double_slit_intensity(y, which_way_detector=True)
        # First destructive interference fringe occurs near y = +/- 1.625
        mask = np.abs(y) <= 2.5
        self.assertLess(float(np.min(coh[mask])), 1e-3)
        # Which-way detector removes interference fringes inside central diffraction lobe
        self.assertGreater(float(np.min(incoh[mask])), 0.5)

    def test_schrodinger_tunneling_conservation_and_penetration(self) -> None:
        sim = WavePacketTunneling1D(
            n_grid=512,
            k0=3.5,           # E_kin = 6.125 < V0 = 7.0 (classically forbidden!)
            barrier_height=7.0,
            barrier_width=1.4,
            dt=0.02,
        )
        initial_norm = sim.metrics()["norm"]
        self.assertAlmostEqual(initial_norm, 1.0, places=6)

        sim.step(260)
        m = sim.metrics()
        # Unitary evolution strictly preserves probability norm
        self.assertAlmostEqual(m["norm"], 1.0, places=5)
        # Quantum tunneling produces non-zero transmission even though E_kin < V0
        self.assertGreater(m["transmitted"], 0.05)
        self.assertGreater(m["reflected"], 0.20)


if __name__ == "__main__":
    unittest.main(verbosity=2)
