const GROUP_LABELS = {
  tinh_bot: 'Tinh bột',
  dam: 'Chất đạm',
  rau_cu: 'Rau củ',
  canh: 'Món canh'
};

/**
 * Mốc 6: Mini-game Nấu mâm cơm gia đình.
 * Quy tắc: Chọn nguyên liệu (4-5 món) cho đủ 4 nhóm chất. KHÔNG canh lửa, KHÔNG bấm theo nhịp.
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

    const groupPillsHtml = cfg.requiredNutritionGroups
      .map((g) => {
        const ok = coveredGroups.has(g);
        return `<span class="nutri-pill ${ok ? 'nutri-ok' : 'nutri-missing'}">${ok ? '✓' : '○'} ${GROUP_LABELS[g] || g}</span>`;
      })
      .join('');

    const traySlotsHtml = Array.from({ length: cfg.maxSlots })
      .map((_, idx) => {
        const item = chosenItems[idx];
        if (!item) {
          return `<div class="tray-dish empty">Đĩa ${idx + 1}</div>`;
        }
        return `<button type="button" class="tray-dish filled" data-remove="${item.id}" title="Chạm để bỏ ra">
          <strong>${item.label}</strong>
          <small>${GROUP_LABELS[item.group] || item.group}</small>
        </button>`;
      })
      .join('');

    const ingredientsHtml = cfg.ingredients
      .map((ing) => {
        const active = this.selectedIds.has(ing.id);
        const disabled = !active && this.selectedIds.size >= cfg.maxSlots;
        return `<button type="button" class="ing-btn ${active ? 'selected' : ''}" data-ing="${ing.id}" ${disabled ? 'disabled' : ''}>
          <span class="ing-name">${ing.label}</span>
          <span class="ing-group">${GROUP_LABELS[ing.group] || ing.group}</span>
        </button>`;
      })
      .join('');

    this.containerEl.innerHTML = `
      <div class="modal-card cooking-card" role="dialog" aria-label="Nấu mâm cơm gia đình">
        <div class="modal-header">
          <div>
            <h2>Mâm cơm gia đình (${this.selectedIds.size}/${cfg.maxSlots} món)</h2>
            <p class="modal-sub">Chọn từ ${cfg.minSlots} đến ${cfg.maxSlots} món sao cho đủ cả 4 nhóm dinh dưỡng cho hai con.</p>
          </div>
          <button type="button" class="btn-ghost" id="btnCloseCooking">Đóng</button>
        </div>

        <div class="nutri-bar">${groupPillsHtml}</div>

        <div class="cooking-layout">
          <div class="round-tray-wrap">
            <div class="round-tray">
              ${traySlotsHtml}
            </div>
            <p class="tray-hint">${
              allGroupsCovered && readyCount
                ? 'Mâm cơm đã cân đối đủ 4 nhóm chất!'
                : `Chọn tối thiểu ${cfg.minSlots} món và phủ đủ 4 nhóm chất ở trên.`
            }</p>
          </div>

          <div class="ing-grid">
            ${ingredientsHtml}
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn-primary" id="btnServeMeal" ${readyCount ? '' : 'disabled'}>
            Dọn mâm cơm lên bàn (${readyCount ? (allGroupsCovered ? 'Đủ chất' : 'Còn thiếu nhóm chất') : `Chọn thêm ${cfg.minSlots - this.selectedIds.size} món`})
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
    if (this.alreadySpentMinutes) {
      const closeBtn = this.containerEl.querySelector('#btnCloseCooking');
      if (closeBtn) closeBtn.style.display = 'none';
    }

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
