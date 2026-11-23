import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_data import world_to_uv


class DataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = json.loads((ROOT / 'dist/data/index.json').read_text())

    def test_documented_coordinate_example(self):
        u, v = world_to_uv('AmbroseValley', -301.45, -355.55)
        self.assertAlmostEqual(u * 1024, 78, delta=1)
        self.assertAlmostEqual(v * 1024, 890, delta=1)

    def test_full_dataset_reconciles(self):
        audit = self.index['audit']
        self.assertEqual((audit['files'], audit['rows'], audit['matches'], audit['outside_map']), (1243, 89104, 796, 0))
        self.assertEqual(audit['cross_day_matches'], 1)
        self.assertEqual(sum(m['positions'] for m in self.index['matches']), audit['Position'] + audit['BotPosition'])
        self.assertEqual(sum(sum(m['events'].values()) for m in self.index['matches']), audit['rows'] - audit['Position'] - audit['BotPosition'])

    def test_match_payload_and_actor_identity(self):
        for meta in self.index['matches']:
            data = json.loads((ROOT / 'dist/data/matches' / (meta['id'] + '.json')).read_text())
            self.assertEqual(data['meta'], meta)
            self.assertEqual(len(data['positions']), meta['positions'])
            self.assertEqual(len(data['players']), meta['humans'] + meta['bots'])
            self.assertTrue(all(p['bot'] == p['id'].isdigit() for p in data['players']))
            self.assertTrue(all(0 <= r[1] <= 1 and 0 <= r[2] <= 1 for r in data['positions'] + data['events']))
            self.assertEqual(data['positions'], sorted(data['positions'], key=lambda r: (r[0], data['players'][r[3]]['id'])))
            if data['positions'] or data['events']:
                self.assertLessEqual(max(r[0] for r in data['positions'] + data['events']), meta['duration'])

    def test_heat_grids_match_source_counts(self):
        for map_id in self.index['maps']:
            totals = {'traffic':0,'kill':0,'death':0,'storm':0}
            for date in self.index['dates']:
                path = ROOT / 'dist/data/aggregates' / f'{map_id}_{date}.json'
                if not path.exists(): continue
                grid = json.loads(path.read_text())
                for key in totals:
                    self.assertEqual(len(grid[key]), 48 * 48)
                    totals[key] += sum(grid[key])
            matches = [m for m in self.index['matches'] if m['map'] == map_id]
            for key in ('kill','death','storm'):
                self.assertEqual(totals[key], sum(m['events'].get(key,0) for m in matches))


if __name__ == '__main__': unittest.main()
