import * as THREE from 'three';
import { ROOM_BOUNDS } from '../Scripts/Characters/navigationGraph.js';

const PHASE_LIGHTING = {
  sang:  { sky: 0xdff1ff, ambient: 0xfff8ea, ambientInt: 0.95, sun: 0xfff1c9, sunInt: 1.25, sunPos: [10, 16, 8] },
  chieu: { sky: 0xfbe5c4, ambient: 0xffe9c8, ambientInt: 0.88, sun: 0xffc777, sunInt: 1.30, sunPos: [-12, 13, 9] },
  toi:   { sky: 0x2a3556, ambient: 0xc8d2f0, ambientInt: 0.62, sun: 0x8da4e6, sunInt: 0.45, sunPos: [-8, 12, -8], lampsOn: true },
  dem:   { sky: 0x141b30, ambient: 0x8c9bc8, ambientInt: 0.48, sun: 0x6277b8, sunInt: 0.30, sunPos: [-6, 14, -10], lampsOn: true }
};

export class HouseScene3D {
  constructor(canvas, { midRangeMode = false } = {}) {
    this.canvas = canvas;
    this.midRangeMode = midRangeMode;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PHASE_LIGHTING.sang.sky);

    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 90);
    this.cameraOffset = new THREE.Vector3(12.5, 16.5, 15.5);
    this.cameraLookTarget = new THREE.Vector3(0, 0.4, 0.3);
    this.camera.position.copy(this.cameraOffset);
    this.camera.lookAt(this.cameraLookTarget);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !midRangeMode,
      powerPreference: 'high-performance'
    });
    this.applyQualityMode(midRangeMode);

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
    this.interactableMeshes = [];
    this.indoorLamps = [];

    this._setupLights();
    this._buildFourRoomHouse();
    this._buildTargetRipple();
  }

  applyQualityMode(midRangeMode) {
    this.midRangeMode = midRangeMode;
    const maxDpr = midRangeMode ? 1.25 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(maxDpr);
    this.renderer.shadowMap.enabled = !midRangeMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    // Điều chỉnh độ xa camera nhẹ nếu màn hình quá hẹp hoặc quá dài
    const zoomScale = this.camera.aspect < 1.45 ? 1.22 : 1.0;
    this.effectiveOffset = this.cameraOffset.clone().multiplyScalar(zoomScale);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _setupLights() {
    this.ambientLight = new THREE.AmbientLight(0xfff8ea, 0.95);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1c9, 1.25);
    this.sunLight.position.set(10, 16, 8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 45;
    const d = 12;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
  }

  setPhaseLighting(phaseId) {
    const cfg = PHASE_LIGHTING[phaseId] || PHASE_LIGHTING.sang;
    this.scene.background.setHex(cfg.sky);
    this.ambientLight.color.setHex(cfg.ambient);
    this.ambientLight.intensity = cfg.ambientInt;
    this.sunLight.color.setHex(cfg.sun);
    this.sunLight.intensity = cfg.sunInt;
    this.sunLight.position.set(...cfg.sunPos);

    for (const lamp of this.indoorLamps) {
      lamp.intensity = cfg.lampsOn ? (phaseId === 'dem' ? 0.95 : 1.35) : 0.0;
    }
  }

  _addBox(parent, w, h, d, color, x, y, z, { castShadow = true, receiveShadow = true } = {}) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.78 })
    );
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

  _buildFourRoomHouse() {
    const house = new THREE.Group();
    this.scene.add(house);

    // Nền đế tổng thể
    this._addBox(house, 17.2, 0.35, 15.2, 0xc7bba6, 0, -0.2, 0, { castShadow: false });

    // Sàn đi lại nhận click di chuyển
    const floorZones = [
      { id: 'bep',       x: -4, z: -3.5, w: 8, d: 7, color: 0xf4e4c8 },
      { id: 'goc_hoc',   x:  4, z: -3.5, w: 8, d: 7, color: 0xead4b0 },
      { id: 'phong_ngu', x: -4, z:  3.5, w: 8, d: 7, color: 0xe3c69d },
      { id: 'san',       x:  4, z:  3.5, w: 8, d: 7, color: 0x84b96c }
    ];

    this.floorMeshes = [];
    for (const fz of floorZones) {
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(fz.w, 0.08, fz.d),
        new THREE.MeshStandardMaterial({ color: fz.color, roughness: 0.88 })
      );
      floor.position.set(fz.x, 0, fz.z);
      floor.receiveShadow = true;
      floor.userData = { interactType: 'floor', roomId: fz.id };
      house.add(floor);
      this.floorMeshes.push(floor);
    }

    // Tường bao phía sau (cắt mặt trước kiểu nhà búp bê để camera chéo nhìn trọn 4 phòng)
    const outerWallColor = 0xfbf6e9;
    this._addBox(house, 16.2, 2.5, 0.25, outerWallColor, 0, 1.25, -7.0); // Tường Bắc
    this._addBox(house, 0.25, 2.5, 14.2, outerWallColor, -8.0, 1.25, 0); // Tường Tây
    // Hàng rào thấp quanh sân & mép trước
    this._addBox(house, 8.2, 0.55, 0.18, 0xd8ceb8, 4.0, 0.28, 7.0);
    this._addBox(house, 0.18, 0.55, 7.0, 0xd8ceb8, 8.0, 0.28, 3.5);
    this._addBox(house, 0.22, 1.3, 7.0, outerWallColor, 8.0, 0.65, -3.5);

    // Vách ngăn nội thất thấp (cao 1.05m) có chừa 4 ô cửa rộng 2.2m
    const innerColor = 0xefe5cf;
    // Vách dọc x = 0 (chừa cửa z in [-4.5, -2.3] và [2.3, 4.5])
    this._addBox(house, 0.22, 1.05, 2.4, innerColor, 0, 0.52, -5.75);
    this._addBox(house, 0.22, 1.05, 4.5, innerColor, 0, 0.52, 0.0);
    this._addBox(house, 0.22, 1.05, 2.4, innerColor, 0, 0.52, 5.75);

    // Vách ngang z = 0 (chừa cửa x in [-4.9, -2.7] và [2.7, 4.9])
    this._addBox(house, 3.0, 1.05, 0.22, innerColor, -6.45, 0.52, 0);
    this._addBox(house, 5.3, 1.05, 0.22, innerColor, 0.0, 0.52, 0);
    this._addBox(house, 3.0, 1.05, 0.22, innerColor, 6.45, 0.52, 0);

    // --- 1. NỘI THẤT PHÒNG BẾP (bep) ---
    const stoveCounter = this._addBox(house, 3.4, 0.9, 1.0, 0xd99b66, -5.6, 0.45, -6.2);
    this._addBox(house, 1.2, 0.08, 0.65, 0x2c323d, -5.6, 0.94, -6.2); // Mặt bếp nấu
    this._registerStation(stoveCounter, 'bep', 'Bếp gia đình');

    // Tủ lạnh
    this._addBox(house, 1.0, 2.0, 0.95, 0xe4eef5, -7.2, 1.0, -5.9);
    // Bàn ăn tròn & mâm cơm
    const diningTable = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.1, 20),
      new THREE.MeshStandardMaterial({ color: 0xb97a45, roughness: 0.7 })
    );
    diningTable.position.set(-3.4, 0.78, -3.2);
    diningTable.castShadow = true;
    house.add(diningTable);
    this._addBox(house, 0.18, 0.76, 0.18, 0x8d5a32, -3.4, 0.38, -3.2);
    this._registerStation(diningTable, 'bep', 'Bàn ăn gia đình');

    // --- 2. NỘI THẤT GÓC HỌC (goc_hoc) ---
    const studyDesk = this._addBox(house, 2.8, 0.78, 1.1, 0xc68b59, 4.6, 0.39, -5.9);
    this._addBox(house, 0.7, 0.05, 0.5, 0xffffff, 4.2, 0.81, -5.85); // Đề cương
    this._addBox(house, 0.45, 0.45, 0.18, 0x2f7d4e, 5.4, 1.02, -6.1); // Đèn bàn
    this._registerStation(studyDesk, 'goc_hoc', 'Bàn học & Đề cương');

    // Giá sách
    this._addBox(house, 1.8, 1.9, 0.55, 0x8c5a36, 2.0, 0.95, -6.4);
    this._addBox(house, 1.5, 0.32, 0.42, 0x457b9d, 2.0, 1.25, -6.35);
    this._addBox(house, 1.4, 0.32, 0.42, 0xe59a23, 2.0, 0.75, -6.35);

    // --- 3. NỘI THẤT PHÒNG NGỦ (phong_ngu) ---
    const mainBed = this._addBox(house, 2.4, 0.52, 3.0, 0x6c8ebf, -6.2, 0.26, 4.5);
    this._addBox(house, 2.2, 0.16, 0.65, 0xffffff, -6.2, 0.58, 3.35); // Gối
    this._registerStation(mainBed, 'phong_ngu', 'Giường ngủ');

    const kidBed = this._addBox(house, 1.7, 0.48, 2.5, 0xf2b866, -2.3, 0.24, 4.8);
    this._addBox(house, 1.4, 0.15, 0.55, 0xffffff, -2.3, 0.53, 3.85);
    this._registerStation(kidBed, 'phong_ngu', 'Giường hai con');

    // --- 4. NỘI THẤT SÂN NHÀ (san) ---
    // Lối gạch dạo ngoài sân
    for (let i = 0; i < 4; i++) {
      this._addBox(house, 0.85, 0.06, 0.65, 0xd8d2c5, 1.6 + i * 1.2, 0.05, 3.4, { castShadow: false });
    }
    // Cây xanh sân nhà
    this._addBox(house, 0.38, 1.3, 0.38, 0x774e2e, 6.5, 0.65, 1.6);
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0x2f7d4e, roughness: 0.8 })
    );
    crown.position.set(6.5, 1.9, 1.6);
    crown.castShadow = true;
    house.add(crown);

    // Bàn trà ngoài sân & quả bóng
    const yardTable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 0.55, 16),
      new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.85 })
    );
    yardTable.position.set(4.8, 0.28, 4.6);
    yardTable.castShadow = true;
    house.add(yardTable);
    this._registerStation(yardTable, 'san', 'Bàn trà & Sân chơi');

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xf46036, roughness: 0.5 })
    );
    ball.position.set(2.7, 0.26, 4.9);
    ball.castShadow = true;
    house.add(ball);
    this._registerStation(ball, 'san', 'Sân đá bóng');

    // Đèn trần ấm áp cho buổi tối / đêm
    const lampPositions = [
      [-4.0, 2.8, -3.5],
      [ 4.2, 2.8, -3.8],
      [-4.2, 2.8,  3.8],
      [ 4.2, 2.6,  3.8]
    ];
    for (const [lx, ly, lz] of lampPositions) {
      const pl = new THREE.PointLight(0xffcf87, 0, 11);
      pl.position.set(lx, ly, lz);
      house.add(pl);
      this.indoorLamps.push(pl);
    }
  }

  _buildTargetRipple() {
    const geo = new THREE.RingGeometry(0.22, 0.36, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x2f7d4e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0
    });
    this.targetRipple = new THREE.Mesh(geo, mat);
    this.targetRipple.rotation.x = -Math.PI / 2;
    this.targetRipple.position.y = 0.06;
    this.scene.add(this.targetRipple);
    this.rippleTimer = 0;
  }

  showFloorTap(x, z) {
    this.targetRipple.position.set(x, 0.06, z);
    this.rippleTimer = 0.7;
  }

  pickFromClientPoint(clientX, clientY, characterHitMeshes) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Ưu tiên 1: chạm nhân vật
    const charHits = this.raycaster.intersectObjects(characterHitMeshes, false);
    if (charHits.length > 0) {
      return { type: 'character', charId: charHits[0].object.userData.charId, point: charHits[0].point };
    }

    // Ưu tiên 2: chạm đồ vật tương tác trong phòng
    const stationHits = this.raycaster.intersectObjects(this.interactableMeshes, false);
    if (stationHits.length > 0) {
      const ud = stationHits[0].object.userData;
      return { type: 'room_station', roomId: ud.roomId, title: ud.title, point: stationHits[0].point };
    }

    // Ưu tiên 3: chạm sàn nhà để di chuyển
    const floorHits = this.raycaster.intersectObjects(this.floorMeshes, false);
    if (floorHits.length > 0) {
      return { type: 'floor', roomId: floorHits[0].object.userData.roomId, point: floorHits[0].point };
    }

    return null;
  }

  projectToScreen(worldPos) {
    const v = worldPos.clone().project(this.camera);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      visible: v.z < 1
    };
  }

  updateCameraAndEffects(baPosition, dt) {
    // Camera nhìn chéo từ trên bám nhẹ theo Ba nhưng vẫn giữ tầm nhìn toàn ngôi nhà
    const targetLookX = THREE.MathUtils.clamp(baPosition.x * 0.35, -2.5, 2.5);
    const targetLookZ = THREE.MathUtils.clamp(baPosition.z * 0.35, -2.0, 2.2);
    this.cameraLookTarget.x = THREE.MathUtils.lerp(this.cameraLookTarget.x, targetLookX, Math.min(1, dt * 4));
    this.cameraLookTarget.z = THREE.MathUtils.lerp(this.cameraLookTarget.z, targetLookZ, Math.min(1, dt * 4));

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
      this.targetRipple.scale.setScalar(0.8 + t * 1.4);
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
