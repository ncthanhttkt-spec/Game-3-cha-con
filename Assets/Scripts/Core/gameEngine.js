import { validateBalanceData, validateSituationsData } from '../../Data/schemaValidator.js';

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export class BaChaConEngine {
  constructor(balanceData, situationsData, rng = Math.random) {
    this.balance = validateBalanceData(balanceData);
    this.situationsDoc = validateSituationsData(situationsData);
    this.rng = rng;
    this.resetNewGame();
  }

  resetNewGame() {
    const firstPhase = this.balance.timeSettings.phases[0];
    this.state = {
      day: 1,
      phaseIndex: 0,
      remainingMinutes: firstPhase.budgetMinutes,
      unappliedDriftMinutes: firstPhase.budgetMinutes,
      phaseRealElapsedSec: 0,
      stats: deepClone(this.balance.initialStats),
      genders: {
        anh: this.balance.characters.anh.gender,
        ut: this.balance.characters.ut.gender
      },
      promises: [],
      diaryEntries: [],
      completedSituationIdsToday: [],
      sleptOnTimeToday: false,
      historyDays: [],
      flags: {
        baSneakedCount: 0,
        baCaughtCount: 0
      }
    };
    this._clampAllStats();
    return this.getSnapshot();
  }

  get currentPhase() {
    return this.balance.timeSettings.phases[this.state.phaseIndex];
  }

  getPhaseRealDurationSeconds(phaseIndex = this.state.phaseIndex) {
    const phase = this.balance.timeSettings.phases[phaseIndex];
    return this.balance.timeSettings.realMinutesPerDay * 60 * phase.ratio;
  }

  setChildGender(childId, gender) {
    if (childId !== 'anh' && childId !== 'ut') {
      throw new Error(`Chỉ hỗ trợ đổi giới tính cho "anh" hoặc "ut" (nhận "${childId}").`);
    }
    if (!['nam', 'nu', 'chua_chot'].includes(gender)) {
      throw new Error(`Giới tính "${gender}" không hợp lệ.`);
    }
    this.state.genders[childId] = gender;
  }

  getCharacterTitle(charId) {
    const cfg = this.balance.characters[charId];
    if (!cfg) return charId;
    if ((charId === 'anh' || charId === 'ut') && cfg.roleTitles) {
      const g = this.state.genders[charId] || cfg.gender;
      return cfg.roleTitles[g] || cfg.displayName || charId;
    }
    return cfg.displayName || charId;
  }

  formatText(template) {
    if (typeof template !== 'string') return '';
    return template
      .replaceAll('{anh}', this.getCharacterTitle('anh'))
      .replaceAll('{ut}', this.getCharacterTitle('ut'))
      .replaceAll('{ba}', this.getCharacterTitle('ba'))
      .replaceAll('{me}', this.getCharacterTitle('me'));
  }

  clampStat(value) {
    const { minStat, maxStat } = this.balance.statRules;
    return Math.max(minStat, Math.min(maxStat, Math.round(value)));
  }

  _clampAllStats() {
    for (const group of ['anh', 'ut', 'shared', 'ba']) {
      for (const k of Object.keys(this.state.stats[group])) {
        this.state.stats[group][k] = this.clampStat(this.state.stats[group][k]);
      }
    }
  }

  getStatByPath(path) {
    const [group, key] = path.split('.');
    return this.state.stats?.[group]?.[key];
  }

  _addStatDelta(path, delta) {
    const [group, key] = path.split('.');
    if (this.state.stats[group] && typeof this.state.stats[group][key] === 'number') {
      this.state.stats[group][key] = this.clampStat(this.state.stats[group][key] + delta);
    }
  }

  /**
   * Áp dụng tốc độ thay đổi tự nhiên (hourlyDrift) tương ứng với số phút ngân sách tiêu thụ trong buổi hiện tại.
   */
  _applyProportionalDrift(minutesToApply) {
    const actualMinutes = Math.max(0, Math.min(minutesToApply, this.state.unappliedDriftMinutes));
    if (actualMinutes <= 0) return;

    const phase = this.currentPhase;
    const hours = (actualMinutes / phase.budgetMinutes) * phase.gameHours;
    const drift = this.balance.hourlyDrift[phase.id];

    for (const group of ['anh', 'ut', 'ba']) {
      const groupDrift = drift[group];
      if (!groupDrift) continue;
      for (const [stat, ratePerHour] of Object.entries(groupDrift)) {
        this._addStatDelta(`${group}.${stat}`, ratePerHour * hours);
      }
    }
    this.state.unappliedDriftMinutes -= actualMinutes;
  }

  /**
   * Cập nhật đồng hồ thời gian thực (mỗi khung hình trong cảnh 3D).
   * Tự động trôi ngân sách phút của buổi và chuyển buổi khi hết giờ.
   */
  tickRealSeconds(deltaSeconds) {
    if (deltaSeconds <= 0) return { phaseAdvanced: false, dayEnded: false };
    const phaseDurationSec = this.getPhaseRealDurationSeconds();
    const phase = this.currentPhase;
    const minutesEquivalent = (deltaSeconds / phaseDurationSec) * phase.budgetMinutes;

    this.state.phaseRealElapsedSec += deltaSeconds;
    this._applyProportionalDrift(minutesEquivalent);
    this.state.remainingMinutes = Math.max(0, this.state.remainingMinutes - minutesEquivalent);

    if (this.state.remainingMinutes <= 0.01) {
      return this.advancePhase();
    }
    return { phaseAdvanced: false, dayEnded: false };
  }

  spendMinutes(minutes) {
    const spent = Math.max(0, minutes);
    this._applyProportionalDrift(Math.min(spent, this.state.remainingMinutes));
    this.state.remainingMinutes = Math.max(0, this.state.remainingMinutes - spent);
  }

  _applyEndOfPhaseRules() {
    const rules = this.balance.statRules;
    for (const child of ['anh', 'ut']) {
      const cStats = this.state.stats[child];
      if (cStats.no < rules.lowHungerThreshold || cStats.vui < rules.lowFunThreshold) {
        this._addStatDelta('shared.gan_ket', rules.neglectedChildEndOfPhaseBondingPenalty);
      }
    }
  }

  advancePhase() {
    // Áp nốt phần drift còn lại của buổi nếu người chơi qua buổi sớm (chống đứng yên né tụt chỉ số)
    if (this.state.unappliedDriftMinutes > 0) {
      this._applyProportionalDrift(this.state.unappliedDriftMinutes);
    }
    this._applyEndOfPhaseRules();

    if (this.state.phaseIndex < this.balance.timeSettings.phases.length - 1) {
      this.state.phaseIndex += 1;
      const nextPhase = this.currentPhase;
      this.state.remainingMinutes = nextPhase.budgetMinutes;
      this.state.unappliedDriftMinutes = nextPhase.budgetMinutes;
      this.state.phaseRealElapsedSec = 0;
      return { phaseAdvanced: true, dayEnded: false, newPhase: nextPhase.id };
    }

    return { phaseAdvanced: false, dayEnded: true };
  }

  evaluateCondition(cond) {
    if (!cond) return true;
    const targetGroup = this.state.stats[cond.target];
    if (!targetGroup) return true;
    const val = targetGroup[cond.stat];
    if (typeof val !== 'number') return true;
    switch (cond.op) {
      case '<': return val < cond.value;
      case '<=': return val <= cond.value;
      case '>': return val > cond.value;
      case '>=': return val >= cond.value;
      case '==': return val === cond.value;
      default: return true;
    }
  }

  getMatchingSituations({ room = null, character = null } = {}) {
    const phaseId = this.currentPhase.id;
    const day = this.state.day;
    return this.situationsDoc.situations.filter((sit) => {
      if (this.state.completedSituationIdsToday.includes(sit.id)) return false;
      if (day < sit.dayRange[0] || day > sit.dayRange[1]) return false;
      if (!sit.allowedPhases.includes(phaseId)) return false;
      if (room && sit.room !== room) return false;
      if (character && sit.character !== character) return false;
      return this.evaluateCondition(sit.condition);
    });
  }

  /**
   * Kiểm tra từng lựa chọn có được mở khóa không (quy tắc kien_nhan == 0 chỉ còn ra_lenh, xin_phep cần niem_tin_me).
   */
  inspectSituationChoices(situation) {
    const rules = this.balance.statRules;
    const zeroPatience = this.state.stats.ba.kien_nhan <= rules.minStat;

    return situation.choices.map((choice, index) => {
      let locked = false;
      let lockReason = '';

      if (zeroPatience && choice.method !== rules.zeroPatienceForcedMethod) {
        locked = true;
        lockReason = `Kiên nhẫn của Ba đã cạn (= ${rules.minStat}), chỉ còn lựa chọn quát (${rules.zeroPatienceForcedMethod}).`;
      } else if (choice.method === 'xin_phep' || typeof choice.requiresMinTrust === 'number') {
        const minTrust = choice.requiresMinTrust ?? rules.askPermissionMinTrust;
        if (this.state.stats.shared.niem_tin_me < minTrust) {
          locked = true;
          lockReason = `Cần Niềm tin của Mẹ >= ${minTrust} mới xin phép được (hiện tại: ${this.state.stats.shared.niem_tin_me}).`;
        }
      }

      const computed = this._computeAdjustedOutcome({
        baseMinutes: choice.costMinutes,
        rawEffects: choice.effects,
        targetCharacter: situation.character,
        method: choice.method
      });

      return {
        index,
        method: choice.method,
        label: this.formatText(choice.label),
        baseMinutes: choice.costMinutes,
        effectiveMinutes: computed.effectiveMinutes,
        effectiveEffects: computed.effectiveEffects,
        createsPromiseTag: choice.createsPromiseTag || null,
        launchesMiniGame: choice.launchesMiniGame || null,
        triggersSneakCheck: Boolean(choice.triggersSneakCheck),
        locked,
        lockReason
      };
    });
  }

  /**
   * Áp dụng toàn bộ quy tắc liên kết chỉ số từ balance.statRules:
   * - tinh_tao < 30 -> tien_bo tăng còn một nửa (x0.5)
   * - vui < 30 -> trì hoãn (+20 phút, +6 hao kiên nhẫn)
   * - no < 30 -> đói dễ cáu (hao kiên nhẫn x1.5, vui -5) khi hành động không cho ăn
   * - them_game >= 70 -> Ba mất tập trung (tien_bo & gan_ket dương x0.7, +15 phút)
   * - gan_ket >= 75 -> con tự giác (giảm 3 hao kiên nhẫn khi giai_thich / thoa_thuan)
   */
  _computeAdjustedOutcome({ baseMinutes, rawEffects, targetCharacter, method = null }) {
    const rules = this.balance.statRules;
    const effects = deepClone(rawEffects);
    let effectiveMinutes = baseMinutes;

    const isChildTarget = targetCharacter === 'anh' || targetCharacter === 'ut';
    const childStats = isChildTarget ? this.state.stats[targetCharacter] : null;
    const feedsChild = isChildTarget && (effects[`${targetCharacter}.no`] || 0) > 0;
    const cheersChild = isChildTarget && (effects[`${targetCharacter}.vui`] || 0) >= 8 && (effects[`${targetCharacter}.tien_bo`] || 0) <= 0;

    // 1. tinh_tao < 30 -> học còn một nửa hiệu quả
    for (const child of ['anh', 'ut']) {
      const tbKey = `${child}.tien_bo`;
      if ((effects[tbKey] || 0) > 0 && this.state.stats[child].tinh_tao < rules.lowAlertnessThreshold) {
        effects[tbKey] = Math.round(effects[tbKey] * rules.lowAlertnessStudyMultiplier);
      }
    }

    // 2. them_game >= 70 -> Ba mất tập trung
    if (this.state.stats.ba.them_game >= rules.highGameCravingThreshold && method !== 'xin_phep' && method !== 'choi_len') {
      effectiveMinutes += rules.highGameCravingExtraTimeMinutes;
      for (const k of ['anh.tien_bo', 'ut.tien_bo', 'shared.gan_ket']) {
        if ((effects[k] || 0) > 0) {
          effects[k] = Math.round(effects[k] * rules.highGameCravingFocusMultiplier);
        }
      }
    }

    // 3. vui < 30 -> con trì hoãn, phản ứng
    if (isChildTarget && childStats.vui < rules.lowFunThreshold && !cheersChild) {
      effectiveMinutes += rules.lowFunExtraTimeMinutes;
      effects['ba.kien_nhan'] = (effects['ba.kien_nhan'] || 0) - rules.lowFunExtraPatienceCost;
    }

    // 4. no < 30 -> đói dễ cáu
    if (isChildTarget && childStats.no < rules.lowHungerThreshold && !feedsChild) {
      if ((effects['ba.kien_nhan'] || 0) < 0) {
        effects['ba.kien_nhan'] = Math.round(effects['ba.kien_nhan'] * rules.lowHungerPatienceMultiplier);
      }
      effects[`${targetCharacter}.vui`] = (effects[`${targetCharacter}.vui`] || 0) + rules.lowHungerFunPenalty;
    }

    // 5. gan_ket >= 75 -> con tự giác, giảm hao kiên nhẫn khi giải thích / thỏa thuận
    if (
      this.state.stats.shared.gan_ket >= rules.highBondingAutoDisciplineThreshold &&
      (method === 'giai_thich' || method === 'thoa_thuan') &&
      (effects['ba.kien_nhan'] || 0) < 0
    ) {
      effects['ba.kien_nhan'] = Math.min(0, effects['ba.kien_nhan'] + rules.highBondingPatienceDiscount);
    }

    return { effectiveMinutes, effectiveEffects: effects };
  }

  _applyEffectsMap(effectsMap) {
    for (const [path, delta] of Object.entries(effectsMap)) {
      this._addStatDelta(path, delta);
    }
  }

  applySituationChoice(situationId, choiceIndex, options = {}) {
    const situation = this.situationsDoc.situations.find((s) => s.id === situationId);
    if (!situation) {
      throw new Error(`Không tìm thấy tình huống "${situationId}".`);
    }
    const inspected = this.inspectSituationChoices(situation)[choiceIndex];
    if (!inspected) {
      throw new Error(`Chỉ mục lựa chọn ${choiceIndex} không hợp lệ cho tình huống "${situationId}".`);
    }
    if (inspected.locked) {
      throw new Error(`Lựa chọn đang bị khóa: ${inspected.lockReason}`);
    }

    const rawChoice = situation.choices[choiceIndex];
    let caughtByMom = false;
    let appliedEffects = inspected.effectiveEffects;

    if (rawChoice.method === 'choi_len' || rawChoice.triggersSneakCheck) {
      this.state.flags.baSneakedCount += 1;
      const methodCfg = this.balance.handlingMethods.choi_len;
      const catchProb = options.nearMom ? methodCfg.nearMomCatchProbability : methodCfg.baseCatchProbability;
      caughtByMom = typeof options.forceCaught === 'boolean' ? options.forceCaught : this.rng() < catchProb;
      if (caughtByMom) {
        this.state.flags.baCaughtCount += 1;
        appliedEffects = deepClone(rawChoice.caughtEffects || methodCfg.caughtEffects);
      }
    }

    // Nếu lựa chọn mở mini-game nấu mâm cơm thì dành phần cộng chỉ số bữa ăn cho kết quả mini-game
    if (rawChoice.launchesMiniGame === 'nau_mam_com' && options.deferMiniGameEffects) {
      this.spendMinutes(inspected.effectiveMinutes);
    } else {
      this.spendMinutes(inspected.effectiveMinutes);
      this._applyEffectsMap(appliedEffects);
    }

    if (rawChoice.createsPromiseTag) {
      this.state.promises.push({
        tag: rawChoice.createsPromiseTag,
        character: situation.character === 'ut' ? 'ut' : 'anh',
        sourceSituationId: situation.id,
        fulfilled: false
      });
    }

    if (rawChoice.fulfillsPromiseTag) {
      this._fulfillPromisesByTag(rawChoice.fulfillsPromiseTag);
    }

    if (situation.room === 'phong_ngu' && this.currentPhase.id === 'dem' && rawChoice.method !== 'nhuong_bo') {
      this.state.sleptOnTimeToday = true;
    }

    this.state.completedSituationIdsToday.push(situation.id);

    const diaryEntry = {
      day: this.state.day,
      phase: this.currentPhase.id,
      author: rawChoice.diaryAuthor,
      authorTitle: this.getCharacterTitle(rawChoice.diaryAuthor),
      method: rawChoice.method,
      caughtByMom,
      text: this.formatText(rawChoice.diaryLine)
    };
    this.state.diaryEntries.push(diaryEntry);

    return {
      situationId,
      method: rawChoice.method,
      caughtByMom,
      launchesMiniGame: rawChoice.launchesMiniGame || null,
      spentMinutes: inspected.effectiveMinutes,
      appliedEffects,
      diaryEntry
    };
  }

  _fulfillPromisesByTag(tag) {
    let count = 0;
    for (const p of this.state.promises) {
      if (p.tag === tag && !p.fulfilled) {
        p.fulfilled = true;
        count += 1;
      }
    }
    return count;
  }

  performActivity(activityId) {
    const act = this.balance.activities[activityId];
    if (!act) {
      throw new Error(`Không tìm thấy hoạt động "${activityId}" trong balance.json.`);
    }
    const phaseId = this.currentPhase.id;
    if (!act.allowedPhases.includes(phaseId)) {
      throw new Error(`Hoạt động "${activityId}" không mở vào buổi "${phaseId}".`);
    }

    const targetCharacter = activityId === 'kem_anh_hoc' ? 'anh' : activityId === 'cung_ut_kham_pha' ? 'ut' : null;
    const computed = this._computeAdjustedOutcome({
      baseMinutes: act.costMinutes,
      rawEffects: act.effects,
      targetCharacter,
      method: null
    });

    this.spendMinutes(computed.effectiveMinutes);
    this._applyEffectsMap(computed.effectiveEffects);

    let fulfilledPromises = 0;
    if (act.fulfillsPromiseTag) {
      fulfilledPromises = this._fulfillPromisesByTag(act.fulfillsPromiseTag);
    }

    if (activityId === 'do_con_ngu' && phaseId === 'dem') {
      this.state.sleptOnTimeToday = true;
    }

    return {
      activityId,
      spentMinutes: computed.effectiveMinutes,
      appliedEffects: computed.effectiveEffects,
      fulfilledPromises
    };
  }

  /**
   * Hành động Chơi lén hoặc Xin phép trực tiếp trên cảnh 3D (Mốc 5).
   */
  performDirectHandling(method, { caughtByMom = false, nearMom = false } = {}) {
    const rules = this.balance.statRules;
    if (method === 'xin_phep') {
      const cfg = this.balance.handlingMethods.xin_phep;
      const minTrust = cfg.requiresMinTrust ?? rules.askPermissionMinTrust;
      if (this.state.stats.shared.niem_tin_me < minTrust) {
        throw new Error(`Niềm tin của Mẹ (${this.state.stats.shared.niem_tin_me}) chưa đủ ${minTrust} để xin phép.`);
      }
      this.spendMinutes(cfg.costMinutes);
      this._applyEffectsMap(cfg.defaultEffects);
      this._addStatDelta('ba.kien_nhan', -cfg.patienceCost);
      const entry = {
        day: this.state.day,
        phase: this.currentPhase.id,
        author: 'anh',
        authorTitle: this.getCharacterTitle('anh'),
        method: 'xin_phep',
        caughtByMom: false,
        text: 'Ba hỏi ý Mẹ đàng hoàng rồi mới ngồi nghỉ giải trí đúng giờ hẹn.'
      };
      this.state.diaryEntries.push(entry);
      return { method: 'xin_phep', caughtByMom: false, diaryEntry: entry };
    }

    if (method === 'choi_len') {
      const cfg = this.balance.handlingMethods.choi_len;
      this.state.flags.baSneakedCount += 1;
      const prob = nearMom ? cfg.nearMomCatchProbability : cfg.baseCatchProbability;
      const isCaught = caughtByMom || this.rng() < prob;
      this.spendMinutes(cfg.costMinutes);
      if (isCaught) {
        this.state.flags.baCaughtCount += 1;
        this._applyEffectsMap(cfg.caughtEffects);
      } else {
        this._applyEffectsMap(cfg.uncaughtEffects);
        this._addStatDelta('ba.kien_nhan', -cfg.patienceCost);
      }
      const entry = {
        day: this.state.day,
        phase: this.currentPhase.id,
        author: 'ut',
        authorTitle: this.getCharacterTitle('ut'),
        method: 'choi_len',
        caughtByMom: isCaught,
        text: isCaught
          ? 'Ba đang lén bấm game thì Mẹ đi tuần bắt gặp tại trận, Ba giật mình đánh rơi cả máy!'
          : 'Con thấy Ba lén nhìn quanh rồi bấm điện thoại giấu sau lưng khi Mẹ đi qua.'
      };
      this.state.diaryEntries.push(entry);
      return { method: 'choi_len', caughtByMom: isCaught, diaryEntry: entry };
    }

    throw new Error(`Phương thức trực tiếp "${method}" không được hỗ trợ.`);
  }

  /**
   * Mini-game nấu mâm cơm (Mốc 6): chọn nguyên liệu cho đủ 4 nhóm chất, không canh lửa, không bấm theo nhịp.
   */
  completeCookingMiniGame(selectedIngredientIds, { alreadySpentMinutes = false } = {}) {
    const mg = this.balance.miniGames.nau_mam_com;
    const act = this.balance.activities.nau_mam_com;

    if (!Array.isArray(selectedIngredientIds) || selectedIngredientIds.length < mg.minSlots || selectedIngredientIds.length > mg.maxSlots) {
      throw new Error(`Cần chọn từ ${mg.minSlots} đến ${mg.maxSlots} món cho mâm cơm.`);
    }

    const catalog = new Map(mg.ingredients.map((i) => [i.id, i]));
    const coveredGroups = new Set();
    const chosenItems = [];

    for (const id of selectedIngredientIds) {
      const item = catalog.get(id);
      if (!item) {
        throw new Error(`Nguyên liệu "${id}" không tồn tại trong balance.json.`);
      }
      chosenItems.push(item);
      coveredGroups.add(item.group);
    }

    const missingGroups = mg.requiredNutritionGroups.filter((g) => !coveredGroups.has(g));
    const isBalancedMeal = missingGroups.length === 0;

    if (!alreadySpentMinutes) {
      this.spendMinutes(act.costMinutes);
    }

    const effectsToApply = isBalancedMeal ? act.effects : act.incompleteNutritionEffects;
    this._applyEffectsMap(effectsToApply);

    const mealNames = chosenItems.map((i) => i.label).join(', ');
    const diaryEntry = {
      day: this.state.day,
      phase: this.currentPhase.id,
      author: 'ut',
      authorTitle: this.getCharacterTitle('ut'),
      method: 'nau_mam_com',
      caughtByMom: false,
      text: isBalancedMeal
        ? `Mâm cơm Ba dọn có ${mealNames} đủ cả bốn nhóm chất, cả nhà ăn ngon lành!`
        : `Mâm cơm hôm nay có ${mealNames} nhưng còn thiếu nhóm chất nên Mẹ nhắc Ba bổ sung thêm.`
    };
    this.state.diaryEntries.push(diaryEntry);

    return {
      isBalancedMeal,
      coveredGroups: Array.from(coveredGroups),
      missingGroups,
      appliedEffects: deepClone(effectsToApply),
      diaryEntry
    };
  }

  /**
   * Tổng kết cuối ngày (Trang nhật ký của con) - không có màn thua.
   */
  finishDayAndBuildDiary() {
    if (this.state.unappliedDriftMinutes > 0) {
      this._applyProportionalDrift(this.state.unappliedDriftMinutes);
    }
    this._applyEndOfPhaseRules();

    const rules = this.balance.statRules;
    const brokenPromises = this.state.promises.filter((p) => !p.fulfilled);

    for (const bp of brokenPromises) {
      this._addStatDelta('shared.niem_tin_me', rules.brokenPromiseTrustPenalty);
      this._addStatDelta('shared.gan_ket', rules.brokenPromiseBondingPenalty);
      this._addStatDelta(`${bp.character}.vui`, rules.brokenPromiseChildFunPenalty);
      this.state.diaryEntries.push({
        day: this.state.day,
        phase: 'dem',
        author: bp.character,
        authorTitle: this.getCharacterTitle(bp.character),
        method: 'that_hua',
        caughtByMom: false,
        text: 'Ba hứa xong việc sẽ ra sân chơi cùng mà hết tối vẫn chẳng thấy đâu, con buồn lắm.'
      });
    }

    let autoDisciplineBonusApplied = false;
    if (this.state.stats.shared.gan_ket >= rules.highBondingAutoDisciplineThreshold) {
      this._addStatDelta('anh.tien_bo', rules.highBondingEndOfDayProgressBonus);
      this._addStatDelta('ut.tien_bo', rules.highBondingEndOfDayProgressBonus);
      autoDisciplineBonusApplied = true;
    }

    if (this.state.diaryEntries.length === 0) {
      this.state.diaryEntries.push({
        day: this.state.day,
        phase: 'dem',
        author: 'anh',
        authorTitle: this.getCharacterTitle('anh'),
        method: 'ghi_chep',
        caughtByMom: false,
        text: 'Một ngày trôi qua vèo vèo, Ba bận xoay xở đủ thứ mà chưa kịp ngồi nói chuyện nhiều với hai đứa.'
      });
    }

    const summary = {
      day: this.state.day,
      sleptOnTime: this.state.sleptOnTimeToday,
      brokenPromisesCount: brokenPromises.length,
      fulfilledPromisesCount: this.state.promises.filter((p) => p.fulfilled).length,
      autoDisciplineBonusApplied,
      diaryEntries: deepClone(this.state.diaryEntries),
      endStats: deepClone(this.state.stats)
    };

    this.state.historyDays.push(summary);
    return summary;
  }

  startNextDay() {
    const rec = this.state.sleptOnTimeToday
      ? this.balance.overnightRecovery.onTimeSleep
      : this.balance.overnightRecovery.lateSleep;

    for (const group of ['anh', 'ut', 'ba']) {
      if (!rec[group]) continue;
      for (const [stat, delta] of Object.entries(rec[group])) {
        this._addStatDelta(`${group}.${stat}`, delta);
      }
    }

    const firstPhase = this.balance.timeSettings.phases[0];
    this.state.day += 1;
    this.state.phaseIndex = 0;
    this.state.remainingMinutes = firstPhase.budgetMinutes;
    this.state.unappliedDriftMinutes = firstPhase.budgetMinutes;
    this.state.phaseRealElapsedSec = 0;
    this.state.promises = [];
    this.state.diaryEntries = [];
    this.state.completedSituationIdsToday = [];
    this.state.sleptOnTimeToday = false;

    return this.getSnapshot();
  }

  getSnapshot() {
    return deepClone(this.state);
  }

  loadSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || typeof snapshot.day !== 'number' || !snapshot.stats) {
      throw new Error('Dữ liệu lưu game không hợp lệ hoặc bị hỏng.');
    }
    this.state = deepClone(snapshot);
    this._clampAllStats();
    return this.getSnapshot();
  }
}
