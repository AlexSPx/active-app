#!/usr/bin/env python3
"""Generate the public exercise and workout library from the app's public source."""

import argparse
from collections import defaultdict
import html
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlencode
import xml.etree.ElementTree as ET

REPO = Path(__file__).resolve().parents[2]
CANONICAL = 'https://alexspx.github.io/active-app/'
PLAY = 'https://play.google.com/store/apps/details?id=com.alexspx.activenext'
SOURCE = 'https://github.com/yuhonas/free-exercise-db'


def esc(value):
    return html.escape(str(value), quote=True)


def slug(value):
    normalized = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', normalized).strip('-')


def label(value):
    return str(value).replace('_', ' ').capitalize()


def equipment(value):
    return {'BODY_ONLY': 'No equipment', 'E_Z_CURL_BAR': 'EZ curl bar'}.get(
        value, label(value) if value else 'Not specified'
    )


def filter_attr(value):
    return slug(value) or 'unspecified'


def write(output, relative, body):
    target = output / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(body, encoding='utf-8')


def page(title, description, route, body, *, prefix='', section='Exercises', interactive=False):
    navigation = [('The app', 'index.html#the-app'), ('Exercises', 'exercises.html'), ('Workouts', 'workouts.html')]
    links = ''.join(
        f'<a href="{prefix}{href}"' + (' aria-current="page"' if name == section and href == route else '')
        + f'>{name}</a>' for name, href in navigation
    )
    scripts = f'<script src="{prefix}library.js" defer></script>' if interactive else ''
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f8f6f1">
  <meta name="description" content="{esc(description)}">
  <title>{esc(title)} | Active Next</title>
  <link rel="canonical" href="{CANONICAL}{route}">
  <link rel="icon" href="{prefix}assets/icon.png" type="image/png">
  <link rel="stylesheet" href="{prefix}library.css">
  {scripts}
</head>
<body>
  <a class="skip-link" href="#content">Skip to content</a>
  <header class="shell masthead">
    <a class="wordmark" href="{prefix}index.html"><img src="{prefix}assets/icon.png" alt="" width="36" height="36">Active Next</a>
    <nav aria-label="Main navigation">{links}</nav>
    <a class="top-cta" href="{PLAY}">Get the app</a>
  </header>
  <main class="shell" id="content" tabindex="-1">
{body}
  </main>
  <footer class="shell site-footer">
    <a href="{prefix}index.html">Active Next</a>
    <div><a href="{prefix}legal/privacy-policy.html">Privacy</a> <a href="{prefix}legal/terms-and-conditions.html">Terms</a> <a href="https://github.com/AlexSPx/active-app">GitHub</a></div>
  </footer>
