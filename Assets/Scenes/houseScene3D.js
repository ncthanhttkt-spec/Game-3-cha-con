import * as THREE from 'three';
import { ROOM_BOUNDS } from '../Scripts/Characters/navigationGraph.js';
import { createHouseTextures } from '../Art/proceduralTextures.js';

const PHASE_LIGHTING = {
  sang:  { sky: 0xd0e1c4, hemiSky: 0xfff8eb, hemiGround: 0xc2ab87, hemiInt: 0.92, sun: 0xfff0cc, sunInt: 1.12, sunPos: [11, 17, 10], lampsOn: false, interiorFill: 0.0 },
  chieu: { sky: 0xead8be, hemiSky: 0xffebd1, hemiGround: 0xb79672, hemiInt: 0.86, sun: 0xffc67d, sunInt: 1.22, sunPos: [-12, 13, 10], lampsOn: false, interiorFill: 0.0 },
  toi:   { sky: 0x2e3952, hemiSky: 0x9eb2d9, hemiGround: 0x4b4238, hemiInt: 0.56, sun: 0x8ea7e0, sunInt: 0.42, sunPos: [-8, 12, -9], lampsOn: true, interiorFill: 1.15 },
  dem:   { sky: 0x1b243b, hemiSky: 0x7a90bd, hemiGround: 0x36302a, hemiInt: 0.44, sun: 0x627ab5, sunInt: 0.28, sunPos: [-6, 14, -10], lampsOn: true, interiorFill: 0.85 }
};

export class HouseScene3D {
  constructor(canvas, { midRangeMode = false } = {}) {
    this.canvas = canvas;
    this.midRangeMode = midRangeMode;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PHASE_LIGHTING.sang.sky);

