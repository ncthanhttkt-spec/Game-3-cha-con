import * as THREE from 'three';
import { buildWaypointPath, clampToHouseFloor, getRoomAtPosition, ROOM_BOUNDS } from './navigationGraph.js';

const CHAR_VISUAL_PRESETS = {
  ba: {
    height: 1.78,
    radius: 0.30,
    shirtColor: 0xf6f5f0,
    pantsColor: 0x22304a,
    skinColor: 0xf1c59e,
    hairColor: 0x1c1c20,
    hasGlasses: true,
    ringColor: 0x2f7d4e,
    walkSpeed: 4.2
  },
  me: {
    height: 1.64,
    radius: 0.27,
    shirtColor: 0xfdf8ef,
    pantsColor: 0x374761,
    skinColor: 0xf5ceb0,
    hairColor: 0x19181d,
    hasGlasses: true,
    hasBobHair: true,
    ringColor: 0xc93b2b,
    walkSpeed: 2.2
  },
  anh: {
    height: 1.54,
    radius: 0.24,
    shirtColor: 0xe9f2fb,
    pantsColor: 0x242b38,
    skinColor: 0xf3c9a4,
    hairColor: 0x221f24,
    ringColor: 0x2c6fb7,
    walkSpeed: 2.8
  },
  ut: {
    height: 1.08,
    radius: 0.21,
    shirtColor: 0xfff0c9,
    pantsColor: 0x2f435e,
    skinColor: 0xf6d2b4,
    hairColor: 0x2a2421,
    ringColor: 0xe59a23,
    walkSpeed: 2.6
  }
};

function createCapsuleCharacterMesh(charId, gender = 'chua_chot', lowPoly = false) {
  const preset = CHAR_VISUAL_PRESETS[charId];
  const group = new THREE.Group();
  group.name = `Capsule_${charId}`;

  const segs = lowPoly ? 8 : 16;
  const totalH = preset.height;
  const r = preset.radius;

  // Vòng tròn chọn dưới chân
  const ringGeo = new THREE.RingGeometry(r * 1.15, r * 1.48, segs * 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: preset.ringColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: charId === 'ba' ? 0.85 : 0.45
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.02;
  group.add(ringMesh);

  // Phần thân viên nang (áo + quần cách điệu dễ nhận diện)
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const lowerH = totalH * 0.36;
  const upperH = totalH * 0.34;
  const headR = r * 0.82;

  const pantsGeo = new THREE.CapsuleGeometry(r * 0.86, Math.max(0.12, lowerH - r), 4, segs);
  const pantsMat = new THREE.MeshStandardMaterial({ color: preset.pantsColor, roughness: 0.75 });
  const pantsMesh = new THREE.Mesh(pantsGeo, pantsMat);
  pantsMesh.position.y = lowerH * 0.52;
  pantsMesh.castShadow = true;
  bodyRoot.add(pantsMesh);

  const shirtGeo = new THREE.CapsuleGeometry(r, Math.max(0.15, upperH - r * 0.8), 4, segs);
  const shirtMat = new THREE.MeshStandardMaterial({ color: preset.shirtColor, roughness: 0.65 });
  const shirtMesh = new THREE.Mesh(shirtGeo, shirtMat);
  shirtMesh.position.y = lowerH + upperH * 0.48;
  shirtMesh.castShadow = true;
  bodyRoot.add(shirtMesh);

  // Đầu
  const headY = lowerH + upperH + headR * 0.78;
  const headGeo = new THREE.SphereGeometry(headR, segs, segs);
  const headMat = new THREE.MeshStandardMaterial({ color: preset.skinColor, roughness: 0.6 });
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.y = headY;
  headMesh.castShadow = true;
  bodyRoot.add(headMesh);

  // Tóc (thay đổi nhẹ nếu giới tính là nữ để người chơi thấy sự thay đổi trực quan)
  const hairMat = new THREE.MeshStandardMaterial({ color: preset.hairColor, roughness: 0.8 });
  const hairCapGeo = new THREE.SphereGeometry(headR * 1.04, segs, segs, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.y = headY + headR * 0.05;
  hairCap.rotation.x = -0.12;
  bodyRoot.add(hairCap);

  const isFemaleHair = preset.hasBobHair || gender === 'nu';
  if (isFemaleHair) {
    const sideHairGeo = new THREE.CapsuleGeometry(headR * 0.34, headR * 0.7, 4, 8);
    const leftBob = new THREE.Mesh(sideHairGeo, hairMat);
    leftBob.position.set(-headR * 0.82, headY - headR * 0.2, 0);
    const rightBob = leftBob.clone();
    rightBob.position.x = headR * 0.82;
    bodyRoot.add(leftBob, rightBob);
  }

  // Mắt & Kính (cho Ba và Mẹ giống ảnh gia đình)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1e28 });
  const eyeGeo = new THREE.SphereGeometry(headR * 0.1, 8, 8);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-headR * 0.32, headY + headR * 0.04, headR * 0.88);
  const rightEye = leftEye.clone();
  rightEye.position.x = headR * 0.32;
  bodyRoot.add(leftEye, rightEye);

  if (preset.hasGlasses) {
    const frameMat = new THREE.MeshBasicMaterial({ color: 0x2c2520 });
    const lensRingGeo = new THREE.TorusGeometry(headR * 0.22, 0.015, 6, 16);
    const gLeft = new THREE.Mesh(lensRingGeo, frameMat);
    gLeft.position.set(-headR * 0.33, headY + headR * 0.05, headR * 0.92);
    const gRight = gLeft.clone();
    gRight.position.x = headR * 0.33;
    bodyRoot.add(gLeft, gRight);
  }

  // Máy chơi game / điện thoại cầm tay ẩn mặc định (hiện khi Ba chơi lén!)
  let sneakPhoneMesh = null;
  if (charId === 'ba') {
    const phoneGroup = new THREE.Group();
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.16, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x1e2a4a })
    );
    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x56f0ff, side: THREE.DoubleSide })
    );
    screenMesh.position.z = 0.025;
    phoneGroup.add(caseMesh, screenMesh);
    phoneGroup.position.set(0, lowerH + upperH * 0.55, r + 0.18);
    phoneGroup.visible = false;
    bodyRoot.add(phoneGroup);
    sneakPhoneMesh = phoneGroup;
  }

  // Vùng va chạm vô hình lớn hơn một chút để dễ chạm chọn trên màn hình cảm ứng Android
  const hitGeo = new THREE.CylinderGeometry(r * 1.65, r * 1.65, totalH + 0.2, 10);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = (totalH + 0.2) * 0.5;
  hitMesh.userData = { interactType: 'character', charId };
  group.add(hitMesh);

  return { group, bodyRoot, ringMesh, hitMesh, sneakPhoneMesh, height: totalH };
}

