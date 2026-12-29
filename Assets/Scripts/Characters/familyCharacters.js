import * as THREE from 'three';
import { buildWaypointPath, clampToHouseFloor, getRoomAtPosition } from './navigationGraph.js';

/**
 * Tỷ lệ chiều cao tương đối theo đặc tả Đợt 2:
 * Ba: 1.00 (1.78m) | Mẹ: 0.93 (1.655m) | Con đầu (14t): 0.85 (1.51m) | Út (6t): 0.65 (1.157m)
 */
const CHAR_VISUAL_PRESETS = {
  ba: {
    height: 1.78,
    headScale: 0.255,
    shoulderWidth: 0.44,
    torsoHeight: 0.56,
    legLength: 0.72,
    shirtColor: 0x4e7e7a,    // Teal trầm
    sleeveColor: 0x436f6b,
    pantsColor: 0xb59b6d,    // Khaki
    beltColor: 0x614229,
    shoeColor: 0x6b472f,
    skinColor: 0xf1c7a4,
    hairColor: 0x262120,
    cheekColor: 0xe8a596,
    hasGlasses: true,
    isShortPants: false,
    ringColor: 0x3d7454,
    walkSpeed: 4.2,
    strideFactor: 2.3
  },
  me: {
    height: 1.655,
    headScale: 0.245,
    shoulderWidth: 0.39,
    torsoHeight: 0.51,
    legLength: 0.67,
    shirtColor: 0xd16e54,    // Terracotta
    sleeveColor: 0xbc5f47,
    pantsColor: 0xf1e6cf,    // Kem
    beltColor: 0xb98d66,
    shoeColor: 0x764c34,
    skinColor: 0xf5cfb0,
    hairColor: 0x231d1c,
    cheekColor: 0xe9a396,
    hasGlasses: true,
    hasBobHair: true,
    isShortPants: false,
    ringColor: 0xb95a42,
    walkSpeed: 2.2,
    strideFactor: 2.8
  },
  anh: {
    height: 1.51,
    headScale: 0.24,
    shoulderWidth: 0.36,
    torsoHeight: 0.46,
    legLength: 0.61,
    shirtColor: 0xf4ebd7,    // Kem
    sleeveColor: 0x2b3a55,   // Navy raglan
    pantsColor: 0x2e3b52,    // Navy
    beltColor: 0x263144,
    shoeColor: 0x2c3648,
    shoeSoleColor: 0xf5f0e6,
    skinColor: 0xf2c9a6,
    hairColor: 0x2a2320,
    cheekColor: 0xeaa898,
    hasBackpack: true,
    isShortPants: false,
    ringColor: 0x436c8e,
    walkSpeed: 2.8,
    strideFactor: 2.9
  },
  ut: {
    height: 1.157,
    headScale: 0.23,         // Đầu hơi lớn kiểu bé 6 tuổi đáng yêu
    shoulderWidth: 0.29,
    torsoHeight: 0.35,
    legLength: 0.40,
    shirtColor: 0xecb547,    // Vàng đất
    sleeveColor: 0xdfa63a,
    pantsColor: 0x7b563c,    // Nâu ấm
    beltColor: 0x674630,
    shoeColor: 0x7a5136,
    shoeSoleColor: 0xf7f1e5,
    skinColor: 0xf5d0b1,
    hairColor: 0x2d2420,
    cheekColor: 0xeda295,
    isShortPants: true,
    ringColor: 0xd4a04f,
    walkSpeed: 2.6,
    strideFactor: 3.4
  }
};

function mat(color, roughness = 0.8) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.0 });
}

function shortestAngleDiff(current, target) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Tạo mô hình nhân vật 3D có cấu trúc khớp (Joint Hierarchy) thật:
 * root -> ringMesh + modelRoot (hips -> torsoPivot -> headPivot + arms, leftLeg, rightLeg)
 */
