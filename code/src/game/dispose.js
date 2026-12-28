/** 释放一棵场景树的 Geometry / Material / Texture。共享资源放进 keep。 */
export function disposeTree(root, keep = new Set()) {
  if (!root) return;
  root.traverse(o => {
    if (o.geometry && !keep.has(o.geometry)) {
      o.geometry.dispose();
      keep.add(o.geometry);
    }
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) disposeMaterial(m, keep);
  });
}

export function disposeMaterial(mat, keep = new Set()) {
  if (!mat || keep.has(mat)) return;
  keep.add(mat);
  if (mat.userData?.depth) disposeMaterial(mat.userData.depth, keep);
  for (const key of Object.keys(mat)) {
    const v = mat[key];
    if (v && v.isTexture && !keep.has(v)) { v.dispose(); keep.add(v); }
  }
  if (mat.uniforms) {
    for (const u of Object.values(mat.uniforms)) {
      const v = u && u.value;
      if (v && v.isTexture && !keep.has(v)) { v.dispose(); keep.add(v); }
    }
  }
  mat.dispose?.();
}
