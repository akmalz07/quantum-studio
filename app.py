"""Zero-dependency HTTP & JSON API server for Quantum Studio.

Run:
    python app.py
Then open http://127.0.0.1:8080 in your browser.
"""

from __future__ import annotations

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import urllib.parse

from quantum_lab.algorithms import (
    bell_state_circuit,
    deutsch_jozsa_circuit,
    grover_circuit,
    verify_teleportation,
)
from quantum_lab.bb84 import run_bb84
from quantum_lab.simulator import QuantumCircuit

WEB_DIR = Path(__file__).resolve().parent / "web"


class QuantumStudioHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def _send_json(self, payload: dict, status: int = 200) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json({"status": "ok", "engine": "numpy-quantum-studio"})
            return
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else b"{}"
        try:
            data = json.loads(body.decode("utf-8"))
        except json.JSONDecodeError:
            self._send_json({"error": "Invalid JSON body"}, status=400)
            return

        try:
            if parsed.path == "/api/simulate":
                n_qubits = int(data.get("num_qubits", 2))
                qc = QuantumCircuit(n_qubits)
                for op in data.get("ops", []):
                    name = str(op["name"]).upper()
                    targets = op.get("targets", [])
                    controls = op.get("controls", [])
                    params = op.get("params", [])
                    if name in ("I", "X", "Y", "Z", "H", "S", "SDG", "T", "TDG"):
                        getattr(qc, name.lower())(int(targets[0]))
                    elif name in ("RX", "RY", "RZ"):
                        getattr(qc, name.lower())(int(targets[0]), float(params[0]))
                    elif name == "CNOT":
                        qc.cx(int(controls[0]), int(targets[0]))
                    elif name == "CZ":
                        qc.cz(int(controls[0]), int(targets[0]))
                    elif name == "SWAP":
                        qc.swap(int(targets[0]), int(targets[1]))
                    elif name == "CCX":
                        qc.ccx(int(controls[0]), int(controls[1]), int(targets[0]))
                    elif name == "MCZ":
                        qc.mcz([int(c) for c in controls], int(targets[0]))
                state, _ = qc.run()
                summary = qc.summary(state)
                shots = int(data.get("shots", 0))
                if shots > 0:
                    summary["counts"] = qc.sample(shots=min(shots, 10000), state=state)
                self._send_json(summary)
                return

            if parsed.path == "/api/bb84":
                res = run_bb84(
                    n_qubits=int(data.get("n_qubits", 32)),
                    eve_intercept_rate=float(data.get("eve_intercept_rate", 0.0)),
                    qber_threshold=float(data.get("qber_threshold", 0.11)),
                )
                self._send_json(res)
                return

            if parsed.path == "/api/teleport":
                res = verify_teleportation(
                    theta=float(data.get("theta", 1.0472)),
                    phi=float(data.get("phi", 0.7854)),
                )
                self._send_json(res)
                return

            self._send_json({"error": "Not found"}, status=404)
        except Exception as exc:
            self._send_json({"error": str(exc)}, status=400)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Quantum Studio web server.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address")
    parser.add_argument("--port", type=int, default=8080, help="Port number")
    args = parser.parse_args()

    os.chdir(str(Path(__file__).resolve().parent))
    server = ThreadingHTTPServer((args.host, args.port), QuantumStudioHandler)
    print(f"Quantum Studio running at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Quantum Studio.")
        server.server_close()


if __name__ == "__main__":
    main()
