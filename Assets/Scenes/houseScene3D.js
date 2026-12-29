import * as THREE from 'three';
import { ROOM_BOUNDS } from '../Scripts/Characters/navigationGraph.js';
import { createHouseTextures } from '../Art/proceduralTextures.js';
import { bakeColoredGeometry, mergeColoredParts } from '../Art/geometryBatcher.js';

const PHASE_LIGHTING = {
  sang:  { sky: 0xd6e6cb, hemiSky: 0xfffdf6, hemiGround: 0xd6c1a0, hemiInt: 1.15, sun: 0xfff4da, sunInt: 1.18, sunPos: [10.5, 16.5, 10.5], fill: 0xfff6ea, fillInt: 0.42, lampsOn: false, interiorFill: 0.0 },
  chieu: { sky: 0xeedcc2, hemiSky: 0xfff0d9, hemiGround: 0xc9a985, hemiInt: 1.06, sun: 0xffcf91, sunInt: 1.24, sunPos: [-11.5, 13.5, 10.5], fill: 0xffe8cb, fillInt: 0.36, lampsOn: false, interiorFill: 0.0 },
  toi:   { sky: 0x33415d, hemiSky: 0xb0c2e6, hemiGround: 0x5c5043, hemiInt: 0.72, sun: 0xa2b9eb, sunInt: 0.48, sunPos: [-8, 12, -9], fill: 0xffd39b, fillInt: 0.24, lampsOn: true, interiorFill: 1.55 },
  dem:   { sky: 0x202b46, hemiSky: 0x8ea4cf, hemiGround: 0x453d34, hemiInt: 0.56, sun: 0x768fc9, sunInt: 0.34, sunPos: [-6, 14, -10], fill: 0xffcc88, fillInt: 0.16, lampsOn: true, interiorFill: 1.12 }
};

const PAL = {
  plinth: 0xd9cdb8,
  wallCream: 0xf8f0e0,
  wallOuter: 0xf0e5d2,
  terracottaCap: 0xc86d51,
  oak: 0xc99259,
  oakDark: 0x9b6b3e,
  oakLight: 0xdca972,
  creamCabinet: 0xf6efe1,
  counterTop: 0xf3ebdd,
  shutterGreen: 0x3f754c,
  sage: 0x7ea07b,
  sageLight: 0x9eb897,
  terracotta: 0xb95a42,
  ceramicCream: 0xf7f2e8,
  steel: 0xb8c0c4,
  stoveDark: 0x383a3f,
  fabricCream: 0xf7f1e3,
  fabricHoney: 0xe3b868,
  stone: 0xc6bfb2,
  stoneWarm: 0xd3cbc0,
  trunk: 0x7a5436,
  leafDark: 0x4d7b41,
  leafMid: 0x6d9c52,
  leafLight: 0x90b868,
  flowerCoral: 0xd96b4d,
  flowerCream: 0xf8f3e2,
  ballOrange: 0xdc6840,
  ironDark: 0x3e3a38
};

export class HouseScene3D {
  constructor(canvas, { midRangeMode = false } = {}) {
    this.canvas = canvas;
    this.midRangeMode = midRangeMode;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PHASE_LIGHTING.sang.sky);

