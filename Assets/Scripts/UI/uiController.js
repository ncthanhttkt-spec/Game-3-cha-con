import { ROOM_BOUNDS } from '../Characters/navigationGraph.js';
import { saveGame, loadGame, hasSavedGame } from '../Core/saveSystem.js';

const METHOD_NAMES = {
  ra_lenh: 'Ra lệnh',
  giai_thich: 'Giải thích',
  thoa_thuan: 'Thỏa thuận (Tạo lời hứa)',
  lam_cung: 'Làm cùng con',
  nhuong_bo: 'Nhượng bộ',
  choi_len: 'Chơi lén',
  xin_phep: 'Xin phép Mẹ'
};

const ACTIVITY_LABELS = {
  bua_nhanh: 'Chuẩn bị bữa ăn nhanh cho hai con',
  nau_mam_com: 'Nấu mâm cơm gia đình (Mở Mini-game chọn món)',
  kem_anh_hoc: 'Ngồi kèm {anh} ôn bài thi',
  cung_ut_kham_pha: 'Cùng {ut} học mà chơi',
  choi_chung_ngoai_san: 'Ba cha con vận động ngoài sân (Giữ lời hứa)',
  do_con_ngu: 'Nhắc và dỗ hai con nghỉ ngơi / đi ngủ',
  phu_viec_nha: 'Phụ Mẹ dọn dẹp nhà cửa'
};