export class FamilyCharacterActor {
  constructor(charId, startPos, gender = 'chua_chot', lowPoly = false) {
    this.id = charId;
    this.gender = gender;
    this.lowPoly = lowPoly;
    this.preset = CHAR_VISUAL_PRESETS[charId];
    this.walkSpeed = this.preset.walkSpeed;

    this.root = new THREE.Group();
    this.root.position.set(startPos.x, 0, startPos.z);
    this.facingYaw = 0;

    this.waypoints = [];
    this.onArriveCallback = null;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.isMoving = false;
    this._inputMoving = false;
    this.isSneaking = false;
    this.selected = charId === 'ba';

    this.customMixer = null;
    this.customActions = {};
    this._buildDefaultCapsule();
  }

  _buildDefaultCapsule() {
    if (this.visual) {
      this.root.remove(this.visual.group);
    }
    this.visual = createCapsuleCharacterMesh(this.id, this.gender, this.lowPoly);
    this.root.add(this.visual.group);
    this.setSelected(this.selected);
  }

  setGender(newGender) {
    if (this.gender === newGender) return;
    this.gender = newGender;
    if (!this.usingCustomModel) {
      this._buildDefaultCapsule();
    }
  }

  attachCustomModel({ rootObject, mixer, actions }) {
    if (this.visual?.bodyRoot) {
      this.visual.bodyRoot.visible = false;
    }
    if (this.customModelRoot) {
      this.root.remove(this.customModelRoot);
    }
    this.customModelRoot = rootObject;
    this.customMixer = mixer;
    this.customActions = actions || {};
    this.usingCustomModel = true;
    this.root.add(rootObject);
  }

  setSelected(isSelected) {
    this.selected = isSelected;
    if (this.visual?.ringMesh) {
      this.visual.ringMesh.material.opacity = isSelected ? 0.95 : this.id === 'ba' ? 0.65 : 0.32;
      this.visual.ringMesh.scale.setScalar(isSelected ? 1.18 : 1.0);
    }
  }

  setSneaking(active) {
    this.isSneaking = active;
    if (this.visual?.sneakPhoneMesh) {
      this.visual.sneakPhoneMesh.visible = active;
    }
  }

  moveTo(targetPos, onArrive = null) {
    this.waypoints = buildWaypointPath(this.position, targetPos);
    this.onArriveCallback = onArrive;
  }

  moveByInputVector(dx, dz, dt) {
    if (Math.abs(dx) < 0.01 && Math.abs(dz) < 0.01) return;
    this.waypoints = [];
    this.onArriveCallback = null;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;
    const next = clampToHouseFloor(
      this.root.position.x + nx * this.walkSpeed * dt,
      this.root.position.z + nz * this.walkSpeed * dt
    );
    // Tránh đi xuyên vách ngăn giữa các phòng khi điều khiển bằng phím/joystick
    if (!this._hitsInteriorWall(next.x, next.z)) {
      this.root.position.x = next.x;
      this.root.position.z = next.z;
    }
    this.facingYaw = Math.atan2(nx, nz);
    this.root.rotation.y = this.facingYaw;
    this.isMoving = true;
    this._inputMoving = true;
  }