    this.camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 95);
    this.cameraOffset = new THREE.Vector3(12.2, 16.5, 16.6);
    this.cameraLookTarget = new THREE.Vector3(0.0, 0.45, 0.6);
    this.cameraViewMode = 'overview';
    this.cameraZoomBlend = 0; // 0 = overview, 1 = closeup
    this.cameraZoomStart = 0;
    this.cameraZoomTarget = 0;
    this.cameraZoomElapsed = 1;
    this.cameraZoomDuration = 0.34;
    this.effectiveOverviewOffset = this.cameraOffset.clone();
    this.effectiveCloseupOffset = this.cameraOffset.clone().multiplyScalar(0.56);
    this.camera.position.copy(this.cameraOffset);
    this.camera.lookAt(this.cameraLookTarget);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !midRangeMode,
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.applyQualityMode(midRangeMode);

    this.textures = createHouseTextures();
    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
    this._projVec = new THREE.Vector3();
    this.interactableMeshes = [];
    this.floorMeshes = [];
    this.lampMat = null;
    this.windowPaneMat = null;

    this._setupLights();
    this._buildFourRoomHouseBatched();
    this._buildTargetRipple();
  }

  applyQualityMode(midRangeMode) {
    this.midRangeMode = midRangeMode;
    const maxDpr = midRangeMode ? 1.15 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(maxDpr);
    this.renderer.shadowMap.enabled = !midRangeMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    // Fit an toàn toàn bộ 4 phòng + sân + ghế + nhân vật trên cả 1280×720, 844×390, 736×414, 640×360
    const isShortPhone = h <= 430;
    const zoomScale = isShortPhone ? 1.18 : this.camera.aspect < 1.5 ? 1.2 : 1.06;
    this.effectiveOverviewOffset = this.cameraOffset.clone().multiplyScalar(zoomScale);
    // Cận cảnh giữ nguyên góc chéo từ trên, zoom ~1.78× (không cắt đầu nhân vật hoặc che HUD)
    const closeupScale = isShortPhone ? 0.69 : 0.60;
    this.effectiveCloseupOffset = this.cameraOffset.clone().multiplyScalar(closeupScale);
    this.effectiveOffset = this.effectiveOverviewOffset;
    this.baseLookOffsetZ = isShortPhone ? 0.55 : 0.35;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  getCameraViewMode() {
    return this.cameraViewMode;
  }

  setCameraViewMode(mode) {
    const next = mode === 'closeup' ? 'closeup' : 'overview';
    if (next === this.cameraViewMode) return;
    this.cameraViewMode = next;
    this.cameraZoomStart = this.cameraZoomBlend;
    this.cameraZoomTarget = next === 'closeup' ? 1 : 0;
    this.cameraZoomElapsed = 0;
  }

  toggleCameraViewMode() {
    const next = this.cameraViewMode === 'overview' ? 'closeup' : 'overview';
    this.setCameraViewMode(next);
    return next;
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xfffdf6, 0xd6c1a0, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4da, 1.18);
    this.sunLight.position.set(10.5, 16.5, 10.5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(512, 512);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 40;
    // Khử triệt để shadow acne (sọc đen trên áo quần) với normalBias hợp lý theo cỡ texel ~4cm
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.normalBias = 0.06;
    this.sunLight.shadow.radius = 2.0;
    const d = 10.2;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // Đèn bù mềm không đổ bóng (0 draw call) giúp gương mặt & áo sáng sạch ở mọi góc xoay
    this.fillLight = new THREE.DirectionalLight(0xfff6ea, 0.42);
    this.fillLight.position.set(-10, 9, 13);
    this.scene.add(this.fillLight);

    this.eveningFillLight = new THREE.PointLight(0xffcf88, 0, 26, 1.2);
    this.eveningFillLight.position.set(-1.5, 4.2, -1.0);
    this.scene.add(this.eveningFillLight);
  }

  setPhaseLighting(phaseId) {
    const cfg = PHASE_LIGHTING[phaseId] || PHASE_LIGHTING.sang;
    this.scene.background.setHex(cfg.sky);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiInt;
    this.sunLight.color.setHex(cfg.sun);
    this.sunLight.intensity = cfg.sunInt;
    this.sunLight.position.set(...cfg.sunPos);
    if (this.fillLight) {
      this.fillLight.color.setHex(cfg.fill);
      this.fillLight.intensity = cfg.fillInt;
    }
    this.eveningFillLight.intensity = cfg.interiorFill;

    if (this.lampMat) {
      this.lampMat.emissiveIntensity = cfg.lampsOn ? 1.25 : 0.14;
    }
    if (this.windowPaneMat) {
      const winHex = phaseId === 'dem' ? 0x263554 : phaseId === 'toi' ? 0x45587c : phaseId === 'chieu' ? 0xf5dcb0 : 0xcfe8be;
      this.windowPaneMat.color.setHex(winHex);
    }
  }

  _registerHitbox(parent, w, h, d, x, y, z, roomId, title) {
    const hb = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hb.position.set(x, y, z);
    hb.userData = { interactType: 'room_station', roomId, title };
    parent.add(hb);
    this.interactableMeshes.push(hb);
  }

  /**
   * Toàn bộ tường, nội thất, bàn ghế, sách, cây, hoa, chậu gốm được GỘP THEO VERTEX COLOR
   * thành chỉ ~12 draw calls (thay vì ~152–188 draw calls của Đợt 2)!
   * Giữ nguyên 100% tọa độ phòng, cửa, va chạm và vùng tương tác.
   */
  _buildFourRoomHouseBatched() {
    const house = new THREE.Group();
    this.scene.add(house);

    const castList = [];    // Đồ tĩnh đổ bóng (gộp -> 1 draw call!)
    const noCastList = [];  // Chi tiết phụ, viền tường, sách, hoa, nẹp không đổ bóng (gộp -> 1 draw call!)
    const glassList = [];   // Ô kính cửa sổ (gộp -> 1 draw call!)
    const lampList = [];    // Chụp đèn ngủ / đèn bàn (gộp -> 1 draw call!)

    const gBox = new THREE.BoxGeometry(1, 1, 1);
    const gCyl10 = new THREE.CylinderGeometry(1, 1, 1, 10);
    const gCyl16 = new THREE.CylinderGeometry(1, 1, 1, 16);
    const gPot = new THREE.CylinderGeometry(0.24, 0.17, 0.36, 9);
    const gPotSm = new THREE.CylinderGeometry(0.16, 0.12, 0.24, 9);
    const gLeafBall = new THREE.IcosahedronGeometry(0.24, 0);
    const gBigLeaf = new THREE.IcosahedronGeometry(0.88, 1);
    const gMedLeaf = new THREE.IcosahedronGeometry(0.62, 1);
    const gSmallLeaf = new THREE.IcosahedronGeometry(0.42, 0);
    const gSph10 = new THREE.SphereGeometry(1, 10, 8);
    const gSph7 = new THREE.SphereGeometry(1, 7, 6);
    const gRing = new THREE.RingGeometry(0.62, 0.88, 12);

    const addBox = (list, w, h, d, color, x, y, z, rotY = 0) => {
      list.push(bakeColoredGeometry(gBox, color, { pos: [x, y, z], rot: [0, rotY, 0], scale: [w, h, d] }));
    };

    const addWindow = (x, y, z, rotY = 0) => {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const lx = (ox, oz) => x + ox * cos + oz * sin;
      const lz = (ox, oz) => z - ox * sin + oz * cos;
      addBox(noCastList, 1.55, 1.25, 0.08, PAL.oak, x, y, z, rotY);
      glassList.push(bakeColoredGeometry(gBox, 0xffffff, { pos: [x, y, z], rot: [0, rotY, 0], scale: [1.32, 1.04, 0.1] }));
      addBox(noCastList, 0.06, 1.08, 0.13, PAL.shutterGreen, lx(0, 0.02), y, lz(0, 0.02), rotY);
      addBox(noCastList, 1.36, 0.06, 0.13, PAL.shutterGreen, lx(0, 0.02), y, lz(0, 0.02), rotY);
      addBox(castList, 0.36, 1.22, 0.07, PAL.shutterGreen, lx(-0.96, 0.06), y, lz(-0.96, 0.06), rotY);
      addBox(castList, 0.36, 1.22, 0.07, PAL.shutterGreen, lx(0.96, 0.06), y, lz(0.96, 0.06), rotY);
    };

    const addPlant = (x, y, z, s = 1, small = false) => {
      castList.push(bakeColoredGeometry(small ? gPotSm : gPot, PAL.terracotta, {
        pos: [x, y + (small ? 0.12 : 0.18) * s, z],
        scale: [s, s, s]
      }));
      const pts = small
        ? [[0, 0.38, 0, 0.85, PAL.leafMid], [0.1, 0.34, 0.08, 0.6, PAL.leafLight], [-0.1, 0.35, -0.05, 0.62, PAL.leafDark]]
        : [[0, 0.62, 0, 1.15, PAL.leafDark], [0.18, 0.56, 0.12, 0.88, PAL.leafMid], [-0.18, 0.54, 0.1, 0.85, PAL.leafLight], [0.02, 0.78, -0.1, 0.78, PAL.leafLight]];
      for (const [ox, oy, oz, ls, col] of pts) {
        castList.push(bakeColoredGeometry(gLeafBall, col, {
          pos: [x + ox * s, y + oy * s, z + oz * s],
          scale: [ls * s, ls * s, ls * s]
        }));
      }
    };

    const addDoorFrame = (x, z, rotY = 0) => {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const lx = (ox) => x + ox * cos;
      const lz = (ox) => z - ox * sin;
      addBox(castList, 0.18, 1.95, 0.28, PAL.oakDark, lx(-1.12), 0.98, lz(-1.12), rotY);
      addBox(castList, 0.18, 1.95, 0.28, PAL.oakDark, lx(1.12), 0.98, lz(1.12), rotY);
      addBox(castList, 2.42, 0.16, 0.30, PAL.oakDark, x, 1.92, z, rotY);
    };

    const addWallArt = (x, y, z, rotY, accentCol) => {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const lx = (oz) => x + oz * sin;
      const lz = (oz) => z + oz * cos;
      addBox(noCastList, 0.88, 0.96, 0.06, PAL.oak, x, y, z, rotY);
      addBox(noCastList, 0.72, 0.80, 0.08, PAL.fabricCream, lx(0.01), y, lz(0.01), rotY);
      addBox(noCastList, 0.36, 0.36, 0.09, accentCol, lx(0.02), y + 0.06, lz(0.02), rotY);
    };

    // === 4 SÀN PHÒNG (giữ riêng cho raycast click đi lại) ===
    const floorMatMap = {
      bep: new THREE.MeshStandardMaterial({ map: this.textures.kitchenTile, roughness: 0.86 }),
      goc_hoc: new THREE.MeshStandardMaterial({ map: this.textures.oakWood, roughness: 0.84 }),
      phong_ngu: new THREE.MeshStandardMaterial({ map: this.textures.oakWood, roughness: 0.84 }),
      san: new THREE.MeshStandardMaterial({ map: this.textures.gardenGrass, roughness: 0.94 })
    };
    const floorZones = [
      { id: 'bep', x: -4, z: -3.5, w: 8, d: 7 },
      { id: 'goc_hoc', x: 4, z: -3.5, w: 8, d: 7 },
      { id: 'phong_ngu', x: -4, z: 3.5, w: 8, d: 7 },
      { id: 'san', x: 4, z: 3.5, w: 8, d: 7 }
    ];
    for (const fz of floorZones) {
      const floor = new THREE.Mesh(new THREE.BoxGeometry(fz.w, 0.08, fz.d), floorMatMap[fz.id]);
      floor.position.set(fz.x, 0, fz.z);
      floor.receiveShadow = true;
      floor.userData = { interactType: 'floor', roomId: fz.id };
      house.add(floor);
      this.floorMeshes.push(floor);
    }

    // Các mảng nhỏ có texture đặc trưng (gộp vào đúng 4 mesh nhẹ)
    const addTexturedPlane = (w, h, d, map, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
      m.position.set(x, y, z);
      m.receiveShadow = true;
      house.add(m);
    };
    addTexturedPlane(5.2, 0.9, 0.06, this.textures.backsplashTile, -3.6, 1.22, -6.85);
    addTexturedPlane(3.3, 0.03, 3.6, this.textures.wovenRug, -5.75, 0.052, 4.4);
    addTexturedPlane(2.34, 0.22, 1.98, this.textures.sagePlaid, -6.15, 0.52, 4.92);
    // 2 ô gạch bông gió terracotta sân vườn (trên tường đặc, không chắn cửa!)
    const breezeMat = new THREE.MeshStandardMaterial({ map: this.textures.breezeBlock, roughness: 0.88 });
    const bb1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 1.65), breezeMat);
    bb1.position.set(7.98, 0.56, 3.2);
    const bb2 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.54, 0.22), breezeMat);
    bb2.position.set(6.45, 0.48, 0.0);
    house.add(bb1, bb2);

    // === ĐẾ NỀN & TƯỜNG BAO CUTAWAY ===
    addBox(noCastList, 17.0, 0.42, 14.9, PAL.plinth, 0, -0.22, 0);
    addBox(castList, 16.25, 2.55, 0.28, PAL.wallCream, 0, 1.28, -7.02);
    addBox(noCastList, 16.36, 0.14, 0.36, PAL.terracottaCap, 0, 2.6, -7.02);
    addBox(castList, 0.28, 2.55, 14.2, PAL.wallCream, -8.02, 1.28, 0);
    addBox(noCastList, 0.36, 0.14, 14.3, PAL.terracottaCap, -8.02, 2.6, 0);
    addBox(castList, 0.26, 2.15, 7.0, PAL.wallCream, 8.0, 1.08, -3.5);
    addBox(noCastList, 0.34, 0.14, 7.08, PAL.terracottaCap, 8.0, 2.2, -3.5);
    addBox(castList, 8.15, 0.72, 0.24, PAL.wallOuter, 4.0, 0.36, 7.02);
    addBox(noCastList, 8.2, 0.1, 0.3, PAL.terracottaCap, 4.0, 0.75, 7.02);
    addBox(castList, 0.24, 0.92, 7.0, PAL.wallOuter, 8.0, 0.46, 3.5);
    addBox(noCastList, 0.3, 0.1, 7.05, PAL.terracottaCap, 8.0, 0.95, 3.5);

    // Vách ngăn nội thất + 4 khung cửa (CHỪA ĐÚNG 4 CỬA LOGIC!)
    addBox(castList, 0.24, 1.25, 2.4, PAL.wallCream, 0, 0.62, -5.75);
    addBox(noCastList, 0.3, 0.1, 2.45, PAL.terracottaCap, 0, 1.28, -5.75);
    addBox(castList, 0.24, 1.25, 4.5, PAL.wallCream, 0, 0.62, 0);
    addBox(noCastList, 0.3, 0.1, 4.55, PAL.terracottaCap, 0, 1.28, 0);
    addBox(castList, 0.24, 1.05, 2.4, PAL.wallCream, 0, 0.52, 5.75);
    addBox(noCastList, 0.3, 0.1, 2.45, PAL.terracottaCap, 0, 1.08, 5.75);
    addBox(castList, 3.0, 1.2, 0.24, PAL.wallCream, -6.45, 0.6, 0);
    addBox(noCastList, 3.05, 0.1, 0.3, PAL.terracottaCap, -6.45, 1.24, 0);
    addBox(castList, 5.3, 1.2, 0.24, PAL.wallCream, 0, 0.6, 0);
    addBox(noCastList, 5.35, 0.1, 0.3, PAL.terracottaCap, 0, 1.24, 0);
    addBox(castList, 3.0, 0.95, 0.24, PAL.wallCream, 6.45, 0.48, 0);
    addBox(noCastList, 3.05, 0.1, 0.3, PAL.terracottaCap, 6.45, 0.98, 0);

    addDoorFrame(0, -3.4, Math.PI / 2);
    addDoorFrame(0, 3.4, Math.PI / 2);
    addDoorFrame(-3.8, 0, 0);
    addDoorFrame(3.8, 0, 0);

    // === 1. PHÒNG BẾP ===
    addWindow(-5.2, 1.58, -6.82, 0);
    addBox(castList, 1.05, 2.02, 0.96, PAL.ceramicCream, -7.15, 1.01, -6.18);
    addBox(noCastList, 0.05, 0.42, 0.06, PAL.oakDark, -6.75, 1.48, -5.67);
    addBox(noCastList, 0.05, 0.55, 0.06, PAL.oakDark, -6.75, 0.72, -5.67);
    addPlant(-7.1, 2.02, -6.15, 0.72, true);

    addBox(castList, 5.0, 0.88, 0.96, PAL.oak, -3.85, 0.44, -6.34);
    addBox(castList, 5.08, 0.08, 1.02, PAL.counterTop, -3.85, 0.91, -6.34);
    this._registerHitbox(house, 5.0, 1.0, 1.0, -3.85, 0.5, -6.34, 'bep', 'Bếp gia đình');
    addBox(noCastList, 0.95, 0.05, 0.62, PAL.steel, -5.2, 0.96, -6.36);
    addBox(noCastList, 0.08, 0.34, 0.08, PAL.steel, -5.2, 1.12, -6.62);
    addBox(noCastList, 1.15, 0.05, 0.62, PAL.stoveDark, -2.9, 0.96, -6.35);
    castList.push(bakeColoredGeometry(gCyl10, PAL.terracotta, { pos: [-2.9, 1.1, -6.34], scale: [0.22, 0.24, 0.22] }));
    addBox(castList, 1.55, 0.82, 0.56, PAL.creamCabinet, -3.8, 2.05, -6.58);
    addBox(castList, 1.08, 0.36, 0.62, PAL.ceramicCream, -2.9, 1.88, -6.5);
    addBox(noCastList, 1.05, 0.08, 0.36, PAL.oak, -1.65, 1.75, -6.66);
    noCastList.push(bakeColoredGeometry(gCyl10, PAL.terracotta, { pos: [-1.65, 1.9, -6.66], scale: [0.12, 0.22, 0.12] }));
    addPlant(-0.88, 0, -6.15, 0.95);

    // Bàn ăn tròn + 4 ghế + bình hoa & bát cơm
    castList.push(bakeColoredGeometry(gCyl16, PAL.oakLight, { pos: [-3.4, 0.78, -3.2], scale: [1.16, 0.1, 1.16] }));
    noCastList.push(bakeColoredGeometry(gCyl10, PAL.oakDark, { pos: [-3.4, 0.38, -3.2], scale: [0.2, 0.74, 0.2] }));
    this._registerHitbox(house, 2.35, 0.95, 2.35, -3.4, 0.48, -3.2, 'bep', 'Bàn ăn gia đình');
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const cx = -3.4 + Math.cos(ang) * 1.48;
      const cz = -3.2 + Math.sin(ang) * 1.48;
      const rot = -ang - Math.PI / 2;
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      const pt = (ox, oz) => [cx + ox * c + oz * s, cz - ox * s + oz * c];
      addBox(castList, 0.5, 0.08, 0.48, PAL.oakLight, cx, 0.44, cz, rot);
      const [bx, bz] = pt(0, -0.2);
      addBox(castList, 0.48, 0.48, 0.07, PAL.oak, bx, 0.7, bz, rot);
      for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) {
        const [px, pz] = pt(lx, lz);
        addBox(noCastList, 0.07, 0.42, 0.07, PAL.oakDark, px, 0.21, pz, rot);
      }
    }
    noCastList.push(bakeColoredGeometry(gCyl10, PAL.ceramicCream, { pos: [-3.4, 0.94, -3.2], scale: [0.12, 0.24, 0.12] }));
    noCastList.push(bakeColoredGeometry(gSph7, PAL.flowerCream, { pos: [-3.4, 1.12, -3.2], scale: [0.09, 0.09, 0.09] }));
    // Chi tiết sinh động bàn ăn & quầy bếp (0 draw call thêm, 0 collider)
    for (const [ox, oz, col, sr] of [
      [-0.45, 0.34, PAL.ceramicCream, 0.13],
      [0.44, 0.28, PAL.ceramicCream, 0.13],
      [0.12, -0.48, PAL.ceramicCream, 0.13],
      [-0.46, -0.22, PAL.sageLight, 0.17],
      [0.42, -0.24, PAL.terracotta, 0.11]
    ]) {
      noCastList.push(bakeColoredGeometry(gCyl10, col, { pos: [-3.4 + ox, 0.87, -3.2 + oz], scale: [sr, 0.07, sr] }));
    }
    addBox(noCastList, 0.62, 0.04, 0.4, PAL.oakLight, -4.15, 0.97, -6.32, 0.08);
    noCastList.push(bakeColoredGeometry(gCyl10, PAL.fabricHoney, { pos: [-2.12, 1.03, -6.58], scale: [0.08, 0.16, 0.08] }));
    noCastList.push(bakeColoredGeometry(gCyl10, PAL.sage, { pos: [-1.92, 1.01, -6.58], scale: [0.07, 0.13, 0.07] }));

    // === 2. GÓC HỌC ===
    addWindow(4.3, 1.58, -6.82, 0);
    addWallArt(2.55, 1.58, -6.84, 0, PAL.fabricHoney);
    addBox(castList, 3.0, 0.1, 1.15, PAL.oakLight, 4.5, 0.76, -5.92);
    addBox(castList, 0.1, 0.72, 1.0, PAL.oak, 3.12, 0.36, -5.92);
    addBox(castList, 0.56, 0.72, 1.0, PAL.oak, 5.65, 0.36, -5.92);
    addBox(noCastList, 0.8, 0.04, 0.52, PAL.fabricCream, 4.35, 0.83, -5.85);
    addBox(noCastList, 0.46, 0.12, 0.32, PAL.sage, 3.55, 0.87, -6.1);
    // Hộp bút màu nhỏ trên bàn học (0 draw call thêm)
    noCastList.push(bakeColoredGeometry(gCyl10, PAL.terracotta, { pos: [3.95, 0.9, -6.14], scale: [0.075, 0.16, 0.075] }));
    addBox(noCastList, 0.025, 0.16, 0.025, PAL.fabricHoney, 3.93, 1.0, -6.13, 0.18);
    addBox(noCastList, 0.025, 0.17, 0.025, PAL.sageLight, 3.98, 1.01, -6.15, -0.16);
    addBox(noCastList, 0.26, 0.06, 0.26, PAL.sage, 5.38, 0.84, -6.15);
    addBox(noCastList, 0.05, 0.46, 0.05, PAL.sage, 5.38, 1.08, -6.15);
    lampList.push(bakeColoredGeometry(gCyl10, 0xfff0c8, { pos: [5.26, 1.32, -6.08], scale: [0.16, 0.18, 0.16] }));
    this._registerHitbox(house, 3.0, 1.0, 1.25, 4.5, 0.5, -5.92, 'goc_hoc', 'Bàn học & Đề cương');

    addBox(castList, 0.54, 0.08, 0.52, PAL.oakLight, 4.35, 0.45, -4.95);
    addBox(castList, 0.52, 0.46, 0.07, PAL.sage, 4.35, 0.72, -4.7);
    addBox(noCastList, 0.06, 0.44, 0.06, PAL.steel, 4.12, 0.22, -5.16);
    addBox(noCastList, 0.06, 0.44, 0.06, PAL.steel, 4.58, 0.22, -5.16);

    // Giá sách quay mặt vào phòng (lộ đủ 24 quyển sách nhiều màu!)
    addBox(castList, 0.1, 2.05, 2.25, PAL.oakDark, 7.78, 1.02, -4.4);
    addBox(castList, 0.52, 2.05, 0.09, PAL.oak, 7.52, 1.02, -5.5);
    addBox(castList, 0.52, 2.05, 0.09, PAL.oak, 7.52, 1.02, -3.3);
    addBox(castList, 0.54, 0.08, 2.28, PAL.oakLight, 7.52, 2.04, -4.4);
    const bookCols = [PAL.sage, PAL.terracotta, PAL.fabricHoney, PAL.ceramicCream, PAL.shutterGreen];
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = 0.62 + shelf * 0.48;
      addBox(noCastList, 0.52, 0.05, 2.15, PAL.oakLight, 7.52, sy - 0.15, -4.4);
      for (let b = 0; b < 8; b++) {
        if (b === 3 && shelf === 1) continue;
        addBox(noCastList, 0.2, 0.26, 0.07, bookCols[(shelf * 3 + b) % bookCols.length], 7.44, sy, -5.25 + b * 0.22);
      }
    }
    addPlant(1.85, 0, -6.12, 0.92);
    addPlant(7.48, 2.05, -3.65, 0.62, true);

    // === 3. PHÒNG NGỦ ===
    addWindow(-7.82, 1.58, 3.6, Math.PI / 2);
    addWallArt(-7.84, 1.58, 1.75, Math.PI / 2, PAL.sageLight);
    addBox(castList, 2.45, 0.34, 3.1, PAL.oak, -6.15, 0.22, 4.45);
    addBox(castList, 2.52, 0.95, 0.14, PAL.oakDark, -6.15, 0.54, 2.95);
    addBox(castList, 2.28, 0.24, 2.86, PAL.fabricCream, -6.15, 0.45, 4.45);
    addBox(noCastList, 0.88, 0.18, 0.48, PAL.fabricCream, -6.68, 0.62, 3.45);
    addBox(noCastList, 0.88, 0.18, 0.48, PAL.fabricCream, -5.62, 0.62, 3.45);
    this._registerHitbox(house, 2.5, 0.8, 3.1, -6.15, 0.4, 4.45, 'phong_ngu', 'Giường ngủ');

    addBox(castList, 0.68, 0.52, 0.62, PAL.oak, -4.48, 0.26, 3.28);
    addBox(noCastList, 0.08, 0.22, 0.08, PAL.oakDark, -4.48, 0.62, 3.28);
    lampList.push(bakeColoredGeometry(gCyl10, 0xfff0c8, { pos: [-4.48, 0.84, 3.28], scale: [0.19, 0.24, 0.19] }));

    addBox(castList, 1.65, 2.08, 0.72, PAL.oakLight, -6.55, 1.04, 0.76);
    addBox(noCastList, 0.04, 1.96, 0.06, PAL.oakDark, -6.55, 1.04, 1.13);

    addBox(castList, 1.68, 0.3, 2.58, PAL.oak, -2.25, 0.2, 4.78);
    addBox(castList, 1.72, 0.76, 0.12, PAL.oakDark, -2.25, 0.44, 3.5);
    addBox(castList, 1.54, 0.2, 2.38, PAL.fabricCream, -2.25, 0.4, 4.78);
    addBox(castList, 1.58, 0.18, 1.58, PAL.fabricHoney, -2.25, 0.46, 5.2);
    addBox(noCastList, 0.96, 0.16, 0.44, PAL.fabricCream, -2.25, 0.55, 3.92);
    this._registerHitbox(house, 1.7, 0.7, 2.6, -2.25, 0.35, 4.78, 'phong_ngu', 'Giường hai con');

    castList.push(bakeColoredGeometry(gCyl10, PAL.oakLight, { pos: [-1.15, 0.21, 5.95], scale: [0.34, 0.42, 0.34] }));
    noCastList.push(bakeColoredGeometry(gSph7, PAL.fabricCream, { pos: [-1.15, 0.45, 5.95], scale: [0.16, 0.16, 0.16] }));
    // Hai khối đồ chơi gỗ nhỏ cạnh giỏ phòng con (0 draw call thêm, 0 collider)
    addBox(noCastList, 0.2, 0.2, 0.2, PAL.terracotta, -1.68, 0.14, 6.2, 0.32);
    addBox(noCastList, 0.17, 0.17, 0.17, PAL.fabricHoney, -1.42, 0.125, 6.32, -0.25);
    addPlant(-1.25, 0, 1.05, 0.85);

    // === 4. SÂN VƯỜN ===
    const stones = [[3.8, 0.85], [3.6, 1.78], [2.85, 2.62], [2.35, 3.55], [2.75, 4.55], [3.75, 5.25], [4.9, 5.45]];
    for (const [sx, sz] of stones) {
      addBox(noCastList, 0.86, 0.07, 0.58, PAL.stoneWarm, sx, 0.055, sz);
    }

    const tx = 6.38, tz = 2.05;
    noCastList.push(bakeColoredGeometry(gRing, PAL.stone, { pos: [tx, 0.06, tz], rot: [-Math.PI / 2, 0, 0] }));
    castList.push(bakeColoredGeometry(gCyl10, PAL.trunk, { pos: [tx, 0.95, tz], scale: [0.28, 1.9, 0.28] }));
    const canopy = [
      [0, 2.45, 0, gBigLeaf, 1.25, PAL.leafDark],
      [-0.75, 2.32, 0.35, gMedLeaf, 1.15, PAL.leafMid],
      [0.72, 2.42, 0.28, gMedLeaf, 1.12, PAL.leafMid],
      [0.12, 2.95, 0.12, gMedLeaf, 1.2, PAL.leafLight],
      [-0.4, 2.75, -0.45, gSmallLeaf, 1.3, PAL.leafLight],
      [0.5, 2.78, -0.35, gSmallLeaf, 1.2, PAL.leafDark]
    ];
    for (const [ox, oy, oz, geo, sc, col] of canopy) {
      castList.push(bakeColoredGeometry(geo, col, { pos: [tx + ox, oy, tz + oz], scale: [sc, sc, sc] }));
    }

    // Băng ghế gỗ sân vườn
    const bx = 6.05, bz = 5.15, brot = -Math.PI * 0.28;
    const bc = Math.cos(brot), bs = Math.sin(brot);
    const bpt = (ox, oz) => [bx + ox * bc + oz * bs, bz - ox * bs + oz * bc];
    addBox(castList, 1.85, 0.08, 0.56, PAL.oakLight, bx, 0.44, bz, brot);
    const [bBackX, bBackZ] = bpt(0, -0.24);
    addBox(castList, 1.85, 0.42, 0.07, PAL.oak, bBackX, 0.72, bBackZ, brot);
    for (const lx of [-0.78, 0.78]) {
      const [px, pz] = bpt(lx, 0);
      addBox(noCastList, 0.09, 0.44, 0.52, PAL.ironDark, px, 0.22, pz, brot);
    }
    this._registerHitbox(house, 1.9, 0.9, 0.9, bx, 0.45, bz, 'san', 'Băng ghế sân vườn');

    // Chum gốm, cây & hoa nằm sát cỏ
    castList.push(bakeColoredGeometry(gCyl10, PAL.terracotta, { pos: [1.05, 0.39, 1.15], scale: [0.25, 0.78, 0.25] }));
    addPlant(1.05, 0, 2.25, 0.9);
    addPlant(1.15, 0, 5.75, 0.85, true);
    addPlant(7.1, 0, 5.65, 0.74, true);
    for (const [fx, fz, fcol] of [
      [1.3, 5.35, PAL.flowerCoral], [1.52, 5.45, PAL.flowerCoral],
      [1.15, 5.52, PAL.flowerCream], [5.55, 1.55, PAL.flowerCream],
      [5.75, 1.72, PAL.flowerCream], [6.95, 2.65, PAL.flowerCoral],
      [7.15, 2.48, PAL.flowerCream], [4.7, 5.85, PAL.flowerCream]
    ]) {
      noCastList.push(bakeColoredGeometry(gSmallLeaf, PAL.leafMid, { pos: [fx, 0.07, fz], scale: [0.32, 0.16, 0.32] }));
      noCastList.push(bakeColoredGeometry(gSph7, fcol, { pos: [fx, 0.14, fz], scale: [0.075, 0.075, 0.075] }));
    }

    // Quả bóng đá nhỏ ngoài sân
    castList.push(bakeColoredGeometry(gSph10, PAL.ballOrange, { pos: [2.45, 0.26, 5.55], scale: [0.24, 0.24, 0.24] }));
    this._registerHitbox(house, 0.65, 0.65, 0.65, 2.45, 0.3, 5.55, 'san', 'Sân đá bóng');

    // === KẾT XUẤT CHỈ 4 MESH GỘP ===
    const sharedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0 });

    const castMesh = new THREE.Mesh(mergeColoredParts(castList), sharedMat);
    castMesh.castShadow = true;
    castMesh.receiveShadow = true;
    house.add(castMesh);

    const noCastMesh = new THREE.Mesh(mergeColoredParts(noCastList), sharedMat);
    noCastMesh.receiveShadow = true;
    house.add(noCastMesh);

    this.windowPaneMat = new THREE.MeshBasicMaterial({ color: 0xcfe8be });
    house.add(new THREE.Mesh(mergeColoredParts(glassList), this.windowPaneMat));

    this.lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffc864,
      emissiveIntensity: 0.12,
      roughness: 0.6
    });
    house.add(new THREE.Mesh(mergeColoredParts(lampList), this.lampMat));

    [gBox, gCyl10, gCyl16, gPot, gPotSm, gLeafBall, gBigLeaf, gMedLeaf, gSmallLeaf, gSph10, gSph7, gRing].forEach((g) => g.dispose());
  }

  _buildTargetRipple() {
    const geo = new THREE.RingGeometry(0.24, 0.38, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3d7454,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0
    });
    this.targetRipple = new THREE.Mesh(geo, mat);
    this.targetRipple.rotation.x = -Math.PI / 2;
    this.targetRipple.position.y = 0.072;
    this.scene.add(this.targetRipple);
    this.rippleTimer = 0;
  }

  showFloorTap(x, z) {
    this.targetRipple.position.set(x, 0.072, z);
    this.rippleTimer = 0.7;
  }

  pickFromClientPoint(clientX, clientY, characterHitMeshes) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const charHits = this.raycaster.intersectObjects(characterHitMeshes, false);
    if (charHits.length > 0) {
      return { type: 'character', charId: charHits[0].object.userData.charId, point: charHits[0].point };
    }

    const stationHits = this.raycaster.intersectObjects(this.interactableMeshes, false);
    if (stationHits.length > 0) {
      const ud = stationHits[0].object.userData;
      return { type: 'room_station', roomId: ud.roomId, title: ud.title, point: stationHits[0].point };
    }

    const floorHits = this.raycaster.intersectObjects(this.floorMeshes, false);
    if (floorHits.length > 0) {
      return { type: 'floor', roomId: floorHits[0].object.userData.roomId, point: floorHits[0].point };
    }

    return null;
  }

  projectToScreen(worldPos) {
    this._projVec.copy(worldPos).project(this.camera);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return {
      x: (this._projVec.x * 0.5 + 0.5) * w,
      y: (-this._projVec.y * 0.5 + 0.5) * h,
      visible: this._projVec.z < 1
    };
  }

  updateCameraAndEffects(focusPosition, dt, { paused = false } = {}) {
    if (!paused && this.cameraZoomElapsed < this.cameraZoomDuration) {
      this.cameraZoomElapsed = Math.min(this.cameraZoomDuration, this.cameraZoomElapsed + dt);
      const t = this.cameraZoomElapsed / this.cameraZoomDuration;
      // Cubic ease-out mượt ~340ms, không drift sau nhiều lần chuyển đổi
      const eased = 1 - (1 - t) ** 3;
      this.cameraZoomBlend = THREE.MathUtils.lerp(this.cameraZoomStart, this.cameraZoomTarget, eased);
    }

    const overviewLookX = THREE.MathUtils.clamp(focusPosition.x * 0.28, -2.0, 2.0);
    const overviewLookZ = THREE.MathUtils.clamp(focusPosition.z * 0.28, -1.6, 1.8) + (this.baseLookOffsetZ || 0.35);
    const closeupLookX = THREE.MathUtils.clamp(focusPosition.x * 0.78, -5.2, 5.2);
    const closeupLookZ = THREE.MathUtils.clamp(focusPosition.z * 0.78, -4.4, 4.4) + 0.15;

    const targetLookX = THREE.MathUtils.lerp(overviewLookX, closeupLookX, this.cameraZoomBlend);
    const targetLookZ = THREE.MathUtils.lerp(overviewLookZ, closeupLookZ, this.cameraZoomBlend);
    const targetLookY = THREE.MathUtils.lerp(0.45, 0.72, this.cameraZoomBlend);

    const damp = paused ? 0 : Math.min(1, dt * 6.0);
    if (!paused) {
      this.cameraLookTarget.x = THREE.MathUtils.lerp(this.cameraLookTarget.x, targetLookX, damp);
      this.cameraLookTarget.y = THREE.MathUtils.lerp(this.cameraLookTarget.y, targetLookY, damp);
      this.cameraLookTarget.z = THREE.MathUtils.lerp(this.cameraLookTarget.z, targetLookZ, damp);
    }

    const ovOff = this.effectiveOverviewOffset || this.cameraOffset;
    const cuOff = this.effectiveCloseupOffset || this.cameraOffset;
    const offX = THREE.MathUtils.lerp(ovOff.x, cuOff.x, this.cameraZoomBlend);
    const offY = THREE.MathUtils.lerp(ovOff.y, cuOff.y, this.cameraZoomBlend);
    const offZ = THREE.MathUtils.lerp(ovOff.z, cuOff.z, this.cameraZoomBlend);

    this.camera.position.set(
      this.cameraLookTarget.x + offX,
      this.cameraLookTarget.y + offY,
      this.cameraLookTarget.z + offZ
    );
    this.camera.lookAt(this.cameraLookTarget);

    if (this.rippleTimer > 0) {
      this.rippleTimer = Math.max(0, this.rippleTimer - dt);
      const t = 1 - this.rippleTimer / 0.7;
      this.targetRipple.scale.setScalar(0.8 + t * 1.45);
      this.targetRipple.material.opacity = (1 - t) * 0.85;
    } else {
      this.targetRipple.material.opacity = 0;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

export { ROOM_BOUNDS };
