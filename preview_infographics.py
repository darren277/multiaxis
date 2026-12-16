"""Serve the built infographic on loopback, checking HTTP before announcing it."""
import argparse
from functools import partial
from http.client import HTTPConnection
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import urlsplit
from threading import Thread


class Preview(SimpleHTTPRequestHandler):
    def send_head(self):
        if not re.fullmatch(r"/(infographics\.html|dist/(chunks/)?[\w.-]+\.js|data/infographics\.json|data/infographics/[a-z][a-z0-9-]{0,63}\.json)", urlsplit(self.path).path):
            self.send_error(404)
            return None
        return super().send_head()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8188, help="Use 0 for a free port")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    if not (root / "dist/main.js").is_file():
        parser.error("Run npm run build first.")
    handler = partial(Preview, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            host, port = server.server_address
            check = HTTPConnection(host, port, timeout=3)
            try:
                check.request("GET", "/infographics.html")
                response = check.getresponse()
                if response.status != 200 or b"dist/main.js" not in response.read():
                    parser.error("Unexpected response from preview server")
            finally:
                check.close()
            print(f"http://{host}:{port}/infographics.html", flush=True)
            worker.join()
        except KeyboardInterrupt:
            pass
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