  _hitsInteriorWall(x, z) {
    // Vách dọc x = 0 có cửa tại z = -3.4 (rộng 2.2m: [-4.5, -2.3]) và z = 3.4 ([2.3, 4.5])
    if (Math.abs(x) < 0.38) {
      const inNorthDoor = z >= -4.5 && z <= -2.3;
      const inSouthDoor = z >= 2.3 && z <= 4.5;
      if (!inNorthDoor && !inSouthDoor) return true;
    }
    // Vách ngang z = 0 có cửa tại x = -3.8 ([-4.9, -2.7]) và x = 3.8 ([2.7, 4.9])
    if (Math.abs(z) < 0.38) {
      const inWestDoor = x >= -4.9 && x <= -2.7;
      const inEastDoor = x >= 2.7 && x <= 4.9;
      if (!inWestDoor && !inEastDoor) return true;
    }
    return false;
  }

  get position() {
    return this.root.position;
  }

  get currentRoom() {
    return getRoomAtPosition(this.root.position.x, this.root.position.z);
  }

  getHeadWorldPosition(outVec = new THREE.Vector3()) {
    outVec.copy(this.root.position);
    outVec.y += this.preset.height + 0.35;
    return outVec;
  }

  update(dt) {
    if (this.waypoints.length > 0) {
      const nextWp = this.waypoints[0];
      const dx = nextWp.x - this.root.position.x;
      const dz = nextWp.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      const step = this.walkSpeed * dt;

      if (dist <= Math.max(0.12, step)) {
        this.root.position.x = nextWp.x;
        this.root.position.z = nextWp.z;
        this.waypoints.shift();
        if (this.waypoints.length === 0) {
          this.isMoving = false;
          const cb = this.onArriveCallback;
          this.onArriveCallback = null;
          if (cb) cb();
        }
      } else {
        const nx = dx / dist;
        const nz = dz / dist;
        this.root.position.x += nx * step;
        this.root.position.z += nz * step;
        this.facingYaw = Math.atan2(nx, nz);
        this.root.rotation.y = this.facingYaw;
        this.isMoving = true;
      }
    }

    if (this.customMixer) {
      this.customMixer.update(dt);
    } else if (this.visual?.bodyRoot) {
      if (this.isMoving) {
        this.walkPhase += dt * 11;
        this.visual.bodyRoot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.07;
        this.visual.bodyRoot.rotation.z = Math.sin(this.walkPhase) * 0.06;
      } else {
        this.walkPhase += dt * 2.2;
        this.visual.bodyRoot.position.y = Math.sin(this.walkPhase) * 0.015;
        this.visual.bodyRoot.rotation.z = this.isSneaking ? Math.sin(this.walkPhase * 4) * 0.05 : 0;
      }
    }
    this.isMoving = this.waypoints.length > 0 || this._inputMoving;
    this._inputMoving = false;
  }

  /**
   * Đặt vị trí sinh hoạt tự nhiên cho Anh và Út theo buổi.
   */
  relocateForPhase(phaseId) {
    if (this.id === 'anh') {
      const targetByPhase = {
        sang:  { x: -2.8, z: -2.6 }, // Bếp ăn sáng
        chieu: { x:  4.5, z: -4.2 }, // Góc học
        toi:   { x:  3.5, z:  2.8 }, // Ngoài sân / góc học
        dem:   { x: -5.4, z:  4.2 }  // Phòng ngủ
      };
      if (targetByPhase[phaseId]) this.moveTo(targetByPhase[phaseId]);
    } else if (this.id === 'ut') {
      const targetByPhase = {
        sang:  { x: -4.6, z: -2.4 }, // Bếp
        chieu: { x:  4.2, z:  3.6 }, // Sân chơi
        toi:   { x: -3.2, z: -3.8 }, // Bếp / Sân
        dem:   { x: -2.6, z:  4.2 }  // Phòng ngủ
      };
      if (targetByPhase[phaseId]) this.moveTo(targetByPhase[phaseId]);
    }
  }
}

export function createInitialFamilyActors(genders, lowPoly = false) {
  return {
    ba:  new FamilyCharacterActor('ba',  ROOM_BOUNDS.bep.center, 'nam', lowPoly),
    me:  new FamilyCharacterActor('me',  { x: -5.5, z: -4.6 }, 'nu', lowPoly),
    anh: new FamilyCharacterActor('anh', { x:  4.5, z: -4.0 }, genders.anh, lowPoly),
    ut:  new FamilyCharacterActor('ut',  { x:  4.0, z:  3.5 }, genders.ut, lowPoly)
  };
}
