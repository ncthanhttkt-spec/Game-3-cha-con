import * as THREE from 'three';
import { loadGameDataFromFetch } from './dataLoader.js';
import { BaChaConEngine } from './gameEngine.js';
import { hasSavedGame, loadGame, saveGame } from './saveSystem.js';
import { SoundEffects } from './soundEffects.js';
import { createInitialFamilyActors } from '../Characters/familyCharacters.js';
import { ROOM_BOUNDS } from '../Characters/navigationGraph.js';
import { MomPatrolController } from '../Characters/momPatrol.js';
import { HouseScene3D } from '../../Scenes/houseScene3D.js';
import { CookingMiniGameModal } from '../MiniGames/cookingMiniGame.js';
import { GameUIController, renderFatalDataError } from '../UI/uiController.js';
import { getDisplayName } from '../UI/characterNames.js';
import { CharacterModelRegistry } from '../../Art/Models/modelRegistry.js';

const GFX_PREF_KEY = 'ba_cha_con_gfx_pref_v1';

function readModelQualityPref(defaultQuality = 'mobile') {
  try {
    const raw = localStorage.getItem(GFX_PREF_KEY);
    if (!raw) return defaultQuality;
    const parsed = JSON.parse(raw);
    return parsed?.modelQuality === 'detail' ? 'detail' : 'mobile';
  } catch {
    return defaultQuality;
  }
}

function saveModelQualityPref(quality) {
  try {
    localStorage.setItem(GFX_PREF_KEY, JSON.stringify({ modelQuality: quality }));
  } catch {
    // Bỏ qua nếu trình duyệt chặn lưu cục bộ
  }
}

