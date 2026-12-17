"""Quantum Wave Mechanics: Double-Slit Interference & 1D Schrödinger Tunneling."""

from __future__ import annotations

import math
from typing import Dict, Optional, Tuple
import numpy as np


def double_slit_intensity(
    screen_y: np.ndarray,
    slit_separation: float = 4.0,
    slit_width: float = 0.8,
    wavelength: float = 0.65,
    screen_distance: float = 20.0,
    which_way_detector: bool = False,
) -> np.ndarray:
    """Compute normalized Fraunhofer double-slit probability density on a screen.

    When which_way_detector=False, amplitudes from both slits interfere coherently:
        I(y) ~ cos^2(pi * d * sin(theta) / lambda) * sinc^2(a * sin(theta) / lambda)
    When which_way_detector=True, path information destroys coherence and the
    distribution collapses to the classical single-slit diffraction envelope:
        I(y) ~ sinc^2(a * sin(theta) / lambda)
    """
    y = np.asarray(screen_y, dtype=np.float64)
    sin_theta = y / np.sqrt(y * y + screen_distance * screen_distance)

    # np.sinc(u) = sin(pi * u) / (pi * u)
    diffraction = np.sinc(slit_width * sin_theta / wavelength) ** 2
    if which_way_detector:
        intensity = diffraction
    else:
        interference = np.cos(math.pi * slit_separation * sin_theta / wavelength) ** 2
        intensity = interference * diffraction

    peak = float(np.max(intensity))
    return intensity / peak if peak > 0 else intensity


def sample_double_slit_photons(
    n_photons: int = 500,
    y_min: float = -12.0,
    y_max: float = 12.0,
    slit_separation: float = 4.0,
    slit_width: float = 0.8,
    wavelength: float = 0.65,
    screen_distance: float = 20.0,
    which_way_detector: bool = False,
    seed: Optional[int] = None,
) -> np.ndarray:
    """Stochastically sample single-photon detection positions along the screen."""
    rng = np.random.default_rng(seed)
    grid = np.linspace(y_min, y_max, 2000)
    pdf = double_slit_intensity(
        grid,
        slit_separation=slit_separation,
        slit_width=slit_width,
        wavelength=wavelength,
        screen_distance=screen_distance,
        which_way_detector=which_way_detector,
    )
    probs = pdf / np.sum(pdf)
    chosen = rng.choice(grid, size=n_photons, p=probs)
    # Add sub-grid jitter for smooth continuous hits
    jitter = rng.uniform(-0.5, 0.5, size=n_photons) * ((y_max - y_min) / 2000.0)
    return chosen + jitter


class WavePacketTunneling1D:
    """Exact unitary Split-Operator FFT solver for the 1D Time-Dependent Schrödinger Equation.

    Atomic units (hbar = 1, m = 1):
        i d(psi)/dt = [ -1/2 d^2/dx^2 + V(x) ] psi(x, t)

    Conserves total probability integral(|psi(x,t)|^2 dx) = 1.0 to machine precision.
    """

    def __init__(
        self,
        n_grid: int = 512,
        x_min: float = -25.0,
        x_max: float = 25.0,
        x0: float = -10.0,
        k0: float = 3.5,
        sigma: float = 1.6,
        barrier_center: float = 0.0,
        barrier_width: float = 1.6,
        barrier_height: float = 7.0,
        dt: float = 0.02,
    ) -> None:
        self.n_grid = n_grid
        self.x = np.linspace(x_min, x_max, n_grid, endpoint=False)
        self.dx = float(self.x[1] - self.x[0])
        self.dt = dt
        self.time = 0.0

        # Momentum grid (2 * pi * fftfreq)
        self.k = 2.0 * math.pi * np.fft.fftfreq(n_grid, d=self.dx)

        # Rectangular potential barrier V(x)
        self.barrier_left = barrier_center - 0.5 * barrier_width
        self.barrier_right = barrier_center + 0.5 * barrier_width
        self.barrier_height = barrier_height
        self.potential = np.where(
            (self.x >= self.barrier_left) & (self.x <= self.barrier_right),
            barrier_height,
            0.0,
        )

        # Initial normalized Gaussian wave packet moving right with momentum k0
        envelope = np.exp(-((self.x - x0) ** 2) / (4.0 * sigma * sigma))
        psi0 = envelope * np.exp(1j * k0 * self.x)
        norm = math.sqrt(float(np.sum(np.abs(psi0) ** 2) * self.dx))
        self.psi = psi0 / norm

        # Precompute split-operator propagators (Strang splitting: V/2 -> T -> V/2)
        self._exp_v_half = np.exp(-0.5j * self.potential * self.dt)
        self._exp_t = np.exp(-0.5j * (self.k ** 2) * self.dt)

    def step(self, n_steps: int = 1) -> None:
        """Advance wavefunction by n_steps * dt."""
        psi = self.psi
        for _ in range(n_steps):
            psi = self._exp_v_half * psi
            psi_k = np.fft.fft(psi)
            psi_k = self._exp_t * psi_k
            psi = np.fft.ifft(psi_k)
            psi = self._exp_v_half * psi
        self.psi = psi
        self.time += n_steps * self.dt

    def metrics(self) -> Dict[str, float]:
        """Return total norm, reflected probability (left of barrier), inside, and transmitted (right)."""
        prob = np.abs(self.psi) ** 2 * self.dx
        total_norm = float(np.sum(prob))
        reflected = float(np.sum(prob[self.x < self.barrier_left]))
        inside = float(
            np.sum(prob[(self.x >= self.barrier_left) & (self.x <= self.barrier_right)])
        )
        transmitted = float(np.sum(prob[self.x > self.barrier_right]))
        return {
            "time": self.time,
            "norm": total_norm,
            "reflected": reflected,
            "inside_barrier": inside,
            "transmitted": transmitted,
        }
