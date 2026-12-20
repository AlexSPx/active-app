#!/usr/bin/env python3
"""Check static files, direct crawl paths, and assets before publishing to Pages."""

from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
from urllib.parse import parse_qs, unquote, urlsplit
import xml.etree.ElementTree as ET

PROJECT_URL = 'https://alexspx.github.io/active-app/'


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = path
        self.ids = set()
        self.links = []
        self.anchor_links = []
        self.canonicals = []
        self.robots = None
        self.exercises = []
        self.feed(path.read_text(encoding='utf-8'))

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if 'id' in attributes:
            value = attributes['id']
            if value in self.ids:
                raise ValueError(f'{self.path}: duplicate id {value}')
            self.ids.add(value)
        if tag == 'a' and 'href' in attributes:
            self.anchor_links.append(attributes['href'])
        if tag == 'link' and attributes.get('rel') == 'canonical':
            self.canonicals.append(attributes['href'])
        if tag == 'meta' and attributes.get('name') == 'robots':
            self.robots = attributes.get('content')
        if 'data-exercise' in attributes:
            self.exercises.append(attributes['data-exercise'])
        for key in ('href', 'src', 'poster', 'data-demo-src'):
            if key in attributes:
                self.links.append(attributes[key])


def verify(root):
    pages = {path: Page(path) for path in root.rglob('*.html')}
    for required in ('index.html', 'exercises.html', 'exercise-viewer.html',
                     'legal/privacy-policy.html', 'legal/terms-and-conditions.html'):
        if root / required not in pages:
            raise ValueError(f'Missing required page: {required}')

    catalog = Path(__file__).resolve().parents[2] / 'apps/client/lib/data/exercise-catalog.json'
    expected_exercises = {row['id'] for row in json.loads(catalog.read_text(encoding='utf-8'))}

    for name in ('index.html', 'exercise-viewer.html'):
        allowed = ('styles.css', 'landing.css') if name == 'index.html' else ('exercises.css', 'styles.css')
        used = [link for link in pages[root / name].links if urlsplit(link).path in allowed]
        if len(used) != 1:
            raise ValueError(f'{name}: expected exactly one versioned stylesheet from {allowed}')
        stylesheet = urlsplit(used[0]).path
        version = sha256((root / stylesheet).read_bytes()).hexdigest()[:12]
        if used[0] != f'{stylesheet}?v={version}':
            raise ValueError(f'{name}: update the stylesheet URL to {stylesheet}?v={version}')
    if not (root / 'assets/exercise-viewer.mjs').is_file():
        raise ValueError('Missing exercise viewer bundle. Run bash apps/site/build.sh.')
    if 'noindex' not in (pages[root / 'exercise-viewer.html'].robots or ''):
        raise ValueError('The shared interactive viewer duplicates indexable exercise pages.')

    def local_target(path, link):
        url = urlsplit(link)
        if url.scheme or url.netloc:
            return None
        if url.path.startswith('/'):
            raise ValueError(f'{path}: {link} breaks repository-subpath hosting')
        target = (path.parent / unquote(url.path)).resolve() if url.path else path
        if target.is_dir():
            target /= 'index.html'
        if not target.is_relative_to(root) or not target.is_file():
            raise ValueError(f'{path}: missing or out-of-site target {link}')
        return target

    for path, page in pages.items():
        for link in page.links:
            target = local_target(path, link)
            fragment = urlsplit(link).fragment
            if target == root / 'exercise-viewer.html' and fragment.startswith('exercise='):
                values = parse_qs(fragment).get('exercise', [])
                if len(values) != 1 or values[0] not in expected_exercises:
                    raise ValueError(f'{path}: invalid exercise demo reference {link}')
            elif target in pages and fragment and unquote(fragment) not in pages[target].ids:
                raise ValueError(f'{path}: missing fragment {link}')

    for path in root.rglob('*.css'):
        for link in re.findall(r'url\(\s*[\'\"]?([^\'\")\s]+)[\'\"]?\s*\)', path.read_text(encoding='utf-8')):
            local_target(path, link)

    def verify_listing(index, directory, exercise=False):
        details = set((root / directory).glob('*/index.html'))
        page = pages[root / index]
        linked_pages = {local_target(page.path, link) for link in page.anchor_links}
        crawled = set()
        if not details or not details.issubset(linked_pages):
            raise ValueError(f'{index}: some detail pages have no ordinary link for crawlers')
        for file in details:
            route = file.relative_to(root).as_posix().removesuffix('index.html')
            page = pages[file]
            if page.canonicals != [PROJECT_URL + route] or 'noindex' in (page.robots or ''):
                raise ValueError(f'{file}: invalid canonical or indexing robots directive')
            if exercise:
                demos = page.exercises
                if len(demos) != 1 or demos[0] not in expected_exercises or demos[0] in crawled:
                    raise ValueError(f'{file}: expected one unique exercise player reference')
                crawled.add(demos[0])
        if exercise and crawled != expected_exercises:
            raise ValueError('The crawlable exercise inventory does not match the app catalog.')
        return {PROJECT_URL + p.relative_to(root).as_posix().removesuffix('index.html') for p in details}

    details = verify_listing('exercises.html', 'exercises', True)
    xml = ET.parse(root / 'sitemap.xml')
    locations = [x.text for x in xml.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    expected = details | {PROJECT_URL + route for route in ('', 'exercises.html', 'legal/privacy-policy.html', 'legal/terms-and-conditions.html')}
    if set(locations) != expected or len(locations) != len(expected):
        raise ValueError('The sitemap does not match the static page inventory.')
    print(f'PASS: {len(pages)} pages, {len(expected_exercises)} distinct demo IDs. Local links, fragments, canonical URLs, sitemap, and assets resolve.')


if __name__ == '__main__':
    verify(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / '_site')
