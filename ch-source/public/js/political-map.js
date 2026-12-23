const normalized = 10000;
const resolution = 2100;

export function effectivePaint(edits = []) {
  const reset = edits.findLastIndex(e => e.kind === 'reset-transfers');
  return edits.filter((e, i) => e.kind !== 'reset-transfers' && !(e.kind === 'transfer' && i < reset));
}

export function initialPoliticalRegions(sc, base) {
  const stored = sc.politicalMaps?.[base.fileName];
  if (stored) return stored;
  const layer = sc.mapLayers.find(l => l.year === base.year && l.type === 'Territory');
  const legacy = sc.territoryRegions?.[layer?.fileName];
  if (legacy) return Object.entries(legacy.paths).map(([id, d]) => ({
    countryId: Number(id), name: sc.countries.find(c => c.id === Number(id))?.name,
    path: d, width: legacy.width, height: legacy.height
  }));
  return (sc.boundarySets?.[base.fileName] || []).filter(r => r.kind === 'state' && r.name === r.country);
}

export function buildPoliticalMap(sc, base, regionsByKey, stateGroups) {
  const land = sc.landMasks?.[base.fileName];
  const width = resolution, height = land ? Math.round(width * land.height / land.width) : resolution;
  const size = width * height;
  const owners = new Uint32Array(size);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let landPixels;
  if (land) {
    ctx.setTransform(width / land.width, 0, 0, height / land.height, 0, 0);
    ctx.fill(new Path2D(land.path), 'evenodd');
    landPixels = ctx.getImageData(0, 0, width, height).data;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
  }
  const polities = [null], indexes = new Map();
  const countries = stateGroups ? stateGroups.map((state, i) => ({ id: i + 1, name: state.name })) : sc.countries;
  const country = id => countries.find(c => c.id === Number(id));
  const palette = new Map((sc.boundarySets?.[base.fileName] || []).map(r => [r.country, r.color]));
  function polity(region) {
    const regionName = region.country || region.name;
    const aliasKey = regionName?.toLocaleLowerCase();
    const alias = !stateGroups && aliasKey && Object.hasOwn(sc.mapCountryAliases || {}, aliasKey) ? sc.mapCountryAliases[aliasKey] : undefined;
    const id = region.countryId ?? alias;
    const c = id != null ? country(id) : countries.find(c => c.name === regionName);
    if (id != null && !c) {
      if (!indexes.has('unassigned')) {
        indexes.set('unassigned', polities.length);
        polities.push({ color: '#ffffff', unassigned: true });
      }
      return indexes.get('unassigned');
    }
    if (!c && !region.name && !region.country) return 0;
    const name = c?.name || region.country || region.name;
    const key = c ? 'id:' + c.id : 'name:' + name;
    if (!indexes.has(key)) {
      indexes.set(key, polities.length);
      polities.push({ id: c?.id, name, color: region.color || palette.get(name) || 'hsl(' + (polities.length * 137.508 % 360) + ' 45% 65%)' });
    }
    return indexes.get(key);
  }
  function pathOf(rings) {
    const path = new Path2D();
    for (const ring of rings || []) {
      if (!ring.length) continue;
      path.moveTo(...ring[0]);
      for (const point of ring.slice(1)) path.lineTo(...point);
      path.closePath();
    }
    return path;
  }
  function apply(region, brushWidth, clipToLand = false) {
    const index = polity(region);
    if (!index) return;
    if (region.color && !polities[index].unassigned) polities[index].color = region.color;
    const rings = region.rings || [];
    const points = brushWidth ? region.points : rings.flat();
    if (!points?.length && !region.path) return;
    const bounds = [0, 0, width, height];
    if (!region.path) {
      let minX = normalized, minY = normalized, maxX = 0, maxY = 0;
      for (const [x, y] of points) {
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
      const margin = (brushWidth || 0) / 2;
      bounds[0] = Math.max(0, Math.floor((minX - margin) * width / normalized) - 1);
      bounds[1] = Math.max(0, Math.floor((minY - margin) * height / normalized) - 1);
      bounds[2] = Math.min(width, Math.ceil((maxX + margin) * width / normalized) + 1) - bounds[0];
      bounds[3] = Math.min(height, Math.ceil((maxY + margin) * height / normalized) + 1) - bounds[1];
    }
    const [x, y, w, h] = bounds;
    if (w <= 0 || h <= 0) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(x, y, w, h);
    ctx.save();
    ctx.setTransform(width / normalized, 0, 0, height / normalized, 0, 0);
    if (region.clip) ctx.clip(new Path2D(region.clip), 'evenodd');
    if (brushWidth) {
      const path = new Path2D();
      path.moveTo(...points[0]);
      for (const point of points.slice(1)) path.lineTo(...point);
      ctx.lineWidth = brushWidth; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke(path);
      // A brush click must paint even when all sampled coordinates coincide.
      ctx.beginPath(); ctx.arc(...points[0], brushWidth / 2, 0, Math.PI * 2); ctx.fill();
    } else if (region.path) {
      ctx.setTransform(width / region.width, 0, 0, height / region.height, 0, 0);
      ctx.fill(new Path2D(region.path), 'evenodd');
    } else ctx.fill(pathOf(rings), 'evenodd');
    ctx.restore();
    const pixels = ctx.getImageData(x, y, w, h).data;
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        const pixel = (y + row) * width + x + col;
        if (pixels[(row * w + col) * 4 + 3] >= 128 && (!clipToLand || !landPixels || landPixels[pixel * 4 + 3] >= 128)) owners[pixel] = index;
      }
    }
  }
  if (stateGroups) {
    stateGroups.forEach((state, i) => {
      for (const province of state.members) apply({ ...province, countryId: i + 1 }, undefined, true);
    });
  } else {
    for (const region of initialPoliticalRegions(sc, base)) apply(region);
    for (const edit of effectivePaint(base.paint)) {
      if (edit.kind === 'import') {
        for (const r of edit.regions) if (r.country || r.countryId) apply(r, undefined, true);
      } else if (edit.kind === 'recolor') {
        if (country(edit.countryId)) polities[polity(edit)].color = edit.color;
      } else if (edit.countryId) {
        const regions = edit.kind === 'transfer' ? (edit.regions || [edit.region]).map(key => regionsByKey.get(key)) : [{ rings: [edit.points] }];
        for (const region of regions) if (region) apply({ ...region, countryId: edit.countryId, color: edit.color, points: edit.points, clip: edit.clip }, edit.kind === 'freehand' ? edit.width : undefined, true);
      }
    }
  }
  // Trace the final ownership grid, so outlines contain only the current international borders.
  const stride = width + 1;
  const edges = polities.map(() => new Map());
  const distance = new Uint16Array(size);
  const ends = polities.map(() => ({ score: -1, x: 0, y: 0 }));
  function edge(id, a, b) {
    const map = edges[id];
    if (!map.has(a)) map.set(a, []);
    map.get(a).push(b);
  }
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const id = owners[i];
      if (!id) continue;
      const top = y === 0 || owners[i - width] !== id;
      const bottom = y === height - 1 || owners[i + width] !== id;
      const left = x === 0 || owners[i - 1] !== id;
      const right = x === width - 1 || owners[i + 1] !== id;
      const v = y * stride + x;
      if (top) edge(id, v, v + 1);
      if (right) edge(id, v + 1, v + stride + 1);
      if (bottom) edge(id, v + stride + 1, v + stride);
      if (left) edge(id, v + stride, v);
      distance[i] = top || bottom || left || right ? 1 : 1 + Math.min(distance[i - 1], distance[i - width]);
    }
  }
  for (let y = height - 1, i = size - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--, i--) {
      const id = owners[i];
      if (!id) continue;
      if (distance[i] > 1) distance[i] = Math.min(distance[i], 1 + distance[i + 1], 1 + distance[i + width]);
      if (distance[i] > ends[id].score) ends[id] = { score: distance[i], x, y };
    }
  }
  const shapes = [];
  const xy = v => [v % stride, Math.floor(v / stride)];
  const point = v => { const [x, y] = xy(v); return Math.round(x * normalized / width) + ',' + Math.round(y * normalized / height); };
  for (let id = 1; id < polities.length; id++) {
    const map = edges[id], paths = [];
    while (map.size) {
      const first = map.keys().next().value;
      let prev, cur = first, direction, ring = [];
      do {
        const options = map.get(cur);
        const next = options.length === 1 || prev === undefined ? options[0]
          : options.find(v => v - cur === (direction === 1 ? stride : direction === stride ? -1 : direction === -1 ? -stride : 1)) ?? options[0];
        const nextDirection = next - cur;
        if (nextDirection !== direction) ring.push(cur);
        options.splice(options.indexOf(next), 1);
        if (!options.length) map.delete(cur);
        prev = cur; cur = next; direction = nextDirection;
      } while (cur !== first);
      if (ring.length >= 3) paths.push('M' + ring.map(point).join(' ') + 'Z');
    }
    if (!paths.length) continue;
    const { x, y, score } = ends[id];
    shapes.push({ ...polities[id], d: paths.join(' '), x: (x + .5) / width * 100, y: (y + .5) / height * 100, radius: score / width * 100 });
  }
  const regionOwners = new Map();
  function ownersOf(region) {
    if (region.members) return [...new Set(region.members.flatMap(ownersOf))];
    if (regionOwners.has(region.key)) return regionOwners.get(region.key);
    const points = (region.rings || []).flat();
    if (!points.length) return [];
    let left = width, right = 0, top = height, bottom = 0;
    for (const [x, y] of points) {
      left = Math.min(left, Math.floor(x * width / normalized));
      right = Math.max(right, Math.ceil(x * width / normalized));
      top = Math.min(top, Math.floor(y * height / normalized));
      bottom = Math.max(bottom, Math.ceil(y * height / normalized));
    }
    const w = right - left, h = bottom - top, result = new Set();
    if (w > 0 && h > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(left, top, w, h);
      ctx.setTransform(width / normalized, 0, 0, height / normalized, 0, 0);
      ctx.fill(pathOf(region.rings), 'evenodd');
      const pixels = ctx.getImageData(left, top, w, h).data;
      for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
        if (pixels[(row * w + col) * 4 + 3] >= 128) {
          const owner = polities[owners[(top + row) * width + left + col]];
          if (owner && !owner.unassigned) result.add(owner);
        }
      }
    }
    const found = [...result];
    regionOwners.set(region.key, found);
    return found;
  }
  return {
    shapes, ownersOf,
    countryColor(id) { return polities[indexes.get('id:' + id)]?.color; },
    ownerAt(x, y) {
      const owner = polities[owners[Math.min(height - 1, Math.max(0, Math.floor(y * height / normalized))) * width + Math.min(width - 1, Math.max(0, Math.floor(x * width / normalized)))]];
      return owner?.unassigned ? undefined : owner;
    }
  };
}





