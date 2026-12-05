/**
 * modelLibrary.js - GLB Model Asset Manager & Clone Factory
 * Loads storage_ship_separated.glb (Quay, Ship, QuayCrane, Truck, Warehouse)
 * and standalone container GLBs. Normalizes scale/pivots to real-world metrics,
 * shares geometries/materials, and provides zero-crash procedural fallbacks.
 */

export class ModelLibrary {
  constructor() {
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);
    this.cache = new Map(); // url -> Promise<GLTF>
    this.clones = []; // Tracked cloned instances
    this.materialsCache = new Map(); // Shared cloned materials
    this.containerGeometry = null;
    this.containerMaterial = null;
    this.oceanMaterial = null;
    this.isDisposed = false;

    // Available GLB asset paths in frontend/models/
    this.paths = {
      oceanModel: '/models/Ocean/Ocean%20by%20Poly%20by%20Google%20-%20faUostvShTI.glb',
      storageShipSeparated: '/models/Ships/storage_ship_separated.glb',
      storageShipRaw: '/models/Ships/Storage%20Ship%20by%20Alex%20Safayan%20-%20bzRjbJ74JCr.glb',
      containerDavid: '/models/Containers/Shipping%20Container%20by%20Davidlamic000%20-%2083Cai5aKxa.glb',
      containerKolos: '/models/Containers/Container%20by%20KolosStudios%20-%20CQMziXZfYh.glb',
      containerClint: '/models/Containers/Shipping%20Container%20by%20Clint%20Chilcott%20-%20dlBoC4Wkzp2.glb'
    };
  }

  /**
   * Load a GLB file once and return cached GLTF scene.
   */
  async loadGLB(url) {
    if (this.cache.has(url)) {
      return this.cache.get(url);
    }

    const THREE = this.THREE || window.THREE;
    if (!THREE || !THREE.GLTFLoader) {
      console.warn(`[ModelLibrary] GLTFLoader is not available. Falling back to procedural geometry for: ${url}`);
      return null;
    }

    const loadPromise = new Promise((resolve) => {
      const loader = new THREE.GLTFLoader();
      loader.load(
        url,
        (gltf) => {
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn(`[ModelLibrary] Failed to load GLB: ${url}. Reason:`, err);
          resolve(null);
        }
      );
    });

    this.cache.set(url, loadPromise);
    return loadPromise;
  }

  /**
   * Extract a named root node from the separated Storage Ship GLB.
   */
  async getSeparatedNode(nodeName) {
    const gltf = await this.loadGLB(this.paths.storageShipSeparated);
    if (!gltf || !gltf.scene) {
      return null;
    }

    let found = gltf.scene.getObjectByName(nodeName);
    if (!found) {
      // Traverse scene if not direct child
      gltf.scene.traverse((child) => {
        if (!found && child.name === nodeName) {
          found = child;
        }
      });
    }
    return found || null;
  }

  /**
   * Normalize asset pivot to bottom-center (0, 0, 0) and scale UNIFORMLY using ONE scale factor
   * so proportions are NEVER distorted (eliminates "pancake" trucks / stretched meshes).
   */
  normalizeAsset(object, options = {}) {
    // Backward compatibility: if array passed as 2nd arg
    let opts = options;
    if (Array.isArray(opts)) {
      opts = { targetSize: opts };
    }

    const THREE = this.THREE || window.THREE;
    const wrapper = new THREE.Group();

    // 1. Orientation corrections first
    if (opts.rotation) {
      object.rotation.set(opts.rotation.x || 0, opts.rotation.y || 0, opts.rotation.z || 0);
      object.updateMatrix();
      object.updateMatrixWorld(true);
    }

    // 2. Measure bounding box
    const box = new THREE.Box3().setFromObject(object);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // 3. Offset pivot so base center is at (0, 0, 0) (or top at 0 if alignTop is requested)
    const yOffset = opts.alignTop ? -box.max.y : -box.min.y;
    object.position.set(-center.x, yOffset, -center.z);
    wrapper.add(object);

    // 4. Calculate ONE strict uniform scale factor
    let scale = 1.0;
    if (opts.targetLength) {
      const maxHoriz = Math.max(size.x, size.z);
      if (maxHoriz > 0) scale = opts.targetLength / maxHoriz;
    } else if (opts.targetHeight) {
      if (size.y > 0) scale = opts.targetHeight / size.y;
    } else if (Array.isArray(opts.targetSize)) {
      const maxTarget = Math.max(...opts.targetSize);
      const maxSource = Math.max(size.x, size.y, size.z);
      if (maxSource > 0) scale = maxTarget / maxSource;
    }

    // STRICT UNIFORM SCALING: all 3 axes receive the exact same scale factor
    wrapper.scale.set(scale, scale, scale);
    return wrapper;
  }

  /**
   * Clone a node hierarchy while reusing geometries and materials.
   */
  cloneShared(source) {
    if (!source) return null;
    const clone = source.clone(true);
    this.clones.push(clone);
    return clone;
  }

  /**
   * 1. Get Dock / Quay Base Section.
   * Real-world dimensions: uniform scale with berth length = 80m.
   */
  async getDockBase() {
    const quayNode = await this.getSeparatedNode('Quay');
    if (quayNode) {
      const clone = this.cloneShared(quayNode);
      clone.traverse(child => {
        if (child.isMesh) {
          // Hide duplicate platform slab (group190893547 / mat15 / mat16 / mat17), water meshes (group147904597),
          // and any cyan/blue translucent baked geometry (mat5, mat3, or transparent)
          const name = child.name || '';
          const matName = child.material ? child.material.name : '';
          if (
            name.includes('147904597') ||
            name.includes('190893547') ||
            matName === 'mat15' ||
            matName === 'mat5' ||
            matName === 'mat3' ||
            (child.material && (
              child.material.transparent ||
              (child.material.color && child.material.color.getHex() === 0x2bd4e8)
            ))
          ) {
            child.visible = false;
          }
        }
      });
      // Normalize remaining quay surface details so top rests flush at y = 0
      return this.normalizeAsset(clone, { targetLength: 80.0, rotation: { y: Math.PI / 2 }, alignTop: true });
    }

    console.warn('[ModelLibrary] getDockBase: Falling back to procedural apron geometry.');
    return null;
  }

  /**
   * 2. Get Ship-to-Shore (STS) Quay Crane.
   * Real-world dimensions: uniform scale with gantry height = 38m.
   */
  async getQuayCrane() {
    const craneNode = await this.getSeparatedNode('QuayCrane');
    if (craneNode) {
      const clone = this.cloneShared(craneNode);
      return this.normalizeAsset(clone, { targetHeight: 38.0, rotation: { y: Math.PI / 2 } });
    }

    console.warn('[ModelLibrary] getQuayCrane: Falling back to procedural crane geometry.');
    return null;
  }

  /**
   * 3. Get Container Vessel Ship Model.
   * Real-world dimensions: uniform scale with vessel length = 76m parallel to quay.
   */
  async getShip() {
    const shipNode = await this.getSeparatedNode('Ship');
    if (shipNode) {
      const countStats = (root) => {
        let meshes = 0;
        let tris = 0;
        root.traverse(c => {
          if (c.isMesh && c.geometry) {
            meshes++;
            const g = c.geometry;
            tris += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
          }
        });
        return { meshes, tris: Math.round(tris) };
      };
      const origStats = countStats(shipNode);
      let clone = this.cloneShared(shipNode);
      clone.traverse(child => {
        if (child.isMesh) {
          child.visible = true;
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      const cloneStats = countStats(clone);
      if (cloneStats.meshes !== origStats.meshes || cloneStats.tris !== origStats.tris) {
        console.warn(`[ModelLibrary] Ship mesh/tri mismatch (clone ${cloneStats.meshes}/${cloneStats.tris} vs orig ${origStats.meshes}/${origStats.tris}); rebuilding from original.`);
        clone = shipNode.clone(true);
        clone.traverse(child => {
          if (child.isMesh) {
            child.visible = true;
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
      }
      return this.normalizeAsset(clone, { targetLength: 76.0, rotation: { y: Math.PI / 2 } });
    }

    console.warn('[ModelLibrary] getShip: Falling back to procedural lofted vessel.');
    return null;
  }

  /**
   * 4. Get Warehouse Shed.
   * Real-world dimensions: uniform scale with length = 36m.
   */
  async getWarehouse() {
    const whNode = await this.getSeparatedNode('Warehouse');
    if (whNode) {
      const clone = this.cloneShared(whNode);
      return this.normalizeAsset(clone, { targetLength: 36.0 });
    }

    console.warn('[ModelLibrary] getWarehouse: Falling back to procedural warehouse.');
    return null;
  }

  /**
   * 5. Get Terminal Tractor / Truck.
   * Real-world dimensions: uniform scale with length = 9.2m (no pancaking).
   * Aligns raw GLB so cab leads towards +Z (forward) with wheels bottom at y = 0.
   */
  async getTruck() {
    const truckNode = await this.getSeparatedNode('Truck');
    if (truckNode) {
      const clone = this.cloneShared(truckNode);
      // Raw GLB truck has cab facing -Z; rotate 180 deg around Y so cab leads towards +Z
      return this.normalizeAsset(clone, { targetLength: 9.2, rotation: { y: Math.PI } });
    }

    console.warn('[ModelLibrary] getTruck: Falling back to procedural tractor.');
    return null;
  }

  /**
   * 6. Get Container Model or Geometry for InstancedMesh.
   * Extracts clean geometry from Davidlamic000 (single primitive) or procedural fallback.
   */
  async getContainerGeometryAndMaterial() {
    if (this.containerGeometry && this.containerMaterial) {
      return { geometry: this.containerGeometry, material: this.containerMaterial };
    }

    const THREE = this.THREE || window.THREE;
    const gltf = await this.loadGLB(this.paths.containerDavid);

    if (gltf && gltf.scene) {
      let targetMesh = null;
      gltf.scene.traverse((child) => {
        if (child.isMesh && !targetMesh) {
          targetMesh = child;
        }
      });

      if (targetMesh && targetMesh.geometry) {
        // Clone and normalize geometry to 40ft ISO dimensions (12.19m x 2.59m x 2.44m)
        const geom = targetMesh.geometry.clone();
        if (geom.attributes && geom.attributes.color) {
          geom.deleteAttribute('color');
        }
        geom.computeBoundingBox();
        const bbox = geom.boundingBox;
        const sizeX = bbox.max.x - bbox.min.x;
        const sizeY = bbox.max.y - bbox.min.y;
        const sizeZ = bbox.max.z - bbox.min.z;

        const scaleX = sizeX > 0 ? 2.44 / sizeX : 1;
        const scaleY = sizeY > 0 ? 2.59 / sizeY : 1;
        const scaleZ = sizeZ > 0 ? 12.19 / sizeZ : 1;

        geom.center();
        geom.scale(scaleX, scaleY, scaleZ);

        // Instanced material with white base color and vertexColors=false so instanceColor drives tint cleanly
        const mat = new THREE.MeshLambertMaterial({
          color: 0xffffff,
          vertexColors: false,
          roughness: 0.6
        });

        this.containerGeometry = geom;
        this.containerMaterial = mat;
        return { geometry: geom, material: mat };
      }
    }

    // Procedural fallback geometry
    console.warn('[ModelLibrary] Container GLB not loaded. Using procedural ISO 40ft BoxGeometry.');
    const fallbackGeom = new THREE.BoxGeometry(6.06, 2.59, 2.44);
    const fallbackMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.containerGeometry = fallbackGeom;
    this.containerMaterial = fallbackMat;
    return { geometry: fallbackGeom, material: fallbackMat };
  }

  /**
   * Get single cloned container Object3D with optional tint.
   */
  async getContainer(colourHex = 0x2b547e, is40ft = true) {
    const THREE = this.THREE || window.THREE;
    const { geometry, material } = await this.getContainerGeometryAndMaterial();

    const mat = material.clone();
    mat.color.setHex(colourHex);
    this.materialsCache.set(colourHex, mat);

    const mesh = new THREE.Mesh(geometry, mat);
    const group = new THREE.Group();
    group.add(mesh);
    return group;
  }

  /**
   * 7. Get Ocean Material from Ocean GLB (Poly by Google) or procedural fallback.
   * Uses faceted ocean blue color palette with flatShading = true.
   */
  async getOceanMaterial() {
    if (this.oceanMaterial) {
      return this.oceanMaterial;
    }

    const THREE = this.THREE || window.THREE;
    const gltf = await this.loadGLB(this.paths.oceanModel);

    let baseColor = new THREE.Color(0.12, 0.28, 0.50); // Poly by Google baseColorFactor [0.12, 0.28, 0.5, 1]
    if (gltf && gltf.scene) {
      gltf.scene.traverse((child) => {
        if (child.isMesh && child.material && child.material.color) {
          baseColor.copy(child.material.color);
        }
      });
    } else {
      console.warn('[ModelLibrary] Ocean GLB not loaded. Using procedural ocean material.');
    }

    this.oceanMaterial = new THREE.MeshLambertMaterial({
      color: baseColor,
      flatShading: true,
      transparent: true,
      opacity: 0.90,
      roughness: 1.0
    });

    return this.oceanMaterial;
  }

  /**
   * Clean up all loaded GLTF resources, clones, and shared materials.
   */
  dispose() {
    this.isDisposed = true;

    for (const mat of this.materialsCache.values()) {
      mat.dispose();
    }
    this.materialsCache.clear();

    if (this.oceanMaterial) {
      this.oceanMaterial.dispose();
      this.oceanMaterial = null;
    }

    if (this.containerGeometry) {
      this.containerGeometry.dispose();
      this.containerGeometry = null;
    }
    if (this.containerMaterial) {
      this.containerMaterial.dispose();
      this.containerMaterial = null;
    }

    for (const clone of this.clones) {
      clone.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => {
              if (m.map) m.map.dispose();
              m.dispose();
            });
          } else {
            if (child.material.map) child.material.map.dispose();
            child.material.dispose();
          }
        }
      });
    }
    this.clones = [];
    this.cache.clear();
  }
}

export const modelLibrary = new ModelLibrary();
