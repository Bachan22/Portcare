/**
 * modelLibrary.js - GLB Model Asset Manager & Clone Factory
 * Loads storage_ship_separated.glb (Quay, Ship, QuayCrane, Truck, Warehouse)
 * and standalone container GLBs. Normalizes scale/pivots to real-world metrics,
 * shares geometries/materials, and provides zero-crash procedural fallbacks.
 */

export class ModelLibrary {
  constructor() {
    this.THREE = window.THREE;
    this.cache = new Map(); // url -> Promise<GLTF>
    this.clones = []; // Tracked cloned instances
    this.materialsCache = new Map(); // Shared cloned materials
    this.containerGeometry = null;
    this.containerMaterial = null;
    this.isDisposed = false;

    // Available GLB asset paths in frontend/models/
    this.paths = {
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
   * Normalize asset pivot to bottom-center (0, 0, 0) and scale to real-world target dimensions.
   */
  normalizeAsset(object, targetSize, options = {}) {
    const THREE = this.THREE || window.THREE;
    const wrapper = new THREE.Group();

    // Compute bounding box
    const box = new THREE.Box3().setFromObject(object);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Apply orientation corrections if requested
    if (options.rotation) {
      object.rotation.set(options.rotation.x || 0, options.rotation.y || 0, options.rotation.z || 0);
      object.updateMatrix();
      object.updateMatrixWorld(true);
      box.setFromObject(object);
      box.getSize(size);
      box.getCenter(center);
    }

    // Offset pivot so base center is at (0, 0, 0)
    object.position.set(-center.x, -box.min.y, -center.z);
    wrapper.add(object);

    // Scale to target real-world meters
    if (targetSize && targetSize.length === 3) {
      const scaleX = size.x > 0 ? targetSize[0] / size.x : 1;
      const scaleY = size.y > 0 ? targetSize[1] / size.y : 1;
      const scaleZ = size.z > 0 ? targetSize[2] / size.z : 1;

      if (options.uniformScale) {
        const minScale = Math.min(scaleX, scaleY, scaleZ);
        wrapper.scale.set(minScale, minScale, minScale);
      } else {
        wrapper.scale.set(scaleX, scaleY, scaleZ);
      }
    }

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
   * Real-world dimensions: length along quay ~80m (X), height ~5m (Y), depth into apron ~45m (Z).
   */
  async getDockBase() {
    const quayNode = await this.getSeparatedNode('Quay');
    if (quayNode) {
      const clone = this.cloneShared(quayNode);
      // Extra safety: ensure baked water plane mesh0 or mat5 water is hidden
      clone.traverse(child => {
        if (child.isMesh) {
          if (child.name === 'mesh147904597' || (child.material && child.material.name === 'mat5')) {
            child.visible = false;
          }
        }
      });
      return this.normalizeAsset(clone, [80, 5, 45], { rotation: { y: Math.PI / 2 } });
    }

    console.warn('[ModelLibrary] getDockBase: Falling back to procedural apron geometry.');
    return null;
  }

  /**
   * 2. Get Ship-to-Shore (STS) Quay Crane.
   * Real-world dimensions: width ~18m (X), height ~38m (Y), boom reach ~35m over water (+Z).
   */
  async getQuayCrane() {
    const craneNode = await this.getSeparatedNode('QuayCrane');
    if (craneNode) {
      const clone = this.cloneShared(craneNode);
      return this.normalizeAsset(clone, [18, 38, 35], { rotation: { y: Math.PI / 2 } });
    }

    console.warn('[ModelLibrary] getQuayCrane: Falling back to procedural crane geometry.');
    return null;
  }

  /**
   * 3. Get Container Vessel Ship Model.
   * Real-world dimensions: length ~75m along quay (X), height ~16m (Y), beam ~18m (Z).
   */
  async getShip() {
    const shipNode = await this.getSeparatedNode('Ship');
    if (shipNode) {
      const clone = this.cloneShared(shipNode);
      clone.traverse(child => {
        if (child.isMesh) {
          child.visible = true;
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      return this.normalizeAsset(clone, [75, 16, 18], { rotation: { y: Math.PI / 2 } });
    }

    console.warn('[ModelLibrary] getShip: Falling back to procedural lofted vessel.');
    return null;
  }

  /**
   * 4. Get Warehouse Shed.
   * Real-world dimensions: width ~36m (X), height ~14m (Y), depth ~28m (Z).
   */
  async getWarehouse() {
    const whNode = await this.getSeparatedNode('Warehouse');
    if (whNode) {
      const clone = this.cloneShared(whNode);
      return this.normalizeAsset(clone, [36, 14, 28]);
    }

    console.warn('[ModelLibrary] getWarehouse: Falling back to procedural warehouse.');
    return null;
  }

  /**
   * 5. Get Terminal Tractor / Truck.
   * Real-world dimensions: width ~2.5m, height ~3.2m, length ~11.5m.
   */
  async getTruck() {
    const truckNode = await this.getSeparatedNode('Truck');
    if (truckNode) {
      const clone = this.cloneShared(truckNode);
      return this.normalizeAsset(clone, [2.5, 3.2, 11.5]);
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

        // Instanced material with vertex colors / instanceColor support
        const mat = new THREE.MeshLambertMaterial({
          color: 0xffffff,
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
   * Clean up all loaded GLTF resources, clones, and shared materials.
   */
  dispose() {
    this.isDisposed = true;

    for (const mat of this.materialsCache.values()) {
      mat.dispose();
    }
    this.materialsCache.clear();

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
