export class DataValidationError extends Error {
  constructor(fileName, fieldPath, detail) {
    super(`[Lỗi dữ liệu ${fileName}] Trường "${fieldPath}": ${detail}`);
    this.name = 'DataValidationError';
    this.fileName = fileName;
    this.fieldPath = fieldPath;
    this.detail = detail;
  }
}

function assertObject(val, fileName, fieldPath) {
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    throw new DataValidationError(fileName, fieldPath, 'Thiếu đối tượng hoặc sai kiểu dữ liệu (cần Object).');
  }
}

function assertNumber(val, fileName, fieldPath) {
  if (typeof val !== 'number' || Number.isNaN(val)) {
    throw new DataValidationError(fileName, fieldPath, 'Thiếu giá trị hoặc sai kiểu dữ liệu (cần Number).');
  }
}

function assertString(val, fileName, fieldPath) {
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new DataValidationError(fileName, fieldPath, 'Thiếu chuỗi hoặc chuỗi rỗng (cần String khác rỗng).');
  }
}

function assertArray(val, fileName, fieldPath, minLen = 1) {
  if (!Array.isArray(val) || val.length < minLen) {
    throw new DataValidationError(fileName, fieldPath, `Thiếu mảng hoặc số phần tử < ${minLen}.`);
  }
}

const REQUIRED_PHASES = ['sang', 'chieu', 'toi', 'dem'];
const REQUIRED_CHARS = ['ba', 'me', 'anh', 'ut'];
const REQUIRED_CHILD_STATS = ['no', 'tinh_tao', 'tien_bo', 'vui'];
const REQUIRED_METHODS = ['ra_lenh', 'giai_thich', 'thoa_thuan', 'lam_cung', 'nhuong_bo', 'choi_len', 'xin_phep'];

export function validateBalanceData(data, fileName = 'Assets/StreamingAssets/balance.json') {
  assertObject(data, fileName, 'root');
  assertNumber(data.schemaVersion, fileName, 'schemaVersion');

  assertObject(data.timeSettings, fileName, 'timeSettings');
  assertNumber(data.timeSettings.realMinutesPerDay, fileName, 'timeSettings.realMinutesPerDay');
  assertArray(data.timeSettings.phases, fileName, 'timeSettings.phases', 4);
  const phaseIds = data.timeSettings.phases.map((p, idx) => {
    assertObject(p, fileName, `timeSettings.phases[${idx}]`);
    assertString(p.id, fileName, `timeSettings.phases[${idx}].id`);
    assertString(p.label, fileName, `timeSettings.phases[${idx}].label`);
    assertNumber(p.ratio, fileName, `timeSettings.phases[${idx}].ratio`);
    assertNumber(p.gameHours, fileName, `timeSettings.phases[${idx}].gameHours`);
    assertNumber(p.budgetMinutes, fileName, `timeSettings.phases[${idx}].budgetMinutes`);
    return p.id;
  });
  for (const reqPhase of REQUIRED_PHASES) {
    if (!phaseIds.includes(reqPhase)) {
      throw new DataValidationError(fileName, 'timeSettings.phases', `Thiếu buổi bắt buộc "${reqPhase}".`);
    }
  }

  assertObject(data.characters, fileName, 'characters');
  for (const c of REQUIRED_CHARS) {
    assertObject(data.characters[c], fileName, `characters.${c}`);
    assertString(data.characters[c].gender, fileName, `characters.${c}.gender`);
  }

  assertObject(data.initialStats, fileName, 'initialStats');
  for (const child of ['anh', 'ut']) {
    assertObject(data.initialStats[child], fileName, `initialStats.${child}`);
    for (const st of REQUIRED_CHILD_STATS) {
      assertNumber(data.initialStats[child][st], fileName, `initialStats.${child}.${st}`);
    }
  }
  assertObject(data.initialStats.shared, fileName, 'initialStats.shared');
  assertNumber(data.initialStats.shared.gan_ket, fileName, 'initialStats.shared.gan_ket');
  assertNumber(data.initialStats.shared.niem_tin_me, fileName, 'initialStats.shared.niem_tin_me');
  assertObject(data.initialStats.ba, fileName, 'initialStats.ba');
  assertNumber(data.initialStats.ba.kien_nhan, fileName, 'initialStats.ba.kien_nhan');
  assertNumber(data.initialStats.ba.them_game, fileName, 'initialStats.ba.them_game');

  assertObject(data.hourlyDrift, fileName, 'hourlyDrift');
  for (const ph of REQUIRED_PHASES) {
    assertObject(data.hourlyDrift[ph], fileName, `hourlyDrift.${ph}`);
    assertObject(data.hourlyDrift[ph].anh, fileName, `hourlyDrift.${ph}.anh`);
    assertObject(data.hourlyDrift[ph].ut, fileName, `hourlyDrift.${ph}.ut`);
    assertObject(data.hourlyDrift[ph].ba, fileName, `hourlyDrift.${ph}.ba`);
  }

  assertObject(data.overnightRecovery, fileName, 'overnightRecovery');
  assertObject(data.overnightRecovery.onTimeSleep, fileName, 'overnightRecovery.onTimeSleep');
  assertObject(data.overnightRecovery.lateSleep, fileName, 'overnightRecovery.lateSleep');

  assertObject(data.statRules, fileName, 'statRules');
  const requiredRuleNumbers = [
    'minStat',
    'maxStat',
    'lowAlertnessThreshold',
    'lowAlertnessStudyMultiplier',
    'lowFunThreshold',
    'lowFunExtraTimeMinutes',
    'lowFunExtraPatienceCost',
    'lowHungerThreshold',
    'lowHungerPatienceMultiplier',
    'lowHungerFunPenalty',
    'neglectedChildEndOfPhaseBondingPenalty',
    'highGameCravingThreshold',
    'highGameCravingFocusMultiplier',
    'highGameCravingExtraTimeMinutes',
    'highBondingAutoDisciplineThreshold',
    'highBondingPatienceDiscount',
    'highBondingEndOfDayProgressBonus',
    'askPermissionMinTrust',
    'brokenPromiseTrustPenalty',
    'brokenPromiseBondingPenalty',
    'brokenPromiseChildFunPenalty'
  ];
  for (const key of requiredRuleNumbers) {
    assertNumber(data.statRules[key], fileName, `statRules.${key}`);
  }
  assertString(data.statRules.zeroPatienceForcedMethod, fileName, 'statRules.zeroPatienceForcedMethod');

  assertObject(data.activities, fileName, 'activities');
  assertObject(data.handlingMethods, fileName, 'handlingMethods');
  for (const m of REQUIRED_METHODS) {
    assertObject(data.handlingMethods[m], fileName, `handlingMethods.${m}`);
    assertNumber(data.handlingMethods[m].costMinutes, fileName, `handlingMethods.${m}.costMinutes`);
  }

  assertObject(data.momPatrol, fileName, 'momPatrol');
  assertNumber(data.momPatrol.walkSpeed, fileName, 'momPatrol.walkSpeed');
  assertNumber(data.momPatrol.visionRange, fileName, 'momPatrol.visionRange');
  assertNumber(data.momPatrol.visionAngleDeg, fileName, 'momPatrol.visionAngleDeg');
  assertNumber(data.momPatrol.footstepWarningRadius, fileName, 'momPatrol.footstepWarningRadius');

  assertObject(data.miniGames, fileName, 'miniGames');
  assertObject(data.miniGames.nau_mam_com, fileName, 'miniGames.nau_mam_com');
  assertArray(data.miniGames.nau_mam_com.requiredNutritionGroups, fileName, 'miniGames.nau_mam_com.requiredNutritionGroups', 1);
  assertArray(data.miniGames.nau_mam_com.ingredients, fileName, 'miniGames.nau_mam_com.ingredients', 4);

  return data;
}