const STAT_LABELS = {
  'anh.no': 'No ({anh})',
  'anh.tinh_tao': 'Tỉnh táo ({anh})',
  'anh.tien_bo': 'Tiến bộ ({anh})',
  'anh.vui': 'Vui ({anh})',
  'ut.no': 'No ({ut})',
  'ut.tinh_tao': 'Tỉnh táo ({ut})',
  'ut.tien_bo': 'Tiến bộ ({ut})',
  'ut.vui': 'Vui ({ut})',
  'shared.gan_ket': 'Gắn kết gia đình',
  'shared.niem_tin_me': 'Niềm tin của Mẹ',
  'ba.kien_nhan': 'Kiên nhẫn của Ba',
  'ba.them_game': 'Thèm game của Ba'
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

    this.selectedTarget = { type: 'room', id: 'bep' };
    this._createNametagElements();
    this._buildHudSkeleton();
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
        this.callbacks.onCharacterTapped(id);
      });
      this.nametagsRoot.appendChild(el);
      this.nametagEls[id] = el;
    }
  }

  _buildHudSkeleton() {
    this.hudRoot.innerHTML = `
      <header class="top-bar">
        <div class="clock-cluster">
          <span class="day-badge" id="hudDayPhase">Ngày 1 · Sáng</span>
          <div class="time-meter" title="Quỹ thời gian còn lại trong buổi">
            <div class="time-fill" id="hudTimeFill"></div>
            <span class="time-label" id="hudTimeLabel">Còn 180 phút</span>
          </div>
          <span class="room-pill" id="hudCurrentRoom">Phòng: Bếp</span>
        </div>

        <div class="shared-cluster" id="hudSharedStats"></div>

        <div class="util-cluster">
          <button type="button" class="btn-chip" id="btnQuickSave">Lưu nhanh</button>
          <button type="button" class="btn-chip" id="btnToggleSound">Âm thanh: Bật</button>
          <button type="button" class="btn-chip" id="btnOpenSettings">Cài đặt & FBX</button>
        </div>
      </header>

      <div class="patrol-alert hidden" id="hudPatrolAlert"></div>

      <aside class="children-dock" id="hudChildrenDock"></aside>

      <footer class="action-dock">
        <button type="button" class="btn-action primary" id="btnContextInteract">Tương tác tại Bếp</button>
        <button type="button" class="btn-action sneak" id="btnSneakToggle">Chơi lén điện thoại</button>
        <button type="button" class="btn-action ask" id="btnAskMom">Xin phép Mẹ giải trí</button>
        <button type="button" class="btn-action next-phase" id="btnNextPhase">Qua buổi tiếp theo</button>
      </footer>
    `;

    document.getElementById('btnQuickSave').addEventListener('click', () => {
      saveGame(this.engine);
      this.sound.playTap();
      this.showToast('Đã lưu tiến trình chơi trên thiết bị.');
    });

    document.getElementById('btnToggleSound').addEventListener('click', (e) => {
      const muted = this.sound.toggleMute();
      e.currentTarget.textContent = muted ? 'Âm thanh: Tắt' : 'Âm thanh: Bật';
    });

    document.getElementById('btnOpenSettings').addEventListener('click', () => {
      this.sound.playTap();
      this.openSettingsModal();
    });

    document.getElementById('btnContextInteract').addEventListener('click', () => {
      this.sound.playTap();
      this.callbacks.onOpenRoomOrCharacterMenu();
    });

    document.getElementById('btnSneakToggle').addEventListener('click', () => {
      this.sound.playTap();
      this.callbacks.onToggleRealtimeSneak();
    });

    document.getElementById('btnAskMom').addEventListener('click', () => {
      this.sound.playTap();
      this.callbacks.onQuickAskMom();
    });

    document.getElementById('btnNextPhase').addEventListener('click', () => {
      this.sound.playTap();
      this.callbacks.onAdvancePhaseClicked();
    });
  }

  showToast(message, variant = 'normal') {
    const item = document.createElement('div');
    item.className = `toast-msg toast-${variant}`;
    item.textContent = message;
    this.toastRoot.appendChild(item);
    setTimeout(() => item.remove(), 3400);
  }

  _statPill(label, val, warnBelow = 30, invertWarnAbove = null) {
    const isWarn = invertWarnAbove !== null ? val >= invertWarnAbove : val < warnBelow;
    return `<div class="stat-pill ${isWarn ? 'stat-warn' : ''}">
      <span class="s-name">${label}</span>
      <strong class="s-val">${val}</strong>
    </div>`;
  }

  updateHud({ footstepProximity = 0 } = {}) {
    const st = this.engine.state;
    const phase = this.engine.currentPhase;
    const rules = this.engine.balance.statRules;
    const protoDays = this.engine.balance.timeSettings.prototypeDays || 3;

    document.getElementById('hudDayPhase').textContent = `Ngày ${st.day}/${protoDays} · Buổi ${phase.label}`;
    const pct = Math.max(0, Math.min(100, (st.remainingMinutes / phase.budgetMinutes) * 100));
    document.getElementById('hudTimeFill').style.width = `${pct}%`;
    document.getElementById('hudTimeLabel').textContent = `Còn ${Math.round(st.remainingMinutes)}/${phase.budgetMinutes} phút`;

    const baRoom = this.actors.ba.currentRoom;
    const roomLabel = ROOM_BOUNDS[baRoom]?.label || baRoom;
    document.getElementById('hudCurrentRoom').textContent = roomLabel;

    const unfulfilledPromises = st.promises.filter((p) => !p.fulfilled).length;
    const promiseHtml = unfulfilledPromises > 0
      ? `<div class="stat-pill stat-promise"><span>Lời hứa chờ giữ</span><strong>${unfulfilledPromises}</strong></div>`
      : '';

    document.getElementById('hudSharedStats').innerHTML = [
      this._statPill('Gắn kết', st.stats.shared.gan_ket, 35),
      this._statPill('Niềm tin Mẹ', st.stats.shared.niem_tin_me, rules.askPermissionMinTrust),
      this._statPill('Kiên nhẫn Ba', st.stats.ba.kien_nhan, 20),
      this._statPill('Thèm game', st.stats.ba.them_game, -1, rules.highGameCravingThreshold),
      promiseHtml
    ].join('');

    // Thẻ chỉ số 2 con
    const childCards = ['anh', 'ut'].map((cid) => {
      const cs = st.stats[cid];
      const title = this.engine.getCharacterTitle(cid);
      const hasSit = this.engine.getMatchingSituations({ character: cid }).length > 0;
      return `<div class="child-card" data-focus-char="${cid}">
        <div class="child-head">
          <strong>${title}</strong>
          ${hasSit ? '<span class="sit-dot">Cần Ba!</span>' : ''}
        </div>
        <div class="child-bars">
          <span class="${cs.no < rules.lowHungerThreshold ? 'low' : ''}">No ${cs.no}</span>
          <span class="${cs.tinh_tao < rules.lowAlertnessThreshold ? 'low' : ''}">Tỉnh ${cs.tinh_tao}</span>
          <span>Tiến bộ ${cs.tien_bo}</span>
          <span class="${cs.vui < rules.lowFunThreshold ? 'low' : ''}">Vui ${cs.vui}</span>
        </div>
      </div>`;
    });
    const dockEl = document.getElementById('hudChildrenDock');
    dockEl.innerHTML = childCards.join('');
    dockEl.querySelectorAll('[data-focus-char]').forEach((card) => {
      card.addEventListener('click', () => {
        this.callbacks.onCharacterTapped(card.getAttribute('data-focus-char'));
      });
    });

    // Cảnh báo tiếng bước chân Mẹ đi tuần
    const alertEl = document.getElementById('hudPatrolAlert');
    if (this.actors.ba.isSneaking) {
      alertEl.classList.remove('hidden');
      if (footstepProximity > 0.35) {
        alertEl.className = 'patrol-alert danger';
        alertEl.textContent = 'CẢNH BÁO: Tiếng bước chân Mẹ rất gần! Bấm "Giấu máy ngay" trước khi vào vùng nhìn!';
      } else {
        alertEl.className = 'patrol-alert sneak-on';
        alertEl.textContent = 'Ba đang chơi lén giảm Thèm game... Chú ý vòng sóng bước chân & vùng nhìn của Mẹ!';
      }
    } else if (footstepProximity > 0.55) {
      alertEl.className = 'patrol-alert info';
      alertEl.textContent = `Tiếng bước chân Mẹ đang đi tuần gần ${roomLabel}.`;
    } else {
      alertEl.classList.add('hidden');
    }

    // Nút hành động dưới
    const roomSitCount = this.engine.getMatchingSituations({ room: baRoom }).length;
    const btnCtx = document.getElementById('btnContextInteract');
    btnCtx.textContent = roomSitCount > 0
      ? `Xử lý tình huống tại ${roomLabel} (${roomSitCount})`
      : `Hoạt động tại ${roomLabel}`;

    const btnSneak = document.getElementById('btnSneakToggle');
    btnSneak.textContent = this.actors.ba.isSneaking ? 'Giấu máy ngay!' : 'Chơi lén điện thoại';
    btnSneak.classList.toggle('active-danger', this.actors.ba.isSneaking);

    const btnNext = document.getElementById('btnNextPhase');
    btnNext.textContent = phase.id === 'dem' ? 'Khép ngày · Nhật ký con' : 'Qua buổi tiếp theo';
  }

  updateFloatingNametags(headVecScratch) {
    for (const id of ['ba', 'me', 'anh', 'ut']) {
      const actor = this.actors[id];
      const el = this.nametagEls[id];
      actor.getHeadWorldPosition(headVecScratch);
      const scr = this.scene3d.projectToScreen(headVecScratch);
      if (!scr.visible) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'inline-flex';
      el.style.transform = `translate(-50%, -100%) translate(${Math.round(scr.x)}px, ${Math.round(scr.y)}px)`;

      const title = this.engine.getCharacterTitle(id);
      const hasSit = this.engine.getMatchingSituations({ character: id }).length > 0;
      let badge = '';
      if (id === 'ba' && actor.isSneaking) badge = ' · Đang chơi lén';
      else if (id === 'me') badge = ' · Đi tuần';
      else if (hasSit) badge = ' (!)';
      el.textContent = `${title}${badge}`;
      el.classList.toggle('has-alert', hasSit || (id === 'ba' && actor.isSneaking));
    }
  }

  _formatEffectsPreview(effectsMap) {
    return Object.entries(effectsMap)
      .map(([k, v]) => {
        const rawName = STAT_LABELS[k] || k;
        const name = this.engine.formatText(rawName);
        const sign = v > 0 ? '+' : '';
        return `<span class="eff-tag ${v >= 0 ? 'pos' : 'neg'}">${name} ${sign}${v}</span>`;
      })
      .join('');
  }

  /**
   * Hộp tương tác phòng & Tình huống (Mốc 4).
   */
  openInteractionModal({ roomId, characterId = null }) {
    this.momPatrol.paused = true;
    const phaseId = this.engine.currentPhase.id;
    const roomLabel = ROOM_BOUNDS[roomId]?.label || roomId;

    // Lọc tình huống khớp nhân vật (nếu chạm nhân vật) hoặc khớp phòng
    let situations = characterId
      ? this.engine.getMatchingSituations({ character: characterId })
      : this.engine.getMatchingSituations({ room: roomId });

    if (situations.length === 0 && characterId) {
      situations = this.engine.getMatchingSituations({ room: roomId });
    }

    const activeSituation = situations[0] || null;

    let situationSectionHtml = '';
    if (activeSituation) {
      const choices = this.engine.inspectSituationChoices(activeSituation);
      const choicesHtml = choices
        .map((ch) => {
          return `<button type="button" class="choice-btn" data-choice-idx="${ch.index}" ${ch.locked ? 'disabled' : ''}>
            <div class="choice-top">
              <span class="method-tag method-${ch.method}">${METHOD_NAMES[ch.method] || ch.method}</span>
              <span class="choice-time">Tốn ${ch.effectiveMinutes} phút</span>
            </div>
            <div class="choice-label">${ch.label}</div>
            <div class="choice-effects">${this._formatEffectsPreview(ch.effectiveEffects)}</div>
            ${ch.locked ? `<div class="choice-lock">${ch.lockReason}</div>` : ''}
          </button>`;
        })
        .join('');

      situationSectionHtml = `
        <section class="sit-box">
          <div class="sit-kicker">Tình huống với ${this.engine.getCharacterTitle(activeSituation.character)}</div>
          <h3>${this.engine.formatText(activeSituation.title)}</h3>
          <p class="sit-prompt">${this.engine.formatText(activeSituation.prompt)}</p>
          <div class="choices-list">${choicesHtml}</div>
        </section>
      `;
    } else {
      situationSectionHtml = `<p class="empty-sit">Hiện tại ở ${roomLabel} chưa phát sinh tình huống tranh luận mới trong buổi này. Ba có thể chủ động chọn việc bên dưới:</p>`;
    }

    // Các hoạt động chủ động mở ở phòng này trong buổi hiện tại
    const roomActivities = Object.entries(this.engine.balance.activities).filter(
      ([, cfg]) => cfg.room === roomId && cfg.allowedPhases.includes(phaseId)
    );

    const actsHtml = roomActivities.length > 0
      ? roomActivities
          .map(([actId, cfg]) => {
            const label = this.engine.formatText(ACTIVITY_LABELS[actId] || actId);
            return `<button type="button" class="act-btn" data-act-id="${actId}">
              <div>
                <strong>${label}</strong>
                <div class="choice-effects">${this._formatEffectsPreview(cfg.effects)}</div>
              </div>
              <span class="choice-time">${cfg.costMinutes} phút</span>
            </button>`;
          })
          .join('')
      : `<p class="empty-sit">Không có hoạt động cố định nào tại ${roomLabel} vào buổi ${this.engine.currentPhase.label}.</p>`;

    this.modalRoot.innerHTML = `
      <div class="modal-card" role="dialog">
        <div class="modal-header">
          <div>
            <h2>${roomLabel} · Buổi ${this.engine.currentPhase.label}</h2>
            <p class="modal-sub">Quỹ thời gian buổi này còn ${Math.round(this.engine.state.remainingMinutes)} phút.</p>
          </div>
          <button type="button" class="btn-ghost" id="btnCloseModal">Đóng</button>
        </div>

        ${situationSectionHtml}

        <section class="act-section">
          <h4>Việc Ba chủ động làm tại ${roomLabel}</h4>
          <div class="act-list">${actsHtml}</div>
        </section>
      </div>
    `;
    this.modalRoot.classList.remove('hidden');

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
   * Màn hình Trang nhật ký vở ô ly của con cuối ngày (Mốc 4 - không có màn thua).
   */
  openEndOfDayDiaryModal(daySummary) {
    this.momPatrol.paused = true;
    const protoDays = this.engine.balance.timeSettings.prototypeDays || 3;

    const phaseLabelMap = Object.fromEntries(
      this.engine.balance.timeSettings.phases.map((p) => [p.id, p.label])
    );
    const linesHtml = daySummary.diaryEntries
      .map((entry) => {
        const phLabel = phaseLabelMap[entry.phase] || entry.phase;
        return `<li class="diary-entry">
          <span class="diary-author">${entry.authorTitle} viết (buổi ${phLabel}):</span>
          <p>“${entry.text}”</p>
        </li>`;
      })
      .join('');

    const notes = [];
    if (daySummary.fulfilledPromisesCount > 0) {
      notes.push(`Ba đã giữ trọn ${daySummary.fulfilledPromisesCount} lời hứa hôm nay!`);
    }
    if (daySummary.brokenPromisesCount > 0) {
      notes.push(`Ba quên ${daySummary.brokenPromisesCount} lời hứa nên Niềm tin của Mẹ và niềm vui của con bị giảm mạnh.`);
    }
    if (daySummary.autoDisciplineBonusApplied) {
      notes.push('Gắn kết gia đình đạt ngưỡng cao (>= 75): hai con tự giác ôn bài, được cộng thêm Tiến bộ!');
    }
    notes.push(
      daySummary.sleptOnTime
        ? 'Hai con được đi ngủ đúng giờ, sáng mai cả nhà hồi phục sức khỏe tốt.'
        : 'Tối nay cả nhà đi ngủ hơi muộn nên sáng mai sẽ bớt tỉnh táo hơn một chút.'
    );

    const isPrototypeMilestone = daySummary.day === protoDays;

    this.modalRoot.innerHTML = `
      <div class="modal-card notebook-card" role="dialog" aria-label="Trang nhật ký của con">
        <div class="notebook-margin"></div>
        <div class="notebook-body">
          <div class="notebook-head">
            <h2>Trang nhật ký của con — Khép lại Ngày ${daySummary.day}</h2>
            <span>Gắn kết: ${daySummary.endStats.shared.gan_ket} · Niềm tin Mẹ: ${daySummary.endStats.shared.niem_tin_me}</span>
          </div>

          <ul class="diary-list">
            ${linesHtml}
          </ul>

          <div class="diary-summary-box">
            ${notes.map((n) => `<p>• ${n}</p>`).join('')}
            ${
              isPrototypeMilestone
                ? '<p class="milestone-note">Bạn đã hoàn thành trọn vẹn 3 ngày của Bản mẫu đầu tiên! Bạn có thể tiếp tục sang các ngày tiếp theo của Mùa 1 hoặc lưu game lại.</p>'
                : ''
            }
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-primary" id="btnStartNextDay">
              Ngủ ngon & Bắt đầu Ngày ${daySummary.day + 1}
            </button>
          </div>
        </div>
      </div>
    `;
    this.modalRoot.classList.remove('hidden');

    this.modalRoot.querySelector('#btnStartNextDay').addEventListener('click', () => {
      this.sound.playTap();
      this.closeModal();
      this.callbacks.onConfirmNextDay();
    });
  }

  /**
   * Hộp Cài đặt: Đổi giới tính 2 con (không ghi cứng), gắn mô hình FBX/GLB của người dùng (Mốc 7), tối ưu Android tầm trung.
   */
  openSettingsModal() {
    this.momPatrol.paused = true;
    const gAnh = this.engine.state.genders.anh;
    const gUt = this.engine.state.genders.ut;
    const midMode = this.scene3d.midRangeMode;

    this.modalRoot.innerHTML = `
      <div class="modal-card" role="dialog" aria-label="Cài đặt trò chơi">
        <div class="modal-header">
          <div>
            <h2>Cài đặt, Giới tính hai con & Mô hình 3D (.FBX / .GLB)</h2>
            <p class="modal-sub">Mọi thay đổi áp dụng ngay lập tức mà không cần khởi động lại.</p>
          </div>
          <button type="button" class="btn-ghost" id="btnCloseSettings">Đóng</button>
        </div>

        <section class="settings-grid">
          <div class="set-group">
            <h4>1. Giới tính hai con (thiết kế mở, không ghi cứng)</h4>
            <label class="set-row">
              <span>Con đầu (14 tuổi - mã <code>anh</code>):</span>
              <select id="selGenderAnh">
                <option value="chua_chot" ${gAnh === 'chua_chot' ? 'selected' : ''}>Chưa chốt (gọi "Con đầu")</option>
                <option value="nam" ${gAnh === 'nam' ? 'selected' : ''}>Con trai (gọi "Anh hai")</option>
                <option value="nu" ${gAnh === 'nu' ? 'selected' : ''}>Con gái (gọi "Chị hai")</option>
              </select>
            </label>
            <label class="set-row">
              <span>Con nhỏ (6 tuổi - mã <code>ut</code>):</span>
              <select id="selGenderUt">
                <option value="chua_chot" ${gUt === 'chua_chot' ? 'selected' : ''}>Chưa chốt (gọi "Út")</option>
                <option value="nam" ${gUt === 'nam' ? 'selected' : ''}>Bé trai (gọi "Bé út")</option>
                <option value="nu" ${gUt === 'nu' ? 'selected' : ''}>Bé gái (gọi "Bé út" - tóc ngắn ôm má)</option>
              </select>
            </label>
          </div>

      <div class="set-group">
            <h4>2. Hiệu năng cho máy Android tầm trung (Mốc 7)</h4>
            <label class="set-row">
              <span>Chế độ mượt / tiết kiệm pin (giảm bóng đổ, giới hạn phân giải 1.25x):</span>
              <input type="checkbox" id="chkMidRange" ${midMode ? 'checked' : ''} />
            </label>
            <div class="save-actions">
              <button type="button" class="btn-chip" id="btnSaveSlot">Lưu game</button>
              <button type="button" class="btn-chip" id="btnLoadSlot" ${hasSavedGame() ? '' : 'disabled'}>Đọc bản lưu</button>
              <button type="button" class="btn-chip danger" id="btnResetGame">Chơi lại từ Ngày 1</button>
            </div>
          </div>

          <div class="set-group full-span">
            <h4>3. Thay hình viên nang tạm bằng mô hình FBX / GLB của bạn (Mốc 7)</h4>
            <p class="modal-sub">Chọn tệp <code>.fbx</code> hoặc <code>.glb</code> từ máy (hoặc chép sẵn vào <code>Assets/Art/Models/</code>):</p>
            <div class="fbx-grid">
              ${['ba', 'me', 'anh', 'ut']
                .map(
                  (cid) => `<label class="fbx-picker">
                    <span>Mô hình <strong>${this.engine.getCharacterTitle(cid)}</strong> (<code>${cid}</code>)</span>
                    <input type="file" accept=".fbx,.glb,.gltf" data-model-char="${cid}" />
                  </label>`
                )
                .join('')}
            </div>
          </div>
        </section>
      </div>
    `;
    this.modalRoot.classList.remove('hidden');

    this.modalRoot.querySelector('#btnCloseSettings').addEventListener('click', () => this.closeModal());

    this.modalRoot.querySelector('#selGenderAnh').addEventListener('change', (e) => {
      const val = e.target.value;
      this.engine.setChildGender('anh', val);
      this.actors.anh.setGender(val);
      this.updateHud();
    });

    this.modalRoot.querySelector('#selGenderUt').addEventListener('change', (e) => {
      const val = e.target.value;
      this.engine.setChildGender('ut', val);
      this.actors.ut.setGender(val);
      this.updateHud();
    });

    this.modalRoot.querySelector('#chkMidRange').addEventListener('change', (e) => {
      this.scene3d.applyQualityMode(e.target.checked);
      this.showToast(e.target.checked ? 'Đã bật tối ưu cho máy Android tầm trung.' : 'Đã bật đồ họa đầy đủ.');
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
        this.showToast('Đã nạp lại bản lưu game.');
      } catch (err) {
        this.showToast(`Không đọc được bản lưu: ${err.message}`, 'danger');
      }
    });

    this.modalRoot.querySelector('#btnResetGame').addEventListener('click', () => {
      this.engine.resetNewGame();
      this.scene3d.setPhaseLighting(this.engine.currentPhase.id);
      this.closeModal();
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
            blobUrl,
            file.name,
            this.actors[cid].preset.height
          );
          this.actors[cid].attachCustomModel(loaded);
          this.showToast(`Đã gắn mô hình 3D "${file.name}" cho ${this.engine.getCharacterTitle(cid)}!`);
        } catch (err) {
          this.showToast(`Không nạp được mô hình ${file.name}: ${err.message}`, 'danger');
        }
      });
    });
  }

  closeModal() {
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
    this.momPatrol.paused = false;
  }
}

export function renderFatalDataError(error) {
  const errBox = document.getElementById('fatalErrorOverlay');
  if (!errBox) return;
  errBox.classList.remove('hidden');
  errBox.innerHTML = `
    <div class="fatal-card" role="alert">
      <h2>Không thể khởi động dữ liệu trò chơi</h2>
      <p>Hệ thống phát hiện tệp JSON bị thiếu hoặc sai cấu trúc mẫu (không tự bịa dữ liệu thay thế):</p>
      <pre class="fatal-detail">${error?.message || String(error)}</pre>
      <p class="fatal-hint">Hãy kiểm tra lại <code>Assets/StreamingAssets/balance.json</code> và <code>Assets/StreamingAssets/situations.json</code> theo mẫu trong <code>docs/</code>.</p>
    </div>
  `;
}
