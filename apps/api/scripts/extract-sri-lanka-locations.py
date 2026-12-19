"""Extract search aliases and representative points from a Sri Lankan OSM PBF."""
import collections
import json
import math
import sys

import osmium


NAME_KEYS = ("name", "name:en", "name:si", "name:ta", "alt_name", "official_name")
PLACES = {"city", "town", "village", "hamlet", "suburb", "neighbourhood", "locality"}


def names(tags):
    return list(dict.fromkeys(
        value.strip() for key in NAME_KEYS for value in tags.get(key, "").split(";") if value.strip()
    ))


def cell(lat, lng):
    return math.floor(lat * 20), math.floor(lng * 20)


class Localities(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.cells = collections.defaultdict(list)

    def node(self, node):
        if node.tags.get("place") in PLACES and (aliases := names(node.tags)):
            self.cells[cell(node.location.lat, node.location.lon)].append(
                (node.location.lat, node.location.lon, aliases)
            )

    def nearby(self, lat, lng):
        x, y = cell(lat, lng)
        candidates = (
            item for a in range(x - 1, x + 2) for b in range(y - 1, y + 2)
            for item in self.cells.get((a, b), ())
        )
        closest = sorted(candidates, key=lambda p: (p[0] - lat)**2 + (p[1] - lng)**2)[:3]
        return list(dict.fromkeys(alias for _, _, aliases in closest for alias in aliases))


class SearchFeatures(osmium.SimpleHandler):
    def __init__(self, places):
        super().__init__()
        self.places = places

    def emit(self, tags, lat, lng, is_way):
        if not (5.8 <= lat <= 10 and 79.4 <= lng <= 82) or tags.get("place") in PLACES:
            return
        aliases = names(tags)
        street, number = tags.get("addr:street"), tags.get("addr:housenumber")
        if street and number:
            aliases = [f"{number} {street}", *aliases]
            kind = "house"
        elif is_way and tags.get("highway") and aliases:
            kind = "street"
        elif aliases and (
            tags.get("amenity") or tags.get("tourism") or tags.get("railway") == "station"
            or tags.get("junction") or tags.get("historic")
        ):
            kind = "landmark"
        else:
            return
        localities = [tags.get(key) for key in ("addr:city", "addr:village", "addr:suburb")]
        localities = [value for value in localities if value] + self.places.nearby(lat, lng)
        print(json.dumps([aliases, list(dict.fromkeys(localities)), kind, lat, lng], ensure_ascii=False))

    def node(self, node):
        if len(node.tags):
            self.emit(node.tags, node.location.lat, node.location.lon, False)

    def way(self, way):
        if not (way.tags.get("name") or way.tags.get("name:si") or way.tags.get("name:ta")
                or way.tags.get("name:en") or way.tags.get("alt_name")
                or way.tags.get("official_name") or way.tags.get("addr:housenumber")):
            return
        # Use an actual point on roads, including curved roads.
        nodes = [node.location for node in way.nodes if node.location.valid()]
        if nodes:
            point = nodes[len(nodes) // 2]
            self.emit(way.tags, point.lat, point.lon, True)


places = Localities()
places.apply_file(sys.argv[1])
SearchFeatures(places).apply_file(sys.argv[1], locations=True, idx="sparse_mem_array")