    this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 95);
    this.cameraOffset = new THREE.Vector3(12.2, 16.0, 15.8);
    this.cameraLookTarget = new THREE.Vector3(0, 0.55, 0.2);
    this.camera.position.copy(this.cameraOffset);
    this.camera.lookAt(this.cameraLookTarget);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !midRangeMode,
      powerPreference: 'high-performance'
    });
    this.applyQualityMode(midRangeMode);

    this.textures = createHouseTextures();
    this.materials = this._createSharedMaterials();
    this.sharedGeos = this._createSharedGeos();

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
    this._projVec = new THREE.Vector3();
    this.interactableMeshes = [];
    this.emissiveLampMats = [];
    this.windowPaneMats = [];
    this.floorMeshes = [];

    this._setupLights();
    this._buildFourRoomHouse();
    this._buildTargetRipple();
  }

  _createSharedMaterials() {
    const m = (color, roughness = 0.84, map = null) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.0, ...(map ? { map } : {}) });

    return {
      plinth: m(0xd9cdb8, 0.92),
      wallCream: m(0xf8f0e0, 0.9),
      wallOuter: m(0xf0e5d2, 0.92),
      terracottaCap: m(0xc86d51, 0.82),
      breezeBlock: m(0xffffff, 0.88, this.textures.breezeBlock),
      oak: m(0xc99259, 0.78),
      oakDark: m(0x9b6b3e, 0.8),
      oakLight: m(0xdca972, 0.78),
      creamCabinet: m(0xf6efe1, 0.76),
      counterTop: m(0xf3ebdd, 0.72),
      backsplash: m(0xffffff, 0.82, this.textures.backsplashTile),
      shutterGreen: m(0x3f754c, 0.8),
      sage: m(0x7ea07b, 0.84),
      sageLight: m(0x9eb897, 0.86),
      terracotta: m(0xb95a42, 0.8),
      ceramicCream: m(0xf7f2e8, 0.7),
      steel: new THREE.MeshStandardMaterial({ color: 0xb8c0c4, roughness: 0.45, metalness: 0.25 }),
      stoveDark: m(0x383a3f, 0.65),
      fabricCream: m(0xf7f1e3, 0.92),
      fabricPlaid: m(0xffffff, 0.92, this.textures.sagePlaid),
      fabricHoney: m(0xe3b868, 0.9),
      rug: m(0xffffff, 0.96, this.textures.wovenRug),
      stone: m(0xc6bfb2, 0.92),
      stoneWarm: m(0xd3cbc0, 0.92),
      trunk: m(0x7a5436, 0.9),
      leafDark: m(0x4d7b41, 0.88),
      leafMid: m(0x6d9c52, 0.86),
      leafLight: m(0x90b868, 0.86),
      flowerCoral: m(0xd96b4d, 0.82),
      flowerCream: m(0xf8f3e2, 0.82),
      ballOrange: m(0xdc6840, 0.72),
      ironDark: m(0x3e3a38, 0.76),
      windowDay: new THREE.MeshBasicMaterial({ color: 0xcfe8be }),
      floorKitchen: m(0xffffff, 0.86, this.textures.kitchenTile),
      floorOak: m(0xffffff, 0.84, this.textures.oakWood),
      floorGrass: m(0xffffff, 0.94, this.textures.gardenGrass)
    };
  }

  _createSharedGeos() {
    return {
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      potBody: new THREE.CylinderGeometry(0.24, 0.17, 0.36, 10),
      potSmall: new THREE.CylinderGeometry(0.16, 0.12, 0.24, 10),
      leafBall: new THREE.IcosahedronGeometry(0.24, 1),
      bigLeaf: new THREE.IcosahedronGeometry(0.88, 1),
      medLeaf: new THREE.IcosahedronGeometry(0.62, 1),
      smallLeaf: new THREE.IcosahedronGeometry(0.42, 1),
      flowerDot: new THREE.SphereGeometry(0.075, 7, 7),
      book: new THREE.BoxGeometry(0.07, 0.26, 0.2)
    };
  }

  applyQualityMode(midRangeMode) {
    this.midRangeMode = midRangeMode;
    const maxDpr = midRangeMode ? 1.2 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(maxDpr);
    this.renderer.shadowMap.enabled = !midRangeMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    // Đảm bảo cả 4 phòng nằm trọn gọn trên màn hình điện thoại ngang (844×390, 640×360)
    const zoomScale = this.camera.aspect < 1.55 ? 1.18 : 1.02;
    this.effectiveOffset = this.cameraOffset.clone().multiplyScalar(zoomScale);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xfff8eb, 0xc2ab87, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0cc, 1.12);
    this.sunLight.position.set(11, 17, 10);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(512, 512);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 42;
    this.sunLight.shadow.bias = -0.0008;
    const d = 11.5;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // Dùng 1 PointLight chung ấm dịu cho buổi tối/đêm thay vì 4 đèn riêng để nhẹ GPU Android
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
    this.eveningFillLight.intensity = cfg.interiorFill;

    for (const mat of this.emissiveLampMats) {
      mat.emissiveIntensity = cfg.lampsOn ? 1.15 : 0.12;
    }
    const winHex = phaseId === 'dem' ? 0x263554 : phaseId === 'toi' ? 0x45587c : phaseId === 'chieu' ? 0xf5dcb0 : 0xcfe8be;
    for (const wm of this.windowPaneMats) {
      wm.color.setHex(winHex);
    }
  }

  _addBox(parent, w, h, d, material, x, y, z, { castShadow = true, receiveShadow = true } = {}) {
    const mesh = new THREE.Mesh(this.sharedGeos.unitBox, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  }

  _registerStation(mesh, roomId, title) {
    mesh.userData = { interactType: 'room_station', roomId, title };
    this.interactableMeshes.push(mesh);
  }

  _addWindow(parent, x, y, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // Khung gỗ & kính xanh nhạt
    const paneMat = this.materials.windowDay.clone();
    this.windowPaneMats.push(paneMat);
    this._addBox(g, 1.55, 1.25, 0.08, this.materials.oak, 0, 0, 0, { castShadow: false });
    const pane = new THREE.Mesh(this.sharedGeos.unitBox, paneMat);
    pane.scale.set(1.32, 1.04, 0.1);
    g.add(pane);
    // Nan cửa
    this._addBox(g, 0.06, 1.08, 0.13, this.materials.shutterGreen, 0, 0, 0.02, { castShadow: false });
    this._addBox(g, 1.36, 0.06, 0.13, this.materials.shutterGreen, 0, 0, 0.02, { castShadow: false });
    // Cánh cửa chớp xanh lá hai bên
    this._addBox(g, 0.36, 1.22, 0.07, this.materials.shutterGreen, -0.96, 0, 0.06);
    this._addBox(g, 0.36, 1.22, 0.07, this.materials.shutterGreen, 0.96, 0, 0.06);
    parent.add(g);
  }

  _addPottedPlant(parent, x, y, z, scale = 1.0, small = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    const pot = new THREE.Mesh(small ? this.sharedGeos.potSmall : this.sharedGeos.potBody, this.materials.terracotta);
    pot.position.y = small ? 0.12 : 0.18;
    pot.castShadow = true;
    pot.receiveShadow = true;
    g.add(pot);

    const offsets = small
      ? [[0, 0.38, 0, 0.85, this.materials.leafMid], [0.1, 0.34, 0.08, 0.6, this.materials.leafLight], [-0.1, 0.35, -0.05, 0.62, this.materials.leafDark]]
      : [[0, 0.62, 0, 1.15, this.materials.leafDark], [0.18, 0.56, 0.12, 0.88, this.materials.leafMid], [-0.18, 0.54, 0.1, 0.85, this.materials.leafLight], [0.02, 0.78, -0.1, 0.78, this.materials.leafLight]];
    for (const [lx, ly, lz, sc, mat] of offsets) {
      const leaf = new THREE.Mesh(this.sharedGeos.leafBall, mat);
      leaf.position.set(lx, ly, lz);
      leaf.scale.setScalar(sc);
      leaf.castShadow = true;
      g.add(leaf);
    }
    parent.add(g);
  }

  _addDoorFrame(parent, x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this._addBox(g, 0.18, 1.95, 0.28, this.materials.oakDark, -1.12, 0.98, 0);
    this._addBox(g, 0.18, 1.95, 0.28, this.materials.oakDark, 1.12, 0.98, 0);
    this._addBox(g, 2.42, 0.16, 0.30, this.materials.oakDark, 0, 1.92, 0);
    parent.add(g);
  }

  _addWallArt(parent, x, y, z, rotY, accentMat) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    this._addBox(g, 0.88, 0.96, 0.06, this.materials.oak, 0, 0, 0, { castShadow: false });
    this._addBox(g, 0.72, 0.80, 0.08, this.materials.fabricCream, 0, 0, 0.01, { castShadow: false });
    this._addBox(g, 0.36, 0.36, 0.09, accentMat, 0, 0.06, 0.02, { castShadow: false });
    parent.add(g);
  }

  _addGlowingLampShade(parent, x, y, z, radiusTop, radiusBot, height) {
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffc864,
      emissiveIntensity: 0.12,
      roughness: 0.6
    });
    this.emissiveLampMats.push(lampMat);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBot, height, 12), lampMat);
    shade.position.set(x, y, z);
    parent.add(shade);
  }

  _buildFourRoomHouse() {
    const house = new THREE.Group();
    this.scene.add(house);

    // Đế nền nhà ấm áp bo viền gỗ/đá kem
    this._addBox(house, 17.0, 0.42, 14.9, this.materials.plinth, 0, -0.22, 0, { castShadow: false });

    // 4 sàn phòng (bảo toàn 100% tọa độ & interactType: 'floor')
    const floorZones = [
      { id: 'bep',       x: -4, z: -3.5, w: 8, d: 7, mat: this.materials.floorKitchen },
      { id: 'goc_hoc',   x:  4, z: -3.5, w: 8, d: 7, mat: this.materials.floorOak },
      { id: 'phong_ngu', x: -4, z:  3.5, w: 8, d: 7, mat: this.materials.floorOak },
      { id: 'san',       x:  4, z:  3.5, w: 8, d: 7, mat: this.materials.floorGrass }
    ];
    for (const fz of floorZones) {
      const floor = new THREE.Mesh(this.sharedGeos.unitBox, fz.mat);
      floor.scale.set(fz.w, 0.08, fz.d);
      floor.position.set(fz.x, 0, fz.z);
      floor.receiveShadow = true;
      floor.userData = { interactType: 'floor', roomId: fz.id };
      house.add(floor);
      this.floorMeshes.push(floor);
    }

    // === TƯỜNG BAO CUTAWAY + VIỀN GẠCH TERRACOTTA ===
    // Tường Bắc
    this._addBox(house, 16.25, 2.55, 0.28, this.materials.wallCream, 0, 1.28, -7.02);
    this._addBox(house, 16.36, 0.14, 0.36, this.materials.terracottaCap, 0, 2.6, -7.02, { castShadow: false });
    // Tường Tây
    this._addBox(house, 0.28, 2.55, 14.2, this.materials.wallCream, -8.02, 1.28, 0);
    this._addBox(house, 0.36, 0.14, 14.3, this.materials.terracottaCap, -8.02, 2.6, 0, { castShadow: false });
    // Tường Đông phía Góc học
    this._addBox(house, 0.26, 2.15, 7.0, this.materials.wallCream, 8.0, 1.08, -3.5);
    this._addBox(house, 0.34, 0.14, 7.08, this.materials.terracottaCap, 8.0, 2.2, -3.5, { castShadow: false });

    // Tường thấp sân vườn có ô gạch bông gió terracotta
    this._addBox(house, 8.15, 0.72, 0.24, this.materials.wallOuter, 4.0, 0.36, 7.02);
    this._addBox(house, 8.2, 0.1, 0.3, this.materials.terracottaCap, 4.0, 0.75, 7.02, { castShadow: false });
    this._addBox(house, 0.24, 0.92, 7.0, this.materials.wallOuter, 8.0, 0.46, 3.5);
    this._addBox(house, 0.3, 0.1, 7.05, this.materials.terracottaCap, 8.0, 0.95, 3.5, { castShadow: false });
    this._addBox(house, 0.22, 0.62, 1.65, this.materials.breezeBlock, 7.98, 0.56, 3.2, { castShadow: false });
    this._addBox(house, 1.75, 0.54, 0.22, this.materials.breezeBlock, 6.45, 0.48, 0.0, { castShadow: false });

    // Vách ngăn nội thất thấp có viền terracotta + khung cửa gỗ mật ong (CHỪA ĐÚNG 4 Ô CỬA LOGIC!)
    // Vách dọc x = 0 (cửa tại z=[-4.5,-2.3] và [2.3,4.5])
    this._addBox(house, 0.24, 1.25, 2.4, this.materials.wallCream, 0, 0.62, -5.75);
    this._addBox(house, 0.3, 0.1, 2.45, this.materials.terracottaCap, 0, 1.28, -5.75, { castShadow: false });
    this._addBox(house, 0.24, 1.25, 4.5, this.materials.wallCream, 0, 0.62, 0);
    this._addBox(house, 0.3, 0.1, 4.55, this.materials.terracottaCap, 0, 1.28, 0, { castShadow: false });
    this._addBox(house, 0.24, 1.05, 2.4, this.materials.wallCream, 0, 0.52, 5.75);
    this._addBox(house, 0.3, 0.1, 2.45, this.materials.terracottaCap, 0, 1.08, 5.75, { castShadow: false });

    // Vách ngang z = 0 (cửa tại x=[-4.9,-2.7] và [2.7,4.9])
    this._addBox(house, 3.0, 1.2, 0.24, this.materials.wallCream, -6.45, 0.6, 0);
    this._addBox(house, 3.05, 0.1, 0.3, this.materials.terracottaCap, -6.45, 1.24, 0, { castShadow: false });
    this._addBox(house, 5.3, 1.2, 0.24, this.materials.wallCream, 0, 0.6, 0);
    this._addBox(house, 5.35, 0.1, 0.3, this.materials.terracottaCap, 0, 1.24, 0, { castShadow: false });
    this._addBox(house, 3.0, 0.95, 0.24, this.materials.wallCream, 6.45, 0.48, 0);
    this._addBox(house, 3.05, 0.1, 0.3, this.materials.terracottaCap, 6.45, 0.98, 0, { castShadow: false });

    // 4 khung cửa gỗ mật ong ở đúng 4 lối đi
    this._addDoorFrame(house, 0, -3.4, Math.PI / 2);
    this._addDoorFrame(house, 0, 3.4, Math.PI / 2);
    this._addDoorFrame(house, -3.8, 0, 0);
    this._addDoorFrame(house, 3.8, 0, 0);

    // === 1. PHÒNG BẾP (bep) ===
    this._addWindow(house, -5.2, 1.58, -6.82, 0);
    this._addBox(house, 5.2, 0.9, 0.06, this.materials.backsplash, -3.6, 1.22, -6.85, { castShadow: false });

    // Tủ lạnh kem bo mềm + cây dây leo
    this._addBox(house, 1.05, 2.02, 0.96, this.materials.ceramicCream, -7.15, 1.01, -6.18);
    this._addBox(house, 0.05, 0.42, 0.06, this.materials.oakDark, -6.75, 1.48, -5.67, { castShadow: false });
    this._addBox(house, 0.05, 0.55, 0.06, this.materials.oakDark, -6.75, 0.72, -5.67, { castShadow: false });
    this._addPottedPlant(house, -7.1, 2.02, -6.15, 0.72, true);

    // Hệ tủ bếp dưới gỗ sồi + mặt bàn đá kem
    const stoveCounter = this._addBox(house, 5.0, 0.88, 0.96, this.materials.oak, -3.85, 0.44, -6.34);
    this._addBox(house, 5.08, 0.08, 1.02, this.materials.counterTop, -3.85, 0.91, -6.34);
    this._registerStation(stoveCounter, 'bep', 'Bếp gia đình');
    // Bồn rửa inox
    this._addBox(house, 0.95, 0.05, 0.62, this.materials.steel, -5.2, 0.96, -6.36, { castShadow: false });
    this._addBox(house, 0.08, 0.34, 0.08, this.materials.steel, -5.2, 1.12, -6.62, { castShadow: false });
    // Bếp nấu & nồi đất terracotta
    this._addBox(house, 1.15, 0.05, 0.62, this.materials.stoveDark, -2.9, 0.96, -6.35, { castShadow: false });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.24, 12), this.materials.terracotta);
    pot.position.set(-2.9, 1.1, -6.34);
    pot.castShadow = true;
    house.add(pot);
    // Tủ treo tường kem & máy hút mùi
    this._addBox(house, 1.55, 0.82, 0.56, this.materials.creamCabinet, -3.8, 2.05, -6.58);
    this._addBox(house, 1.08, 0.36, 0.62, this.materials.ceramicCream, -2.9, 1.88, -6.5);
    // Kệ gia vị mở
    this._addBox(house, 1.05, 0.08, 0.36, this.materials.oak, -1.65, 1.75, -6.66, { castShadow: false });
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 10), this.materials.terracotta);
    jar.position.set(-1.65, 1.9, -6.66);
    house.add(jar);
    // Cây xanh góc bếp
    this._addPottedPlant(house, -0.88, 0, -6.15, 0.95);

    // Bàn ăn tròn gỗ sồi + 4 ghế + mâm cơm & lọ hoa
    const diningTable = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.1, 20), this.materials.oakLight);
    diningTable.position.set(-3.4, 0.78, -3.2);
    diningTable.castShadow = true;
    diningTable.receiveShadow = true;
    house.add(diningTable);
    const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.74, 12), this.materials.oakDark);
    tableLeg.position.set(-3.4, 0.38, -3.2);
    house.add(tableLeg);
    this._registerStation(diningTable, 'bep', 'Bàn ăn gia đình');
    // 4 ghế gỗ quanh bàn
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const cx = -3.4 + Math.cos(ang) * 1.48;
      const cz = -3.2 + Math.sin(ang) * 1.48;
      const ch = new THREE.Group();
      ch.position.set(cx, 0, cz);
      ch.rotation.y = -ang - Math.PI / 2;
      this._addBox(ch, 0.5, 0.08, 0.48, this.materials.oakLight, 0, 0.44, 0);
      this._addBox(ch, 0.48, 0.48, 0.07, this.materials.oak, 0, 0.7, -0.2);
      this._addBox(ch, 0.07, 0.42, 0.07, this.materials.oakDark, -0.19, 0.21, -0.18);
      this._addBox(ch, 0.07, 0.42, 0.07, this.materials.oakDark, 0.19, 0.21, -0.18);
      this._addBox(ch, 0.07, 0.42, 0.07, this.materials.oakDark, -0.19, 0.21, 0.18);
      this._addBox(ch, 0.07, 0.42, 0.07, this.materials.oakDark, 0.19, 0.21, 0.18);
      house.add(ch);
    }
    // Bát đĩa & bình hoa nhỏ giữa bàn
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.24, 10), this.materials.ceramicCream);
    vase.position.set(-3.4, 0.94, -3.2);
    house.add(vase);
    const blossom = new THREE.Mesh(this.sharedGeos.flowerDot, this.materials.flowerCream);
    blossom.position.set(-3.4, 1.12, -3.2);
    house.add(blossom);

    // === 2. GÓC HỌC (goc_hoc) ===
    this._addWindow(house, 4.3, 1.58, -6.82, 0);
    this._addWallArt(house, 2.55, 1.58, -6.84, 0, this.materials.honey || this.materials.fabricHoney);
    const studyDesk = this._addBox(house, 3.0, 0.1, 1.15, this.materials.oakLight, 4.5, 0.76, -5.92);
    this._addBox(house, 0.1, 0.72, 1.0, this.materials.oak, 3.12, 0.36, -5.92);
    this._addBox(house, 0.56, 0.72, 1.0, this.materials.oak, 5.65, 0.36, -5.92);
    this._addBox(house, 0.8, 0.04, 0.52, this.materials.fabricCream, 4.35, 0.83, -5.85, { castShadow: false }); // Vở mở
    this._addBox(house, 0.46, 0.12, 0.32, this.materials.sage, 3.55, 0.87, -6.1, { castShadow: false }); // Chồng sách
    // Đèn bàn xanh sage có ánh phát sáng nhẹ buổi tối
    this._addBox(house, 0.26, 0.06, 0.26, this.materials.sage, 5.38, 0.84, -6.15, { castShadow: false });
    this._addBox(house, 0.05, 0.46, 0.05, this.materials.sage, 5.38, 1.08, -6.15, { castShadow: false });
    this._addGlowingLampShade(house, 5.26, 1.32, -6.08, 0.1, 0.18, 0.18);
    this._registerStation(studyDesk, 'goc_hoc', 'Bàn học & Đề cương');

    // Ghế học
    this._addBox(house, 0.54, 0.08, 0.52, this.materials.oakLight, 4.35, 0.45, -4.95);
    this._addBox(house, 0.52, 0.46, 0.07, this.materials.sage, 4.35, 0.72, -4.7);
    this._addBox(house, 0.06, 0.44, 0.06, this.materials.steel, 4.12, 0.22, -5.16);
    this._addBox(house, 0.06, 0.44, 0.06, this.materials.steel, 4.58, 0.22, -5.16);

    // Giá sách quay mặt vào phòng (tấm hậu đặt sát tường Đông x = 7.76, sách lộ rõ ở x = 7.42)
    this._addBox(house, 0.1, 2.05, 2.25, this.materials.oakDark, 7.78, 1.02, -4.4);
    this._addBox(house, 0.52, 2.05, 0.09, this.materials.oak, 7.52, 1.02, -5.5);
    this._addBox(house, 0.52, 2.05, 0.09, this.materials.oak, 7.52, 1.02, -3.3);
    this._addBox(house, 0.54, 0.08, 2.28, this.materials.oakLight, 7.52, 2.04, -4.4);
    const bookColors = [this.materials.sage, this.materials.terracotta, this.materials.fabricHoney, this.materials.ceramicCream, this.materials.shutterGreen];
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = 0.62 + shelf * 0.48;
      this._addBox(house, 0.52, 0.05, 2.15, this.materials.oakLight, 7.52, sy - 0.15, -4.4, { castShadow: false });
      for (let b = 0; b < 8; b++) {
        if (b === 3 && shelf === 1) continue;
        const bm = new THREE.Mesh(this.sharedGeos.book, bookColors[(shelf * 3 + b) % bookColors.length]);
        bm.position.set(7.44, sy, -5.25 + b * 0.22);
        bm.rotation.y = Math.PI / 2;
        house.add(bm);
      }
    }
    this._addPottedPlant(house, 1.85, 0, -6.12, 0.92);
    this._addPottedPlant(house, 7.48, 2.05, -3.65, 0.62, true);

    // === 3. PHÒNG NGỦ (phong_ngu) ===
    this._addWindow(house, -7.82, 1.58, 3.6, Math.PI / 2);
    this._addWallArt(house, -7.84, 1.58, 1.75, Math.PI / 2, this.materials.sageLight);

    // Thảm dệt màu kem dưới chân giường
    this._addBox(house, 3.3, 0.03, 3.6, this.materials.rug, -5.75, 0.05, 4.4, { castShadow: false });

    // Giường lớn chăn caro kem-xanh sage
    const mainBed = this._addBox(house, 2.45, 0.34, 3.1, this.materials.oak, -6.15, 0.22, 4.45);
    this._addBox(house, 2.52, 0.95, 0.14, this.materials.oakDark, -6.15, 0.54, 2.95); // Đầu giường
    this._addBox(house, 2.28, 0.24, 2.86, this.materials.fabricCream, -6.15, 0.45, 4.45); // Đệm
    this._addBox(house, 2.34, 0.22, 1.98, this.materials.fabricPlaid, -6.15, 0.52, 4.92); // Chăn caro sage
    this._addBox(house, 0.88, 0.18, 0.48, this.materials.fabricCream, -6.68, 0.62, 3.45); // Gối 1
    this._addBox(house, 0.88, 0.18, 0.48, this.materials.fabricCream, -5.62, 0.62, 3.45); // Gối 2
    this._registerStation(mainBed, 'phong_ngu', 'Giường ngủ');

    // Táp đầu giường & đèn ngủ ấm
    this._addBox(house, 0.68, 0.52, 0.62, this.materials.oak, -4.48, 0.26, 3.28);
    this._addBox(house, 0.08, 0.22, 0.08, this.materials.oakDark, -4.48, 0.62, 3.28, { castShadow: false });
    this._addGlowingLampShade(house, -4.48, 0.84, 3.28, 0.14, 0.22, 0.24);

    // Tủ quần áo gỗ sáng
    this._addBox(house, 1.65, 2.08, 0.72, this.materials.oakLight, -6.55, 1.04, 0.76);
    this._addBox(house, 0.04, 1.96, 0.06, this.materials.oakDark, -6.55, 1.04, 1.13, { castShadow: false });

    // Giường con ấm áp
    const kidBed = this._addBox(house, 1.68, 0.3, 2.58, this.materials.oak, -2.25, 0.2, 4.78);
    this._addBox(house, 1.72, 0.76, 0.12, this.materials.oakDark, -2.25, 0.44, 3.5);
    this._addBox(house, 1.54, 0.2, 2.38, this.materials.fabricCream, -2.25, 0.4, 4.78);
    this._addBox(house, 1.58, 0.18, 1.58, this.materials.fabricHoney, -2.25, 0.46, 5.2);
    this._addBox(house, 0.96, 0.16, 0.44, this.materials.fabricCream, -2.25, 0.55, 3.92);
    this._registerStation(kidBed, 'phong_ngu', 'Giường hai con');

    // Giỏ đồ chơi có bóng & chậu cây
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.42, 12), this.materials.oakLight);
    basket.position.set(-1.15, 0.21, 5.95);
    basket.castShadow = true;
    house.add(basket);
    const toyBall = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), this.materials.fabricCream);
    toyBall.position.set(-1.15, 0.45, 5.95);
    house.add(toyBall);
    this._addPottedPlant(house, -1.25, 0, 1.05, 0.85);

    // === 4. SÂN VƯỜN (san) ===
    // Lối đá cong mềm từ cửa vào giữa sân
    const stones = [
      [3.8, 0.85], [3.6, 1.78], [2.85, 2.62], [2.35, 3.55], [2.75, 4.55], [3.75, 5.25], [4.9, 5.45]
    ];
    for (const [sx, sz] of stones) {
      this._addBox(house, 0.86, 0.07, 0.58, this.materials.stoneWarm, sx, 0.055, sz, { castShadow: false });
    }

    // Cây tán tròn nhiều lớp (giống cảm giác concept art)
    const treeX = 6.38;
    const treeZ = 2.05;
    const stoneRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.88, 12), this.materials.stone);
    stoneRing.rotation.x = -Math.PI / 2;
    stoneRing.position.set(treeX, 0.06, treeZ);
    house.add(stoneRing);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.9, 10), this.materials.trunk);
    trunk.position.set(treeX, 0.95, treeZ);
    trunk.castShadow = true;
    house.add(trunk);

    const canopyParts = [
      [0, 2.45, 0, this.sharedGeos.bigLeaf, 1.25, this.materials.leafDark],
      [-0.75, 2.32, 0.35, this.sharedGeos.medLeaf, 1.15, this.materials.leafMid],
      [0.72, 2.42, 0.28, this.sharedGeos.medLeaf, 1.12, this.materials.leafMid],
      [0.12, 2.95, 0.12, this.sharedGeos.medLeaf, 1.2, this.materials.leafLight],
      [-0.4, 2.75, -0.45, this.sharedGeos.smallLeaf, 1.3, this.materials.leafLight],
      [0.5, 2.78, -0.35, this.sharedGeos.smallLeaf, 1.2, this.materials.leafDark]
    ];
    for (const [ox, oy, oz, geo, sc, mat] of canopyParts) {
      const cMesh = new THREE.Mesh(geo, mat);
      cMesh.position.set(treeX + ox, oy, treeZ + oz);
      cMesh.scale.setScalar(sc);
      cMesh.castShadow = true;
      house.add(cMesh);
    }

    // Băng ghế gỗ ngoài sân
    const bench = new THREE.Group();
    bench.position.set(6.05, 0, 5.15);
    bench.rotation.y = -Math.PI * 0.28;
    const seat = this._addBox(bench, 1.85, 0.08, 0.56, this.materials.oakLight, 0, 0.44, 0);
    this._addBox(bench, 1.85, 0.42, 0.07, this.materials.oak, 0, 0.72, -0.24);
    this._addBox(bench, 0.09, 0.44, 0.52, this.materials.ironDark, -0.78, 0.22, 0);
    this._addBox(bench, 0.09, 0.44, 0.52, this.materials.ironDark, 0.78, 0.22, 0);
    this._registerStation(seat, 'san', 'Băng ghế sân vườn');
    house.add(bench);

    // Chum gốm terracotta + bụi hoa coral / kem
    const chum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.78, 12), this.materials.terracotta);
    chum.position.set(1.05, 0.39, 1.15);
    chum.castShadow = true;
    house.add(chum);
    this._addPottedPlant(house, 1.05, 0, 2.25, 0.9);
    this._addPottedPlant(house, 1.15, 0, 5.75, 0.85, true);

    const flowerClusters = [
      [1.3, 5.35, this.materials.flowerCoral],
      [1.52, 5.45, this.materials.flowerCoral],
      [1.15, 5.52, this.materials.flowerCream],
      [5.55, 1.55, this.materials.flowerCream],
      [5.75, 1.72, this.materials.flowerCream]
    ];
    for (const [fx, fz, fmat] of flowerClusters) {
      const bush = new THREE.Mesh(this.sharedGeos.smallLeaf, this.materials.leafMid);
      bush.scale.set(0.32, 0.16, 0.32);
      bush.position.set(fx, 0.07, fz);
      house.add(bush);
      const f = new THREE.Mesh(this.sharedGeos.flowerDot, fmat);
      f.position.set(fx, 0.14, fz);
      house.add(f);
    }

    // Quả bóng đá nhỏ ngoài sân
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), this.materials.ballOrange);
    ball.position.set(2.45, 0.26, 5.55);
    ball.castShadow = true;
    house.add(ball);
    this._registerStation(ball, 'san', 'Sân đá bóng');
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

  updateCameraAndEffects(baPosition, dt) {
    const targetLookX = THREE.MathUtils.clamp(baPosition.x * 0.3, -2.2, 2.2);
    const targetLookZ = THREE.MathUtils.clamp(baPosition.z * 0.3, -1.8, 2.0);
    const damp = Math.min(1, dt * 4.5);
    this.cameraLookTarget.x = THREE.MathUtils.lerp(this.cameraLookTarget.x, targetLookX, damp);
    this.cameraLookTarget.z = THREE.MathUtils.lerp(this.cameraLookTarget.z, targetLookZ, damp);

    const off = this.effectiveOffset || this.cameraOffset;
    this.camera.position.set(
      this.cameraLookTarget.x + off.x,
      off.y,
      this.cameraLookTarget.z + off.z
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
