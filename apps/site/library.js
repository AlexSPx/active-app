(() => {
  // Old shared URLs selected the exercise by its app ID in a URL fragment.
  // Keep the original full viewer and honor those links without indexing duplicates.
  const form = document.getElementById('catalog-filters');
  if (form) {
    const hash = new URLSearchParams(location.hash.slice(1));
    const query = new URLSearchParams(location.search);
    const exercise = hash.get('exercise') || query.get('exercise');
    if (exercise || hash.has('mode')) {
      if (exercise) hash.set('exercise', exercise);
      location.replace(`exercise-viewer.html#${hash}`);
      return;
    }

    const search = document.getElementById('exercise-search');
    const results = document.getElementById('catalog-results');
    const status = document.getElementById('catalog-status');
    const more = document.getElementById('catalog-more');
    const filters = [...form.querySelectorAll('[data-filter]')];
    const normalize = value => value.normalize('NFKD').toLowerCase().replace(/\p{Mark}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const records = Array.from(results.children, element => ({
      element,
      name: normalize(element.dataset.name),
      text: normalize(element.dataset.terms),
      tags: { ...element.dataset },
    }));
    const step = 36;
    let visible = step;
    let frame;

    function update() {
      const needle = normalize(search.value);
      const terms = needle.split(' ').filter(Boolean);
      const active = filters.flatMap(filter => filter.value ? [[filter.dataset.filter, filter.value]] : []);
      const found = records.filter(record => terms.every(term => record.text.includes(term)) &&
        active.every(([key, value]) => record.tags[key].split(' ').includes(value)));
      if (needle) {
        const rank = record => record.name === needle ? 0 : record.name.startsWith(needle) ? 1 : record.name.includes(needle) ? 2 : 3;
        found.sort((a, b) => rank(a) - rank(b));
      }
      const displayed = found.slice(0, visible);
      // Keep results in the document for native links and a complete no-JS index.
      // The visible order must also be the keyboard and assistive-tech reading order.
      const showing = new Set(displayed.map(record => record.element));
      for (const { element } of records) element.hidden = !showing.has(element);
      const ordered = document.createDocumentFragment();
      for (const { element } of displayed) ordered.append(element);
      results.prepend(ordered);
      more.hidden = found.length <= visible;
      status.textContent = found.length ? `${found.length} ${found.length === 1 ? 'exercise' : 'exercises'}${found.length > visible ? ` · showing ${visible}` : ''}` : 'No matches. Try a different search or clear the filters.';
    }
    function refresh() {
      visible = step;
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    form.hidden = false;
    form.addEventListener('submit', event => { event.preventDefault(); refresh(); });
    form.addEventListener('input', refresh);
    form.addEventListener('reset', refresh);
    more.addEventListener('click', () => {
      const firstAdded = visible;
      visible += step;
      update();
      results.children[firstAdded]?.querySelector('a')?.focus();
    });
    update();
  }

  const button = document.querySelector('[data-demo-src]');
  if (button) {
    button.hidden = false;
    button.addEventListener('click', () => {
      const frame = document.createElement('iframe');
      frame.className = 'demo-frame';
      frame.title = `${button.dataset.demoName} interactive 3D demo`;
      frame.src = button.dataset.demoSrc;
      frame.addEventListener('load', () => frame.focus(), { once: true });
      document.getElementById('demo-mount').append(frame);
      document.getElementById('demo-intro').hidden = true;
    }, { once: true });
  }
})();
