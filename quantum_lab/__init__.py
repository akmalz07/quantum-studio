"""Quantum Studio — Core Python/NumPy quantum computing & mechanics library."""

from .simulator import QuantumCircuit, GateOp, bloch_vector, entanglement_entropy
from .algorithms import (
    bell_state_circuit,
    teleportation_circuit,
    grover_circuit,
    deutsch_jozsa_circuit,
)
from .bb84 import run_bb84
from .physics import double_slit_intensity, sample_double_slit_photons, WavePacketTunneling1D

__all__ = [
    "QuantumCircuit",
    "GateOp",
    "bloch_vector",
    "entanglement_entropy",
    "bell_state_circuit",
    "teleportation_circuit",
    "grover_circuit",
    "deutsch_jozsa_circuit",
    "run_bb84",
    "double_slit_intensity",
    "sample_double_slit_photons",
    "WavePacketTunneling1D",
]
