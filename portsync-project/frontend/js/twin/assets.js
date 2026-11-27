/**
 * assets.js - Procedural Geometries & Lightweight CanvasTextures (<= 512px)
 * Zero external 3D model files loaded, zero download delay, instant rendering.
 */

export class TwinAssets {
  constructor() {
    this.THREE = window.THREE;
    this.textures = {};
    this.materials = {};
    this.geometries = {};

    this.initTextures();
    this.initGeometries();
    this.initMaterials();
  }

  // Generate procedural canvas textures <= 512px
  initTextures() {
    const THREE = this.THREE;

    // 1. Container Corrugated Bump/Diffuse Texture (256x256)
    const cCv = document.createElement('canvas');
    cCv.width = 256;
    cCv.height = 256;
    const ctx = cCv.getContext('2d');

    // Base color
    ctx.fillStyle = '#9aa5ac';
    ctx.fillRect(0, 0, 256, 256);

    // Corrugation vertical ribs
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 8; x < 256; x += 16) {
      ctx.fillRect(x, 0, 6, 256);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let x = 14; x < 256; x += 16) {
      ctx.fillRect(x, 0, 2, 256);
    }

    // Border and corner casting recesses
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);

    // Corner castings
    ctx.fillStyle = '#555';
    ctx.fillRect(4, 4, 18, 18);
    ctx.fillRect(234, 4, 18, 18);
    ctx.fillRect(4, 234, 18, 18);
    ctx.fillRect(234, 234, 18, 18);

    this.textures.containerRibs = new THREE.CanvasTexture(cCv);
    this.textures.containerRibs.wrapS = THREE.RepeatWrapping;
    this.textures.containerRibs.wrapT = THREE.RepeatWrapping;

    // 2. Container End Door Texture (256x256)
    const dCv = document.createElement('canvas');
    dCv.width = 256;
    dCv.height = 256;
    const dCtx = dCv.getContext('2d');
    dCtx.fillStyle = '#8f9a9e';
    dCtx.fillRect(0, 0, 256, 256);

    // Door split in middle
    dCtx.fillStyle = '#444';
    dCtx.fillRect(125, 0, 6, 256);

    // Vertical locking bars
    dCtx.fillStyle = '#222';
    dCtx.fillRect(60, 16, 6, 224);
    dCtx.fillRect(80, 16, 6, 224);
    dCtx.fillRect(170, 16, 6, 224);
    dCtx.fillRect(190, 16, 6, 224);

    // Door lock cam handles
    dCtx.fillStyle = '#111';
    dCtx.fillRect(56, 120, 14, 20);
    dCtx.fillRect(186, 120, 14, 20);

    // Outer frame
    dCtx.strokeStyle = 'rgba(0,0,0,0.5)';
    dCtx.lineWidth = 6;
    dCtx.strokeRect(3, 3, 250, 250);

    this.textures.containerDoor = new THREE.CanvasTexture(dCv);

    // 3. Concrete Ground Texture with safety markings (256x256)
    const gCv = document.createElement('canvas');
    gCv.width = 256;
    gCv.height = 256;
    const gCtx = gCv.getContext('2d');
    gCtx.fillStyle = '#5c6870';
    gCtx.fillRect(0, 0, 256, 256);

    // Subtle concrete noise
    gCtx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let i = 0; i < 400; i++) {
      gCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    // Concrete expansion grid
    gCtx.strokeStyle = 'rgba(0,0,0,0.18)';
    gCtx.lineWidth = 2;
    gCtx.strokeRect(0, 0, 128, 128);
    gCtx.strokeRect(128, 0, 128, 128);
    gCtx.strokeRect(0, 128, 128, 128);
    gCtx.strokeRect(128, 128, 128, 128);

    this.textures.concrete = new THREE.CanvasTexture(gCv);
    this.textures.concrete.wrapS = THREE.RepeatWrapping;
    this.textures.concrete.wrapT = THREE.RepeatWrapping;
    this.textures.concrete.repeat.set(16, 8);

    // 4. Yellow Safety Striping (128x128)
    const sCv = document.createElement('canvas');
    sCv.width = 128;
    sCv.height = 128;
    const sCtx = sCv.getContext('2d');
    sCtx.fillStyle = '#222';
    sCtx.fillRect(0, 0, 128, 128);
    sCtx.fillStyle = '#ffbb00';
    for (let i = -128; i < 256; i += 32) {
      sCtx.beginPath();
      sCtx.moveTo(i, 0);
      sCtx.lineTo(i + 20, 0);
      sCtx.lineTo(i - 12, 128);
      sCtx.lineTo(i - 32, 128);
      sCtx.closePath();
      sCtx.fill();
    }
    this.textures.safetyStripe = new THREE.CanvasTexture(sCv);
    this.textures.safetyStripe.wrapS = THREE.RepeatWrapping;
    this.textures.safetyStripe.wrapT = THREE.RepeatWrapping;
    this.textures.safetyStripe.repeat.set(20, 1);
  }

  // Create ship name badge texture
  createShipNameTexture(name) {
    const THREE = this.THREE;
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#081826';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#2bd4e8';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 60);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "JetBrains Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.toUpperCase(), 128, 32);

    return new THREE.CanvasTexture(cv);
  }

  // Create warehouse label texture
  createWarehouseSignTexture(name, pct) {
    const THREE = this.THREE;
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 96;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0d2438';
    ctx.fillRect(0, 0, 256, 96);

    ctx.strokeStyle = '#2bd4e8';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 90);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, 128, 38);

    const color = pct >= 85 ? '#ff4d4f' : pct >= 70 ? '#ffb020' : '#00e5a3';
    ctx.fillStyle = color;
    ctx.font = 'bold 26px "JetBrains Mono", monospace';
    ctx.fillText(`${pct}% CAP`, 128, 72);

    return new THREE.CanvasTexture(cv);
  }

  initGeometries() {
    const THREE = this.THREE;

    // ISO 20ft container: 6.06m length, 2.59m height, 2.44m width
    this.geometries.container20 = new THREE.BoxGeometry(6.06, 2.59, 2.44);

    // ISO 40ft container: 12.19m length, 2.59m height, 2.44m width
    this.geometries.container40 = new THREE.BoxGeometry(12.19, 2.59, 2.44);

    // Bollard geometry
    this.geometries.bollard = new THREE.CylinderGeometry(0.35, 0.45, 1.1, 8);

    // Rubber fender geometry
    this.geometries.fender = new THREE.CylinderGeometry(0.7, 0.7, 3.2, 8);
    this.geometries.fender.rotateZ(Math.PI / 2);

    // Light mast tower
    this.geometries.lightPole = new THREE.CylinderGeometry(0.2, 0.4, 22, 6);
  }

  initMaterials() {
    const THREE = this.THREE;

    // Container materials for InstancedMesh
    this.materials.containerInstanced = new THREE.MeshLambertMaterial({
      map: this.textures.containerRibs
    });

    // Tracked container highlight glow material
    this.materials.trackedGlow = new THREE.MeshBasicMaterial({
      color: 0x2bd4e8,
      wireframe: true,
      transparent: true,
      opacity: 0.6
    });

    // Concrete apron
    this.materials.concreteApron = new THREE.MeshLambertMaterial({
      map: this.textures.concrete,
      color: 0xdde5ea
    });

    // Quay wall
    this.materials.quayWall = new THREE.MeshLambertMaterial({
      color: 0x475560
    });

    // Yellow hazard line
    this.materials.safetyLine = new THREE.MeshBasicMaterial({
      map: this.textures.safetyStripe
    });

    // Bollards
    this.materials.bollard = new THREE.MeshLambertMaterial({
      color: 0x1f2933
    });

    // Rubber fenders
    this.materials.fender = new THREE.MeshLambertMaterial({
      color: 0x111111
    });

    // Light mast
    this.materials.lightPole = new THREE.MeshLambertMaterial({
      color: 0x8a99a8
    });
    this.materials.lightHead = new THREE.MeshBasicMaterial({
      color: 0xfffae0
    });
  }

  dispose() {
    Object.values(this.textures).forEach(t => t.dispose());
    Object.values(this.geometries).forEach(g => g.dispose());
    Object.values(this.materials).forEach(m => m.dispose());
  }
}
