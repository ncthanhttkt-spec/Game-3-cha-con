import * as THREE from 'three';
import { mergeGeometries } from '../Vendor/three/addons/utils/BufferGeometryUtils.js';

const _tmpColor = new THREE.Color();
const _tmpMatrix = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3();

/**
 * Chuẩn hóa một BufferGeometry thành non-indexed chỉ chứa position, normal và vertex color (RGB linear).
 * Giúp gộp hàng chục chi tiết màu khác nhau thành 1 DRAW CALL duy nhất.
 */
export function bakeColoredGeometry(sourceGeo, hexColor, {
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  scale = [1, 1, 1]
} = {}) {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal') {
      geo.deleteAttribute(attrName);
    }
  }
  _tmpPos.set(pos[0], pos[1], pos[2]);
  _tmpEuler.set(rot[0], rot[1], rot[2]);
  _tmpQuat.setFromEuler(_tmpEuler);
  _tmpScale.set(scale[0], scale[1], scale[2]);
  _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale);
  geo.applyMatrix4(_tmpMatrix);

  _tmpColor.setHex(hexColor);
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function mergeColoredParts(geoList) {
  if (geoList.length === 0) return null;
  const merged = mergeGeometries(geoList, false);
  for (const g of geoList) g.dispose();
  if (!merged) {
    throw new Error('Không thể gộp geometry theo màu (mergeGeometries trả về null).');
  }
  return merged;
}

/**
 * Gộp nhiều mesh tĩnh có UV cùng một Material (dùng cho sàn/tường/chăn/đồ có texture trong houseScene3D).
 */
export function prepareTexturedPart(sourceGeo, {
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  scale = [1, 1, 1]
} = {}) {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }
  _tmpPos.set(pos[0], pos[1], pos[2]);
  _tmpEuler.set(rot[0], rot[1], rot[2]);
  _tmpQuat.setFromEuler(_tmpEuler);
  _tmpScale.set(scale[0], scale[1], scale[2]);
  _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale);
  geo.applyMatrix4(_tmpMatrix);
  return geo;
}

export function mergeTexturedParts(geoList) {
  if (geoList.length === 0) return null;
  const merged = mergeGeometries(geoList, false);
  for (const g of geoList) g.dispose();
  return merged;
}
