import { ROOM_BOUNDS } from '../Characters/navigationGraph.js';
import { saveGame, loadGame, hasSavedGame } from '../Core/saveSystem.js';
import { UI_ICONS, renderAvatarHtml } from './icons.js';
import { getDisplayName, applyDisplayNamesToTitle } from './characterNames.js';

const METHOD_NAMES = {
  ra_lenh: 'Ra lệnh',
  giai_thich: 'Giải thích',
  thoa_thuan: 'Thỏa thuận',
  lam_cung: 'Làm cùng con',
  nhuong_bo: 'Nhượng bộ',
  choi_len: 'Chơi lén',
  xin_phep: 'Xin phép Mẹ'
};

const ACTIVITY_LABELS = {
  bua_nhanh: 'Bữa ăn nhanh',
  nau_mam_com: 'Nấu mâm cơm',
  kem_anh_hoc: 'Kèm Cu Game ôn bài',
  cung_ut_kham_pha: 'Học vui với Tony',
  choi_chung_ngoai_san: 'Chơi cùng ngoài sân',
  do_con_ngu: 'Dỗ con nghỉ / ngủ',
  phu_viec_nha: 'Phụ Mẹ Nhi dọn nhà'
};

const ROOM_SHORT_ACTION = {
  bep: 'Bếp ăn',
  goc_hoc: 'Góc học',
  phong_ngu: 'Nghỉ ngơi',
  san: 'Sân nhà'
};

const STAT_LABELS = {
  'anh.no': 'No (Cu Game)',
  'anh.tinh_tao': 'Tỉnh táo (Cu Game)',
  'anh.tien_bo': 'Tiến bộ (Cu Game)',
  'anh.vui': 'Vui (Cu Game)',
  'ut.no': 'No (Tony)',
  'ut.tinh_tao': 'Tỉnh táo (Tony)',
  'ut.tien_bo': 'Tiến bộ (Tony)',
  'ut.vui': 'Vui (Tony)',
  'shared.gan_ket': 'Gắn kết',
  'shared.niem_tin_me': 'Niềm tin Mẹ Nhi',
  'ba.kien_nhan': 'Kiên nhẫn',
  'ba.them_game': 'Thèm game'
};

export class GameUIController {
  constructor({ engine, actors, scene3d, momPatrol, sound, cookingModal, modelRegistry, callbacks }) {
    this.engine = engine;
    this.actors = actors;
    this.scene3d = scene3d;
    this.momPatrol = momPatrol;
    this.sound = sound;
    this.cookingModal = cookingModal;
    this.modelRegistry = modelRegistry;
    this.callbacks = callbacks;

    this.hudRoot = document.getElementById('hudRoot');
    this.modalRoot = document.getElementById('modalRoot');
    this.toastRoot = document.getElementById('toastRoot');
    this.nametagsRoot = document.getElementById('nametagsRoot');

    const isTouch = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
    this.joystickEnabled = isTouch;
    this.joystickVector = { x: 0, z: 0 };
    this._lastHudKey = '';
    this._lastTagStates = {};
    this._tagMeasurements = {};
    this._selectedCharId = 'ba';

    this._createNametagElements();
    this._buildHudSkeleton();
    this._setupTopBarObserver();
  }

