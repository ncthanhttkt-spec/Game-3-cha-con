/**
 * Hệ thống tìm đường qua cửa giữa 4 phòng (bep, goc_hoc, phong_ngu, san)
 * để nhân vật không bao giờ đi xuyên vách ngăn.
 *
 * Bố cục mặt bằng (x từ -8..8, z từ -7..7):
 * - bep:       x in [-8, 0], z in [-7, 0]
 * - goc_hoc:   x in [ 0, 8], z in [-7, 0]
 * - phong_ngu: x in [-8, 0], z in [ 0, 7]
 * - san:       x in [ 0, 8], z in [ 0, 7]
 */

export const ROOM_BOUNDS = {
  bep:       { id: 'bep',       label: 'Bếp & Bàn ăn', minX: -7.5, maxX: -0.5, minZ: -6.5, maxZ: -0.5, center: { x: -4.0, z: -3.4 } },
  goc_hoc:   { id: 'goc_hoc',   label: 'Góc học tập',  minX:  0.5, maxX:  7.5, minZ: -6.5, maxZ: -0.5, center: { x:  4.0, z: -3.4 } },
  phong_ngu: { id: 'phong_ngu', label: 'Phòng ngủ',    minX: -7.5, maxX: -0.5, minZ:  0.5, maxZ:  6.5, center: { x: -4.0, z:  3.4 } },
  san:       { id: 'san',       label: 'Sân nhà',      minX:  0.5, maxX:  7.5, minZ:  0.5, maxZ:  6.5, center: { x:  4.0, z:  3.4 } }
};

export const DOORWAYS = {
  bep_goc_hoc:   { x:  0.0, z: -3.4 },
  phong_ngu_san: { x:  0.0, z:  3.4 },
  bep_phong_ngu: { x: -3.8, z:  0.0 },
  goc_hoc_san:   { x:  3.8, z:  0.0 }
};

export function getRoomAtPosition(x, z) {
  if (x < 0 && z < 0) return 'bep';
  if (x >= 0 && z < 0) return 'goc_hoc';
  if (x < 0 && z >= 0) return 'phong_ngu';
  return 'san';
}

export function clampToHouseFloor(x, z) {
  return {
    x: Math.max(-7.3, Math.min(7.3, x)),
    z: Math.max(-6.3, Math.min(6.3, z))
  };
}

export function buildWaypointPath(fromPos, toPos) {
  const target = clampToHouseFloor(toPos.x, toPos.z);
  const startRoom = getRoomAtPosition(fromPos.x, fromPos.z);
  const endRoom = getRoomAtPosition(target.x, target.z);

  if (startRoom === endRoom) {
    return [target];
  }

  const keyDirect = `${startRoom}_${endRoom}`;
  const keyReverse = `${endRoom}_${startRoom}`;

  if (DOORWAYS[keyDirect]) return [{ ...DOORWAYS[keyDirect] }, target];
  if (DOORWAYS[keyReverse]) return [{ ...DOORWAYS[keyReverse] }, target];

  // Đi chéo qua 2 phòng (ví dụ bep -> san hoặc phong_ngu -> goc_hoc)
  if (startRoom === 'bep' && endRoom === 'san') {
    return [{ ...DOORWAYS.bep_phong_ngu }, { ...DOORWAYS.phong_ngu_san }, target];
  }
  if (startRoom === 'san' && endRoom === 'bep') {
    return [{ ...DOORWAYS.phong_ngu_san }, { ...DOORWAYS.bep_phong_ngu }, target];
  }
  if (startRoom === 'phong_ngu' && endRoom === 'goc_hoc') {
    return [{ ...DOORWAYS.bep_phong_ngu }, { ...DOORWAYS.bep_goc_hoc }, target];
  }
  if (startRoom === 'goc_hoc' && endRoom === 'phong_ngu') {
    return [{ ...DOORWAYS.bep_goc_hoc }, { ...DOORWAYS.bep_phong_ngu }, target];
  }

  return [target];
}
