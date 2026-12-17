"""End-to-end integration tests for the Quantum Studio web server, APIs, and DOM wiring."""

import json
from pathlib import Path
import re
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer

from app import QuantumStudioHandler

ROOT = Path(__file__).resolve().parent.parent


class TestWebServerAndFrontend(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), QuantumStudioHandler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def _post(self, path: str, payload: dict) -> dict:
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req) as resp:
            self.assertEqual(resp.status, 200)
            return json.loads(resp.read().decode("utf-8"))

    def test_dom_element_ids_exist(self) -> None:
        html = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
        html_ids = set(re.findall(r'id="([^"]+)"', html))
        for js_file in (ROOT / "web" / "js").glob("*.js"):
            src = js_file.read_text(encoding="utf-8")
            for target_id in re.findall(r'getElementById\("([^"]+)"\)', src):
                self.assertIn(
                    target_id,
                    html_ids,
                    f"{js_file.name} references missing HTML id '{target_id}'",
                )

    def test_static_assets_served(self) -> None:
        assets = [
            "/",
            "/styles.css",
            "/js/main.js",
            "/js/quantum-engine.js",
            "/js/bloch.js",
            "/js/circuit-ui.js",
            "/js/algorithms-ui.js",
            "/js/bb84-ui.js",
            "/js/physics-ui.js",
            "/api/health",
        ]
        for path in assets:
            with urllib.request.urlopen(f"http://127.0.0.1:{self.port}{path}") as resp:
                self.assertEqual(resp.status, 200)
                if path.endswith(".js"):
                    self.assertIn("javascript", resp.headers.get("Content-Type", ""))
                body = resp.read()
                self.assertGreater(len(body), 0, f"Empty response for {path}")

    def test_api_simulate_bell(self) -> None:
        data = self._post(
            "/api/simulate",
            {
                "num_qubits": 2,
                "ops": [
                    {"name": "H", "targets": [0]},
                    {"name": "CNOT", "controls": [0], "targets": [1]},
                ],
                "shots": 256,
            },
        )
        self.assertAlmostEqual(data["qubits"][0]["entropy"], 1.0, places=5)
        self.assertEqual(sum(data["counts"].values()), 256)

    def test_api_teleport_and_bb84(self) -> None:
        tp = self._post("/api/teleport", {"theta": 1.2, "phi": 0.5})
        self.assertAlmostEqual(tp["bob_fidelity"], 1.0, places=5)

        bb = self._post("/api/bb84", {"n_qubits": 200, "eve_intercept_rate": 1.0})
        self.assertTrue(bb["eavesdropper_detected"])
        self.assertGreater(bb["qber"], 0.12)


if __name__ == "__main__":
    unittest.main(verbosity=2)
