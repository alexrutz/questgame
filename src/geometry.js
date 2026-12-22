import { Color, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Bake a flat colour into a geometry, so many parts can share one draw call. */
export function tint(geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const { r, g: green, b } = new Color(color);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([r, green, b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  g.computeVertexNormals(); // unshared vertices, so this gives crisp facets
  return g;
}

export const merge = (parts) => mergeGeometries(parts);
