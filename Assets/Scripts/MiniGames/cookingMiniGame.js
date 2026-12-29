import { FOOD_GROUP_ICONS, UI_ICONS } from '../UI/icons.js';

const GROUP_LABELS = {
  tinh_bot: 'Tinh bột',
  dam: 'Chất đạm',
  rau_cu: 'Rau củ',
  canh: 'Món canh'
};

/**
 * Mốc 6 / UI V2: Mini-game Nấu mâm cơm gia đình.
 * - Trái: mâm cơm 4–5 ô cố định với icon SVG món ăn.
 * - Phải: danh sách món cuộn gọn (2–3 cột), tap chọn/bỏ trực tiếp.
 * - Header & footer ghim cố định để nút "Dọn mâm cơm lên bàn" luôn hiện ở 844×390 và 640×360.
 * - Không canh lửa, không bấm theo nhịp, giữ nguyên quy tắc từ balance.json.
 */
export class CookingMiniGameModal {
  constructor(containerEl, engine, sound, onComplete, onCancel = null) {
    this.containerEl = containerEl;
    this.engine = engine;
    this.sound = sound;
    this.onComplete = onComplete;
    this.onCancel = onCancel;
    this.selectedIds = new Set();
    this.alreadySpentMinutes = false;
  }

  open({ alreadySpentMinutes = false } = {}) {
    this.alreadySpentMinutes = alreadySpentMinutes;
    this.selectedIds.clear();
    this.render();
    this.containerEl.classList.remove('hidden');
  }

  close() {
    this.containerEl.classList.add('hidden');
    this.containerEl.innerHTML = '';
  }

  _toggleIngredient(id) {
    const cfg = this.engine.balance.miniGames.nau_mam_com;
    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
      this.sound.playTap();
    } else if (this.selectedIds.size < cfg.maxSlots) {
      this.selectedIds.add(id);
      this.sound.playTap();
    }
    this.render();
  }

  render() {
    const cfg = this.engine.balance.miniGames.nau_mam_com;
    const chosenItems = cfg.ingredients.filter((i) => this.selectedIds.has(i.id));
    const coveredGroups = new Set(chosenItems.map((i) => i.group));
    const readyCount = this.selectedIds.size >= cfg.minSlots && this.selectedIds.size <= cfg.maxSlots;
    const allGroupsCovered = cfg.requiredNutritionGroups.every((g) => coveredGroups.has(g));
    const remainingMin = Math.max(0, cfg.minSlots - this.selectedIds.size);

    const groupPillsHtml = cfg.requiredNutritionGroups
      .map((g) => {
        const ok = coveredGroups.has(g);
        return `<span class="nutri-pill ${ok ? 'nutri-ok' : ''}">
          ${ok ? UI_ICONS.check : ''}
          <span>${GROUP_LABELS[g] || g}</span>
        </span>`;
      })
      .join('');

    const traySlotsHtml = Array.from({ length: cfg.maxSlots })
      .map((_, idx) => {
        const item = chosenItems[idx];
        if (!item) {
          return `<div class="tray-dish empty">Ô ${idx + 1}</div>`;
        }
        return `<button type="button" class="tray-dish filled" data-remove="${item.id}" aria-label="Bỏ món ${item.label}">
          <span class="tray-dish-icon">${FOOD_GROUP_ICONS[item.group] || ''}</span>
          <strong>${item.label}</strong>
        </button>`;
      })
      .join('');

    const ingredientsHtml = cfg.ingredients
      .map((ing) => {
        const active = this.selectedIds.has(ing.id);
        const disabled = !active && this.selectedIds.size >= cfg.maxSlots;
        return `<button type="button" class="ing-btn ${active ? 'selected' : ''}" data-ing="${ing.id}" ${disabled ? 'disabled' : ''}>
          <span class="ing-top">${FOOD_GROUP_ICONS[ing.group] || ''}<span>${GROUP_LABELS[ing.group] || ing.group}</span></span>
          <span class="ing-name">${ing.label}</span>
        </button>`;
      })
      .join('');

    const footerStatus = allGroupsCovered && readyCount
      ? 'Mâm cơm đã đủ 4 nhóm chất.'
      : remainingMin > 0
        ? `Chọn thêm ${remainingMin} món (đủ 4 nhóm).`
        : 'Đã đủ số món, còn thiếu nhóm chất.';

    this.containerEl.innerHTML = `
      <div class="modal-card cooking-card" role="dialog" aria-label="Nấu mâm cơm gia đình">
        <div class="modal-header">
          <div>
            <h2>Mâm cơm gia đình · ${this.selectedIds.size}/${cfg.maxSlots} món</h2>
            <p class="modal-sub">Chạm món bên phải để xếp vào mâm, chạm lại trên mâm để bỏ ra.</p>
          </div>
          ${this.alreadySpentMinutes
            ? ''
            : `<button type="button" class="btn-close" id="btnCloseCooking" aria-label="Đóng">${UI_ICONS.close}</button>`}
        </div>

        <div class="nutri-bar">${groupPillsHtml}</div>

        <div class="cooking-body">
          <div class="tray-panel">
            <div class="round-tray">${traySlotsHtml}</div>
          </div>

          <div class="ing-scroll">
            <div class="ing-grid">${ingredientsHtml}</div>
          </div>
        </div>

        <div class="modal-footer">
          <span class="footer-hint">${footerStatus}</span>
          <button type="button" class="btn-primary" id="btnServeMeal" ${readyCount ? '' : 'disabled'}>
            Dọn mâm cơm lên bàn
          </button>
        </div>
      </div>
    `;

    this.containerEl.querySelector('#btnCloseCooking')?.addEventListener('click', () => {
      if (!this.alreadySpentMinutes) {
        this.close();
        if (this.onCancel) this.onCancel();
      }
    });

    this.containerEl.querySelectorAll('[data-ing]').forEach((btn) => {
      btn.addEventListener('click', () => this._toggleIngredient(btn.getAttribute('data-ing')));
    });

    this.containerEl.querySelectorAll('[data-remove]').forEach((btn) => {
      btn.addEventListener('click', () => this._toggleIngredient(btn.getAttribute('data-remove')));
    });

    this.containerEl.querySelector('#btnServeMeal')?.addEventListener('click', () => {
      const result = this.engine.completeCookingMiniGame(Array.from(this.selectedIds), {
        alreadySpentMinutes: this.alreadySpentMinutes
      });
      this.sound.playSuccess();
      this.close();
      if (this.onComplete) this.onComplete(result);
    });
  }
}
