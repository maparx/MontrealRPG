#!/usr/bin/env python3
"""Copy the lots and trees along one street from Montreal's open data into a small file for the game.

Usage: python3 scripts/import_city_block.py "rue Fabre" REM21 4500 4749 game/content/maps/plateau-block.json

The numbers are the name of the street, the code of its borough, and the first and last house number. House numbers
are not kept. `docs/reference/montreal.md` names the sources and their licence.
"""

import json
import math
import statistics
import sys
import urllib.request

SERVICE = "https://donnees.montreal.ca/api/3/action/datastore_search"
LOTS = "2b9dfc3d-91d3-48de-b32c-a2a6d9417079"
TREES = "64e28fe6-ef37-437a-972d-d1d3f1f7d891"
MOST_RECORDS = 10000
STREET_WIDTH = 24  # metres: lots further from the street than this belong to another one
TREE_REACH = 14  # metres from the middle of the street


def fetch(resource, **options):
    body = json.dumps({"resource_id": resource, "limit": MOST_RECORDS, **options}).encode()
    request = urllib.request.Request(SERVICE, body, {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=100) as response:
        result = json.load(response)["result"]
    if result["total"] > MOST_RECORDS:
        raise SystemExit(f"{result['total']} records are too many. Choose a shorter street.")
    return result["records"]


def number(text):
    """A number, or None where the city has no value. The city writes 9999 for an unknown year."""
    return int(text) if text and text.isdigit() and text != "9999" else None


def position(roll_number):
    """The middle of a lot in metres (NAD83 MTM zone 8). A roll number such as 9843-66-6713 holds its coordinates."""
    kilometres, hundreds, metres = roll_number.split("-")[:3]
    return tuple(
        base + int(kilometres[i * 2:i * 2 + 2]) * 1000 + int(hundreds[i]) * 100 + int(metres[i * 2:i * 2 + 2])
        for i, base in enumerate((200000, 5000000))
    )


def group_lots(records):
    """One entry for each lot with homes. A house that is split into condominiums has a record for each flat."""
    lots = {}
    for record in records:
        lots.setdefault("-".join(record["MATRICULE83"].split("-")[:3]), []).append(record)
    result = []
    for roll_number, units in lots.items():
        homes = [unit for unit in units if unit["LIBELLE_UTILISATION"] == "Logement"]
        if not homes:
            continue
        first, divided = homes[0], homes[0]["CATEGORIE_UEF"] == "Condominium"
        result.append({
            "at": position(roll_number),
            "area": None if divided else number(first["SUPERFICIE_TERRAIN"]),
            "storeys": None if divided else number(first["ETAGE_HORS_SOL"]),
            "flats": sum(number(unit["NOMBRE_LOGEMENT"]) or 0 for unit in homes),
            "built": number(first["ANNEE_CONSTRUCTION"]),
        })
    return result


def find_axis(sides):
    """The middle of the street and its direction, from the lots on both sides. House numbers rise along it."""
    slopes = []
    for side in sides:  # fits a line through the lots of each side
        middle = [statistics.fmean(lot[i] for lot in side) for i in (0, 1)]
        xx, xy, yy = (sum((lot[a] - middle[a]) * (lot[b] - middle[b]) for lot in side) for a, b in ((0, 0), (0, 1), (1, 1)))
        slopes.append((middle, 0.5 * math.atan2(2 * xy, xx - yy)))
    angle = slopes[0][1]
    along = (math.cos(angle), math.sin(angle))
    first, last = sides[0][0], sides[0][-1]
    if (last[0] - first[0]) * along[0] + (last[1] - first[1]) * along[1] < 0:
        along = (-along[0], -along[1])
    middle = [(slopes[0][0][i] + slopes[1][0][i]) / 2 for i in (0, 1)]
    return middle, along


def main(street, borough, lowest, highest, target):
    records = [
        record for record in fetch(LOTS, filters={"NOM_RUE": f"{street}  (MTL)", "NO_ARROND_ILE_CUM": borough})
        if int(lowest) <= (number(record["CIVIQUE_DEBUT"]) or 0) <= int(highest)
    ]
    records.sort(key=lambda record: int(record["CIVIQUE_DEBUT"]))
    sides = [
        [position(record["MATRICULE83"]) for record in records if int(record["CIVIQUE_DEBUT"]) % 2 == odd]
        for odd in (0, 1)
    ]
    middle, (ax, ay) = find_axis(sides)

    def on_street(at):
        dx, dy = at[0] - middle[0], at[1] - middle[1]
        return [round(dx * ax + dy * ay, 1), round(dy * ax - dx * ay, 1)]

    lots = [{**lot, "at": on_street(lot["at"])} for lot in group_lots(records)]
    lots = [lot for lot in lots if abs(lot["at"][1]) < STREET_WIDTH + 6]
    start, end = (pick(lot["at"][0] for lot in lots) for pick in (min, max))
    trees = []
    for tree in fetch(TREES, q={"Rue": street.split()[-1]}):
        if tree["Coord_X"] and tree["Coord_Y"]:
            at = on_street((float(tree["Coord_X"]), float(tree["Coord_Y"])))
            if start - 5 < at[0] < end + 5 and abs(at[1]) < TREE_REACH:
                trees.append({"at": at, "trunk": number(tree["DHP"])})
    order = lambda thing: thing["at"]
    write(target, sorted(lots, key=order), sorted(trees, key=order))
    print(f"{len(lots)} lots and {len(trees)} trees over {end - start:.0f} m")


def write(target, lots, trees):
    rows = lambda things: ",\n".join("    " + json.dumps(thing) for thing in things)
    source = "Ville de Montréal, donnees.montreal.ca, CC BY 4.0. Changed: turned, and reduced to one street."
    with open(target, "w", encoding="utf-8") as file:
        file.write(f'{{\n  "source": {json.dumps(source, ensure_ascii=False)},\n')
        file.write(f'  "lots": [\n{rows(lots)}\n  ],\n  "trees": [\n{rows(trees)}\n  ]\n}}\n')


if __name__ == "__main__":
    if len(sys.argv) != 6:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
