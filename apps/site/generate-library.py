#!/usr/bin/env python3
"""Generate the public exercise library from the app's public source."""

import argparse
from collections import defaultdict
from hashlib import sha256
import html
import json
from pathlib import Path
import re
import unicodedata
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


def page(title, description, route, body, *, prefix='', section='Exercises', interactive=False, stylesheet='library.css', head_extra=''):
    navigation = [('The app', 'index.html#the-app'), ('Exercises', 'exercises.html')]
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
  {head_extra}<link rel="stylesheet" href="{prefix}{stylesheet}">
  {scripts}
</head>
<body>
  <a class="skip-link" href="#content">Skip to content</a>
  <header class="topbar shell">
    <a class="brand" href="{prefix}index.html" aria-label="Active Next home">
      <img class="brand-mark" src="{prefix}assets/icon.png" alt="" width="39" height="39">
      Active Next
    </a>
    <nav class="site-nav" aria-label="Main navigation">{links}</nav>
    <a class="top-install" href="{PLAY}"><span>Get the app</span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M8 6h10v10" /></svg></a>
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
    </section>
    {listing_filters(exercises)}
    <div class="catalog-results">
      <p class="results-status" id="catalog-status" aria-live="polite">{len(exercises)} exercises</p>
      <ul class="catalog-grid" id="catalog-results" aria-label="Exercises">{''.join(cards)}</ul>
      <button class="primary" id="catalog-more" type="button" hidden>Show more exercises</button>
    </div>'''
    return page('Exercise library', f'Browse {len(exercises)} exercises with interactive 3D demos. Find movements by equipment, muscles worked, or name.', 'exercises.html', body, interactive=True)


def exercise_detail(ex, related, viewer_stylesheet):
    name = esc(ex['name'])
    gear, kind, level = equipment(ex['equipment']), label(ex['category']), label(ex['level'])
    static_muscles = ''.join(
        f'<div class="muscle-static"><span>{esc(label(m))}</span><span class="role">Primary</span></div>'
        for m in ex['primaryMuscles']
    ) + ''.join(
        f'<div class="muscle-static"><span>{esc(label(m))}</span><span class="role">Supporting</span></div>'
        for m in ex['secondaryMuscles']
    )
    if ex['instructions']:
        instructions = '<ol class="steps">' + ''.join(f'<li>{esc(step)}</li>' for step in ex['instructions']) + '</ol>'
    else:
        instructions = '<p>The catalog does not include written instructions for this movement. Use the 3D viewer above to inspect it.</p>'
    more = ''.join(f'<li><a href="../../{item["url"]}">{esc(item["name"])}</a></li>' for item in related)
    related_section = f'<section class="nearby" aria-labelledby="related"><h2 id="related">Related exercises</h2><ul>{more}</ul></section>' if more else ''
    aliases = f'<p class="also-known">Also called: {esc(", ".join(ex["aliases"]))}</p>' if ex['aliases'] else ''
    head_extra = (
        '<link rel="preload" href="../../assets/anatomy.glb" as="fetch" crossorigin>\n  '
        '<link rel="modulepreload" href="../../assets/exercise-viewer.mjs">\n  '
        '<script type="module">\n'
        "    import('../../assets/exercise-viewer.mjs').catch((error) => {\n"
        "      const status = document.getElementById('status');\n"
        "      if (status && status.textContent === 'Loading 3D model…') {\n"
        "        status.textContent = 'The 3D viewer could not load. Reload this page to try again.';\n"
        "      }\n"
        "      console.error(error);\n"
        "    });\n"
        '  </script>\n  '
    )
    body = f'''    <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="../../exercises.html">Exercise library</a><span aria-hidden="true">/</span><span aria-current="page">{name}</span></nav>
    <section class="detail-heading">
      <p class="eyebrow">Exercise demo / {esc(kind)}</p>
      <h1 id="exercise-name">{name}</h1>
      <div class="chips"><span>{esc(gear)}</span><span>{esc(level)}</span><span>{esc(kind)}</span></div>
      {aliases}
    </section>
    <section class="exercise-panel" aria-label="Interactive 3D exercise viewer">
      <div class="exercise-layout">
        <div class="exercise-player">
          <div class="camera-views" role="group" aria-label="Camera views">
            <button type="button" data-view="angle" aria-pressed="true">¾ view</button>
            <button type="button" data-view="front" aria-pressed="false">Front</button>
            <button type="button" data-view="side" aria-pressed="false">Side</button>
            <button type="button" data-view="back" aria-pressed="false">Back</button>
          </div>
          <div class="exercise-stage" id="stage" data-exercise="{esc(ex['id'])}">
            <p id="status" role="status">Loading 3D model…</p>
            <noscript><p>Enable JavaScript and WebGL 2 to play the 3D demo. Exercise details and instructions are below.</p></noscript>
          </div>
          <div class="exercise-transport">
            <button type="button" id="play" disabled>Play</button>
            <label for="timeline"><span>Rep timeline</span><span id="phase"></span></label>
            <input id="timeline" type="range" min="0" max="4" step="any" value="0" disabled>
            <output for="timeline" id="time"></output>
            <select id="speed" aria-label="Playback speed">
              <option value=".5">0.5×</option>
              <option value="1" selected>1×</option>
            </select>
          </div>
          <p class="exercise-hint">Drag to rotate. Scroll or pinch to zoom.</p>
        </div>
        <aside class="exercise-details" aria-label="Muscles and form">
          <section>
            <h3>Muscles worked</h3>
            <div id="legend">{static_muscles}</div>
            <label for="muscle">Inspect a muscle group</label>
            <select id="muscle">
              <option value="">Exercise highlights</option>
              <option value="gray">All gray</option>
            </select>
          </section>
          <section>
            <h3>Form cues</h3>
            <ol id="cues"></ol>
          </section>
        </aside>
      </div>
    </section>
    <section class="reading" aria-labelledby="steps"><p class="eyebrow">The movement</p><h2 id="steps">How to do {name}</h2>{instructions}</section>
    {related_section}
    <div class="exercise-credits">
      <p>
        <a href="{SOURCE}">Exercise information from Free Exercise DB</a>.
        Anatomy adapted from <a href="https://github.com/Charleeh/ecorche">Écorché</a> (BodyParts3D © DBCLS and Z-Anatomy by Gauthier Kervyn).
        Head by <a href="https://github.com/ICT-VGL/ICT-FaceKit">USC ICT</a>.
        Hands and feet by <a href="https://github.com/makehumancommunity/makehuman">MakeHuman</a>.
        <a href="../../assets/CC-BY-SA-4.0.txt">CC BY-SA 4.0</a> and <a href="../../assets/ICT-FaceKit-LICENSE.txt">ICT FaceKit license</a>.
      </p>
      <a id="download-model" href="../../assets/anatomy.glb" download>Download 3D model</a>
    </div>'''
    gear_text = f' ({gear.lower()})' if ex['equipment'] else ''
    description = f'{ex["name"]}: {kind.lower()} exercise{gear_text}. Explore the 3D demo, muscles worked, and available instructions.'
    return page(f'{ex["name"]} exercise demo', description, ex['url'], body, prefix='../../', stylesheet=viewer_stylesheet, head_extra=head_extra)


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
    viewer_hash = sha256((REPO / 'apps/site/exercises.css').read_bytes()).hexdigest()[:12]
    viewer_stylesheet = f'exercises.css?v={viewer_hash}'
    for ex in exercises:
        seen = {ex['id']}
        related = []
        for muscle in ex['primaryMuscles']:
            for other in same_muscle_category[(muscle, ex['category'])]:
                if other['id'] not in seen:
                    related.append(other)
                    seen.add(other['id'])
        related.sort(key=lambda x: (x['equipment'] != ex['equipment'], x['name'].casefold()))
        write(output, ex['url'] + 'index.html', exercise_detail(ex, related[:4], viewer_stylesheet))
    write(output, 'exercises.html', exercise_index(exercises))
    namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    doc = ET.Element('urlset', xmlns=namespace)
    for path in ['', 'exercises.html', *sorted(routes), 'legal/privacy-policy.html', 'legal/terms-and-conditions.html']:
        ET.SubElement(ET.SubElement(doc, 'url'), 'loc').text = CANONICAL + path
    ET.indent(doc, space='  ')
    ET.ElementTree(doc).write(output / 'sitemap.xml', encoding='utf-8', xml_declaration=True)
    print(f'Generated {len(exercises)} exercise pages.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output)
