"""Tests for the parts of import_city_block.py that work without the network."""

import unittest

import import_city_block as block


def record(roll_number, **changes):
    return {
        "MATRICULE83": f"{roll_number}-0-000-0000", "LIBELLE_UTILISATION": "Logement", "CATEGORIE_UEF": "Régulier",
        "SUPERFICIE_TERRAIN": "241", "ETAGE_HORS_SOL": "3", "NOMBRE_LOGEMENT": "3", "ANNEE_CONSTRUCTION": "1910", **changes,
    }


class ImportCityBlock(unittest.TestCase):
    def test_roll_number_holds_the_position(self):
        self.assertEqual(block.position("9843-76-6713-1-000-0000"), (298767, 5043613))

    def test_condominiums_of_one_lot_become_one_house_of_unknown_size(self):
        flat = {"CATEGORIE_UEF": "Condominium", "NOMBRE_LOGEMENT": "1", "ETAGE_HORS_SOL": "1"}
        (lot,) = block.group_lots([record("9843-76-6713", **flat)] * 3)
        self.assertEqual((lot["flats"], lot["storeys"], lot["area"]), (3, None, None))

    def test_unknown_years_and_lots_without_homes_are_left_out(self):
        lots = block.group_lots([
            record("9843-76-6713", ANNEE_CONSTRUCTION="9999"), record("9843-76-0018", LIBELLE_UTILISATION="Stationnement"),
        ])
        self.assertEqual([lot["built"] for lot in lots], [None])

    def test_street_direction_follows_the_house_numbers(self):
        side = lambda y: [(30 - x, y) for x in (0, 10, 20)]
        middle, along = block.find_axis([side(0), side(50)])
        self.assertAlmostEqual(middle[1], 25)
        self.assertAlmostEqual(along[0], -1)


if __name__ == "__main__":
    unittest.main()