</body>
</html>
'''


def listing_filters(exercises):
    def select(name, display, values):
        options = ''.join(f'<option value="{esc(filter_attr(x))}">{esc(x)}</option>' for x in sorted(set(values)))
        return f'<label>{display}<select data-filter="{name}"><option value="">All</option>{options}</select></label>'

    return f'''<form class="filter-panel" id="catalog-filters" aria-label="Filter exercises" hidden>
      <label class="search-label" for="exercise-search">Search exercises<input type="search" id="exercise-search" name="q" placeholder="Try: barbell squat" autocomplete="off"></label>
      {select('equipment', 'Equipment', [equipment(x['equipment']) for x in exercises])}
      {select('muscle', 'Primary muscle', [label(y) for x in exercises for y in x['primaryMuscles']])}
      {select('category', 'Movement type', [label(x['category']) for x in exercises])}
      <button class="clear-filter" type="reset">Clear filters</button>
    </form>'''


def exercise_index(exercises):
    cards = []
    for ex in exercises:
        name, url = ex['name'], ex['url']
        primary = ' · '.join(map(label, ex['primaryMuscles']))
        gear = equipment(ex['equipment'])
        kind = label(ex['category'])
        terms = ' '.join((name, primary, gear, kind, *ex['secondaryMuscles'], *ex['aliases']))
        muscles = ' '.join(map(filter_attr, ex['primaryMuscles']))
        cards.append(f'''<li class="catalog-card" data-name="{esc(name)}" data-terms="{esc(terms)}" data-equipment="{filter_attr(gear)}" data-muscle="{muscles}" data-category="{filter_attr(kind)}">
          <a href="{url}"><span class="card-type">{esc(kind)}</span><strong>{esc(name)}</strong><span class="card-meta">{esc(' · '.join(x for x in (gear, primary) if x))}</span><span class="card-arrow" aria-hidden="true">↗</span></a>
        </li>''')
    body = f'''    <section class="catalog-hero">
      <p class="eyebrow">Movement library / {len(exercises)} demos</p>
      <h1>Exercise library</h1>
      <p class="lead">Find a movement. See the muscles it works and explore it in 3D.</p>
      <a class="text-link" href="workouts.html">Browse workouts <span aria-hidden="true">↗</span></a>
    </section>
    {listing_filters(exercises)}
    <div class="catalog-results">
      <p class="results-status" id="catalog-status" aria-live="polite">{len(exercises)} exercises</p>
      <ul class="catalog-grid" id="catalog-results" aria-label="Exercises">{''.join(cards)}</ul>
      <button class="primary" id="catalog-more" type="button" hidden>Show more exercises</button>
    </div>'''
    return page('Exercise library', f'Browse {len(exercises)} exercises with interactive 3D demos. Find movements by equipment, muscles worked, or name.', 'exercises.html', body, interactive=True)


def exercise_detail(ex, related):
    name = esc(ex['name'])
    gear, kind, level = equipment(ex['equipment']), label(ex['category']), label(ex['level'])
    facts = [('Equipment', gear), ('Primary muscles', ', '.join(map(label, ex['primaryMuscles'])) or 'Not specified')]
    if ex['secondaryMuscles']:
        facts.append(('Supporting muscles', ', '.join(map(label, ex['secondaryMuscles']))))
    facts.append(('Movement type', kind))
    facts_html = ''.join(f'<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>' for k, v in facts)
    if ex['instructions']:
        instructions = '<ol class="steps">' + ''.join(f'<li>{esc(step)}</li>' for step in ex['instructions']) + '</ol>'
    else:
        instructions = '<p>The catalog does not include written instructions for this movement. Use the 3D preview to inspect it.</p>'
    more = ''.join(f'<li><a href="../../{item["url"]}">{esc(item["name"])}</a></li>' for item in related)
    related_section = f'<section class="nearby" aria-labelledby="related"><h2 id="related">Related exercises</h2><ul>{more}</ul></section>' if more else ''
    own = '../../exercise-viewer.html#' + urlencode({'exercise': ex['id']})
    demo = own + '&amp;embed=1'
    aliases = f'<p class="also-known">Also called: {esc(", ".join(ex["aliases"]))}</p>' if ex['aliases'] else ''
    body = f'''    <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="../../exercises.html">Exercise library</a><span aria-hidden="true">/</span><span aria-current="page">{name}</span></nav>
    <section class="detail-heading">
      <p class="eyebrow">Exercise demo / {esc(kind)}</p>
      <h1>{name}</h1>
      <div class="chips"><span>{esc(gear)}</span><span>{esc(level)}</span></div>
      {aliases}
    </section>
    <div class="detail-grid">
      <section class="demo-panel" aria-labelledby="demo-title">
        <div class="demo-intro" id="demo-intro">
          <span class="demo-icon" aria-hidden="true">▷</span>
          <div><h2 id="demo-title">See the movement in 3D</h2><p>Rotate the model, change the angle, or step through the movement.</p></div>
          <button type="button" class="primary" data-demo-src="{demo}" data-demo-name="{name}" hidden>Load 3D demo</button>
          <noscript><p>Enable JavaScript and WebGL 2 to play the demo. The exercise details are available below.</p></noscript>
        </div>
        <div id="demo-mount"></div>
        <p class="demo-open"><a href="{own}" target="_blank" rel="noopener">Open full 3D viewer <span aria-hidden="true">↗</span></a></p>
      </section>
      <aside class="fact-panel" aria-labelledby="exercise-details"><h2 id="exercise-details">Exercise details</h2><dl>{facts_html}</dl></aside>
    </div>
    <section class="reading" aria-labelledby="steps"><p class="eyebrow">The movement</p><h2 id="steps">How to do {name}</h2>{instructions}</section>
    {related_section}
    <p class="source-note"><a href="{SOURCE}">Exercise information from Free Exercise DB</a>. <a href="{own}">3D viewer and model credits</a>.</p>'''
    gear_text = f' ({gear.lower()})' if ex['equipment'] else ''
    description = f'{ex["name"]}: {kind.lower()} exercise{gear_text}. Explore the 3D demo, muscles worked, and available instructions.'
    return page(f'{ex["name"]} exercise demo', description, ex['url'], body, prefix='../../', interactive=True)


def starter_from_app(catalog_by_key):
    """Keep the website in sync with the shipped app without changing app code.

    FirstWorkout owns the recipe. A structural change should fail this build,
    rather than silently publishing a stale prescription as a shipped workout.
    """
    source = (REPO / 'apps/client/features/training/components/FirstWorkout.tsx').read_text(encoding='utf-8')
    keys = re.search(r"const starter\s*=\s*\[([^]]+)\]\.flatMap\(", source)
    recipe = re.search(r"title:\s*'([^']+)',\s*template:\s*\{\s*exercises:\s*starter\.map\(\(exercise\)\s*=>\s*\(\{\s*exerciseId:\s*exercise\.id,\s*reps:\s*\[([\d,\s]+)\],\s*weight:\s*\[([\d,\s]+)\]", source)
    if not keys or not recipe:
        raise ValueError('The built-in starter recipe has changed. Update the public workout extraction.')
    found = re.findall(r"'([\w-]+)'", keys[1])
    if not found or re.sub(r"'([\w-]+)'|[,\s]", '', keys[1]):
        raise ValueError('Could not validate starter recipe exercise keys')
    title, reps, weight = recipe.groups()
    reps = json.loads('[' + reps.rstrip().rstrip(',') + ']')
    weight = json.loads('[' + weight.rstrip().rstrip(',') + ']')
    if not reps or len(reps) != len(weight) or any(weight):
        raise ValueError('Starter recipe has changed weights or set targets. Recheck the public copy.')
    moves = [catalog_by_key[key] for key in found]
    if any(move['equipment'] != 'BODY_ONLY' for move in moves):
        raise ValueError('The no-equipment starter includes equipment; update the public copy')
    return {'title': title, 'exercises': moves, 'reps': reps, 'url': 'workouts/' + slug(title) + '/'}


def workout_pages(starter):
    name, route, exercises, reps = starter['title'], starter['url'], starter['exercises'], starter['reps']
    moves, sets = len(exercises), len(exercises) * len(reps)
    index_body = f'''    <section class="catalog-hero">
      <p class="eyebrow">Training library / Built into the app</p>
      <h1>Workout library</h1>
      <p class="lead">Explore the built-in starter, then see the form for each movement.</p>
      <a class="text-link" href="exercises.html">Browse exercises <span aria-hidden="true">↗</span></a>
    </section>
    <ul class="catalog-grid workouts-grid" aria-label="Built-in workouts"><li class="catalog-card"><a href="{route}"><span class="card-type">No equipment</span><strong>{esc(name)}</strong><span class="card-meta">{moves} exercises · {sets} sets</span><span class="card-arrow" aria-hidden="true">↗</span></a></li></ul>
    <p class="source-note">This library shows the workout offered by Active Next, not anyone’s saved workouts or training history.</p>'''
    if len(set(reps)) == 1:
        targets = f'{len(reps)} sets × {reps[0]} reps'
    else:
        targets = f'{len(reps)} sets · {", ".join(map(str, reps))} reps'
    rows = ''.join(f'<li><a href="../../{x["url"]}"><strong>{esc(x["name"])}</strong><span>{esc(targets)}</span><span class="workout-demo">3D demo ↗</span></a></li>' for x in exercises)
    detail = f'''    <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="../../workouts.html">Workout library</a><span aria-hidden="true">/</span><span aria-current="page">{esc(name)}</span></nav>
    <section class="detail-heading">
      <p class="eyebrow">Built-in workout</p>
      <h1>{esc(name)}</h1>
      <div class="chips"><span>No equipment</span><span>{moves} exercises</span><span>{sets} sets</span></div>
    </section>
    <section class="reading workout-plan" aria-labelledby="workout-plan">
      <h2 id="workout-plan">The workout</h2><ol class="workout-moves">{rows}</ol>
    </section>
    <p class="source-note">Active Next offers this workout from Home when starting out with a local profile. Your logged sets stay on your device.</p>
    <a class="primary" href="{PLAY}">Get Active Next on Google Play</a>'''
    return [
        ('workouts.html', page('Workout library', 'See the Bodyweight starter built into Active Next, including set targets and links to the exercise demos.', 'workouts.html', index_body, section='Workouts')),
        (route + 'index.html', page(name, f'Active Next’s equipment-free starter workout: {moves} exercises, {sets} sets, with 3D demonstrations.', route, detail, prefix='../../', section='Workouts')),
    ]


def build(output):
    catalog = REPO / 'apps/client/lib/data/exercise-catalog.json'
    exercises = json.loads(catalog.read_text(encoding='utf-8'))
    aliases = json.loads((REPO / 'apps/site/exercise-search-aliases.json').read_text(encoding='utf-8'))
    by_key = {}
    routes = set()
    for ex in exercises:
        key = ex['sourceKey']
        path = 'exercises/' + slug(key) + '/'
        if not slug(key) or path in routes or key in by_key or ex['id'] != f'local:exercise:{key}':
            raise ValueError(f'Exercise does not have a unique stable route: {key}')
        ex.update(url=path, aliases=aliases.pop(key, []))
        by_key[key] = ex
        routes.add(path)
    if aliases:
        raise ValueError(f'Unknown exercise keys in search aliases: {sorted(aliases)}')
    exercises.sort(key=lambda x: (x['name'].casefold(), x['sourceKey']))
    same_muscle_category = defaultdict(list)
    for ex in exercises:
        for muscle in ex['primaryMuscles']:
            same_muscle_category[(muscle, ex['category'])].append(ex)
    for ex in exercises:
        seen = {ex['id']}
        related = []
        for muscle in ex['primaryMuscles']:
            for other in same_muscle_category[(muscle, ex['category'])]:
                if other['id'] not in seen:
                    related.append(other)
                    seen.add(other['id'])
        related.sort(key=lambda x: (x['equipment'] != ex['equipment'], x['name'].casefold()))
        write(output, ex['url'] + 'index.html', exercise_detail(ex, related[:4]))
    write(output, 'exercises.html', exercise_index(exercises))
    starter = starter_from_app(by_key)
    for path, content in workout_pages(starter):
        write(output, path, content)
    namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    doc = ET.Element('urlset', xmlns=namespace)
    for path in ['', 'exercises.html', 'workouts.html', starter['url'], *sorted(routes), 'legal/privacy-policy.html', 'legal/terms-and-conditions.html']:
        ET.SubElement(ET.SubElement(doc, 'url'), 'loc').text = CANONICAL + path
    ET.indent(doc, space='  ')
    ET.ElementTree(doc).write(output / 'sitemap.xml', encoding='utf-8', xml_declaration=True)
    print(f'Generated {len(exercises)} exercise pages and 1 built-in workout page.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output)
