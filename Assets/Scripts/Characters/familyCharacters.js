import * as THREE from 'three';
import { buildWaypointPath, clampToHouseFloor, getRoomAtPosition } from './navigationGraph.js';
import { bakeColoredGeometry, mergeColoredParts } from '../../Art/geometryBatcher.js';

/**
 * 1 vật liệu mờ chung duy nhất dùng vertex colors cho toàn bộ 4 nhân vật!
 * Giảm draw calls của cả 4 nhân vật từ ~133 xuống còn ~32!
 */
const SHARED_CHAR_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.84,
  metalness: 0.0
});

const SHARED_EYE_MATERIAL = new THREE.MeshBasicMaterial({
  vertexColors: true
});

/**
 * Tạo hình theo 4 tờ turnaround chuẩn Đợt 3:
 * - ba  (Ba Rô):   1.78m (1.00) | tóc đen rẽ ngôi, kính chữ nhật mảnh, sơ mi kem trắng tay xắn, quần navy, giày nâu | accent teal
 * - me  (Mẹ Nhi):  1.655m (0.93)| bob đen ôm cằm, kính mảnh, áo trắng kem viền đen cổ/tay, quần beige, giày coral | accent terracotta
 * - anh (Cu Game): 1.51m (0.85) | tóc đen tỉa hơi rối, sơ mi trắng ngắn tay, quần navy, giày trắng, dáng tuổi 14 | accent navy xanh
 * - ut  (Tony):    1.157m (0.65)| tóc đen ngắn, đầu lớn má tròn, sơ mi trắng, quần navy ngắn, giày trắng, tuổi 6 | accent vàng ấm
 *
 * Loại tạo hình: Procedural Three.js Articulated Joint Rig (KHÔNG phải file GLB).
 * Giữ nguyên attachCustomModel() để thay bằng GLB/FBX bên ngoài khi cần.
 */
const CHAR_VISUAL_PRESETS = {
  ba: {
    height: 1.78,
    headR: 0.235,
    shoulderW: 0.44,
    torsoH: 0.56,
    legLen: 0.72,
    skin: 0xefc29c,
    shirt: 0xf4ede0,      // Sơ mi kem trắng
    cuff: 0xebe1cf,       // Tay xắn nhẹ
    trim: 0xd9cbb3,
    pants: 0x2f3b52,      // Quần navy
    belt: 0x263042,
    shoe: 0x734a2d,       // Giày nâu
    sole: 0x4f321e,
    hair: 0x262120,
    cheek: 0xe69f90,
    mouth: 0x9b5448,
    glasses: 'rect',
    glassesColor: 0x2b2421,
    hairStyle: 'ba_parted',
    rolledSleeve: true,
    hasPocket: true,
    hasButtons: true,
    isShortPants: false,
    ringColor: 0x3d7454,  // Accent teal nhận diện từ xa
    walkSpeed: 4.2,
    strideFactor: 2.3
  },
  me: {
    height: 1.655,
    headR: 0.228,
    shoulderW: 0.39,
    torsoH: 0.50,
    legLen: 0.67,
    skin: 0xf4caa8,
    shirt: 0xf7f1e6,      // Áo trắng kem
    cuff: 0xf7f1e6,
    trim: 0x332d2b,       // Viền đen cổ/tay
    pants: 0xc9b08c,      // Quần beige dễ vận động
    belt: 0xb79a74,
    shoe: 0xd26a52,       // Giày coral
    sole: 0xa8523f,
    hair: 0x282120,
    cheek: 0xe99d91,
    mouth: 0xb85850,
    glasses: 'soft_rect',
    glassesColor: 0x5c534c,
    hairStyle: 'me_bob',
    hasDarkTrim: true,
    isShortPants: false,
    ringColor: 0xb95a42,  // Accent terracotta nhận diện từ xa
    walkSpeed: 2.2,
    strideFactor: 2.8
  },
  anh: {
    height: 1.51,
    headR: 0.222,
    shoulderW: 0.36,
    torsoH: 0.45,
    legLen: 0.61,
    skin: 0xf2c8a4,
    shirt: 0xf8f5ee,      // Sơ mi trắng ngắn tay
    cuff: 0xf2ede3,
    trim: 0xe2dbd0,
    pants: 0x2d384d,      // Quần navy
    belt: 0x232c3d,
    shoe: 0xf2eee6,       // Giày trắng
    sole: 0xd5cec2,
    hair: 0x2a2321,
    cheek: 0xe9a395,
    mouth: 0xa1594e,
    hairStyle: 'cu_game_messy',
    hasPocket: true,
    hasButtons: true,
    isShortPants: false,
    ringColor: 0x436c8e,  // Accent navy xanh nhận diện từ xa
    walkSpeed: 2.8,
    strideFactor: 2.9
  },
  ut: {
    height: 1.157,
    headR: 0.225,         // Đầu lớn hơn tương đối (tuổi 6 đáng yêu, không phải sơ sinh)
    shoulderW: 0.30,
    torsoH: 0.34,
    legLen: 0.41,
    skin: 0xf5cfa9,
    shirt: 0xf8f5ee,      // Sơ mi trắng ngắn tay
    cuff: 0xf2ede3,
    trim: 0xe2dbd0,
    pants: 0x2d384d,      // Quần navy ngắn
    belt: 0x232c3d,
    shoe: 0xf2eee6,       // Giày trắng
    sole: 0xd5cec2,
    hair: 0x2d2421,
    cheek: 0xee9c90,
    mouth: 0xb1554b,
    hairStyle: 'tony_short',
    hasPocket: true,
    hasButtons: true,
    isShortPants: true,
    ringColor: 0xd4a04f,  // Accent vàng ấm nhận diện từ xa
    walkSpeed: 2.6,
    strideFactor: 3.4
  }
};