  _createNametagElements() {
    this.nametagsRoot.innerHTML = '';
    this.nametagEls = {};
    for (const id of ['ba', 'me', 'anh', 'ut']) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `char-nametag tag-${id}`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this._selectedCharId = id;
        this.callbacks.onCharacterTapped(id);
      });
      this.nametagsRoot.appendChild(el);
      this.nametagEls[id] = el;
      this._lastTagStates[id] = { text: '', alert: null, dim: null, x: -9999, y: -9999 };
    }
  }

  _buildHudSkeleton() {
    this.hudRoot.innerHTML = `
      <header class="top-bar" id="hudTopBar">
        <div class="hud-left">
          <div class="day-clock-chip" title="Ngày, buổi và thời gian còn lại">
            <span class="day-badge" id="hudDayPhase">Ngày 1 · Sáng</span>
            <div class="time-bar-wrap">
              <div class="time-meter"><div class="time-fill" id="hudTimeFill"></div></div>
              <span class="time-caption" id="hudTimeLabel">180 phút</span>
            </div>
          </div>
        </div>

        <div class="hud-center">
          <span class="room-pill" id="hudCurrentRoom">${UI_ICONS.room}<span>Bếp</span></span>
        </div>

        <div class="hud-right">
          <button type="button" class="icon-btn" id="btnToggleCamera" aria-label="Chuyển góc nhìn cận cảnh hoặc tổng thể" aria-pressed="false">
            ${UI_ICONS.zoomIn}
            <span class="icon-btn-label" id="btnToggleCameraLabel">Cận cảnh</span>
          </button>
          <button type="button" class="icon-btn" id="btnFamilyPanel" aria-label="Bảng chỉ số gia đình">
            ${UI_ICONS.family}
            <span class="icon-btn-label">Gia đình</span>
          </button>
          <button type="button" class="icon-btn" id="btnToggleSound" aria-label="Bật tắt âm thanh">
            ${UI_ICONS.soundOn}
          </button>
          <button type="button" class="icon-btn" id="btnOpenMenu" aria-label="Menu trò chơi">
            ${UI_ICONS.menu}
            <span class="icon-btn-label">Menu</span>
          </button>
        </div>
      </header>

      <div class="hud-middle">
        <div class="patrol-alert hidden" id="hudPatrolAlert" role="status">
          ${UI_ICONS.footstep}
          <span id="hudPatrolText"></span>
        </div>
        <aside class="children-dock" id="hudChildrenDock" aria-label="Trạng thái hai con"></aside>
      </div>

      <footer class="action-dock">
        <div class="joystick-slot" id="joystickSlot">
          <div class="virtual-joystick hidden" id="virtualJoystick" aria-label="Cần điều khiển di chuyển">
            <div class="joystick-knob" id="joystickKnob"></div>
          </div>
        </div>
        <div class="right-actions">
          <button type="button" class="btn-action primary" id="btnContextInteract">Bếp ăn</button>
          <button type="button" class="btn-action phone-btn" id="btnPhoneMenu">
            ${UI_ICONS.phone}
            <span id="btnPhoneLabel">Điện thoại</span>
          </button>
          <button type="button" class="btn-action next-phase" id="btnNextPhase">
            <span id="btnNextPhaseLabel">Qua buổi</span>
            ${UI_ICONS.arrowRight}
          </button>
        </div>
      </footer>
    `;

    this.topBarEl = document.getElementById('hudTopBar');
    this.joystickEl = document.getElementById('virtualJoystick');
    this.joystickKnobEl = document.getElementById('joystickKnob');
    this._setupVirtualJoystick();
    this.setJoystickVisible(this.joystickEnabled);

    document.getElementById('btnToggleCamera').addEventListener('click', () => {
      this.sound.playTap();
      const nextMode = this.callbacks.onToggleCameraView
        ? this.callbacks.onToggleCameraView()
        : this.scene3d.toggleCameraViewMode();
      this.syncCameraToggleButton(nextMode);
    });

    document.getElementById('btnFamilyPanel').addEventListener('click', () => {
      this.sound.playTap();
      this.openFamilyPanelModal();
    });

    document.getElementById('btnToggleSound').addEventListener('click', (e) => {
      const muted = this.sound.toggleMute();
      e.currentTarget.innerHTML = muted ? UI_ICONS.soundOff : UI_ICONS.soundOn;
      e.currentTarget.setAttribute('aria-label', muted ? 'Âm thanh đang tắt' : 'Âm thanh đang bật');
    });

    document.getElementById('btnOpenMenu').addEventListener('click', () => {
      this.sound.playTap();
      this.openMenuModal();
    });

    document.getElementById('btnContextInteract').addEventListener('click', () => {
      this.sound.playTap();
      this.callbacks.onOpenRoomOrCharacterMenu();
    });

    document.getElementById('btnPhoneMenu').addEventListener('click', () => {
      this.sound.playTap();
      if (this.actors.ba.isSneaking) {
        this.callbacks.onToggleRealtimeSneak();
      } else {
        this.openPhoneModal();
      }
    });

    document.getElementById('btnNextPhase').addEventListener('click', () => {
      this.sound.playTap();
      this.callbacks.onAdvancePhaseClicked();
    });
  }

  _setupTopBarObserver() {
    if (typeof ResizeObserver === 'undefined' || !this.topBarEl) return;
    const ro = new ResizeObserver(() => {
      const h = Math.round(this.topBarEl.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--topbar-h', `${h}px`);
    });
    ro.observe(this.topBarEl);
  }

  _setupVirtualJoystick() {
    const joy = this.joystickEl;
    const knob = this.joystickKnobEl;
    let activePointerId = null;
    const maxRadius = 26;
    const deadZone = 0.18;

    const resetKnob = () => {
      activePointerId = null;
      this.joystickVector.x = 0;
      this.joystickVector.z = 0;
      knob.style.transform = 'translate3d(0, 0, 0)';
    };

    const updateFromEvent = (e) => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

      const normMag = Math.min(1, dist / maxRadius);
      if (normMag < deadZone) {
        this.joystickVector.x = 0;
        this.joystickVector.z = 0;
        return;
      }
      // Chuyển hướng màn hình sang góc camera chéo (giống phím WASD)
      const sx = dx / maxRadius;
      const sy = dy / maxRadius;
      this.joystickVector.x = sx + sy;
      this.joystickVector.z = -sx + sy;
    };

    joy.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      activePointerId = e.pointerId;
      try { joy.setPointerCapture(e.pointerId); } catch {}
      updateFromEvent(e);
    });

    joy.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activePointerId) return;
      e.stopPropagation();
      updateFromEvent(e);
    });

    joy.addEventListener('pointerup', (e) => {
      if (e.pointerId !== activePointerId) return;
      resetKnob();
    });

    joy.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== activePointerId) return;
      resetKnob();
    });

    window.addEventListener('blur', resetKnob);
  }

  setJoystickVisible(enabled) {
    this.joystickEnabled = Boolean(enabled);
    this._syncJoystickVisibility();
  }

  _syncJoystickVisibility() {
    if (!this.joystickEl) return;
    const modalOpen = !this.modalRoot.classList.contains('hidden');
    this.joystickEl.classList.toggle('hidden', !this.joystickEnabled || modalOpen);
  }

  syncCameraToggleButton(mode = this.scene3d.getCameraViewMode()) {
    const btn = document.getElementById('btnToggleCamera');
    if (!btn) return;
    const isCloseup = mode === 'closeup';
    btn.innerHTML = `${isCloseup ? UI_ICONS.zoomOut : UI_ICONS.zoomIn}<span class="icon-btn-label" id="btnToggleCameraLabel">${isCloseup ? 'Tổng thể' : 'Cận cảnh'}</span>`;
    btn.setAttribute('aria-pressed', String(isCloseup));
    btn.setAttribute('aria-label', isCloseup ? 'Quay về góc nhìn tổng thể cả nhà' : 'Phóng gần cận cảnh nhân vật');
  }

  getJoystickVector() {
    return this.joystickVector;
  }

  showToast(message, variant = 'normal') {
    const item = document.createElement('div');
    item.className = `toast-msg toast-${variant}`;
    item.textContent = message;
    this.toastRoot.appendChild(item);
    setTimeout(() => item.remove(), 3400);
  }

  _getChildMostUrgentStatus(childId) {
    const rules = this.engine.balance.statRules;
    const cs = this.engine.state.stats[childId];
    const hasSit = this.engine.getMatchingSituations({ character: childId }).length > 0;
    if (hasSit) return { text: 'Cần Ba Rô!', warn: true };
    if (cs.no < rules.lowHungerThreshold) return { text: `Đói · ${cs.no}`, warn: true };
    if (cs.tinh_tao < rules.lowAlertnessThreshold) return { text: `Mệt · ${cs.tinh_tao}`, warn: true };
    if (cs.vui < rules.lowFunThreshold) return { text: `Buồn · ${cs.vui}`, warn: true };
    return { text: `Ổn · Vui ${cs.vui}`, warn: false };
  }

  updateHud({ footstepProximity = 0 } = {}) {
    const st = this.engine.state;
    const phase = this.engine.currentPhase;
    const protoDays = this.engine.balance.timeSettings.prototypeDays || 3;
    const baRoom = this.actors.ba.currentRoom;
    const roomLabel = ROOM_BOUNDS[baRoom]?.label || baRoom;
    const minLeft = Math.round(st.remainingMinutes);
    const roomSitCount = this.engine.getMatchingSituations({ room: baRoom }).length;
    const unfulfilledPromises = st.promises.filter((p) => !p.fulfilled).length;
    const isSneaking = this.actors.ba.isSneaking;
    const alertState = isSneaking
      ? (footstepProximity > 0.35 ? 'danger' : 'sneak')
      : (footstepProximity > 0.55 ? 'info' : 'none');

    const anhUrg = this._getChildMostUrgentStatus('anh');
    const utUrg = this._getChildMostUrgentStatus('ut');

    const hudKey = [
      st.day, protoDays, phase.id, minLeft, baRoom, roomSitCount,
      unfulfilledPromises, isSneaking ? 1 : 0, alertState,
      st.genders.anh, st.genders.ut,
      anhUrg.text, utUrg.text,
      st.stats.ba.kien_nhan, st.stats.ba.them_game, st.stats.shared.niem_tin_me
    ].join('|');

    if (hudKey === this._lastHudKey) return;
    this._lastHudKey = hudKey;

    document.getElementById('hudDayPhase').textContent = `Ngày ${st.day}/${protoDays} · ${phase.label}`;
    const pct = Math.max(0, Math.min(100, (st.remainingMinutes / phase.budgetMinutes) * 100));
    document.getElementById('hudTimeFill').style.width = `${pct}%`;
    document.getElementById('hudTimeLabel').textContent = `${minLeft}p còn lại`;
    document.getElementById('hudCurrentRoom').innerHTML = `${UI_ICONS.room}<span>${roomLabel}</span>`;

    const famBtn = document.getElementById('btnFamilyPanel');
    const rules = this.engine.balance.statRules;
    const anyFamilyWarn =
      unfulfilledPromises > 0 ||
      st.stats.ba.kien_nhan < 20 ||
      st.stats.ba.them_game >= rules.highGameCravingThreshold ||
      st.stats.shared.niem_tin_me < rules.askPermissionMinTrust;
    famBtn.classList.toggle('has-badge', anyFamilyWarn);

    // 2 thẻ con gọn ở bên trái dưới
    const dockEl = document.getElementById('hudChildrenDock');
    dockEl.innerHTML = ['anh', 'ut'].map((cid) => {
      const urg = cid === 'anh' ? anhUrg : utUrg;
      const name = getDisplayName(cid);
      return `<button type="button" class="child-card ${urg.warn ? 'needs-attention' : ''}" data-focus-char="${cid}">
        ${renderAvatarHtml(cid, 'sm')}
        <div class="child-meta">
          <div class="child-name">${name}</div>
          <div class="child-status ${urg.warn ? 'warn' : ''}">${urg.text}</div>
        </div>
      </button>`;
    }).join('');
    dockEl.querySelectorAll('[data-focus-char]').forEach((card) => {
      card.addEventListener('click', () => {
        const cid = card.getAttribute('data-focus-char');
        this._selectedCharId = cid;
        this.callbacks.onCharacterTapped(cid);
      });
    });

    // Banner Mẹ đi tuần bám gọn mép trên trung tâm
    const alertEl = document.getElementById('hudPatrolAlert');
    const alertTextEl = document.getElementById('hudPatrolText');
    if (alertState === 'none') {
      alertEl.classList.add('hidden');
    } else {
      alertEl.classList.remove('hidden');
      if (alertState === 'danger') {
        alertEl.className = 'patrol-alert danger';
        alertTextEl.textContent = 'Mẹ Nhi rất gần! Bấm "Giấu máy" ngay!';
      } else if (alertState === 'sneak') {
        alertEl.className = 'patrol-alert sneak-on';
        alertTextEl.textContent = 'Đang chơi lén — chú ý bước chân Mẹ Nhi';
      } else {
        alertEl.className = 'patrol-alert info';
        alertTextEl.textContent = `Tiếng bước chân Mẹ Nhi gần ${roomLabel}`;
      }
    }

    // Nút dưới bên phải
    const btnCtx = document.getElementById('btnContextInteract');
    const shortRoom = ROOM_SHORT_ACTION[baRoom] || roomLabel;
    btnCtx.textContent = roomSitCount > 0 ? `Xử lý (${roomSitCount})` : shortRoom;

    const btnPhone = document.getElementById('btnPhoneMenu');
    const btnPhoneLabel = document.getElementById('btnPhoneLabel');
    btnPhone.classList.toggle('sneaking-active', isSneaking);
    btnPhoneLabel.textContent = isSneaking ? 'Giấu máy' : 'Điện thoại';

    const btnNextLabel = document.getElementById('btnNextPhaseLabel');
    btnNextLabel.textContent = phase.id === 'dem' ? 'Khép ngày' : 'Qua buổi';
  }

  /**
   * Chỉ hiện nhãn Ba, nhân vật đang chọn, có tình huống (!), hoặc gần Ba; tách dọc để tránh chồng nhau.
   */
  updateFloatingNametags(headVecScratch) {
    const baPos = this.actors.ba.position;
    // Nhãn dùng translate(-50%, -100%) nên cạnh trên là y - height (~30px); chừa 38px để không chạm topBar
    const topSafeY = (this.topBarEl?.getBoundingClientRect().bottom || 56) + 38;
    const bottomSafeY = window.innerHeight - 66;
    const activeItems = [];

    for (const id of ['ba', 'me', 'anh', 'ut']) {
      const actor = this.actors[id];
      const el = this.nametagEls[id];
      actor.getHeadWorldPosition(headVecScratch);
      const scr = this.scene3d.projectToScreen(headVecScratch);

      const hasSit = this.engine.getMatchingSituations({ character: id }).length > 0;
      const dist = Math.hypot(actor.position.x - baPos.x, actor.position.z - baPos.z);
      const isMomNear = id === 'me' && (this.actors.ba.isSneaking || dist <= this.engine.balance.momPatrol.footstepWarningRadius);
      const shouldShow =
        scr.visible &&
        (id === 'ba' || id === this._selectedCharId || hasSit || isMomNear || dist <= 5.8);

      const title = getDisplayName(id);
      let labelText = title;
      if (id === 'ba' && actor.isSneaking) labelText = `${title} · Lén`;
      else if (hasSit) labelText = `${title} (!)`;
      else if (id === 'me' && isMomNear) labelText = `${title} · Tuần`;

      const prev = this._lastTagStates[id];
      if (prev.text !== labelText) {
        el.textContent = labelText;
        prev.text = labelText;
        this._tagMeasurements[id] = { w: el.offsetWidth || 72, h: el.offsetHeight || 30 };
      }

      const alertFlag = hasSit || (id === 'ba' && actor.isSneaking);
      if (prev.alert !== alertFlag) {
        el.classList.toggle('has-alert', alertFlag);
        prev.alert = alertFlag;
      }

      if (!shouldShow) {
        if (prev.dim !== true) {
          el.classList.add('tag-dim');
          prev.dim = true;
        }
        continue;
      }

      const size = this._tagMeasurements[id] || { w: el.offsetWidth || 72, h: el.offsetHeight || 30 };
      const priority =
        (id === this._selectedCharId ? 100 : 0) +
        (id === 'ba' ? 85 : 0) +
        (hasSit ? 70 : 0) +
        (isMomNear ? 55 : 0);
      activeItems.push({
        id,
        el,
        priority,
        hiddenByCollision: false,
        x: Math.max(size.w / 2 + 8, Math.min(window.innerWidth - size.w / 2 - 8, scr.x)),
        y: Math.max(topSafeY, Math.min(bottomSafeY, scr.y)),
        w: size.w,
        h: size.h
      });
    }

    // Tách va chạm nhãn với banner Mẹ đi tuần nếu đang hiện
    const alertEl = document.getElementById('hudPatrolAlert');
    const alertRect = alertEl && !alertEl.classList.contains('hidden')
      ? alertEl.getBoundingClientRect()
      : null;

    if (alertRect && alertRect.width > 0) {
      for (const item of activeItems) {
        const halfW = item.w * 0.5;
        const hitX = !(item.x + halfW <= alertRect.left - 4 || item.x - halfW >= alertRect.right + 4);
        const hitY = !(item.y <= alertRect.top - 4 || item.y - item.h >= alertRect.bottom + 4);
        if (hitX && hitY) {
          item.y = Math.min(bottomSafeY, alertRect.bottom + item.h + 6);
        }
      }
    }

    // Tách va chạm nhãn theo chiều dọc (tối đa 4 lượt)
    activeItems.sort((a, b) => a.y - b.y);
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < activeItems.length; i++) {
        for (let j = i + 1; j < activeItems.length; j++) {
          const a = activeItems[i];
          const b = activeItems[j];
          const overlapX = Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 + 4;
          const overlapY = Math.abs(a.y - b.y) < (a.h + b.h) * 0.5 + 4;
          if (overlapX && overlapY) {
            const push = ((a.h + b.h) * 0.5 + 6 - Math.abs(a.y - b.y)) * 0.5;
            a.y = Math.max(topSafeY, a.y - push);
            b.y = Math.min(bottomSafeY, b.y + push);
          }
        }
      }
      if (alertRect && alertRect.width > 0) {
        for (const item of activeItems) {
          const halfW = item.w * 0.5;
          const hitX = !(item.x + halfW <= alertRect.left - 4 || item.x - halfW >= alertRect.right + 4);
          const hitY = !(item.y <= alertRect.top - 4 || item.y - item.h >= alertRect.bottom + 4);
          if (hitX && hitY) {
            item.y = Math.min(bottomSafeY, alertRect.bottom + item.h + 6);
          }
        }
      }
    }

    // Ẩn ngay nhãn ưu tiên thấp nếu vẫn chồng ở khung hẹp (736×414, 640×360)
    const placed = [];
    const byPriority = [...activeItems].sort((a, b) => b.priority - a.priority);
    for (const item of byPriority) {
      const collides = placed.some(
        (p) => Math.abs(p.x - item.x) < (p.w + item.w) * 0.5 + 4 && Math.abs(p.y - item.y) < (p.h + item.h) * 0.5 + 4
      );
      if (collides) {
        item.hiddenByCollision = true;
      } else {
        placed.push(item);
      }
    }

    for (const item of activeItems) {
      const prev = this._lastTagStates[item.id];
      if (item.hiddenByCollision) {
        if (prev.dim !== true) {
          item.el.classList.add('tag-dim');
          prev.dim = true;
        }
        continue;
      }
      if (prev.dim !== false) {
        item.el.classList.remove('tag-dim');
        prev.dim = false;
      }
      const rx = Math.round(item.x);
      const ry = Math.round(item.y);
      if (prev.x !== rx || prev.y !== ry) {
        item.el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`;
        prev.x = rx;
        prev.y = ry;
      }
    }
  }

  _formatEffectsChips(effectsMap) {
    return Object.entries(effectsMap)
      .map(([k, v]) => {
        const name = this.engine.formatText(STAT_LABELS[k] || k);
        const sign = v > 0 ? '+' : '';
        return `<span class="eff-tag">${name} ${sign}${v}</span>`;
      })
      .join('');
  }

  _renderStatBar(label, value, tone = '') {
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    return `<div class="stat-bar-row">
      <span class="stat-bar-label">${label}</span>
      <div class="stat-bar-track"><div class="stat-bar-fill ${tone}" style="width:${clamped}%"></div></div>
      <span class="stat-bar-val">${clamped}</span>
    </div>`;
  }

  _openModal(html) {
    this.momPatrol.paused = true;
    this.modalRoot.innerHTML = html;
    this.modalRoot.classList.remove('hidden');
    this._syncJoystickVisibility();
  }

  closeModal() {
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
    this.momPatrol.paused = false;
    this._syncJoystickVisibility();
  }

  /**
   * Panel Gia đình: hiển thị đầy đủ chỉ số hai con & chỉ số chung / Ba bằng thanh.
   */
  openFamilyPanelModal() {
    const st = this.engine.state;
    const rules = this.engine.balance.statRules;
    const unfulfilled = st.promises.filter((p) => !p.fulfilled);

    const childCardHtml = (cid) => {
      const cs = st.stats[cid];
      return `<section class="fam-card">
        <div class="fam-card-head">
          ${renderAvatarHtml(cid, 'md')}
          <strong>${getDisplayName(cid)}</strong>
        </div>
        ${this._renderStatBar('No', cs.no, cs.no < rules.lowHungerThreshold ? 'tone-brick' : '')}
        ${this._renderStatBar('Tỉnh táo', cs.tinh_tao, cs.tinh_tao < rules.lowAlertnessThreshold ? 'tone-amber' : 'tone-slate')}
        ${this._renderStatBar('Tiến bộ', cs.tien_bo, 'tone-slate')}
        ${this._renderStatBar('Vui', cs.vui, cs.vui < rules.lowFunThreshold ? 'tone-amber' : '')}
      </section>`;
    };

    const promiseNote = unfulfilled.length > 0
      ? `<p class="modal-sub">Lời hứa cần giữ trong ngày: <strong>${unfulfilled.length}</strong> (quên hứa sẽ làm giảm Niềm tin Mẹ).</p>`
      : '';

    this._openModal(`
      <div class="modal-card" role="dialog" aria-label="Chỉ số gia đình">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>Gia đình hôm nay · Ngày ${st.day}</h2>
          </div>
          <button type="button" class="btn-close" id="btnCloseModal" aria-label="Đóng">${UI_ICONS.close}</button>
        </div>
        <div class="modal-body-scroll">
          <div class="family-grid">
            ${childCardHtml('anh')}
            ${childCardHtml('ut')}
            <section class="fam-card">
              <div class="fam-card-head">
                ${renderAvatarHtml('me', 'md')}
                <strong>Cả nhà</strong>
              </div>
              ${this._renderStatBar('Gắn kết', st.stats.shared.gan_ket, st.stats.shared.gan_ket < 35 ? 'tone-brick' : '')}
              ${this._renderStatBar('Niềm tin Mẹ Nhi', st.stats.shared.niem_tin_me, st.stats.shared.niem_tin_me < rules.askPermissionMinTrust ? 'tone-amber' : 'tone-slate')}
              ${promiseNote}
            </section>
            <section class="fam-card">
              <div class="fam-card-head">
                ${renderAvatarHtml('ba', 'md')}
                <strong>Ba Rô</strong>
              </div>
              ${this._renderStatBar('Kiên nhẫn', st.stats.ba.kien_nhan, st.stats.ba.kien_nhan < 20 ? 'tone-brick' : '')}
              ${this._renderStatBar('Thèm game', st.stats.ba.them_game, st.stats.ba.them_game >= rules.highGameCravingThreshold ? 'tone-amber' : 'tone-slate')}
            </section>
          </div>
        </div>
      </div>
    `);

    this.modalRoot.querySelector('#btnCloseModal').addEventListener('click', () => this.closeModal());
  }

  /**
   * Hộp Điện thoại (truy cập Xin phép Mẹ / Chơi lén — không làm chơi lén nổi bật như phần thưởng).
   */
  openPhoneModal() {
    const trust = this.engine.state.stats.shared.niem_tin_me;
    const minTrust = this.engine.balance.statRules.askPermissionMinTrust;
    const canAsk = trust >= minTrust;

    this._openModal(`
      <div class="modal-card phone-sheet" role="dialog" aria-label="Điện thoại của Ba">
        <div class="modal-header">
          <div class="modal-title-group">
            ${renderAvatarHtml('ba', 'md')}
            <div>
              <h2>Điện thoại của Ba Rô</h2>
              <p class="modal-sub">Thèm game: ${this.engine.state.stats.ba.them_game} · Niềm tin Mẹ Nhi: ${trust}/${minTrust}</p>
            </div>
          </div>
          <button type="button" class="btn-close" id="btnCloseModal" aria-label="Đóng">${UI_ICONS.close}</button>
        </div>
        <div class="modal-body-scroll">
          <div class="phone-options">
            <button type="button" class="phone-option-card" id="optAskMom" ${canAsk ? '' : 'disabled'}>
              <strong>Xin phép Mẹ Nhi giải trí</strong>
              <span>${canAsk ? 'Công khai 45 phút, giảm thèm game bền vững và giữ Niềm tin Mẹ Nhi.' : `Cần Niềm tin Mẹ Nhi từ ${minTrust} trở lên để xin phép.`}</span>
            </button>
            <button type="button" class="phone-option-card sneak-opt" id="optSneakPlay">
              <strong>Chơi lén khi Mẹ Nhi đi tuần</strong>
              <span>Rủi ro bị Mẹ Nhi bắt tại trận, ảnh hưởng niềm tin và cách Cu Game, Tony nhìn Ba Rô.</span>
            </button>
          </div>
        </div>
      </div>
    `);

    this.modalRoot.querySelector('#btnCloseModal').addEventListener('click', () => this.closeModal());
    this.modalRoot.querySelector('#optAskMom')?.addEventListener('click', () => {
      this.closeModal();
      this.callbacks.onQuickAskMom();
    });
    this.modalRoot.querySelector('#optSneakPlay')?.addEventListener('click', () => {
      this.closeModal();
      this.callbacks.onToggleRealtimeSneak();
    });
  }

  /**
   * Hộp Menu (gom Lưu nhanh, Cài đặt/FBX, Âm thanh, Joystick ảo, Hướng dẫn).
   */
  openMenuModal() {
    this._openModal(`
      <div class="modal-card menu-sheet" role="dialog" aria-label="Menu trò chơi">
        <div class="modal-header">
          <h2>Menu</h2>
          <button type="button" class="btn-close" id="btnCloseModal" aria-label="Đóng">${UI_ICONS.close}</button>
        </div>
        <div class="modal-body-scroll">
          <div class="menu-list">
            <button type="button" class="menu-item-btn" id="menuQuickSave"><span>Lưu nhanh tiến trình</span></button>
            <button type="button" class="menu-item-btn" id="menuToggleJoy"><span>Cần điều khiển ảo: ${this.joystickEnabled ? 'Bật' : 'Tắt'}</span></button>
            <button type="button" class="menu-item-btn" id="menuToggleSound"><span>Âm thanh: ${this.sound.muted ? 'Tắt' : 'Bật'}</span></button>
            <button type="button" class="menu-item-btn" id="menuOpenSettings"><span>Cài đặt, Giới tính &amp; FBX</span></button>
          </div>
          <p class="modal-sub" style="margin-top:12px;">Cách chơi: chạm sàn để Ba đi lại (hoặc bật cần điều khiển ảo / dùng phím WASD), chạm nhân vật hoặc nút xanh góc phải để xử lý tình huống.</p>
        </div>
      </div>
    `);

    this.modalRoot.querySelector('#btnCloseModal').addEventListener('click', () => this.closeModal());
    this.modalRoot.querySelector('#menuQuickSave').addEventListener('click', () => {
      saveGame(this.engine);
      this.sound.playTap();
      this.showToast('Đã lưu tiến trình chơi.');
      this.closeModal();
    });
    this.modalRoot.querySelector('#menuToggleJoy').addEventListener('click', () => {
      this.setJoystickVisible(!this.joystickEnabled);
      this.sound.playTap();
      this.openMenuModal();
    });
    this.modalRoot.querySelector('#menuToggleSound').addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      const topBtn = document.getElementById('btnToggleSound');
      if (topBtn) topBtn.innerHTML = muted ? UI_ICONS.soundOff : UI_ICONS.soundOn;
      this.openMenuModal();
    });
    this.modalRoot.querySelector('#menuOpenSettings').addEventListener('click', () => {
      this.openSettingsModal();
    });
  }

  /**
   * Hộp tình huống & lựa chọn (sheet landscape 2 cột, Chi tiết tác động thu gọn mặc định).
   */
  openInteractionModal({ roomId, characterId = null }) {
    const phaseId = this.engine.currentPhase.id;
    const roomLabel = ROOM_BOUNDS[roomId]?.label || roomId;

    let situations = characterId
      ? this.engine.getMatchingSituations({ character: characterId })
      : this.engine.getMatchingSituations({ room: roomId });
    if (situations.length === 0 && characterId) {
      situations = this.engine.getMatchingSituations({ room: roomId });
    }
    const activeSituation = situations[0] || null;
    const headerCharId = activeSituation?.character || characterId || 'ba';

    let situationSectionHtml = '';
    if (activeSituation) {
      const choices = this.engine.inspectSituationChoices(activeSituation);
      const choicesHtml = choices
        .map((ch) => `
          <div class="choice-card-wrap ${ch.locked ? 'locked' : ''}">
            <button type="button" class="choice-btn" data-choice-idx="${ch.index}" ${ch.locked ? 'disabled' : ''}>
              <div class="choice-top">
                <span class="method-tag">${METHOD_NAMES[ch.method] || ch.method}</span>
                <span class="choice-time">${UI_ICONS.clock}<span>${ch.effectiveMinutes}p</span></span>
              </div>
              <div class="choice-label">${ch.label}</div>
              ${ch.locked ? `<div class="choice-lock">${ch.lockReason}</div>` : ''}
            </button>
            <details class="impact-details">
              <summary>Chi tiết tác động</summary>
              <div class="impact-list">${this._formatEffectsChips(ch.effectiveEffects)}</div>
            </details>
          </div>
        `)
        .join('');

      situationSectionHtml = `
        <div class="sit-intro">
          <h3>${applyDisplayNamesToTitle(this.engine.formatText(activeSituation.title))}</h3>
          <p class="sit-prompt">${applyDisplayNamesToTitle(this.engine.formatText(activeSituation.prompt))}</p>
        </div>
        <div class="choices-grid">${choicesHtml}</div>
      `;
    } else {
      situationSectionHtml = `<p class="empty-sit">Hiện ở ${roomLabel} chưa có tình huống mới. Ba có thể chọn việc bên dưới.</p>`;
    }

    const roomActivities = Object.entries(this.engine.balance.activities).filter(
      ([, cfg]) => cfg.room === roomId && cfg.allowedPhases.includes(phaseId)
    );
    const actsHtml = roomActivities.length > 0
      ? roomActivities
          .map(([actId, cfg]) => {
            const label = this.engine.formatText(ACTIVITY_LABELS[actId] || actId);
            return `<button type="button" class="act-btn" data-act-id="${actId}">
              <strong>${label}</strong>
              <span class="choice-time">${UI_ICONS.clock}<span>${cfg.costMinutes}p</span></span>
            </button>`;
          })
          .join('')
      : `<p class="empty-sit">Không có việc cố định ở ${roomLabel} vào buổi ${this.engine.currentPhase.label}.</p>`;

    this._openModal(`
      <div class="modal-card" role="dialog" aria-label="Tình huống tại ${roomLabel}">
        <div class="modal-header">
          <div class="modal-title-group">
            ${renderAvatarHtml(headerCharId, 'md')}
            <div>
              <h2>${roomLabel} · ${this.engine.currentPhase.label}</h2>
              <p class="modal-sub">Còn ${Math.round(this.engine.state.remainingMinutes)} phút trong buổi</p>
            </div>
          </div>
          <button type="button" class="btn-close" id="btnCloseModal" aria-label="Đóng">${UI_ICONS.close}</button>
        </div>

        <div class="modal-body-scroll">
          ${situationSectionHtml}
          <div class="act-section-title">Việc chủ động tại ${roomLabel}</div>
          <div class="act-grid">${actsHtml}</div>
        </div>
      </div>
    `);

    this.modalRoot.querySelector('#btnCloseModal').addEventListener('click', () => this.closeModal());

    if (activeSituation) {
      this.modalRoot.querySelectorAll('[data-choice-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-choice-idx'));
          const inspected = this.engine.inspectSituationChoices(activeSituation)[idx];
          this.closeModal();
          this.callbacks.onSituationChoicePicked(activeSituation.id, idx, inspected);
        });
      });
    }

    this.modalRoot.querySelectorAll('[data-act-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const actId = btn.getAttribute('data-act-id');
        this.closeModal();
        this.callbacks.onRoomActivityPicked(actId);
      });
    });
  }

  /**
   * Trang nhật ký vở ô ly cuối ngày — phân biệt lời Con đầu / Út bằng avatar, không có thắng/thua.
   */
  openEndOfDayDiaryModal(daySummary) {
    const phaseLabelMap = Object.fromEntries(
      this.engine.balance.timeSettings.phases.map((p) => [p.id, p.label])
    );

    const linesHtml = daySummary.diaryEntries
      .map((entry) => {
        const phLabel = phaseLabelMap[entry.phase] || entry.phase;
        return `<li class="diary-entry">
          ${renderAvatarHtml(entry.author, 'md')}
          <div class="diary-text-col">
            <span class="diary-author">${getDisplayName(entry.author)} · buổi ${phLabel}</span>
            <p class="diary-quote">“${entry.text}”</p>
          </div>
        </li>`;
      })
      .join('');

    const notes = [];
    if (daySummary.fulfilledPromisesCount > 0) {
      notes.push(`Ba đã giữ trọn ${daySummary.fulfilledPromisesCount} lời hứa.`);
    }
    if (daySummary.brokenPromisesCount > 0) {
      notes.push(`Ba quên ${daySummary.brokenPromisesCount} lời hứa trong ngày.`);
    }
    if (daySummary.autoDisciplineBonusApplied) {
      notes.push('Gắn kết gia đình cao: hai con tự giác học thêm.');
    }
    notes.push(
      daySummary.sleptOnTime
        ? 'Hai con đi ngủ đúng giờ, sáng mai tỉnh táo hơn.'
        : 'Tối nay đi ngủ hơi muộn, sáng mai sẽ bớt tỉnh táo.'
    );

    const protoDays = this.engine.balance.timeSettings.prototypeDays || 3;
    if (daySummary.day === protoDays) {
      notes.push('Đã đi qua 3 ngày đầu của bản mẫu.');
    }

    this._openModal(`
      <div class="modal-card notebook-card" role="dialog" aria-label="Trang nhật ký của con">
        <div class="modal-header notebook-header-bar">
          <div>
            <h2>Nhật ký cuối Ngày ${daySummary.day}</h2>
            <p class="modal-sub">Gắn kết ${daySummary.endStats.shared.gan_ket} · Niềm tin Mẹ ${daySummary.endStats.shared.niem_tin_me}</p>
          </div>
        </div>

        <div class="modal-body-scroll notebook-body">
          <ul class="diary-list">${linesHtml}</ul>
          <div class="diary-summary-box">
            ${notes.map((n) => `<p>• ${n}</p>`).join('')}
          </div>
        </div>

        <div class="modal-footer">
          <span class="footer-hint">Không có màn thắng hay thua — ngày mới lại bắt đầu.</span>
          <button type="button" class="btn-primary" id="btnStartNextDay">
            Bắt đầu ngày ${daySummary.day + 1}
          </button>
        </div>
      </div>
    `);

    this.modalRoot.querySelector('#btnStartNextDay').addEventListener('click', () => {
      this.sound.playTap();
      this.closeModal();
      this.callbacks.onConfirmNextDay();
    });
  }

  /**
   * Cài đặt: giới tính hai con, tối ưu Android, joystick ảo, lưu/đọc & chọn mô hình FBX/GLB.
   */
  openSettingsModal() {
    const gAnh = this.engine.state.genders.anh;
    const gUt = this.engine.state.genders.ut;
    const midMode = this.scene3d.midRangeMode;
    const modelQuality = this.callbacks.getModelQuality ? this.callbacks.getModelQuality() : 'mobile';

    this._openModal(`
      <div class="modal-card" role="dialog" aria-label="Cài đặt trò chơi">
        <div class="modal-header">
          <h2>Cài đặt, Giới tính &amp; FBX</h2>
          <button type="button" class="btn-close" id="btnCloseModal" aria-label="Đóng">${UI_ICONS.close}</button>
        </div>

        <div class="modal-body-scroll">
          <section class="settings-grid">
            <div class="set-group">
              <h4>Giới tính hai con</h4>
              <label class="set-row">
                <span>Cu Game (14 tuổi · mã <code>anh</code>)</span>
                <select id="selGenderAnh">
                  <option value="chua_chot" ${gAnh === 'chua_chot' ? 'selected' : ''}>Chưa chốt</option>
                  <option value="nam" ${gAnh === 'nam' ? 'selected' : ''}>Bé trai</option>
                  <option value="nu" ${gAnh === 'nu' ? 'selected' : ''}>Bé gái</option>
                </select>
              </label>
              <label class="set-row">
                <span>Tony (6 tuổi · mã <code>ut</code>)</span>
                <select id="selGenderUt">
                  <option value="chua_chot" ${gUt === 'chua_chot' ? 'selected' : ''}>Chưa chốt</option>
                  <option value="nam" ${gUt === 'nam' ? 'selected' : ''}>Bé trai</option>
                  <option value="nu" ${gUt === 'nu' ? 'selected' : ''}>Bé gái</option>
                </select>
              </label>
            </div>

            <div class="set-group">
              <h4>Điều khiển &amp; hiệu năng</h4>
              <label class="set-row">
                <span>Chất lượng nhân vật 3D</span>
                <select id="selModelQuality">
                  <option value="mobile" ${modelQuality === 'mobile' ? 'selected' : ''}>Mobile (nhẹ, khuyến nghị)</option>
                  <option value="detail" ${modelQuality === 'detail' ? 'selected' : ''}>Chi tiết cao (bản gốc)</option>
                </select>
              </label>
              <label class="set-check">
                <span>Chế độ mượt Android tầm trung</span>
                <input type="checkbox" id="chkMidRange" ${midMode ? 'checked' : ''} />
              </label>
              <label class="set-check">
                <span>Hiện cần điều khiển ảo</span>
                <input type="checkbox" id="chkJoystick" ${this.joystickEnabled ? 'checked' : ''} />
              </label>
              <div class="save-actions">
                <button type="button" class="btn-chip" id="btnSaveSlot">Lưu game</button>
                <button type="button" class="btn-chip" id="btnLoadSlot" ${hasSavedGame() ? '' : 'disabled'}>Đọc bản lưu</button>
                <button type="button" class="btn-chip danger" id="btnResetGame">Chơi lại Ngày 1</button>
              </div>
            </div>

            <div class="set-group full-span">
              <h4>Nạp mô hình 3D (.FBX / .GLB)</h4>
              <p class="modal-sub">Thay hình tạm cho từng nhân vật (hoặc điền tên tệp trong <code>Assets/Art/Models/models.json</code>).</p>
              <div class="fbx-grid">
                ${['ba', 'me', 'anh', 'ut'].map((cid) => `
                  <label class="fbx-picker">
                    <span><strong>${getDisplayName(cid)}</strong> (<code>${cid}</code>)</span>
                    <input type="file" accept=".fbx,.glb,.gltf" data-model-char="${cid}" />
                  </label>
                `).join('')}
              </div>
            </div>
          </section>
        </div>
      </div>
    `);

    this.modalRoot.querySelector('#btnCloseModal').addEventListener('click', () => this.closeModal());

    this.modalRoot.querySelector('#selGenderAnh').addEventListener('change', (e) => {
      this.engine.setChildGender('anh', e.target.value);
      this.actors.anh.setGender(e.target.value);
      this._lastHudKey = '';
      this.updateHud();
    });
    this.modalRoot.querySelector('#selGenderUt').addEventListener('change', (e) => {
      this.engine.setChildGender('ut', e.target.value);
      this.actors.ut.setGender(e.target.value);
      this._lastHudKey = '';
      this.updateHud();
    });
    this.modalRoot.querySelector('#selModelQuality').addEventListener('change', async (e) => {
      const nextQ = e.target.value;
      if (this.callbacks.onChangeModelQuality) {
        await this.callbacks.onChangeModelQuality(nextQ);
      }
    });
    this.modalRoot.querySelector('#chkMidRange').addEventListener('change', (e) => {
      this.scene3d.applyQualityMode(e.target.checked);
      this.showToast(e.target.checked ? 'Đã bật chế độ mượt.' : 'Đã bật đồ họa đầy đủ.');
    });
    this.modalRoot.querySelector('#chkJoystick').addEventListener('change', (e) => {
      this.setJoystickVisible(e.target.checked);
    });
    this.modalRoot.querySelector('#btnSaveSlot').addEventListener('click', () => {
      saveGame(this.engine);
      this.showToast('Đã lưu game thành công.');
      this.openSettingsModal();
    });
    this.modalRoot.querySelector('#btnLoadSlot').addEventListener('click', () => {
      try {
        loadGame(this.engine);
        this.actors.anh.setGender(this.engine.state.genders.anh);
        this.actors.ut.setGender(this.engine.state.genders.ut);
        this.scene3d.setPhaseLighting(this.engine.currentPhase.id);
        this.closeModal();
        this._lastHudKey = '';
        this.updateHud();
        this.showToast('Đã nạp lại bản lưu.');
      } catch (err) {
        this.showToast(`Không đọc được bản lưu: ${err.message}`, 'danger');
      }
    });
    this.modalRoot.querySelector('#btnResetGame').addEventListener('click', () => {
      this.engine.resetNewGame();
      this.scene3d.setPhaseLighting(this.engine.currentPhase.id);
      this.closeModal();
      this._lastHudKey = '';
      this.updateHud();
      this.showToast('Đã bắt đầu lại từ Sáng Ngày 1.');
    });
    this.modalRoot.querySelectorAll('[data-model-char]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const cid = inp.getAttribute('data-model-char');
        const blobUrl = URL.createObjectURL(file);
        try {
          const loaded = await this.modelRegistry.loadCustomModelFromUrl(
            blobUrl, file.name, this.actors[cid].preset.height
          );
          this.actors[cid].attachCustomModel(
            { ...loaded, quality: 'custom' },
            (oldRoot, oldMixer) => this.modelRegistry.disposeLoadedModel(oldRoot, oldMixer)
          );
          this.showToast(`Đã gắn ${file.name} cho ${this.engine.getCharacterTitle(cid)}.`);
        } catch (err) {
          this.showToast(`Không nạp được ${file.name}: ${err.message}`, 'danger');
        }
      });
    });
  }
}

export function renderFatalDataError(error) {
  const errBox = document.getElementById('fatalErrorOverlay');
  if (!errBox) return;
  errBox.classList.remove('hidden');
  errBox.innerHTML = `
    <div class="fatal-card" role="alert">
      <h2>Không thể khởi động dữ liệu trò chơi</h2>
      <p>Hệ thống phát hiện tệp JSON bị thiếu hoặc sai cấu trúc mẫu:</p>
      <pre class="fatal-detail">${error?.message || String(error)}</pre>
      <p class="modal-sub">Kiểm tra lại <code>Assets/StreamingAssets/balance.json</code> và <code>Assets/StreamingAssets/situations.json</code>.</p>
    </div>
  `;
}
