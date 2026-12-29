import * as THREE from 'three';
import { FBXLoader } from '../../Vendor/three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from '../../Vendor/three/addons/loaders/GLTFLoader.js';

export class CharacterModelRegistry {
  constructor() {
    this.fbxLoader = new FBXLoader();
    this.gltfLoader = new GLTFLoader();
    this.manifest = { models: {} };
  }

  async loadManifest(baseUrl = '.') {
    try {
      const res = await fetch(`${baseUrl}/Assets/Art/Models/models.json`, { cache: 'no-cache' });
      if (res.ok) {
        this.manifest = await res.json();
      }
    } catch {
      // Nếu chưa có tệp manifest tùy chỉnh thì giữ hình procedural Đợt 3 làm fallback
    }
    return this.manifest;
  }

  resolveModelSet(quality = 'mobile') {
    if (this.manifest?.modelSets?.[quality]) {
      return this.manifest.modelSets[quality];
    }
    return this.manifest?.models || {};
  }

  disposeLoadedModel(rootObject, mixer = null) {
    if (mixer) {
      try {
        mixer.stopAllAction();
        if (rootObject) mixer.uncacheRoot(rootObject);
      } catch {
        // An toàn khi giải phóng mixer
      }
    }
    if (!rootObject) return;
    const disposedGeos = new Set();
    const disposedMats = new Set();
    const disposedTexs = new Set();
    rootObject.traverse((child) => {
      if (child.isSkinnedMesh && child.skeleton) {
        try {
          child.skeleton.dispose();
        } catch {}
      }
      if (child.geometry && !disposedGeos.has(child.geometry)) {
        disposedGeos.add(child.geometry);
        child.geometry.dispose();
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!m || disposedMats.has(m)) continue;
          disposedMats.add(m);
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
            const tex = m[k];
            if (tex && !disposedTexs.has(tex)) {
              disposedTexs.add(tex);
              tex.dispose();
            }
          }
          m.dispose();
        }
      }
    });
  }

  async loadCustomModelFromUrl(url, extHint = '', targetHeight = 1.7, floorSurfaceY = 0.04) {
    const lower = (extHint || url).toLowerCase();
    let rootObject = null;
    let animations = [];

    if (lower.endsWith('.fbx')) {
      rootObject = await this.fbxLoader.loadAsync(url);
      animations = rootObject.animations || [];
    } else if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
      const gltf = await this.gltfLoader.loadAsync(url);
      rootObject = gltf.scene;
      animations = gltf.animations || [];
    } else {
      throw new Error('Chỉ hỗ trợ định dạng mô hình 3D .fbx, .glb hoặc .gltf.');
    }

    // Không merge tĩnh SkinnedMesh! Đảm bảo đổ bóng & không bị frustum-cull mất khi xương biến dạng
    let hasSkinnedMesh = false;
    rootObject.traverse((child) => {
      if (child.isSkinnedMesh) {
        hasSkinnedMesh = true;
        child.frustumCulled = false;
      }
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // Tự động căn tỷ lệ đúng chiều cao nhân vật và đặt đáy giày chạm mặt sàn (y = 0.04)
    rootObject.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rootObject);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.001 && Math.abs(size.y - targetHeight) > 0.01) {
      const scale = targetHeight / size.y;
      rootObject.scale.multiplyScalar(scale);
    }
    rootObject.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(rootObject);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    rootObject.position.x -= center.x;
    rootObject.position.z -= center.z;
    rootObject.position.y += floorSurfaceY - scaledBox.min.y;

    let mixer = null;
    const actions = {};
    if (animations.length > 0) {
      mixer = new THREE.AnimationMixer(rootObject);
      const findClip = (regex) => animations.find((c) => regex.test(c.name));
      const idleClip = findClip(/^idle$/i) || findClip(/idle|stand/i) || animations[0];
      const walkClip = findClip(/^walk$/i) || findClip(/walk|run|move/i);
      const happyClip = findClip(/^happy$/i) || findClip(/happy|cheer|joy/i);
      const talkClip = findClip(/^talk$/i) || findClip(/talk|speak/i);

      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (walkClip) actions.walk = mixer.clipAction(walkClip);
      if (happyClip) actions.happy = mixer.clipAction(happyClip);
      if (talkClip) actions.talk = mixer.clipAction(talkClip);
      if (actions.idle) {
        actions.idle.play();
      }
    }

    return { rootObject, mixer, actions, hasSkinnedMesh, clipNames: animations.map((c) => c.name) };
  }
}
