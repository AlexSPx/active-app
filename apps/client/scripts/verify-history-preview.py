"""Check the mock record's rendered Android bounds and divider pixels.

Usage: python3 scripts/verify-history-preview.py snapshot.json screenshot.png
Requires Pillow for reading the screenshot.
"""

import json
import sys
from PIL import Image

nodes = json.load(open(sys.argv[1]))['data']['nodes']
image = Image.open(sys.argv[2]).convert('RGB')


def matches(label):
    return [node['rect'] for node in nodes if node.get('label') == label]


def one(label):
    values = matches(label)
    assert len(values) == 1, f'Expected one visible {label!r}, got {len(values)}'
    return values[0]


def aligned(header, values):
    headings = matches(header)
    assert len(headings) == 2, f'Expected two {header} headings'
    for label in values:
        cells = matches(label)
        assert cells, f'Missing {label} values'
        for cell in cells:
            heading = max((h for h in headings if h['y'] < cell['y']), key=lambda h: h['y'])
            assert all(abs(cell[key] - heading[key]) <= 1 for key in ('x', 'width')), (
                f'{header} column is misaligned at {label}: {cell}'
            )


aligned('Set', ['1', '2', '3'])
aligned('kg', ['70', '20'])
aligned('Reps', ['8', '10'])
aligned('RIR', ['—'])
assert len(matches('—')) == 6, 'Expected six complete rows'
title = one('Lower body foundations')
metrics = [one(label) for label in ['38m', '6', '2,280']]
assert metrics[0]['y'] - (title['y'] + title['height']) >= title['height'] * 0.45, (
    'Missing space above summary stats'
)
heading = one('Duration')
exercise = one('Barbell full squat')
assert exercise['y'] - (heading['y'] + heading['height']) >= heading['height'] * 0.8, (
    'Missing space between summary stats and the exercise title'
)

# The fixed dark preview must show both continuous vertical summary dividers.
centers = [metric['x'] + metric['width'] / 2 for metric in metrics]
top = metrics[0]['y']
bottom = heading['y'] + heading['height']
for left, right in zip(centers, centers[1:]):
    center = round((left + right) / 2)
    pixels = sum(
        any(
            # A one-pixel border can straddle two pixels at fractional display scales.
            max(abs(a - b) for a, b in zip(image.getpixel((x, y)), color)) <= 10
            for color in [(69, 57, 78), (51, 41, 59)]
            for x in range(center - 2, center + 3)
        )
        for y in range(top, bottom)
    )
    assert pixels >= (bottom - top) * 0.7, f'Missing summary divider near x={center}'

print('PASS: native table columns, section spacing, and summary dividers')