function createArticulatedCharacterRig(charId, gender = 'chua_chot', lowPoly = false) {
  const p = CHAR_VISUAL_PRESETS[charId];
  const seg = lowPoly ? 6 : 8;

  const group = new THREE.Group();
  group.name = `Rig_${charId}`;

  // Vòng chọn dưới chân (nằm sạch trên sàn y = 0.056)
  const ringR = Math.max(0.24, p.shoulderWidth * 0.78);
  const ringGeo = new THREE.RingGeometry(ringR * 0.88, ringR * 1.12, seg * 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: p.ringColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: charId === 'ba' ? 0.82 : 0.35
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.056;
  group.add(ringMesh);

  // Vật liệu chung cho nhân vật này
  const mSkin = mat(p.skinColor, 0.76);
  const mShirt = mat(p.shirtColor, 0.84);
  const mSleeve = mat(p.sleeveColor, 0.84);
  const mPants = mat(p.pantsColor, 0.86);
  const mBelt = mat(p.beltColor, 0.8);
  const mShoe = mat(p.shoeColor, 0.78);
  const mSole = mat(p.shoeSoleColor || 0xeae1d0, 0.85);
  const mHair = mat(p.hairColor, 0.82);
  const mCheek = mat(p.cheekColor, 0.86);
  const mEye = new THREE.MeshBasicMaterial({ color: 0x261f1d });

  // Gốc hông (hips)
  const hips = new THREE.Group();
  hips.position.y = p.legLength;
  group.add(hips);

  // Phần thân trên (torsoPivot)
  const torsoPivot = new THREE.Group();
  hips.add(torsoPivot);

  const torsoW = p.shoulderWidth * 0.74;
  const torsoD = torsoW * 0.62;
  const torsoGeo = new THREE.CapsuleGeometry(torsoW * 0.44, Math.max(0.08, p.torsoHeight - torsoW * 0.52), 4, seg);
  const torsoMesh = new THREE.Mesh(torsoGeo, mShirt);
  torsoMesh.scale.set(1.08, 1.0, 0.82);
  torsoMesh.position.y = p.torsoHeight * 0.52;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoPivot.add(torsoMesh);

  // Cổ áo / thắt lưng nhẹ giúp hình thể rõ ràng
  const beltMesh = new THREE.Mesh(new THREE.CylinderGeometry(torsoW * 0.45, torsoW * 0.46, 0.06, seg), mBelt);
  beltMesh.scale.set(1.06, 1.0, 0.8);
  beltMesh.position.y = 0.05;
  torsoPivot.add(beltMesh);

  const collarMesh = new THREE.Mesh(new THREE.CylinderGeometry(p.headScale * 0.38, p.headScale * 0.46, 0.08, seg), mSleeve);
  collarMesh.position.y = p.torsoHeight + 0.01;
  torsoPivot.add(collarMesh);

  // Ba lô nhỏ sau lưng cho Con đầu (tuổi 14 đi học)
  if (p.hasBackpack) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.72, p.torsoHeight * 0.62, 0.14), mat(0x3a4c69, 0.84));
    bag.position.set(0, p.torsoHeight * 0.52, -torsoD * 0.72);
    bag.castShadow = true;
    torsoPivot.add(bag);
  }

  // Phần hông quần (pelvis) nối liền thân áo với hai chân, tránh hở đáy capsule áo
  const pelvisMesh = new THREE.Mesh(
    new THREE.BoxGeometry(torsoW * 0.72, 0.15, torsoD * 0.94),
    mPants
  );
  pelvisMesh.position.y = -0.02;
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Hai chân có khớp hông (leftHip / rightHip)
  const makeLeg = (sideSign) => {
    const hipJoint = new THREE.Group();
    const hipX = sideSign * (torsoW * 0.25);
    hipJoint.position.set(hipX, 0.03, 0);
    hips.add(hipJoint);

    const legR = Math.max(0.058, torsoW * 0.21);
    if (p.isShortPants) {
      // Quần đùi + bắp chân cho bé út 6 tuổi
      const shortLen = p.legLength * 0.46;
      const shortMesh = new THREE.Mesh(new THREE.CylinderGeometry(legR * 1.15, legR * 1.08, shortLen, seg), mPants);
      shortMesh.position.y = -shortLen * 0.5;
      shortMesh.castShadow = true;
      hipJoint.add(shortMesh);

      const calfLen = p.legLength * 0.54;
      const calfMesh = new THREE.Mesh(new THREE.CylinderGeometry(legR * 0.78, legR * 0.72, calfLen, seg), mSkin);
      calfMesh.position.y = -shortLen - calfLen * 0.46;
      calfMesh.castShadow = true;
      hipJoint.add(calfMesh);
    } else {
      const pantMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(legR, Math.max(0.08, p.legLength - legR * 2.1), 4, seg),
        mPants
      );
      pantMesh.position.y = -p.legLength * 0.48;
      pantMesh.castShadow = true;
      hipJoint.add(pantMesh);
    }

    // Giày / dép bo mềm
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -p.legLength + 0.055, legR * 0.45);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(legR * 1.9, 0.09, legR * 2.8), mShoe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(legR * 1.98, 0.032, legR * 2.9), mSole);
    sole.position.y = -0.04;
    shoeGroup.add(upper, sole);
    hipJoint.add(shoeGroup);

    return hipJoint;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Hai tay có khớp vai (leftArm / rightArm)
  const makeArm = (sideSign) => {
    const shJoint = new THREE.Group();
    const shX = sideSign * (p.shoulderWidth * 0.44);
    shJoint.position.set(shX, p.torsoHeight * 0.84, 0);
    torsoPivot.add(shJoint);

    const armR = Math.max(0.046, p.shoulderWidth * 0.125);
    const upperLen = p.torsoHeight * 0.44;
    const lowerLen = p.torsoHeight * 0.42;

    // Tay áo
    const sleeveMesh = new THREE.Mesh(new THREE.CapsuleGeometry(armR * 1.12, Math.max(0.05, upperLen - armR), 3, seg), mSleeve);
    sleeveMesh.position.y = -upperLen * 0.5;
    sleeveMesh.castShadow = true;
    shJoint.add(sleeveMesh);

    // Cẳng tay & bàn tay da
    const foreMesh = new THREE.Mesh(new THREE.CapsuleGeometry(armR * 0.86, Math.max(0.05, lowerLen - armR), 3, seg), mSkin);
    foreMesh.position.y = -upperLen - lowerLen * 0.36;
    shJoint.add(foreMesh);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(armR * 0.9, 6, 6), mSkin);
    hand.position.y = -upperLen - lowerLen * 0.78;
    shJoint.add(hand);

    return shJoint;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Đầu & cổ (headPivot)
  const headPivot = new THREE.Group();
  headPivot.position.y = p.torsoHeight + 0.05;
  torsoPivot.add(headPivot);

  const hr = p.headScale;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.28, hr * 0.32, 0.09, seg), mSkin);
  neck.position.y = 0.02;
  headPivot.add(neck);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(hr, seg + 2, seg), mSkin);
  headMesh.scale.set(1.0, 0.96, 0.96);
  headMesh.position.y = hr * 0.92;
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Tai nhỏ hai bên
  const earGeo = new THREE.SphereGeometry(hr * 0.18, 6, 6);
  const lEar = new THREE.Mesh(earGeo, mSkin);
  lEar.position.set(-hr * 0.94, hr * 0.88, -0.01);
  const rEar = lEar.clone();
  rEar.position.x = hr * 0.94;
  headPivot.add(lEar, rEar);

  // Mắt (scale.y để chớp mắt tự nhiên!)
  const eyeGeo = new THREE.SphereGeometry(hr * 0.105, 6, 6);
  const leftEye = new THREE.Mesh(eyeGeo, mEye);
  leftEye.position.set(-hr * 0.34, hr * 0.93, hr * 0.91);
  const rightEye = new THREE.Mesh(eyeGeo, mEye);
  rightEye.position.set(hr * 0.34, hr * 0.93, hr * 0.91);
  headPivot.add(leftEye, rightEye);

  // Má hồng nhẹ & nụ cười thân thiện
  const cheekGeo = new THREE.CircleGeometry(hr * 0.13, 8);
  const lCheek = new THREE.Mesh(cheekGeo, mCheek);
  lCheek.position.set(-hr * 0.54, hr * 0.74, hr * 0.84);
  lCheek.rotation.y = -0.45;
  const rCheek = new THREE.Mesh(cheekGeo, mCheek);
  rCheek.position.set(hr * 0.54, hr * 0.74, hr * 0.84);
  rCheek.rotation.y = 0.45;
  headPivot.add(lCheek, rCheek);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(hr * 0.15, 0.012, 5, 10, Math.PI),
    mat(0x8e4b3d, 0.8)
  );
  smile.position.set(0, hr * 0.68, hr * 0.92);
  smile.rotation.x = Math.PI;
  headPivot.add(smile);

  // Kính tròn rõ ràng cho Ba và Mẹ (đặt hơi nhô ra trước z = 0.99 để không cắt mặt)
  if (p.hasGlasses) {
    const frameMat = mat(0x362a24, 0.55);
    const rimGeo = new THREE.TorusGeometry(hr * 0.22, 0.015, 5, 12);
    const gl = new THREE.Mesh(rimGeo, frameMat);
    gl.position.set(-hr * 0.34, hr * 0.94, hr * 0.99);
    const gr = new THREE.Mesh(rimGeo, frameMat);
    gr.position.set(hr * 0.34, hr * 0.94, hr * 0.99);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.24, 0.018, 0.02), frameMat);
    bridge.position.set(0, hr * 0.96, hr * 1.0);
    headPivot.add(gl, gr, bridge);
  }

  // Tóc nhiều lớp bo mềm: thetaLength 0.48π + xoay ngửa ra sau (-0.42) để LỘ RÕ trán, mắt và kính!
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(hr * 1.07, seg + 2, seg, 0, Math.PI * 2, 0, Math.PI * 0.48),
    mHair
  );
  hairCap.position.y = hr * 0.99;
  hairCap.rotation.x = -0.42;
  hairCap.castShadow = true;
  headPivot.add(hairCap);

  // Mái tóc bồng nhẹ trên trán (không che mắt)
  const bang = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.38, 6, 6), mHair);
  bang.scale.set(1.35, 0.48, 0.65);
  bang.position.set(-hr * 0.22, hr * 1.56, hr * 0.52);
  headPivot.add(bang);
  const bang2 = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.32, 6, 6), mHair);
  bang2.scale.set(1.15, 0.44, 0.6);
  bang2.position.set(hr * 0.32, hr * 1.52, hr * 0.5);
  headPivot.add(bang2);

  // Tóc bob ôm má cho Mẹ hoặc khi hai con được đặt giới tính là nữ
  const isFemaleHair = p.hasBobHair || gender === 'nu';
  if (isFemaleHair) {
    const bobGeo = new THREE.CapsuleGeometry(hr * 0.3, hr * 0.58, 3, 6);
    const lb = new THREE.Mesh(bobGeo, mHair);
    lb.position.set(-hr * 0.86, hr * 0.72, -hr * 0.18);
    const rb = lb.clone();
    rb.position.x = hr * 0.86;
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.92, seg, seg), mHair);
    backHair.scale.set(1.02, 0.9, 0.55);
    backHair.position.set(0, hr * 0.72, -hr * 0.55);
    headPivot.add(lb, rb, backHair);
  }

  // Điện thoại phát sáng cầm tay cho Ba khi chơi lén
  let sneakPhoneMesh = null;
  if (charId === 'ba') {
    const phoneGroup = new THREE.Group();
    const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.03), mat(0x2a3140, 0.5));
    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.19, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x7be0ff, side: THREE.DoubleSide })
    );
    screenMesh.position.z = 0.018;
    phoneGroup.add(caseMesh, screenMesh);
    phoneGroup.position.set(0, p.torsoHeight * 0.62, torsoD * 1.45);
    phoneGroup.rotation.x = -0.45;
    phoneGroup.visible = false;
    torsoPivot.add(phoneGroup);
    sneakPhoneMesh = phoneGroup;
  }

  // Vùng va chạm chạm chọn nhân vật (mở rộng để dễ chạm trên màn hình điện thoại)
  const hitGeo = new THREE.CylinderGeometry(ringR * 1.15, ringR * 1.15, p.height + 0.25, 10);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = (p.height + 0.25) * 0.5;
  hitMesh.userData = { interactType: 'character', charId };
  group.add(hitMesh);

  return {
    group,
    hips,
    torsoPivot,
    headPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
    ringMesh,
    hitMesh,
    sneakPhoneMesh,
    height: p.height,
    baseHipsY: p.legLength
  };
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
    this.idlePhase = Math.random() * Math.PI * 2;
    this.blinkTimer = 1.6 + Math.random() * 2.8;
    this.moveBlend = 0; // 0 = idle, 1 = walk (chuyển mượt 120–250ms)
    this.currentSpeed = 0;
    this.isMoving = false;
    this._inputMoving = false;
    this._lastMoveDist = 0;
    this.isSneaking = false;
    this.selected = charId === 'ba';

    this.customMixer = null;
    this.customActions = {};
    this._buildDefaultRig();
  }

  _buildDefaultRig() {
    if (this.visual) {
      this.root.remove(this.visual.group);
    }
    this.visual = createArticulatedCharacterRig(this.id, this.gender, this.lowPoly);
    this.root.add(this.visual.group);
    this.setSelected(this.selected);
  }

  setGender(newGender) {
    if (this.gender === newGender) return;
    this.gender = newGender;
    if (!this.usingCustomModel) {
      this._buildDefaultRig();
    }
  }

  attachCustomModel({ rootObject, mixer, actions }) {
    if (this.visual?.hips) {
      this.visual.hips.visible = false;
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
      this.visual.ringMesh.material.opacity = isSelected ? 0.92 : this.id === 'ba' ? 0.62 : 0.28;
      this.visual.ringMesh.scale.setScalar(isSelected ? 1.14 : 1.0);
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
    if (!this._hitsInteriorWall(next.x, next.z)) {
      const movedX = next.x - this.root.position.x;
      const movedZ = next.z - this.root.position.z;
      this._lastMoveDist = Math.hypot(movedX, movedZ);
      this.root.position.x = next.x;
      this.root.position.z = next.z;
      this._inputMoving = this._lastMoveDist > 0.0005;
    }
    this.facingYaw = Math.atan2(nx, nz);
    this.isMoving = true;
  }

  _hitsInteriorWall(x, z) {
    if (Math.abs(x) < 0.38) {
      const inNorthDoor = z >= -4.5 && z <= -2.3;
      const inSouthDoor = z >= 2.3 && z <= 4.5;
      if (!inNorthDoor && !inSouthDoor) return true;
    }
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
    outVec.y += this.preset.height + 0.34;
    return outVec;
  }

  update(dt) {
    let travelDist = this._lastMoveDist;
    this._lastMoveDist = 0;

    if (this.waypoints.length > 0) {
      const nextWp = this.waypoints[0];
      const dx = nextWp.x - this.root.position.x;
      const dz = nextWp.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      const step = this.walkSpeed * dt;

      if (dist <= Math.max(0.1, step)) {
        travelDist = dist;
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
        travelDist = step;
        this.root.position.x += nx * step;
        this.root.position.z += nz * step;
        this.facingYaw = Math.atan2(nx, nz);
        this.isMoving = true;
      }
    }

    // Xoay hướng mềm mại (không giật khung)
    const yawDiff = shortestAngleDiff(this.root.rotation.y, this.facingYaw);
    this.root.rotation.y += yawDiff * Math.min(1, dt * 10);

    const movingNow = this.waypoints.length > 0 || this._inputMoving;
    this._inputMoving = false;
    this.isMoving = movingNow;

    // Hòa chuyển trạng thái Idle ↔ Walk trong ~160ms
    const targetBlend = movingNow ? 1 : 0;
    this.moveBlend += (targetBlend - this.moveBlend) * Math.min(1, dt * 8.5);
    this.currentSpeed = dt > 0.0001 ? travelDist / dt : 0;

    if (this.customMixer) {
      this.customMixer.update(dt);
      return;
    }

    const v = this.visual;
    if (!v?.hips) return;

    // Chu kỳ đi bộ khớp tốc độ dịch chuyển thật (chống trượt chân!)
    if (travelDist > 0.0002) {
      this.walkPhase += travelDist * this.preset.strideFactor * 1.65;
    }
    this.idlePhase += dt * 2.1;

    // Chớp mắt tự nhiên
    this.blinkTimer -= dt;
    let eyeScaleY = 1.0;
    if (this.blinkTimer <= 0.14 && this.blinkTimer > 0) {
      eyeScaleY = 0.15;
    } else if (this.blinkTimer <= 0) {
      this.blinkTimer = 2.4 + Math.random() * 3.2;
    }
    v.leftEye.scale.y = eyeScaleY;
    v.rightEye.scale.y = eyeScaleY;

    // Biên độ vung tay/chân đối xứng
    const swing = Math.sin(this.walkPhase) * 0.62 * this.moveBlend;
    const idleSway = Math.sin(this.idlePhase) * 0.045 * (1 - this.moveBlend);
    const bobWalk = Math.abs(Math.sin(this.walkPhase)) * 0.045 * this.moveBlend;
    const breathe = Math.sin(this.idlePhase * 1.1) * 0.018 * (1 - this.moveBlend);

    v.leftLeg.rotation.x = swing;
    v.rightLeg.rotation.x = -swing;

    if (this.isSneaking) {
      v.torsoPivot.rotation.x = 0.2;
      v.leftArm.rotation.x = -1.05;
      v.rightArm.rotation.x = -1.05;
      v.hips.position.y = v.baseHipsY - 0.06 + bobWalk * 0.5;
    } else {
      v.torsoPivot.rotation.x = 0.06 * this.moveBlend;
      v.leftArm.rotation.x = -swing * 0.92 + idleSway;
      v.rightArm.rotation.x = swing * 0.92 - idleSway;
      v.leftArm.rotation.z = 0.08;
      v.rightArm.rotation.z = -0.08;
      v.hips.position.y = v.baseHipsY + bobWalk + breathe * 0.4;
    }

    // Thở ngực & nghiêng đầu rất nhẹ khi đứng
    v.torsoPivot.scale.y = 1 + breathe * 0.7;
    v.headPivot.rotation.z = Math.sin(this.idlePhase * 0.5) * 0.03 * (1 - this.moveBlend);
    v.headPivot.rotation.x = this.isSneaking ? 0.14 : -0.02 * this.moveBlend;
  }

  relocateForPhase(phaseId) {
    if (this.id === 'anh') {
      const targetByPhase = {
        sang:  { x: -2.8, z: -2.6 },
        chieu: { x:  4.5, z: -4.2 },
        toi:   { x:  3.5, z:  2.8 },
        dem:   { x: -5.4, z:  4.2 }
      };
      if (targetByPhase[phaseId]) this.moveTo(targetByPhase[phaseId]);
    } else if (this.id === 'ut') {
      const targetByPhase = {
        sang:  { x: -4.6, z: -2.4 },
        chieu: { x:  4.2, z:  3.6 },
        toi:   { x: -3.2, z: -3.8 },
        dem:   { x: -2.6, z:  4.2 }
      };
      if (targetByPhase[phaseId]) this.moveTo(targetByPhase[phaseId]);
    }
  }
}

export function createInitialFamilyActors(genders, lowPoly = false) {
  return {
    ba:  new FamilyCharacterActor('ba',  { x: -2.2, z: -4.9 }, 'nam', lowPoly),
    me:  new FamilyCharacterActor('me',  { x: -5.5, z: -4.6 }, 'nu', lowPoly),
    anh: new FamilyCharacterActor('anh', { x:  4.5, z: -4.0 }, genders.anh, lowPoly),
    ut:  new FamilyCharacterActor('ut',  { x:  4.0, z:  3.5 }, genders.ut, lowPoly)
  };
}