async function bootstrapGame() {
  const canvas = document.getElementById('gameCanvas');
  const startOverlay = document.getElementById('startOverlay');
  const modalRoot = document.getElementById('modalRoot');

  let balance;
  let situations;
  try {
    const loaded = await loadGameDataFromFetch('.');
    balance = loaded.balance;
    situations = loaded.situations;
  } catch (err) {
    console.error(err);
    renderFatalDataError(err);
    return;
  }

  const engine = new BaChaConEngine(balance, situations);
  const sound = new SoundEffects();
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  const scene3d = new HouseScene3D(canvas, { midRangeMode: isAndroid });
  const actors = createInitialFamilyActors(engine.state.genders, isAndroid);
  const modelRegistry = new CharacterModelRegistry();

  for (const id of ['ba', 'me', 'anh', 'ut']) {
    scene3d.scene.add(actors[id].root);
  }

  const momPatrol = new MomPatrolController(
    actors.me,
    balance.momPatrol,
    scene3d.scene,
    sound
  );

  let gameStarted = false;
  let sneakElapsedSec = 0;
  let sneakStartCraving = 0;
  let caughtCooldownSec = 0;
  let sneakRestartCooldownSec = 0;
  let currentModelQuality = readModelQualityPref('mobile');
  let activeModelSwapToken = 0;
  let focusedCharId = 'ba';
  let ui = null;
  const cameraFocusVec = new THREE.Vector3();

  const applyFamilyModelQuality = async (quality, { showNotice = false } = {}) => {
    const resolvedQuality = quality === 'detail' ? 'detail' : 'mobile';
    const swapToken = ++activeModelSwapToken;
    const modelMap = modelRegistry.resolveModelSet(resolvedQuality);
    let loadedCount = 0;

    for (const charId of ['ba', 'me', 'anh', 'ut']) {
      const fileName = modelMap[charId];
      if (!fileName || !actors[charId]) continue;
      try {
        const url = `./Assets/Art/Models/${fileName}`;
        const loaded = await modelRegistry.loadCustomModelFromUrl(
          url,
          fileName,
          actors[charId].preset.height
        );
        if (swapToken !== activeModelSwapToken) {
          modelRegistry.disposeLoadedModel(loaded.rootObject, loaded.mixer);
          return false;
        }
        actors[charId].attachCustomModel(
          { ...loaded, quality: resolvedQuality },
          (oldRoot, oldMixer) => modelRegistry.disposeLoadedModel(oldRoot, oldMixer)
        );
        loadedCount++;
      } catch (err) {
        console.warn(`Không nạp được mô hình ${fileName} (${resolvedQuality}) cho ${charId}:`, err);
        if (swapToken === activeModelSwapToken && !actors[charId].usingCustomModel) {
          actors[charId].restoreFallbackRig((oldRoot, oldMixer) => modelRegistry.disposeLoadedModel(oldRoot, oldMixer));
        }
      }
    }

    if (swapToken !== activeModelSwapToken) return false;
    currentModelQuality = resolvedQuality;
    saveModelQualityPref(resolvedQuality);
    if (showNotice && ui) {
      if (loadedCount === 4) {
        ui.showToast(
          resolvedQuality === 'mobile'
            ? 'Đã chuyển sang nhân vật 3D Mobile (nhẹ hơn).'
            : 'Đã chuyển sang nhân vật 3D Chi tiết cao.'
        );
      } else {
        ui.showToast(`Một số mô hình (${resolvedQuality}) lỗi tải — giữ tạm mô hình dự phòng.`, 'danger');
      }
    }
    return loadedCount === 4;
  };

  const isAnyModalOpen = () =>
    !modalRoot.classList.contains('hidden') || !startOverlay.classList.contains('hidden');

  const cookingModal = new CookingMiniGameModal(
    modalRoot,
    engine,
    sound,
    (result) => {
      momPatrol.paused = false;
      ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
      ui.showToast(
        result.isBalancedMeal
          ? 'Mâm cơm đủ 4 nhóm chất! Cả nhà ăn ngon lành.'
          : `Mâm cơm còn thiếu nhóm chất: ${result.missingGroups.join(', ')}.`,
        result.isBalancedMeal ? 'success' : 'normal'
      );
      saveGame(engine);
    },
    () => {
      momPatrol.paused = false;
    }
  );

  const selectCharacterVisual = (charId) => {
    focusedCharId = charId || 'ba';
    for (const id of ['ba', 'me', 'anh', 'ut']) {
      actors[id].setSelected(id === charId);
    }
  };

  const handlePhaseTransitionResult = (res) => {
    if (res.dayEnded) {
      actors.ba.setSneaking(false);
      const summary = engine.finishDayAndBuildDiary();
      sound.playSuccess();
      ui.openEndOfDayDiaryModal(summary);
      saveGame(engine);
      return;
    }
    if (res.phaseAdvanced) {
      actors.ba.setSneaking(false);
      const ph = engine.currentPhase;
      scene3d.setPhaseLighting(ph.id);
      actors.anh.relocateForPhase(ph.id);
      actors.ut.relocateForPhase(ph.id);
      ui.showToast(`Chuyển sang buổi ${ph.label}.`);
      ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
      saveGame(engine);
    }
  };

  const openRoomOrCharInteraction = ({ roomId = null, charId = null } = {}) => {
    const targetRoom = roomId || actors.ba.currentRoom;
    ui.openInteractionModal({ roomId: targetRoom, characterId: charId });
  };

  const stopSneakingCleanly = (toastMsg = null) => {
    if (!actors.ba.isSneaking) return;
    actors.ba.setSneaking(false);
    // Nếu chơi lén trót lọt trong thời gian ngắn và tự giấu máy trước khi bị bắt
    if (sneakElapsedSec >= 2.0) {
      const res = engine.performDirectHandling('choi_len', { caughtByMom: false, nearMom: false });
      ui.showToast(
        toastMsg || `Ba kịp giấu máy! Giảm thèm game nhưng hơi bất an (Niềm tin Mẹ giảm nhẹ).`,
        'normal'
      );
      saveGame(engine);
      void res;
    } else if (toastMsg) {
      ui.showToast(toastMsg);
    }
    sneakElapsedSec = 0;
    ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
  };

  const triggerSneakCaught = () => {
    actors.ba.setSneaking(false);
    actors.ba.setPose('embarrassed', 2.8);
    actors.me.setPose('tired', 2.2);
    sneakElapsedSec = 0;
    caughtCooldownSec = 3.0;
    momPatrol.triggerCaughtFlash();
    sound.playCaughtAlert();
    engine.performDirectHandling('choi_len', { caughtByMom: true, nearMom: true });
    saveGame(engine);
    ui.showToast(
      'BỊ MẸ NHI BẮT QUẢ TANG! Ba Rô giật mình làm rơi máy — Niềm tin & Kiên nhẫn giảm mạnh.',
      'danger'
    );
    ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
  };

  ui = new GameUIController({
    engine,
    actors,
    scene3d,
    momPatrol,
    sound,
    cookingModal,
    modelRegistry,
    callbacks: {
      onCharacterTapped: (charId) => {
        sound.playTap();
        selectCharacterVisual(charId);
        if (charId === 'ba') {
          openRoomOrCharInteraction({ roomId: actors.ba.currentRoom, charId: 'ba' });
          return;
        }
        const targetPos = actors[charId].position;
        const dist = Math.hypot(actors.ba.position.x - targetPos.x, actors.ba.position.z - targetPos.z);
        if (dist <= 2.3) {
          openRoomOrCharInteraction({ roomId: actors[charId].currentRoom, charId });
        } else {
          // Bước lại gần nhân vật rồi mở hộp tương tác
          actors.ba.moveTo(
            { x: targetPos.x + (targetPos.x > 0 ? -0.9 : 0.9), z: targetPos.z + (targetPos.z > 0 ? -0.9 : 0.9) },
            () => openRoomOrCharInteraction({ roomId: actors[charId].currentRoom, charId })
          );
        }
      },
      onOpenRoomOrCharacterMenu: () => {
        openRoomOrCharInteraction({ roomId: actors.ba.currentRoom });
      },
      onSituationChoicePicked: (situationId, choiceIndex, inspected) => {
        if (inspected.launchesMiniGame === 'nau_mam_com') {
          engine.applySituationChoice(situationId, choiceIndex, { deferMiniGameEffects: true });
          momPatrol.paused = true;
          cookingModal.open({ alreadySpentMinutes: true });
          return;
        }
        const nearMom = momPatrol.getFootstepProximity(actors.ba.position) > 0.3;
        const res = engine.applySituationChoice(situationId, choiceIndex, { nearMom });
        if (res.caughtByMom) {
          sound.playCaughtAlert();
          momPatrol.triggerCaughtFlash();
          actors.ba.setPose('embarrassed', 2.6);
          actors.me.setPose('talk', 2.0);
          ui.showToast('Mẹ Nhi bắt gặp Ba Rô chơi lén! Niềm tin giảm nặng.', 'danger');
        } else {
          sound.playSuccess();
          if (res.method === 'lam_cung' || res.method === 'thoa_thuan') {
            actors.ba.setPose('happy', 1.8);
          } else if (res.method === 'giai_thich' || res.method === 'xin_phep') {
            actors.ba.setPose('talk', 1.9);
          } else if (res.method === 'ra_lenh') {
            actors.ba.setPose('talk', 1.6);
          }
          const authorName = getDisplayName(res.diaryEntry?.author);
          const replyPreview = res.diaryEntry?.text ? ` — ${authorName}: “${res.diaryEntry.text}”` : '';
          ui.showToast(
            res.launchesMiniGame
              ? 'Mở mini-game...'
              : `Xong (${res.spentMinutes}p)${replyPreview}`
          );
        }
        saveGame(engine);
        ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
        if (engine.state.remainingMinutes <= 0.01) {
          handlePhaseTransitionResult(engine.advancePhase());
        }
      },
      onRoomActivityPicked: (activityId) => {
        if (activityId === 'nau_mam_com') {
          momPatrol.paused = true;
          cookingModal.open({ alreadySpentMinutes: false });
          return;
        }
        try {
          const res = engine.performActivity(activityId);
          sound.playSuccess();
          if (activityId === 'kem_anh_hoc') { actors.ba.setPose('study', 2.2); actors.anh.setPose('study', 2.2); }
          else if (activityId === 'bua_nhanh') { actors.ba.setPose('eat', 2.0); actors.anh.setPose('eat', 2.0); actors.ut.setPose('eat', 2.0); }
          else if (activityId === 'choi_chung_ngoai_san') { actors.ba.setPose('happy', 2.2); actors.anh.setPose('happy', 2.2); actors.ut.setPose('happy', 2.2); }
          ui.showToast(
            res.fulfilledPromises > 0
              ? `Hoàn thành! Ba đã giữ trọn ${res.fulfilledPromises} lời hứa với con!`
              : `Hoàn thành hoạt động (${res.spentMinutes} phút).`,
            res.fulfilledPromises > 0 ? 'success' : 'normal'
          );
          saveGame(engine);
          ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
          if (engine.state.remainingMinutes <= 0.01) {
            handlePhaseTransitionResult(engine.advancePhase());
          }
        } catch (err) {
          ui.showToast(err.message, 'danger');
        }
      },
      onToggleRealtimeSneak: () => {
        if (actors.ba.isSneaking) {
          stopSneakingCleanly('Ba kịp cất điện thoại vào túi!');
          return;
        }
        if (caughtCooldownSec > 0) {
          ui.showToast('Vừa bị Mẹ nhắc xong, Ba chưa thể mở máy lại lúc này!', 'danger');
          return;
        }
        if (sneakRestartCooldownSec > 0) {
          return;
        }
        actors.ba.setSneaking(true);
        sneakElapsedSec = 0;
        sneakStartCraving = engine.state.stats.ba.them_game;
        ui.showToast('Đang chơi lén! Để ý tiếng bước chân và vùng nhìn hình quạt của Mẹ.');
        ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
      },
      onQuickAskMom: () => {
        try {
          engine.performDirectHandling('xin_phep');
          sound.playSuccess();
          actors.ba.setSneaking(false);
          saveGame(engine);
          ui.showToast('Mẹ đồng ý! Ba giải trí đàng hoàng, giảm hẳn Thèm game và hồi Kiên nhẫn.', 'success');
          ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
          if (engine.state.remainingMinutes <= 0.01) {
            handlePhaseTransitionResult(engine.advancePhase());
          }
        } catch (err) {
          ui.showToast(err.message, 'danger');
        }
      },
      onAdvancePhaseClicked: () => {
        handlePhaseTransitionResult(engine.advancePhase());
      },
      onToggleCameraView: () => scene3d.toggleCameraViewMode(),
      getModelQuality: () => currentModelQuality,
      onChangeModelQuality: (quality) => applyFamilyModelQuality(quality, { showNotice: true }),
      onConfirmNextDay: () => {
        engine.startNextDay();
        const ph = engine.currentPhase;
        scene3d.setPhaseLighting(ph.id);
        actors.anh.relocateForPhase(ph.id);
        actors.ut.relocateForPhase(ph.id);
        actors.ba.moveTo({ x: -2.2, z: -4.9 });
        saveGame(engine);
        ui.showToast(`Chào buổi ${ph.label} Ngày ${engine.state.day}!`);
        ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
      }
    }
  });

  // Tự động nạp bộ mô hình 3D theo tùy chọn đồ họa độc lập (mặc định: mobile sau kiểm chứng A/B)
  modelRegistry.loadManifest('.').then((manifest) => {
    const defaultQ = manifest?.defaultQuality === 'detail' ? 'detail' : 'mobile';
    const targetQ = readModelQualityPref(defaultQ);
    return applyFamilyModelQuality(targetQ, { showNotice: false });
  });

  // --- Màn hình chào UI V2 ---
  const savedAvailable = hasSavedGame();
  startOverlay.innerHTML = `
    <div class="start-card">
      <h1>BA CHA CON</h1>
      <p class="start-lead">Cùng nhau lớn lên</p>

      <div class="start-genders">
        <label>
          <span>Cu Game (14 tuổi)</span>
          <select id="startGenderAnh">
            <option value="nam">Bé trai (tạo hình mẫu)</option>
            <option value="chua_chot">Chưa chốt</option>
            <option value="nu">Bé gái</option>
          </select>
        </label>
        <label>
          <span>Tony (6 tuổi)</span>
          <select id="startGenderUt">
            <option value="nam">Bé trai (tạo hình mẫu)</option>
            <option value="chua_chot">Chưa chốt</option>
            <option value="nu">Bé gái</option>
          </select>
        </label>
      </div>

      <div class="start-actions">
        ${savedAvailable ? '<button type="button" class="btn-primary" id="btnContinueSave">Chơi tiếp</button>' : ''}
        <button type="button" class="${savedAvailable ? 'btn-secondary' : 'btn-primary'}" id="btnStartNew">Bắt đầu ngày 1</button>
      </div>
      <p class="start-hint">${savedAvailable ? 'Chọn "Chơi tiếp" để giữ bản lưu hiện tại.' : 'Chạm sàn để Ba đi lại, chạm nhân vật để trò chuyện hoặc dùng phím WASD.'}</p>
    </div>
  `;

  document.getElementById('btnStartNew').addEventListener('click', () => {
    if (hasSavedGame()) {
      const ok = window.confirm('Bắt đầu lại từ ngày 1 sẽ ghi đè bản lưu cũ khi bạn lưu tiếp. Bạn vẫn muốn bắt đầu mới?');
      if (!ok) return;
    }
    const gAnh = document.getElementById('startGenderAnh').value;
    const gUt = document.getElementById('startGenderUt').value;
    engine.setChildGender('anh', gAnh);
    engine.setChildGender('ut', gUt);
    actors.anh.setGender(gAnh);
    actors.ut.setGender(gUt);
    scene3d.setPhaseLighting(engine.currentPhase.id);
    actors.anh.relocateForPhase(engine.currentPhase.id);
    actors.ut.relocateForPhase(engine.currentPhase.id);
    startOverlay.classList.add('hidden');
    gameStarted = true;
    sound.playTap();
    ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
  });

  document.getElementById('btnContinueSave')?.addEventListener('click', () => {
    try {
      loadGame(engine);
      actors.anh.setGender(engine.state.genders.anh);
      actors.ut.setGender(engine.state.genders.ut);
      scene3d.setPhaseLighting(engine.currentPhase.id);
      actors.anh.relocateForPhase(engine.currentPhase.id);
      actors.ut.relocateForPhase(engine.currentPhase.id);
      startOverlay.classList.add('hidden');
      gameStarted = true;
      sound.playTap();
      ui.updateHud({ footstepProximity: momPatrol.getFootstepProximity(actors.ba.position) });
      ui.showToast(`Tiếp tục Ngày ${engine.state.day} · Buổi ${engine.currentPhase.label}.`);
    } catch (err) {
      ui.showToast(`Không đọc được bản lưu: ${err.message}`, 'danger');
    }
  });

  // --- Điều khiển chạm / nhấp chuột trên cảnh 3D ---
  const charHitMeshes = ['ba', 'me', 'anh', 'ut'].map((id) => actors[id].visual.hitMesh);
  canvas.addEventListener('pointerdown', (e) => {
    if (!gameStarted || isAnyModalOpen()) return;
    const hit = scene3d.pickFromClientPoint(e.clientX, e.clientY, charHitMeshes);
    if (!hit) return;

    if (hit.type === 'character') {
      ui.callbacks.onCharacterTapped(hit.charId);
      return;
    }

    if (hit.type === 'room_station') {
      sound.playTap();
      scene3d.showFloorTap(hit.point.x, hit.point.z);
      actors.ba.moveTo({ x: hit.point.x, z: hit.point.z }, () => {
        openRoomOrCharInteraction({ roomId: hit.roomId });
      });
      return;
    }

    if (hit.type === 'floor') {
      sound.playTap();
      scene3d.showFloorTap(hit.point.x, hit.point.z);
      actors.ba.moveTo({ x: hit.point.x, z: hit.point.z });
    }
  });

  // --- Điều khiển bàn phím WASD / mũi tên cho máy tính ---
  const pressedKeys = new Set();
  window.addEventListener('keydown', (e) => {
    pressedKeys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => {
    pressedKeys.delete(e.key.toLowerCase());
  });

  window.addEventListener('resize', () => scene3d.resize());

  // Đăng ký Service Worker chạy 100% Offline trên Android / Chrome / Edge
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // --- Vòng lặp chính ---
  let lastTimeMs = performance.now();
  let hudRefreshAcc = 0;
  const headVecScratch = new THREE.Vector3();
  scene3d.setPhaseLighting(engine.currentPhase.id);
  ui.updateHud({ footstepProximity: 0 });

  function animate(nowMs) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (nowMs - lastTimeMs) / 1000);
    lastTimeMs = nowMs;

    const modalOpen = isAnyModalOpen();

    if (gameStarted && !modalOpen) {
      if (caughtCooldownSec > 0) caughtCooldownSec = Math.max(0, caughtCooldownSec - dt);
      if (sneakRestartCooldownSec > 0) sneakRestartCooldownSec = Math.max(0, sneakRestartCooldownSec - dt);

      // Di chuyển bằng WASD / mũi tên hoặc cần điều khiển ảo (xoay theo góc camera chéo)
      const joy = ui.getJoystickVector();
      let inX = joy.x;
      let inZ = joy.z;
      if (pressedKeys.has('w') || pressedKeys.has('arrowup')) { inX -= 1; inZ -= 1; }
      if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) { inX += 1; inZ += 1; }
      if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) { inX -= 1; inZ += 1; }
      if (pressedKeys.has('d') || pressedKeys.has('arrowright')) { inX += 1; inZ -= 1; }
      if (Math.abs(inX) > 0.01 || Math.abs(inZ) > 0.01) {
        actors.ba.moveByInputVector(inX, inZ, dt);
      }

      // Cập nhật đồng hồ ngày thực tế
      const clockRes = engine.tickRealSeconds(dt);
      if (clockRes.phaseAdvanced || clockRes.dayEnded) {
        handlePhaseTransitionResult(clockRes);
      }

      // Theo dõi chơi lén thời gian thực
      const patrolInfo = momPatrol.update(dt, actors.ba);
      if (actors.ba.isSneaking) {
        sneakElapsedSec += dt;
        // Giảm nhẹ hiển thị thèm game trong lúc đang lén bấm, nhưng nếu bị bắt sẽ mất tác dụng
        if (patrolInfo.momSeesBa) {
          triggerSneakCaught();
        } else if (sneakStartCraving > 0 && sneakElapsedSec > 8.0) {
          sneakRestartCooldownSec = 1.5;
          stopSneakingCleanly('Ba vừa lén chơi xong một ván ngắn — nhưng Mẹ có thể đang nghi!');
        }
      }

      hudRefreshAcc += dt;
      if (hudRefreshAcc >= 0.25) {
        hudRefreshAcc = 0;
        ui.updateHud({ footstepProximity: patrolInfo.footstepProximity });
      }
    } else if (!gameStarted) {
      // Xoay nhẹ khung cảnh khi ở màn hình chào
      momPatrol.update(dt * 0.4, actors.ba);
    }

    for (const id of ['ba', 'me', 'anh', 'ut']) {
      actors[id].setAnimationPaused(gameStarted && modalOpen);
      actors[id].update(dt);
    }

    if (scene3d.getCameraViewMode() === 'closeup' && focusedCharId !== 'ba' && actors[focusedCharId]) {
      const other = actors[focusedCharId].position;
      const dist = Math.hypot(actors.ba.position.x - other.x, actors.ba.position.z - other.z);
      if (dist <= 4.2) {
        cameraFocusVec.copy(actors.ba.position).lerp(other, 0.45);
      } else {
        cameraFocusVec.copy(actors.ba.position);
      }
    } else {
      cameraFocusVec.copy(actors.ba.position);
    }

    scene3d.updateCameraAndEffects(cameraFocusVec, dt, { paused: gameStarted && modalOpen });
    scene3d.render();
    ui.updateFloatingNametags(headVecScratch);
  }

  requestAnimationFrame(animate);
}

bootstrapGame();