export function validateSituationsData(data, fileName = 'Assets/StreamingAssets/situations.json') {
  assertObject(data, fileName, 'root');
  assertNumber(data.schemaVersion, fileName, 'schemaVersion');
  assertArray(data.allowedMethods, fileName, 'allowedMethods', 7);
  assertArray(data.situations, fileName, 'situations', 1);

  const validRooms = Array.isArray(data.allowedRooms) ? data.allowedRooms : ['bep', 'phong_ngu', 'goc_hoc', 'san'];

  data.situations.forEach((sit, idx) => {
    const base = `situations[${idx}]`;
    assertObject(sit, fileName, base);
    assertString(sit.id, fileName, `${base}.id`);
    assertArray(sit.dayRange, fileName, `${base}.dayRange`, 2);
    assertArray(sit.allowedPhases, fileName, `${base}.allowedPhases`, 1);
    assertString(sit.room, fileName, `${base}.room`);
    if (!validRooms.includes(sit.room)) {
      throw new DataValidationError(fileName, `${base}.room`, `Phòng "${sit.room}" không thuộc danh sách hợp lệ (${validRooms.join(', ')}).`);
    }
    assertString(sit.character, fileName, `${base}.character`);
    if (!REQUIRED_CHARS.includes(sit.character)) {
      throw new DataValidationError(fileName, `${base}.character`, `Mã nhân vật "${sit.character}" không hợp lệ.`);
    }
    assertString(sit.title, fileName, `${base}.title`);
    assertString(sit.prompt, fileName, `${base}.prompt`);
    assertArray(sit.choices, fileName, `${base}.choices`, 1);

    sit.choices.forEach((ch, cIdx) => {
      const cBase = `${base}.choices[${cIdx}]`;
      assertObject(ch, fileName, cBase);
      assertString(ch.method, fileName, `${cBase}.method`);
      if (!REQUIRED_METHODS.includes(ch.method)) {
        throw new DataValidationError(fileName, `${cBase}.method`, `Mã cách xử lý "${ch.method}" không đúng hồ sơ.`);
      }
      assertString(ch.label, fileName, `${cBase}.label`);
      assertNumber(ch.costMinutes, fileName, `${cBase}.costMinutes`);
      assertObject(ch.effects, fileName, `${cBase}.effects`);
      assertString(ch.diaryAuthor, fileName, `${cBase}.diaryAuthor`);
      assertString(ch.diaryLine, fileName, `${cBase}.diaryLine`);
    });
  });

  return data;
}
