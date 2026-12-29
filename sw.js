const CACHE_NAME = 'ba-cha-con-offline-v11';

const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './Assets/Art/icon.svg',
  './Assets/Art/proceduralTextures.js',
  './Assets/Art/geometryBatcher.js',
  './Assets/Art/Models/models.json',
  './Assets/Art/Models/modelRegistry.js',
  './Assets/Art/Models/family/manifest.json',
  './Assets/Art/Models/family/ba.glb',
  './Assets/Art/Models/family/me.glb',
  './Assets/Art/Models/family/anh.glb',
  './Assets/Art/Models/family/ut.glb',
  './Assets/Art/Models/family_mobile/manifest.json',
  './Assets/Art/Models/family_mobile/ba.glb',
  './Assets/Art/Models/family_mobile/me.glb',
  './Assets/Art/Models/family_mobile/anh.glb',
  './Assets/Art/Models/family_mobile/ut.glb',
  './Assets/StreamingAssets/balance.json',
  './Assets/StreamingAssets/situations.json',
  './Assets/Data/schemaValidator.js',
  './Assets/Scripts/Core/dataLoader.js',
  './Assets/Scripts/Core/gameEngine.js',
  './Assets/Scripts/Core/saveSystem.js',
  './Assets/Scripts/Core/soundEffects.js',
  './Assets/Scripts/Core/main.js',
  './Assets/Scripts/Characters/navigationGraph.js',
  './Assets/Scripts/Characters/familyCharacters.js',
  './Assets/Scripts/Characters/momPatrol.js',
  './Assets/Scripts/MiniGames/cookingMiniGame.js',
  './Assets/Scripts/UI/icons.js',
  './Assets/Scripts/UI/characterNames.js',
  './Assets/Scripts/UI/uiController.js',
  './Assets/Scenes/houseScene3D.js',
  './Assets/Vendor/three/three.module.min.js',
  './Assets/Vendor/three/addons/loaders/FBXLoader.js',
  './Assets/Vendor/three/addons/loaders/GLTFLoader.js',
  './Assets/Vendor/three/addons/libs/fflate.module.js',
  './Assets/Vendor/three/addons/curves/NURBSCurve.js',
  './Assets/Vendor/three/addons/curves/NURBSUtils.js',
  './Assets/Vendor/three/addons/utils/BufferGeometryUtils.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    })
  );
});
