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
      // Nếu chưa có tệp manifest tùy chỉnh thì giữ hình viên nang tạm
    }
    return this.manifest;
  }

  async loadCustomModelFromUrl(url, extHint = '', targetHeight = 1.7) {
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

    // Tự động căn chỉnh kích thước về đúng chiều cao nhân vật và đặt chân chạm sàn y = 0
    const box = new THREE.Box3().setFromObject(rootObject);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.001) {
      const scale = targetHeight / size.y;
      rootObject.scale.multiplyScalar(scale);
    }
    const scaledBox = new THREE.Box3().setFromObject(rootObject);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    rootObject.position.x -= center.x;
    rootObject.position.z -= center.z;
    rootObject.position.y -= scaledBox.min.y;

    rootObject.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    let mixer = null;
    let actions = {};
    if (animations.length > 0) {
      mixer = new THREE.AnimationMixer(rootObject);
      const idleClip = animations.find((c) => /idle|stand/i.test(c.name)) || animations[0];
      const walkClip = animations.find((c) => /walk|run|move/i.test(c.name)) || animations[0];
      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (walkClip) actions.walk = mixer.clipAction(walkClip);
      if (actions.idle) actions.idle.play();
    }

    return { rootObject, mixer, actions };
  }
}
