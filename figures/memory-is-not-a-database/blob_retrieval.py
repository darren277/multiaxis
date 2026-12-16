"""Illustrative data for figure 1 of "Memory Is Not a Database" (synthetic, seeded).

Three topic clusters in a 3D stand-in for embedding space. Every note has a memory
kind and a track record. Each query's nearest neighbour is a procedure that failed,
which cosine distance alone cannot see. Run: python blob_retrieval.py
"""
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
rng = np.random.default_rng(7)

TOPICS = {
    "migrations": ([-2.6, 0.4, 0.6], [
        ("procedural", "worked", "Add the column nullable, backfill in batches, then add the constraint"),
        ("procedural", "worked", "Create the new index CONCURRENTLY before switching reads"),
        ("procedural", "failed", "Run ALTER TABLE users directly against production"),
        ("procedural", "failed", "Lock the table, copy rows, swap names in one transaction"),
        ("episodic", "worked", "Nov 3: users.email migration finished with no downtime"),
        ("episodic", "failed", "Oct 12: migration held a lock for 9 minutes; checkout timed out"),
        ("episodic", "worked", "Sep 28: backfill job resumed cleanly after a deploy"),
        ("semantic", "worked", "Postgres takes an ACCESS EXCLUSIVE lock for most ALTER TABLE forms"),
        ("semantic", "worked", "The users table has about 4 million rows"),
        ("semantic", "worked", "Reads go to a replica with roughly 2 seconds of lag"),
    ]),
    "deploys": ([2.4, 1.2, -0.4], [
        ("procedural", "worked", "Deploy behind a flag, ramp to 10 percent, watch error rate"),
        ("procedural", "failed", "Restart all workers at once after a config change"),
        ("procedural", "worked", "Roll back by re-pointing the release symlink"),
        ("episodic", "failed", "Oct 30: deploy went out with a stale env file"),
        ("episodic", "worked", "Nov 14: canary caught a memory leak before full rollout"),
        ("episodic", "worked", "Nov 20: Friday deploy rolled back in under a minute"),
        ("semantic", "worked", "Workers read config only at start-up"),
        ("semantic", "worked", "The release pipeline runs smoke tests against staging first"),
        ("semantic", "worked", "Two regions; traffic is split 70/30"),
    ]),
    "auth": ([0.2, -2.2, 1.6], [
        ("procedural", "failed", "Rotate the signing key and revoke the old one immediately"),
        ("procedural", "worked", "Publish the new key, accept both for a day, then retire the old"),
        ("procedural", "worked", "Shorten token lifetime before a key rotation"),
        ("episodic", "failed", "Aug 9: key rotation logged every user out mid-session"),
        ("episodic", "worked", "Nov 1: second rotation went unnoticed by users"),
        ("episodic", "worked", "Oct 2: refresh tokens survived the gateway upgrade"),
        ("semantic", "worked", "Access tokens live for 15 minutes; refresh tokens for 30 days"),
        ("semantic", "worked", "The gateway caches public keys for 10 minutes"),
        ("semantic", "worked", "Signing keys are RS256"),
    ]),
}

QUERIES = [
    ("q-migrate", "Query: migrate the users table", "migrations",
     "Run ALTER TABLE users directly against production",
     "Oct 12: migration held a lock for 9 minutes; checkout timed out"),
    ("q-rotate", "Query: rotate the signing key", "auth",
     "Rotate the signing key and revoke the old one immediately",
     "Aug 9: key rotation logged every user out mid-session"),
]

points = []
for topic, (centre, notes) in TOPICS.items():
    c = np.array(centre)
    for i, (kind, outcome, text) in enumerate(notes):
        p = c + rng.normal(0, 0.75, 3)
        points.append({"id": f"{topic}-{i}", "x": 0, "y": 0, "z": 0, "_p": p,
                       "group": kind, "outcome": outcome, "label": text, "_topic": topic})

queries = []
for qid, label, topic, trap_text, episode_text in QUERIES:
    c = np.array(TOPICS[topic][0])
    q = c + np.array([0.35, 0.5, 0.25])
    trap = next(p for p in points if p["label"] == trap_text)
    # The failed procedure sits closest to the query: most similar, least useful.
    trap["_p"] = q + np.array([0.28, -0.18, 0.12])
    # The episode that records why it failed is also nearby, but ranks lower.
    episode = next(p for p in points if p["label"] == episode_text)
    episode["_p"] = q + np.array([-0.45, 0.3, -0.35])
    queries.append({"id": qid, "label": label, "x": 0, "y": 0, "z": 0, "_p": q, "k": 4})

# Centre the cloud on the origin.
offset = np.mean([p["_p"] for p in points], axis=0)
for obj in points + queries:
    x, y, z = (obj.pop("_p") - offset).round(3).tolist()
    obj.update(x=x, y=y, z=z)
for p in points:
    p.pop("_topic")

LIGHT = dict(surface="#ffffff", text="#191919", muted="#666666", grid="#e3e3e3",
             neutral="#9c9c9c", series=["#257de0", "#f47230", "#00b894"],
             good="#0aac23", critical="#dc3c3d")
DARK = dict(surface="#191919", text="#efefef", muted="#9c9c9c", grid="#383838",
            neutral="#6f6f6f", series=["#338ced", "#e76624", "#00a888"],
            good="#0aac23", critical="#dc3c3d")

spec = {
    "version": 1,
    "kind": "scatter3d",
    "title": "Nearest is not the same as useful",
    "alt": ("A 3D cloud of stored agent notes in three topic clusters. Two queries are drawn "
            "with lines to their four nearest notes. Coloured by memory type, the neighbours "
            "mix procedural, episodic and semantic notes. Coloured by outcome, the closest "
            "neighbour to each query is a procedure that failed last time."),
    "footnote": "Illustrative data.",
    "camera": {"position": [6.5, 3.5, 8.5], "target": [0, 0, 0], "fov": 40},
    "theme": {"light": LIGHT, "dark": DARK},
    "groups": [{"id": "episodic", "label": "Episodic"},
               {"id": "semantic", "label": "Semantic"},
               {"id": "procedural", "label": "Procedural"}],
    "views": [
        {"id": "similarity", "label": "What the vector store sees", "colorBy": None,
         "note": "Every note is a point. The query takes whatever is closest."},
        {"id": "kind", "label": "Memory type", "colorBy": "group",
         "note": "The neighbours mix three kinds of memory that should be retrieved differently."},
        {"id": "outcome", "label": "Outcome last time", "colorBy": "outcome",
         "note": "The closest note to each query is a procedure that failed."},
    ],
    "points": points,
    "queries": queries,
}
(HERE / "blob-retrieval.scene.json").write_text(json.dumps(spec, indent=1))

# Sanity check: the nearest neighbour of each query is the failed procedure.
for q in queries:
    d = sorted(points, key=lambda p: (p["x"]-q["x"])**2 + (p["y"]-q["y"])**2 + (p["z"]-q["z"])**2)
    print(q["id"], [(p["group"], p["outcome"]) for p in d[:4]])
