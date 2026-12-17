# Quantum Studio

An all-in-one interactive **Quantum Computing & Quantum Wave Mechanics** suite featuring both a **tested Python/NumPy simulation library** and a **zero-build interactive Web Studio**.

## What's Included

### 1. Quantum Circuit & 3D Bloch Sphere Simulator
- **Multi-qubit exact statevector simulator** (1–4 qubits in the web studio, up to 12 in Python) supporting `H`, `X`, `Y`, `Z`, `S`, `T`, parametric rotations `Rx(θ)`, `Ry(θ)`, `Rz(θ)`, `CNOT`, `CZ`, `SWAP`, `Toffoli (CCX)`, and `MCZ`.
- **Interactive 3D draggable Bloch Sphere** displaying each qubit's reduced density state $\rho_k$, purity $\mathrm{Tr}(\rho_k^2)$, and von Neumann entanglement entropy $S(\rho_k)$ (shrinking to the origin $r = 0$ when maximally entangled).
- **Live complex amplitudes, phase wheels, probability histograms, step-by-step scrubber**, and **1,024-shot measurement sampling**.

### 2. Guided Quantum Algorithms Lab
Interactive gate-by-gate walkthroughs with math explanations and one-click export into the Circuit Studio:
- **Bell States** ($|\Phi^+\rangle, |\Phi^-\rangle, |\Psi^+\rangle, |\Psi^-\rangle$)
- **Quantum Teleportation** (tunable message state $(\theta, \phi)$ with side-by-side Alice vs. Bob Bloch spheres showing **100.00% fidelity**)
- **Grover's Search** (3 qubits, 8 items, amplifying any chosen target state from 12.5% to **94.53%** in 2 iterations)
- **Deutsch-Jozsa Algorithm** (distinguishing constant vs. balanced oracles in a **single query**)

### 3. BB84 Quantum Cryptography (QKD)
- Live animated **Alice → Eve → Bob** quantum fiber channel visualizing polarized photons in rectilinear ($Z / +$) and diagonal ($X / \times$) bases.
- Tunable **Eve intercept-resend rate (0%–100%)** showing how quantum measurement disturbance pushes the **Quantum Bit Error Rate (QBER)** toward 25% and triggers the **11% Shor-Preskill eavesdropper alarm**.
- Full per-photon protocol trace and sifted secret key output.

### 4. Quantum Wave Mechanics Visualizer
- **Double-Slit Experiment**: Stochastic single-photon accumulation with tunable slit separation $d$, slit width $a$, wavelength $\lambda$, and a **Which-Way Detector** toggle that visibly collapses interference fringes.
- **1D Quantum Tunneling (Time-Dependent Schrödinger Equation)**: Exact unitary Split-Operator FFT solver for
  $$i \frac{\partial \psi}{\partial t} = \left(-\frac{1}{2}\frac{\partial^2}{\partial x^2} + V(x)\right)\psi(x,t)$$
  conserving probability norm $\int |\psi|^2 dx = 1$ while tracking live Reflection ($R\%$) and Tunneling Transmission ($T\%$).

---

## Quickstart

### Launch the Interactive Web Studio
```bash
python app.py
```
Then open **http://127.0.0.1:8080** in your browser.

### Run the Python/NumPy CLI Showcase
```bash
python -m quantum_lab.cli
```

### Run the Unit Test Suite
```bash
python -m unittest discover -s tests -v
```

---

## Project Structure

```text
quantum-studio/
├── app.py                     # Zero-dependency HTTP server + NumPy JSON API
├── quantum_lab/
│   ├── __init__.py
│   ├── simulator.py           # Exact N-qubit statevector, Bloch vector & entropy
│   ├── algorithms.py          # Bell, Teleportation, Grover, Deutsch-Jozsa
│   ├── bb84.py                # BB84 QKD & Eve intercept-resend protocol
│   ├── physics.py             # Double-slit & Split-Operator FFT Schrödinger solver
│   └── cli.py                 # Terminal demonstration runner
├── tests/
│   └── test_quantum_lab.py    # 11 unit tests verifying physics & quantum math
└── web/
    ├── index.html             # 4-tab Quantum Studio interface
    ├── styles.css             # Dark scientific-instrument UI theme
    └── js/
        ├── quantum-engine.js  # Exact client-side complex statevector engine
        ├── bloch.js           # Draggable 3D Bloch sphere renderer
        ├── circuit-ui.js      # Circuit diagram builder & shot sampler
        ├── algorithms-ui.js   # Guided algorithm stepper & dual Bloch view
        ├── bb84-ui.js         # Live animated BB84 channel & QBER dashboard
        ├── physics-ui.js      # Double-slit & Radix-2 FFT TDSE tunneling canvases
        └── main.js            # Navigation & studio wiring
```
