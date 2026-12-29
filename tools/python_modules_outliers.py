"""Makes data/python_outliers.json: which modules of Python's standard library are least like the others?

    python tools/python_modules_outliers.py data/python_outliers.json

Compares the words in the modules' own documentation, weighted by how rare they are. Needs only Python (3.11 or later).
"""
import collections
import importlib
import inspect
import json
import math
import re
import sys

GROUPS = {
    "Text": "string re difflib textwrap unicodedata stringprep codecs gettext locale",
    "Data types": "datetime zoneinfo calendar collections heapq bisect array weakref types copy pprint reprlib enum struct",
    "Numbers": "numbers math cmath decimal fractions random statistics colorsys",
    "Functions": "itertools functools operator contextlib abc dataclasses",
    "Files": "pathlib os stat filecmp tempfile glob fnmatch linecache shutil fileinput io",
    "Storing data": "pickle copyreg shelve marshal dbm sqlite3 csv configparser tomllib netrc plistlib json",
    "Compression": "zlib gzip bz2 lzma zipfile tarfile",
    "Security": "hashlib hmac secrets getpass",
    "Running at once": "threading multiprocessing concurrent.futures subprocess sched queue asyncio signal contextvars",
    "Internet": "socket ssl select selectors mmap email mimetypes base64 binascii quopri html html.parser xml.etree.ElementTree "
                "xml.dom xml.sax webbrowser wsgiref urllib.request urllib.parse http.client http.server http.cookies ftplib poplib "
                "imaplib smtplib uuid socketserver xmlrpc.client ipaddress",
    "Programs": "argparse optparse getopt logging cmd shlex curses platform errno ctypes time",
    "Development": "typing pydoc doctest unittest bdb faulthandler pdb timeit trace tracemalloc ensurepip venv zipapp cProfile pstats",
    "Python itself": "sys sysconfig builtins warnings atexit traceback gc inspect site code codeop zipimport pkgutil modulefinder "
                     "runpy importlib ast symtable token keyword tokenize tabnanny pyclbr py_compile compileall dis pickletools",
    "Just for fun": "turtle this wave",
}
# antigravity is missing because importing it opens a browser.
COMMON = set("""a about after all also an and any are as at be because been before but by can class classes def default do does each
example examples false file files for from function functions get given has have if implementation in into is it its like may
method methods module more must name new no none not note object objects of on one only optional or other otherwise python
raise raised return returned returns same see self set should so some string such than that the their them then there these
they this to true two type up use used uses using value values was when where which will with without you your
arg args argument arguments kwargs call called calls instance signature help accurate initialize e g i int str""".split())
SHOWN = 26
NEAREST = 3
CLEAR = 0.135       # likeness that counts as company


def words(name: str) -> list[str]:
    module = importlib.import_module(name)
    texts = [module.__doc__ or ""]
    for key, thing in sorted(vars(module).items()):
        own = getattr(thing, "__module__", name) or name
        if not key.startswith("_") and (inspect.isroutine(thing) or inspect.isclass(thing)) and own.lstrip("_").split(".")[0] == name.split(".")[0]:
            texts.append((inspect.getdoc(thing) or "").split("\n\n")[0])
    found = [w.rstrip("s") for w in re.findall(r"[a-z]{3,}", " ".join(texts).lower())]
    return [w for w in found if w not in COMMON and w + "s" not in COMMON]


def summary(name: str) -> str:
    text = re.sub(r"\s+", " ", (inspect.getdoc(importlib.import_module(name)) or "").split("\n\n")[0]).strip()
    return text if len(text) < 300 else text[:300].rsplit(" ", 1)[0] + "…"


def main(out: str):
    group, counts = {}, {}
    for label, names in GROUPS.items():
        for name in names.split():
            try:
                found = words(name)
            except ImportError:
                continue        # not on this system
            if len(found) >= 12 or label == "Just for fun":
                group[name], counts[name] = label, collections.Counter(found)
    spread = collections.Counter(w for c in counts.values() for w in c)
    vectors = {}
    for name, c in counts.items():
        v = {w: (1 + math.log(n)) * math.log(len(counts) / spread[w]) for w, n in c.items() if spread[w] > 1}
        size = math.sqrt(sum(x * x for x in v.values())) or 1
        vectors[name] = {w: x / size for w, x in v.items()}

    def alike(a, b):
        return sum(x * vectors[b].get(w, 0) for w, x in vectors[a].items())

    items = []
    for name in counts:
        close = sorted(((alike(name, other), other) for other in counts if other != name), reverse=True)
        items.append({"id": name, "label": name, "group": group[name], "close": close,
                      "near": round(sum(s for s, _ in close[:NEAREST]) / NEAREST, 3)})
    limit = sorted(i["near"] for i in items)[SHOWN - 1]
    for item in items:
        close = item.pop("close")
        if item["near"] > limit:
            continue
        best = close[0][1]
        abroad = [(s, o) for s, o in close[:3] if group[o] != item["group"] and s >= CLEAR]
        item["kind"] = "elsewhere" if group[best] != item["group"] and close[0][0] >= CLEAR else "alone"
        if summary(item["id"]):
            item["text"] = summary(item["id"])
        item["relatives"] = [{"item": o, "weight": round(s, 3)} for s, o in close[:3] if s]
        item["company"] = [{"label": o, "place": group[o], "weight": round(s, 3)} for s, o in abroad]
    data = {"version": 1, "title": "Python's standard library",
            "kinds": [{"id": "alone", "label": "Alone", "note": "Hardly shares its words with any other module."},
                      {"id": "elsewhere", "label": "Company elsewhere", "note": "Its closest relative is in another group.", "color": "#56b4e9"}],
            "groups": [{"id": g, "label": g} for g in GROUPS if g in group.values()], "items": items}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    for i in sorted((i for i in items if "kind" in i), key=lambda i: i["near"]):
        print(f"{i['near']:.3f}  {i['label']:22} {i['kind']:10} {', '.join(r['item'] for r in i['relatives'])}")
    print(len(items), "modules")


if __name__ == "__main__":
    main(sys.argv[1])
