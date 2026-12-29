import * as THREE from 'three';
import { ROOM_BOUNDS } from './navigationGraph.js';

const PATROL_POINTS_BY_ROOM = {
  bep:       { x: -4.8, z: -4.2 },
  goc_hoc:   { x:  3.0, z: -3.6 },
  phong_ngu: { x: -4.2, z:  2.8 },
  san:       { x:  3.4, z:  3.2 }
};

/**
 * Mốc 5: Mẹ đi tuần với vùng nhìn hình quạt 3D và sóng âm tiếng bước chân báo trước.
 * Toàn bộ tốc độ, tầm nhìn, góc nhìn, bán kính bước chân đọc từ balance.json.
 */
export class MomPatrolController {
  constructor(momActor, momConfig, scene, soundEffects) {
    this.mom = momActor;
    this.config = momConfig;
    this.scene = scene;
    this.sound = soundEffects;

    this.mom.walkSpeed = momConfig.walkSpeed;
    this.route = Array.isArray(momConfig.patrolRouteRooms) && momConfig.patrolRouteRooms.length > 0
      ? momConfig.patrolRouteRooms
      : ['bep', 'goc_hoc', 'phong_ngu', 'san'];

    this.routeIndex = 0;
    this.pauseTimer = 1.5;
    this.scanBaseYaw = 0;
    this.stepSoundTimer = 0;
    this.alertFlashTimer = 0;
    this.paused = false;

    this._buildVisionConeMesh();
    this._buildFootstepWaveMesh();
  }

  _buildVisionConeMesh() {
    const angleRad = THREE.MathUtils.degToRad(this.config.visionAngleDeg);
    // CircleGeometry bắt đầu từ trục +X; ta xoay để tâm quạt hướng theo trục +Z cục bộ của nhân vật Mẹ
    const thetaStart = Math.PI / 2 - angleRad / 2;
    const coneGeo = new THREE.CircleGeometry(this.config.visionRange, 28, thetaStart, angleRad);
    this.visionMat = new THREE.MeshBasicMaterial({
      color: 0xe59a23,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.visionMesh = new THREE.Mesh(coneGeo, this.visionMat);
    // Xoay nằm ngang trên sàn, hướng trục quạt trùng chiều nhìn (+Z) của Mẹ
    this.visionMesh.rotation.x = Math.PI / 2;
    this.visionMesh.position.y = 0.062;
    this.mom.root.add(this.visionMesh);
  }

  _buildFootstepWaveMesh() {
    const ringGeo = new THREE.RingGeometry(0.35, 0.52, 32);
    this.waveMat = new THREE.MeshBasicMaterial({
      color: 0xc93b2b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.waveMesh = new THREE.Mesh(ringGeo, this.waveMat);
    this.waveMesh.rotation.x = -Math.PI / 2;
    this.waveMesh.position.y = 0.068;
    this.scene.add(this.waveMesh);
    this.waveProgress = 1;
  }

  triggerCaughtFlash() {
    this.alertFlashTimer = 1.6;
  }

  _advanceRouteTarget() {
    this.routeIndex = (this.routeIndex + 1) % this.route.length;
    const roomId = this.route[this.routeIndex];
    const pt = PATROL_POINTS_BY_ROOM[roomId] || ROOM_BOUNDS[roomId]?.center || { x: 0, z: 0 };
    this.mom.moveTo(pt, () => {
      this.pauseTimer = this.config.roomPauseSeconds || 6.0;
      this.scanBaseYaw = this.mom.facingYaw;
    });
  }

  getFootstepProximity(baPos) {
    const dist = Math.hypot(baPos.x - this.mom.position.x, baPos.z - this.mom.position.z);
    if (dist > this.config.footstepWarningRadius) return 0;
    return Math.max(0, 1 - dist / this.config.footstepWarningRadius);
  }

  canSeeBa(baPos, baRoom) {
    const dx = baPos.x - this.mom.position.x;
    const dz = baPos.z - this.mom.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > this.config.visionRange) return false;

    // Nếu khác phòng và không đứng gần ô cửa thông nhau thì vách ngăn che một phần
    const momRoom = this.mom.currentRoom;
    const nearDoorway = Math.abs(baPos.x) < 1.3 || Math.abs(baPos.z) < 1.3 || Math.abs(this.mom.position.x) < 1.3 || Math.abs(this.mom.position.z) < 1.3;
    if (momRoom !== baRoom && !nearDoorway) return false;

    const forwardX = Math.sin(this.mom.root.rotation.y);
    const forwardZ = Math.cos(this.mom.root.rotation.y);
    const nx = dx / Math.max(0.001, dist);
    const nz = dz / Math.max(0.001, dist);
    const dot = THREE.MathUtils.clamp(forwardX * nx + forwardZ * nz, -1, 1);
    const angleDeg = THREE.MathUtils.radToDeg(Math.acos(dot));

    return angleDeg <= this.config.visionAngleDeg * 0.5;
  }

  update(dt, baActor) {
    if (this.paused) return { footstepProximity: 0, momSeesBa: false };

    if (this.alertFlashTimer > 0) {
      this.alertFlashTimer = Math.max(0, this.alertFlashTimer - dt);
      this.visionMat.color.setHex(0xc93b2b);
      this.visionMat.opacity = 0.44;
    } else {
      this.visionMat.color.setHex(baActor.isSneaking ? 0xd95d39 : 0xe59a23);
      this.visionMat.opacity = baActor.isSneaking ? 0.30 : 0.18;
    }

    // Điều phối di chuyển hoặc đứng quét mắt trong phòng
    if (this.mom.waypoints.length === 0) {
      this.pauseTimer -= dt;
      // Mẹ xoay người quan sát trái - phải khi dừng ở phòng
      const sweep = Math.sin((this.config.roomPauseSeconds - this.pauseTimer) * 1.35) * 0.85;
      this.mom.root.rotation.y = this.scanBaseYaw + sweep;
      if (this.pauseTimer <= 0) {
        this._advanceRouteTarget();
      }
    }

    const proximity = this.getFootstepProximity(baActor.position);

    // Nhịp bước chân và vòng sóng âm báo trước
    if (this.mom.waypoints.length > 0) {
      this.stepSoundTimer -= dt;
      if (this.stepSoundTimer <= 0) {
        this.stepSoundTimer = 0.52;
        this.waveMesh.position.set(this.mom.position.x, 0.068, this.mom.position.z);
        this.waveProgress = 0;
        if (proximity > 0) {
          this.sound.playFootstep(proximity);
        }
      }
    }

    if (this.waveProgress < 1) {
      this.waveProgress = Math.min(1, this.waveProgress + dt * 1.5);
      const scale = 1 + this.waveProgress * (this.config.footstepWarningRadius * 0.65);
      this.waveMesh.scale.setScalar(scale);
      this.waveMat.opacity = (1 - this.waveProgress) * (baActor.isSneaking ? 0.55 : 0.25);
    } else {
      this.waveMat.opacity = 0;
    }

    const momSeesBa = this.canSeeBa(baActor.position, baActor.currentRoom);
    return {
      footstepProximity: proximity,
      momSeesBa
    };
  }
}
