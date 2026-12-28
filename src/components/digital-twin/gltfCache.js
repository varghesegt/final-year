/* ===================================================================
   Shared GLTF Model Cache & GPU Resource Lifecycle Helper
   - Downloads and parses each .glb binary exactly once.
   - Clones scene graph + BufferGeometries per mount so in-place kinematics
     (.translate(), PBR swaps) never corrupt the cached template.
   - Disposes viewer-owned geometries & materials cleanly on unmount to
     prevent WebGL VRAM leaks when switching between machines.
   =================================================================== */

import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const gltfCache = new Map();
const inflightLoads = new Map();

function instantiateFromCache(gltf) {
  const cloned = gltf.scene.clone(true);
  cloned.traverse((child) => {
    if (child.isMesh) {
      if (child.geometry) {
        child.geometry = child.geometry.clone();
      }
      child.userData = {
        ...child.userData,
        _cachedMaterial: true,
        _cachedGeometry: false,
      };
    }
  });
  return cloned;
}

/**
 * Loads a .glb model once and supplies an isolated scene instance whose
 * geometries can be freely transformed and disposed on unmount.
 */
export function loadCachedGltf(url, onLoad, onError) {
  if (gltfCache.has(url)) {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) onLoad(instantiateFromCache(gltfCache.get(url)), true);
    });
    return () => {
      cancelled = true;
    };
  }

  let cancelled = false;
  let promise = inflightLoads.get(url);
  if (!promise) {
    promise = new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          // Mark cached textures so viewer teardown never disposes shared textures
          gltf.scene.traverse((obj) => {
            if (obj.isMesh && obj.material) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => {
                m.userData = { ...(m.userData || {}), _cached: true };
                Object.keys(m).forEach((k) => {
                  const v = m[k];
                  if (v && v.isTexture) {
                    v.userData = { ...(v.userData || {}), _cached: true };
                  }
                });
              });
            }
          });
          gltfCache.set(url, gltf);
          inflightLoads.delete(url);
          resolve(gltf);
        },
        undefined,
        (err) => {
          inflightLoads.delete(url);
          reject(err);
        }
      );
    });
    inflightLoads.set(url, promise);
  }

  promise
    .then((gltf) => {
      if (!cancelled) onLoad(instantiateFromCache(gltf), false);
    })
    .catch((err) => {
      if (!cancelled && onError) onError(err);
    });

  return () => {
    cancelled = true;
  };
}

/**
 * Recursively disposes GPU geometries, non-cached materials, and non-cached
 * textures inside a Three.js scene/group.
 */
export function disposeSceneTransientResources(root) {
  if (!root) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  const disposedTex = new Set();

  const disposeMat = (mat) => {
    if (!mat || disposedMats.has(mat) || mat.userData?._cached) return;
    disposedMats.add(mat);
    Object.keys(mat).forEach((key) => {
      const val = mat[key];
      if (val && val.isTexture && !val.userData?._cached && !disposedTex.has(val)) {
        disposedTex.add(val);
        val.dispose?.();
      }
    });
    mat.dispose?.();
  };

  root.traverse((obj) => {
    if (obj.geometry && !obj.userData?._cachedGeometry && !disposedGeos.has(obj.geometry)) {
      disposedGeos.add(obj.geometry);
      obj.geometry.dispose?.();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach(disposeMat);
      else disposeMat(obj.material);
    }
  });
}

export function clearGltfCache() {
  gltfCache.clear();
  inflightLoads.clear();
}