function shortestAngleDiff(current, target) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function addPart(list, geo, color, opts) {
  list.push(bakeColoredGeometry(geo, color, opts));
}

function createMergedRig(charId, lowPoly = false) {
  const p = CHAR_VISUAL_PRESETS[charId];
  const seg = lowPoly ? 8 : 10;

  // Tạm tạo các geometry nguyên thủy rồi dispose cuối hàm
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitSph = new THREE.SphereGeometry(1, seg + 2, seg);
  const unitSphLo = new THREE.SphereGeometry(1, 8, 6);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, seg);

  const rootGroup = new THREE.Group();
  rootGroup.name = `Rig_${charId}`;

  // Vòng màu định danh dưới chân (giữ riêng để đổi opacity khi selected)
  const ringR = Math.max(0.24, p.shoulderW * 0.78);
  const ringGeo = new THREE.RingGeometry(ringR * 0.88, ringR * 1.12, 20);
  const ringMat = new THREE.MeshBasicMaterial({
    color: p.ringColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: charId === 'ba' ? 0.86 : 0.38
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.056;
  rootGroup.add(ringMesh);

  // --- 1. HIPS (hông + thắt lưng quần bo mềm liền mạch) ---
  const hips = new THREE.Group();
  hips.position.y = p.legLen;
  rootGroup.add(hips);

  const torsoW = p.shoulderW * 0.72;
  const torsoD = torsoW * 0.58;
  const hipParts = [];
  addPart(hipParts, unitCyl, p.pants, { pos: [0, -0.02, 0], scale: [torsoW * 0.44, 0.14, torsoD * 0.52] });
  addPart(hipParts, unitCyl, p.belt, { pos: [0, 0.055, 0], scale: [torsoW * 0.46, 0.045, torsoD * 0.54] });
  if (charId !== 'me') {
    addPart(hipParts, unitBox, 0xc6bba5, { pos: [0, 0.055, torsoD * 0.54], scale: [0.042, 0.032, 0.02] });
  }
  const hipsMesh = new THREE.Mesh(mergeColoredParts(hipParts), SHARED_CHAR_MATERIAL);
  hipsMesh.castShadow = true;
  hipsMesh.receiveShadow = true;
  hips.add(hipsMesh);

  // --- 2. TORSO (áo sơ mi, cổ áo, túi ngực, hàng cúc / viền đen Mẹ Nhi) ---
  const torsoPivot = new THREE.Group();
  hips.add(torsoPivot);
  const torsoParts = [];
  const tCap = new THREE.CapsuleGeometry(torsoW * 0.45, Math.max(0.08, p.torsoH - torsoW * 0.48), 3, seg);
  addPart(torsoParts, tCap, p.shirt, { pos: [0, p.torsoH * 0.52, 0], scale: [1.06, 1.0, 0.72] });
  tCap.dispose();
  // Cổ áo / viền cổ đặc trưng
  if (p.hasDarkTrim) {
    // Mẹ Nhi: đường viền đen mảnh ôm gọn quanh cổ áo tròn
    const neckTrim = new THREE.TorusGeometry(p.headR * 0.42, 0.013, 5, 14);
    addPart(torsoParts, neckTrim, p.trim, { pos: [0, p.torsoH + 0.005, 0.004], rot: [Math.PI / 2, 0, 0] });
    neckTrim.dispose();
  } else {
    // Cổ sơ mi gập gọn hai bên cho Ba Rô, Cu Game, Tony
    addPart(torsoParts, unitBox, p.shirt, { pos: [-0.045, p.torsoH + 0.01, 0.055], rot: [0.15, 0.25, -0.35], scale: [0.075, 0.055, 0.035] });
    addPart(torsoParts, unitBox, p.shirt, { pos: [0.045, p.torsoH + 0.01, 0.055], rot: [0.15, -0.25, 0.35], scale: [0.075, 0.055, 0.035] });
    addPart(torsoParts, unitCyl, p.shirt, { pos: [0, p.torsoH + 0.02, -0.01], scale: [p.headR * 0.38, 0.06, p.headR * 0.34] });
  }
  if (p.hasPocket) {
    addPart(torsoParts, unitBox, p.trim, { pos: [torsoW * 0.24, p.torsoH * 0.64, torsoD * 0.56], scale: [torsoW * 0.24, p.torsoH * 0.22, 0.018] });
    addPart(torsoParts, unitBox, p.shirt, { pos: [torsoW * 0.24, p.torsoH * 0.635, torsoD * 0.568], scale: [torsoW * 0.22, p.torsoH * 0.2, 0.014] });
  }
  if (p.hasButtons) {
    for (let bi = 0; bi < 3; bi++) {
      addPart(torsoParts, unitSphLo, p.trim, {
        pos: [0, p.torsoH * (0.3 + bi * 0.2), torsoD * 0.56],
        scale: [0.014, 0.014, 0.012]
      });
    }
  }
  const torsoMesh = new THREE.Mesh(mergeColoredParts(torsoParts), SHARED_CHAR_MATERIAL);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoPivot.add(torsoMesh);

  // --- 3. HEAD (mặt sculpted, mũi, tai, miệng, lông mày, tóc silhouette riêng, kính chữ nhật/oval có gọng tai) ---
  const headPivot = new THREE.Group();
  headPivot.position.y = p.torsoH + 0.06;
  torsoPivot.add(headPivot);

  const hr = p.headR;
  const headParts = [];
  // Cổ & đầu hơi bầu (dài hơn nhẹ ở người lớn, tròn đáng yêu ở Tony)
  addPart(headParts, unitCyl, p.skin, { pos: [0, 0.01, 0], scale: [hr * 0.27, 0.1, hr * 0.27] });
  addPart(headParts, unitSph, p.skin, {
    pos: [0, hr * 0.92, 0],
    scale: [hr * 0.98, hr * (charId === 'ut' ? 0.96 : 1.02), hr * 0.94]
  });
  // Hai tai
  addPart(headParts, unitSphLo, p.skin, { pos: [-hr * 0.96, hr * 0.88, -0.01], scale: [hr * 0.16, hr * 0.2, hr * 0.12] });
  addPart(headParts, unitSphLo, p.skin, { pos: [hr * 0.96, hr * 0.88, -0.01], scale: [hr * 0.16, hr * 0.2, hr * 0.12] });
  // Mũi 3D tối giản mềm mại
  addPart(headParts, unitSphLo, p.skin, { pos: [0, hr * 0.84, hr * 0.94], scale: [hr * 0.1, hr * 0.085, hr * 0.12] });
  // Má hồng nhẹ
  addPart(headParts, unitSphLo, p.cheek, { pos: [-hr * 0.56, hr * 0.72, hr * 0.76], scale: [hr * 0.14, hr * 0.09, hr * 0.05] });
  addPart(headParts, unitSphLo, p.cheek, { pos: [hr * 0.56, hr * 0.72, hr * 0.76], scale: [hr * 0.14, hr * 0.09, hr * 0.05] });
  // Lông mày mảnh biểu cảm riêng từng người
  const browY = charId === 'ut' ? hr * 1.16 : hr * 1.14;
  const browTilt = charId === 'me' ? 0.12 : charId === 'anh' ? 0.06 : 0.04;
  addPart(headParts, unitBox, p.hair, { pos: [-hr * 0.34, browY, hr * 0.88], rot: [0, 0.18, browTilt], scale: [hr * 0.3, 0.022, 0.025] });
  addPart(headParts, unitBox, p.hair, { pos: [hr * 0.34, browY, hr * 0.88], rot: [0, -0.18, -browTilt], scale: [hr * 0.3, 0.022, 0.025] });
  // Miệng cười thân thiện (Tony cười rộng hở tươi, người lớn cười mỉm/nhẹ)
  const smileGeo = new THREE.TorusGeometry(hr * (charId === 'ut' ? 0.18 : 0.15), 0.013, 5, 10, Math.PI);
  addPart(headParts, smileGeo, p.mouth, { pos: [0, hr * 0.67, hr * 0.88], rot: [Math.PI, 0, 0] });
  smileGeo.dispose();

  // Kính riêng của Ba Rô (chữ nhật mảnh + gọng tai) và Mẹ Nhi (bo mềm + gọng tai)
  if (p.glasses === 'rect' || p.glasses === 'soft_rect') {
    const gz = hr * 0.96;
    const gw = hr * 0.42;
    const gh = hr * (p.glasses === 'rect' ? 0.27 : 0.3);
    const barT = 0.014;
    for (const sx of [-1, 1]) {
      const cx = sx * hr * 0.34;
      const cy = hr * 0.94;
      // Viền trên/dưới/trái/phải tạo gọng chữ nhật mảnh tinh tế
      addPart(headParts, unitBox, p.glassesColor, { pos: [cx, cy + gh * 0.5, gz], scale: [gw, barT, 0.018] });
      addPart(headParts, unitBox, p.glassesColor, { pos: [cx, cy - gh * 0.5, gz], scale: [gw, barT, 0.018] });
      addPart(headParts, unitBox, p.glassesColor, { pos: [cx - gw * 0.5, cy, gz], scale: [barT, gh + barT, 0.018] });
      addPart(headParts, unitBox, p.glassesColor, { pos: [cx + gw * 0.5, cy, gz], scale: [barT, gh + barT, 0.018] });
      // Gọng tai ôm sát thái dương tới tai
      addPart(headParts, unitBox, p.glassesColor, { pos: [sx * hr * 0.86, cy + 0.01, hr * 0.48], rot: [0, -sx * 0.06, 0], scale: [0.013, 0.013, hr * 0.96] });
    }
    // Cầu kính
    addPart(headParts, unitBox, p.glassesColor, { pos: [0, hr * 0.96, gz + 0.005], scale: [hr * 0.28, barT, 0.018] });
  }

  // Tóc silhouette riêng từng nhân vật (xoay ngửa ra sau -0.42 để LỘ RÕ trán, mắt, lông mày & kính!)
  const capGeo = new THREE.SphereGeometry(hr * 1.07, seg + 2, seg, 0, Math.PI * 2, 0, Math.PI * 0.49);
  addPart(headParts, capGeo, p.hair, { pos: [0, hr * 1.0, -0.01], rot: [-0.42, 0, 0] });
  capGeo.dispose();

  if (p.hairStyle === 'ba_parted') {
    // Tóc đen rẽ ngôi lịch sự bên trái
    addPart(headParts, unitSphLo, p.hair, { pos: [hr * 0.28, hr * 1.56, hr * 0.44], rot: [0.15, -0.2, -0.18], scale: [hr * 0.62, hr * 0.26, hr * 0.46] });
    addPart(headParts, unitSphLo, p.hair, { pos: [-hr * 0.46, hr * 1.5, hr * 0.34], rot: [0.1, 0.25, 0.28], scale: [hr * 0.42, hr * 0.22, hr * 0.4] });
    addPart(headParts, unitSphLo, p.hair, { pos: [0, hr * 1.08, -hr * 0.56], scale: [hr * 0.9, hr * 0.72, hr * 0.5] });
  } else if (p.hairStyle === 'me_bob') {
    // Tóc bob đen ôm cằm đặc trưng Mẹ Nhi
    const bobGeo = new THREE.CapsuleGeometry(hr * 0.28, hr * 0.62, 3, 7);
    addPart(headParts, bobGeo, p.hair, { pos: [-hr * 0.88, hr * 0.72, -hr * 0.16], rot: [0, 0, -0.16] });
    addPart(headParts, bobGeo, p.hair, { pos: [hr * 0.88, hr * 0.72, -hr * 0.16], rot: [0, 0, 0.16] });
    bobGeo.dispose();
    addPart(headParts, unitSphLo, p.hair, { pos: [-hr * 0.34, hr * 1.52, hr * 0.44], rot: [0.2, 0.2, 0.22], scale: [hr * 0.54, hr * 0.28, hr * 0.42] });
    addPart(headParts, unitSphLo, p.hair, { pos: [0, hr * 0.84, -hr * 0.58], scale: [hr * 1.02, hr * 0.96, hr * 0.54] });
  } else if (p.hairStyle === 'cu_game_messy') {
    // Tóc đen tỉa hơi rối tuổi 14 năng động
    addPart(headParts, unitSphLo, p.hair, { pos: [-hr * 0.22, hr * 1.55, hr * 0.46], rot: [0.2, 0.15, 0.28], scale: [hr * 0.48, hr * 0.26, hr * 0.4] });
    addPart(headParts, unitSphLo, p.hair, { pos: [hr * 0.32, hr * 1.56, hr * 0.42], rot: [0.18, -0.2, -0.26], scale: [hr * 0.44, hr * 0.24, hr * 0.38] });
    addPart(headParts, unitSphLo, p.hair, { pos: [0, hr * 1.72, -hr * 0.08], scale: [hr * 0.56, hr * 0.28, hr * 0.5] });
    addPart(headParts, unitSphLo, p.hair, { pos: [0, hr * 1.05, -hr * 0.58], scale: [hr * 0.92, hr * 0.72, hr * 0.5] });
  } else {
    // Tony: tóc đen ngắn bồng nhẹ trẻ trung 6 tuổi
    addPart(headParts, unitSphLo, p.hair, { pos: [0, hr * 1.54, hr * 0.44], rot: [0.18, 0, -0.08], scale: [hr * 0.7, hr * 0.26, hr * 0.42] });
    addPart(headParts, unitSphLo, p.hair, { pos: [0, hr * 1.04, -hr * 0.55], scale: [hr * 0.92, hr * 0.7, hr * 0.48] });
  }

  const headMesh = new THREE.Mesh(mergeColoredParts(headParts), SHARED_CHAR_MATERIAL);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Đôi mắt dịu thân thiện (lòng trắng vừa phải + lòng đen rõ nét = 1 DRAW CALL!)
  const eyeParts = [];
  for (const sx of [-1, 1]) {
    const ex = sx * hr * 0.34;
    const ey = hr * 0.94;
    const ez = hr * 0.89;
    addPart(eyeParts, unitSphLo, 0xfcfaf5, { pos: [ex, ey, ez], scale: [hr * 0.115, hr * 0.12, hr * 0.05] });
    addPart(eyeParts, unitSphLo, 0x261e1c, { pos: [ex, ey, ez + hr * 0.036], scale: [hr * 0.072, hr * 0.078, hr * 0.035] });
  }
  const eyesPivot = new THREE.Group();
  eyesPivot.position.y = hr * 0.94;
  const eyesGeo = mergeColoredParts(eyeParts);
  eyesGeo.translate(0, -hr * 0.94, 0);
  const eyesMesh = new THREE.Mesh(eyesGeo, SHARED_EYE_MATERIAL);
  eyesPivot.add(eyesMesh);
  headPivot.add(eyesPivot);

  // --- 4. LEGS (2 khớp riêng để đi bộ, gộp toàn bộ ống quần + chân + giày + đế = 1 draw call mỗi chân!) ---
  const makeLeg = (sideSign) => {
    const hipJoint = new THREE.Group();
    hipJoint.position.set(sideSign * (torsoW * 0.25), 0.03, 0);
    hips.add(hipJoint);

    const legParts = [];
    const legR = Math.max(0.056, torsoW * 0.21);
    if (p.isShortPants) {
      const shortLen = p.legLen * 0.48;
      addPart(legParts, unitCyl, p.pants, { pos: [0, -shortLen * 0.5, 0], scale: [legR * 1.18, shortLen, legR * 1.18] });
      const calfLen = p.legLen * 0.52;
      addPart(legParts, unitCyl, p.skin, { pos: [0, -shortLen - calfLen * 0.46, 0], scale: [legR * 0.78, calfLen, legR * 0.78] });
    } else {
      const pantCap = new THREE.CapsuleGeometry(legR, Math.max(0.08, p.legLen - legR * 2.1), 3, seg);
      addPart(legParts, pantCap, p.pants, { pos: [0, -p.legLen * 0.48, 0] });
      pantCap.dispose();
    }
    // Giày + đế bo gọn
    addPart(legParts, unitBox, p.shoe, { pos: [0, -p.legLen + 0.055, legR * 0.45], scale: [legR * 1.9, 0.09, legR * 2.8] });
    addPart(legParts, unitBox, p.sole, { pos: [0, -p.legLen + 0.015, legR * 0.45], scale: [legR * 1.98, 0.03, legR * 2.9] });

    const legMesh = new THREE.Mesh(mergeColoredParts(legParts), SHARED_CHAR_MATERIAL);
    legMesh.castShadow = true;
    hipJoint.add(legMesh);
    return hipJoint;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // --- 5. ARMS (2 khớp riêng để vung tay / cầm điện thoại / vẫy chào, gộp thành 1 draw call mỗi tay!) ---
  const makeArm = (sideSign) => {
    const shJoint = new THREE.Group();
    shJoint.position.set(sideSign * (p.shoulderW * 0.45), p.torsoH * 0.85, 0);
    torsoPivot.add(shJoint);

    const armParts = [];
    const armR = Math.max(0.044, p.shoulderW * 0.12);
    const upperLen = p.torsoH * (p.rolledSleeve ? 0.46 : 0.36);
    const lowerLen = p.torsoH * 0.44;

    const slCap = new THREE.CapsuleGeometry(armR * 1.12, Math.max(0.04, upperLen - armR), 3, seg);
    addPart(armParts, slCap, p.shirt, { pos: [0, -upperLen * 0.5, 0] });
    slCap.dispose();

    // Nẹp tay xắn cho Ba Rô hoặc viền đen cổ tay cho Mẹ Nhi
    if (p.rolledSleeve || p.hasDarkTrim) {
      addPart(armParts, unitCyl, p.hasDarkTrim ? p.trim : p.cuff, {
        pos: [0, -upperLen + 0.01, 0],
        scale: [armR * 1.24, 0.035, armR * 1.24]
      });
    }

    const foreCap = new THREE.CapsuleGeometry(armR * 0.84, Math.max(0.04, lowerLen - armR), 3, seg);
    addPart(armParts, foreCap, p.skin, { pos: [0, -upperLen - lowerLen * 0.38, 0] });
    foreCap.dispose();
    addPart(armParts, unitSphLo, p.skin, { pos: [0, -upperLen - lowerLen * 0.82, 0.01], scale: [armR * 0.9, armR * 1.0, armR * 0.8] });

    const armMesh = new THREE.Mesh(mergeColoredParts(armParts), SHARED_CHAR_MATERIAL);
    armMesh.castShadow = true;
    shJoint.add(armMesh);
    return shJoint;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Điện thoại cầm tay phát sáng khi Ba Rô chơi lén
  let sneakPhoneMesh = null;
  if (charId === 'ba') {
    const pg = new THREE.Group();
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.13, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x2b3242, roughness: 0.5 })
    );
    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.19, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x7be0ff, side: THREE.DoubleSide })
    );
    screenMesh.position.z = 0.018;
    pg.add(caseMesh, screenMesh);
    pg.position.set(0, p.torsoH * 0.62, torsoD * 1.48);
    pg.rotation.x = -0.45;
    pg.visible = false;
    torsoPivot.add(pg);
    sneakPhoneMesh = pg;
  }

  // Hitbox chọn chạm cảm ứng (không hiển thị, giữ nguyên interaction graph)
  const hitGeo = new THREE.CylinderGeometry(ringR * 1.15, ringR * 1.15, p.height + 0.25, 10);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = (p.height + 0.25) * 0.5;
  hitMesh.userData = { interactType: 'character', charId };
  rootGroup.add(hitMesh);

  unitBox.dispose();
  unitSph.dispose();
  unitSphLo.dispose();
  unitCyl.dispose();

  return {
    group: rootGroup,
    hips,
    torsoPivot,
    headPivot,
    eyesPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    ringMesh,
    hitMesh,
    sneakPhoneMesh,
    height: p.height,
    baseHipsY: p.legLen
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
    this.moveBlend = 0;
    this.currentSpeed = 0;
    this.isMoving = false;
    this._inputMoving = false;
    this._lastMoveDist = 0;
    this.isSneaking = false;
    this.pose = 'none'; // 'none' | 'happy' | 'tired' | 'embarrassed' | 'study' | 'eat' | 'care'
    this.poseTimer = 0;
    this.selected = charId === 'ba';

    this.customMixer = null;
    this.customActions = {};
    this.activeActionName = 'idle';
    this.animationPaused = false;
    this.usingCustomModel = false;
    this.modelQuality = 'fallback';
    this._buildDefaultRig();
  }

  _buildDefaultRig() {
    if (this.visual) this.root.remove(this.visual.group);
    this.visual = createMergedRig(this.id, this.lowPoly);
    this.root.add(this.visual.group);
    this.setSelected(this.selected);
  }

  setGender(newGender) {
    // Giữ thuộc tính dữ liệu giới tính không làm gãy engine/save
    this.gender = newGender;
  }

  setPose(poseName, durationSec = 2.4) {
    this.pose = poseName || 'none';
    this.poseTimer = poseName === 'none' ? 0 : durationSec;
  }

  attachCustomModel({ rootObject, mixer, actions, quality = 'custom' }, disposePrevFn = null) {
    // Tách điện thoại chơi lén khỏi model cũ TRƯỚC KHI giải phóng để không mất mesh/material dùng chung
    const phone = this.id === 'ba' ? this.visual?.sneakPhoneMesh : null;
    if (phone && phone.parent) {
      phone.parent.remove(phone);
    }

    // Giải phóng mô hình GLB/FBX cũ (không giữ song song 2 bộ mesh trong scene/bộ nhớ)
    if (this.customModelRoot) {
      this.root.remove(this.customModelRoot);
      if (typeof disposePrevFn === 'function') {
        disposePrevFn(this.customModelRoot, this.customMixer);
      }
    }

    // Ẩn HOÀN TOÀN hình fallback Đợt 3 (chỉ giữ ringMesh và hitMesh) để không bao giờ nhân đôi nhân vật
    if (this.visual?.hips) this.visual.hips.visible = false;
    if (this.visual?.group) {
      for (const child of this.visual.group.children) {
        if (child !== this.visual.ringMesh && child !== this.visual.hitMesh) {
          child.visible = false;
        }
      }
    }

    this.customModelRoot = rootObject;
    this.customMixer = mixer;
    this.customActions = actions || {};
    this.usingCustomModel = true;
    this.modelQuality = quality;
    this.activeActionName = 'idle';
    if (this.customActions.idle) {
      this.customActions.idle.reset().play();
    }

    // Gắn lại điện thoại chơi lén lên Ba Rô khi dùng GLB
    if (phone) {
      phone.visible = this.isSneaking;
      phone.position.set(0, 1.05, 0.28);
      rootObject.add(phone);
    }

    this.root.add(rootObject);
  }

  restoreFallbackRig(disposePrevFn = null) {
    const phone = this.id === 'ba' ? this.visual?.sneakPhoneMesh : null;
    if (phone && phone.parent) {
      phone.parent.remove(phone);
    }
    if (this.customModelRoot) {
      this.root.remove(this.customModelRoot);
      if (typeof disposePrevFn === 'function') {
        disposePrevFn(this.customModelRoot, this.customMixer);
      }
    }
    this.customModelRoot = null;
    this.customMixer = null;
    this.customActions = {};
    this.usingCustomModel = false;
    this.modelQuality = 'fallback';
    this.activeActionName = 'idle';

    if (this.visual?.hips) this.visual.hips.visible = true;
    if (this.visual?.group) {
      for (const child of this.visual.group.children) {
        child.visible = true;
      }
    }
    if (phone && this.visual?.torsoPivot) {
      phone.visible = this.isSneaking;
      phone.position.set(0, this.preset.torsoH * 0.62, this.preset.shoulderW * 0.72 * 0.58 * 1.48);
      this.visual.torsoPivot.add(phone);
    }
  }

  setAnimationPaused(paused) {
    this.animationPaused = Boolean(paused);
  }

  _switchCustomAction(nextName, fadeSeconds = 0.16) {
    if (!this.customMixer || !this.customActions) return;
    const resolvedName = this.customActions[nextName] ? nextName : 'idle';
    if (this.activeActionName === resolvedName) return;
    const prevAction = this.customActions[this.activeActionName];
    const nextAction = this.customActions[resolvedName];
    if (!nextAction) return;
    nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSeconds, false);
    }
    this.activeActionName = resolvedName;
  }

  setSelected(isSelected) {
    this.selected = isSelected;
    if (this.visual?.ringMesh) {
      this.visual.ringMesh.material.opacity = isSelected ? 0.92 : this.id === 'ba' ? 0.65 : 0.32;
      this.visual.ringMesh.scale.setScalar(isSelected ? 1.14 : 1.0);
    }
  }

  setSneaking(active) {
    this.isSneaking = active;
    if (this.visual?.sneakPhoneMesh) this.visual.sneakPhoneMesh.visible = active;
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
    outVec.y += this.preset.height + 0.36;
    return outVec;
  }

  update(dt) {
    let travelDist = this._lastMoveDist;
    this._lastMoveDist = 0;

    if (this.poseTimer > 0) {
      this.poseTimer = Math.max(0, this.poseTimer - dt);
      if (this.poseTimer === 0) this.pose = 'none';
    }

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

    const yawDiff = shortestAngleDiff(this.root.rotation.y, this.facingYaw);
    this.root.rotation.y += yawDiff * Math.min(1, dt * 10);

    const movingNow = this.waypoints.length > 0 || this._inputMoving;
    this._inputMoving = false;
    this.isMoving = movingNow;

    // Hòa chuyển trạng thái 160ms
    this.moveBlend += ((movingNow ? 1 : 0) - this.moveBlend) * Math.min(1, dt * 8.5);
    this.currentSpeed = dt > 0.0001 ? travelDist / dt : 0;

    if (this.customMixer) {
      let desired = 'idle';
      if (movingNow) {
        desired = 'walk';
      } else if (this.pose === 'happy') {
        desired = 'happy';
      } else if (this.pose === 'talk' || this.pose === 'study' || this.pose === 'eat' || this.pose === 'care') {
        desired = 'talk';
      }
      this._switchCustomAction(desired, 0.16);
      if (this.activeActionName === 'walk' && this.customActions.walk) {
        // Điều chỉnh nhịp bước khớp tốc độ dịch chuyển thực tế (giảm trượt chân)
        const refSpeed = Math.max(0.8, this.walkSpeed * 0.72);
        const speedRatio = Math.max(0.65, Math.min(1.45, this.currentSpeed / refSpeed));
        this.customActions.walk.setEffectiveTimeScale(speedRatio);
      }
      if (!this.animationPaused) {
        this.customMixer.update(dt);
      }
      return;
    }

    const v = this.visual;
    if (!v?.hips) return;

    if (travelDist > 0.0002) {
      this.walkPhase += travelDist * this.preset.strideFactor * 1.65;
    }
    this.idlePhase += dt * 2.1;

    this.blinkTimer -= dt;
    let eyeScaleY = 1.0;
    if (this.blinkTimer <= 0.14 && this.blinkTimer > 0) eyeScaleY = 0.12;
    else if (this.blinkTimer <= 0) this.blinkTimer = 2.4 + Math.random() * 3.2;
    v.eyesPivot.scale.y = eyeScaleY;

    const swing = Math.sin(this.walkPhase) * 0.62 * this.moveBlend;
    const idleSway = Math.sin(this.idlePhase) * 0.04 * (1 - this.moveBlend);
    const bobWalk = Math.abs(Math.sin(this.walkPhase)) * 0.045 * this.moveBlend;
    const breathe = Math.sin(this.idlePhase * 1.1) * 0.016 * (1 - this.moveBlend);

    v.leftLeg.rotation.x = swing;
    v.rightLeg.rotation.x = -swing;

    if (this.isSneaking) {
      v.torsoPivot.rotation.x = 0.2;
      v.leftArm.rotation.x = -1.05;
      v.rightArm.rotation.x = -1.05;
      v.hips.position.y = v.baseHipsY - 0.06 + bobWalk * 0.4;
      v.headPivot.rotation.x = 0.14;
    } else if (this.pose === 'happy') {
      v.torsoPivot.rotation.x = -0.04;
      v.leftArm.rotation.x = -2.2;
      v.rightArm.rotation.x = -2.2;
      v.hips.position.y = v.baseHipsY + Math.abs(Math.sin(this.idlePhase * 4.5)) * 0.09;
      v.headPivot.rotation.x = -0.06;
    } else if (this.pose === 'embarrassed' || this.pose === 'tired') {
      v.torsoPivot.rotation.x = 0.16;
      v.leftArm.rotation.x = -0.25;
      v.rightArm.rotation.x = -0.25;
      v.hips.position.y = v.baseHipsY - 0.03;
      v.headPivot.rotation.x = 0.18;
    } else if (this.pose === 'study' || this.pose === 'eat') {
      v.torsoPivot.rotation.x = 0.12;
      v.leftArm.rotation.x = -0.78;
      v.rightArm.rotation.x = -0.78 + Math.sin(this.idlePhase * 2.5) * 0.08;
      v.hips.position.y = v.baseHipsY;
      v.headPivot.rotation.x = 0.12;
    } else {
      v.torsoPivot.rotation.x = 0.05 * this.moveBlend;
      v.leftArm.rotation.x = -swing * 0.92 + idleSway;
      v.rightArm.rotation.x = swing * 0.92 - idleSway;
      v.leftArm.rotation.z = 0.09;
      v.rightArm.rotation.z = -0.09;
      v.hips.position.y = v.baseHipsY + bobWalk + breathe * 0.4;
      v.headPivot.rotation.x = -0.02 * this.moveBlend;
    }

    v.torsoPivot.scale.y = 1 + breathe * 0.65;
    v.headPivot.rotation.z = Math.sin(this.idlePhase * 0.5) * 0.03 * (1 - this.moveBlend);
  }

  relocateForPhase(phaseId) {
    if (this.id === 'anh') {
      const t = {
        sang:  { x: -2.8, z: -2.6 },
        chieu: { x:  4.5, z: -4.2 },
        toi:   { x:  3.5, z:  2.8 },
        dem:   { x: -5.4, z:  4.2 }
      };
      if (t[phaseId]) this.moveTo(t[phaseId]);
    } else if (this.id === 'ut') {
      const t = {
        sang:  { x: -4.6, z: -2.4 },
        chieu: { x:  4.2, z:  3.6 },
        toi:   { x: -3.2, z: -3.8 },
        dem:   { x: -2.6, z:  4.2 }
      };
      if (t[phaseId]) this.moveTo(t[phaseId]);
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
