"""Serve just the built infographic and its data on localhost."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re


class Preview(SimpleHTTPRequestHandler):
    def send_head(self):
        if not re.fullmatch(r"/(infographics\.html|dist/(chunks/)?[\w.-]+\.js|data/infographics\.json)", self.path):
            self.send_error(404)
            return None
        return super().send_head()


if __name__ == "__main__":
    from functools import partial
    handler = partial(Preview, directory=str(Path(__file__).parent))
    print("http://127.0.0.1:8187/infographics.html", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8187), handler).serve_forever()
