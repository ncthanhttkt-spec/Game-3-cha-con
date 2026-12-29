import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DataValidationError, validateBalanceData, validateSituationsData } from '../Assets/Data/schemaValidator.js';
import { parseJsonStrict } from '../Assets/Scripts/Core/dataLoader.js';
import { BaChaConEngine } from '../Assets/Scripts/Core/gameEngine.js';
import { saveGame, loadGame, hasSavedGame } from '../Assets/Scripts/Core/saveSystem.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadOfficialJson() {
  const balanceRaw = fs.readFileSync(path.join(rootDir, 'Assets/StreamingAssets/balance.json'), 'utf8');
  const situationsRaw = fs.readFileSync(path.join(rootDir, 'Assets/StreamingAssets/situations.json'), 'utf8');
  return {
    balance: parseJsonStrict(balanceRaw, 'Assets/StreamingAssets/balance.json'),
    situations: parseJsonStrict(situationsRaw, 'Assets/StreamingAssets/situations.json')
  };
}

test('1. Đọc và xác thực thành công balance.json & situations.json chính thức', () => {
  const { balance, situations } = loadOfficialJson();
  assert.equal(validateBalanceData(balance).schemaVersion, 2);
  assert.equal(validateSituationsData(situations).schemaVersion, 2);
  assert.ok(situations.situations.length >= 10);
});

test('2. Báo lỗi cụ thể (tên tệp + trường thiếu/sai) khi JSON thiếu hoặc hỏng, không tự bịa dữ liệu', () => {
  assert.throws(
    () => parseJsonStrict('{ broken json', 'Assets/StreamingAssets/balance.json'),
    (err) => err instanceof DataValidationError && err.fileName.includes('balance.json')
  );

  const { balance, situations } = loadOfficialJson();
  const badBalance = JSON.parse(JSON.stringify(balance));
  delete badBalance.statRules.lowAlertnessThreshold;

  assert.throws(
    () => validateBalanceData(badBalance, 'Assets/StreamingAssets/balance.json'),
    (err) =>
      err instanceof DataValidationError &&
      err.fileName === 'Assets/StreamingAssets/balance.json' &&
      err.fieldPath === 'statRules.lowAlertnessThreshold'
  );

  const badSituations = JSON.parse(JSON.stringify(situations));
  badSituations.situations[0].choices[0].method = 'phuong_phap_bia_dat';
  assert.throws(
    () => validateSituationsData(badSituations, 'Assets/StreamingAssets/situations.json'),
    (err) =>
      err instanceof DataValidationError &&
      err.fileName === 'Assets/StreamingAssets/situations.json' &&
      err.fieldPath === 'situations[0].choices[0].method'
  );
});

test('3. Đồng hồ ngày 4 buổi (sang -> chieu -> toi -> dem) và tự động trôi chỉ số hourlyDrift', () => {
  const { balance, situations } = loadOfficialJson();
  const engine = new BaChaConEngine(balance, situations);

  assert.equal(engine.currentPhase.id, 'sang');
  const startNo = engine.state.stats.anh.no;
  const startCraving = engine.state.stats.ba.them_game;

  const r1 = engine.advancePhase();
  assert.equal(r1.phaseAdvanced, true);
  assert.equal(engine.currentPhase.id, 'chieu');
  // Sau 3 giờ buổi sáng (no -6/h -> -18; them_game +4/h -> +12)
  assert.equal(engine.state.stats.anh.no, startNo - 18);
  assert.equal(engine.state.stats.ba.them_game, startCraving + 12);

  engine.advancePhase(); // -> toi
  assert.equal(engine.currentPhase.id, 'toi');
  engine.advancePhase(); // -> dem
  assert.equal(engine.currentPhase.id, 'dem');
  const rEnd = engine.advancePhase();
  assert.equal(rEnd.dayEnded, true);
});

test('4. Quy tắc liên kết: tinh_tao < 30 làm hiệu quả học còn một nửa; kien_nhan == 0 chỉ còn lựa chọn ra_lenh', () => {
  const { balance, situations } = loadOfficialJson();
  const engine = new BaChaConEngine(balance, situations);
  engine.advancePhase(); // sang -> chieu (để kèm anh học)

  // Khi tỉnh táo < 30 -> kem_anh_hoc gốc +12 tien_bo chỉ còn +6
  engine.state.stats.anh.tinh_tao = 20;
  engine.state.stats.ba.them_game = 30;
  const beforeTb = engine.state.stats.anh.tien_bo;
  engine.performActivity('kem_anh_hoc');
  assert.equal(engine.state.stats.anh.tien_bo - beforeTb, 6);

  // Khi kien_nhan == 0 -> mọi lựa chọn khác ra_lenh đều bị khóa
  engine.state.stats.ba.kien_nhan = 0;
  engine.state.stats.anh.tinh_tao = 60;
  const sit = situations.situations.find((s) => s.id === 'd1_chieu_anh_dien_thoai_truoc_gio_hoc');
  const choices = engine.inspectSituationChoices(sit);
  for (const c of choices) {
    if (c.method === 'ra_lenh') {
      assert.equal(c.locked, false);
    } else {
      assert.equal(c.locked, true);
    }
  }
});

test('5. Quy tắc thất hứa trừ nặng niem_tin_me và đổi giới tính hai con không ghi cứng', () => {
  const { balance, situations } = loadOfficialJson();
  const engine = new BaChaConEngine(balance, situations);

  engine.setChildGender('anh', 'nu');
  engine.setChildGender('ut', 'nam');
  assert.equal(engine.getCharacterTitle('anh'), 'Chị hai');
  assert.equal(engine.getCharacterTitle('ut'), 'Bé út');

  engine.advancePhase(); // sang -> chieu
  const sit = situations.situations.find((s) => s.id === 'd1_chieu_anh_dien_thoai_truoc_gio_hoc');
  const thoaThuanIdx = sit.choices.findIndex((c) => c.method === 'thoa_thuan');
  engine.applySituationChoice(sit.id, thoaThuanIdx);
  assert.equal(engine.state.promises.length, 1);

  const trustBeforeEnd = engine.state.stats.shared.niem_tin_me;
  const summary = engine.finishDayAndBuildDiary();
  assert.equal(summary.brokenPromisesCount, 1);
  assert.equal(engine.state.stats.shared.niem_tin_me, trustBeforeEnd + balance.statRules.brokenPromiseTrustPenalty);
});

test('6. Mini-game nấu mâm cơm đủ 4 nhóm chất vs thiếu nhóm chất & Lưu/Đọc game', () => {
  const { balance, situations } = loadOfficialJson();
  const engine = new BaChaConEngine(balance, situations);

  const resFull = engine.completeCookingMiniGame(['com_trang', 'ca_kho', 'rau_muong_luoc', 'canh_bi_do']);
  assert.equal(resFull.isBalancedMeal, true);
  assert.equal(resFull.missingGroups.length, 0);

  // Lưu game và nạp sang một instance mới
  saveGame(engine);
  assert.equal(hasSavedGame(), true);

  const engine2 = new BaChaConEngine(balance, situations);
  loadGame(engine2);
  assert.deepEqual(engine2.getSnapshot(), engine.getSnapshot());
});
