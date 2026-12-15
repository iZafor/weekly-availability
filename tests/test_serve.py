import http.client
import json
import pathlib
import sys
import tempfile
import threading
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import serve  # noqa: E402


class TestServeHelpers(unittest.TestCase):
    def test_derive_pages_url(self):
        self.assertEqual(
            serve.derive_pages_url("https://github.com/iZafor/weekly-availability.git"),
            "https://izafor.github.io/weekly-availability/",
        )
        self.assertEqual(
            serve.derive_pages_url("git@github.com:iZafor/weekly-availability.git"),
            "https://izafor.github.io/weekly-availability/",
        )
        self.assertEqual(
            serve.derive_pages_url("https://github.com/iZafor/iZafor.github.io.git"),
            "https://izafor.github.io/",
        )
        self.assertEqual(serve.derive_pages_url("https://gitlab.com/user/repo"), "")

    def test_validate_schedule(self):
        ok, err = serve.validate_schedule(
            {
                "slots": [{"id": "s1", "start": "08:00", "end": "09:30"}],
                "statuses": [],
                "grid": {},
            }
        )
        self.assertTrue(ok, err)

        ok, err = serve.validate_schedule({"slots": [], "statuses": [], "grid": {}})
        self.assertTrue(ok, err)

        ok, _ = serve.validate_schedule({"slots": "bad", "statuses": [], "grid": {}})
        self.assertFalse(ok)

        ok, _ = serve.validate_schedule({"slots": [{"id": "s1"}], "statuses": "bad", "grid": {}})
        self.assertFalse(ok)

        ok, _ = serve.validate_schedule("not-an-object")
        self.assertFalse(ok)


class TestServeHttpApi(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.orig_root = serve.ROOT
        self.orig_schedule_path = serve.SCHEDULE_PATH
        serve.ROOT = pathlib.Path(self.tmpdir.name)
        serve.SCHEDULE_PATH = serve.ROOT / "schedule.json"
        serve.SCHEDULE_PATH.write_text('{"slots":[{"id":"s1","start":"08:00","end":"09:30"}],"statuses":[],"grid":{}}\n', encoding="utf-8")

        self.httpd = serve.ReusableTCPServer(("127.0.0.1", 0), serve.LocalAvailabilityHandler)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        serve.ROOT = self.orig_root
        serve.SCHEDULE_PATH = self.orig_schedule_path
        self.tmpdir.cleanup()

    def _request(self, method, path, payload=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        headers = {}
        body = None
        if payload is not None:
            body = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
            headers["Content-Length"] = str(len(body))
        conn.request(method, path, body=body, headers=headers)
        res = conn.getresponse()
        data = json.loads(res.read().decode("utf-8"))
        conn.close()
        return res.status, data

    def test_status_endpoint(self):
        status, data = self._request("GET", "/__api/status")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["mode"], "local-server")

    def test_save_endpoint_writes_schedule_atomically(self):
        updated = {
            "slots": [{"id": "s1", "start": "09:00", "end": "10:30"}],
            "statuses": [],
            "grid": {},
            "notes": {"sun:s1": "Standup"},
        }
        status, data = self._request("POST", "/__api/save", {"schedule": updated})
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertTrue(data["saved"])

        disk = json.loads(serve.SCHEDULE_PATH.read_text(encoding="utf-8"))
        self.assertEqual(disk["notes"]["sun:s1"], "Standup")
        self.assertEqual(disk["statuses"], [])

    def test_rejects_invalid_schedule_and_unknown_route(self):
        status, data = self._request("POST", "/__api/save", {"schedule": {"slots": "bad"}})
        self.assertEqual(status, 400)
        self.assertFalse(data["ok"])

        status, data = self._request("POST", "/__api/does-not-exist", {"schedule": {}})
        self.assertEqual(status, 404)
        self.assertFalse(data["ok"])


if __name__ == "__main__":
    unittest.main()
