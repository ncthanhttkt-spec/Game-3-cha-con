/**
 * Nguồn duy nhất cho tên hiển thị nhân vật ở tầng UI (Đợt 3).
 * Giữ nguyên toàn bộ mã nội bộ ba / me / anh / ut trong engine, save, balance.json, situations.json và models.json.
 */
export const CHARACTER_DISPLAY_NAMES = Object.freeze({
  ba: 'Ba Rô',
  me: 'Mẹ Nhi',
  anh: 'Cu Game',
  ut: 'Tony'
});

export const CHARACTER_SHORT_BADGES = Object.freeze({
  ba: 'Rô',
  me: 'Nhi',
  anh: 'CG',
  ut: 'To'
});

export const CHARACTER_ROLE_CAPTIONS = Object.freeze({
  ba: 'Ba Rô · người chơi điều khiển',
  me: 'Mẹ Nhi · quan tâm, dễ mệt',
  anh: 'Cu Game · 14 tuổi',
  ut: 'Tony · 6 tuổi'
});

export function getDisplayName(charId) {
  return CHARACTER_DISPLAY_NAMES[charId] || charId;
}

/**
 * Thay nhãn tên trung tính cũ ("Con đầu", "Út") khi hiển thị tiêu đề/nhật ký UI,
 * giữ nguyên câu xưng hô tự nhiên trong lời thoại.
 */
export function applyDisplayNamesToTitle(text) {
  if (typeof text !== 'string') return '';
  return text
    .replaceAll('Con đầu', CHARACTER_DISPLAY_NAMES.anh)
    .replaceAll('Anh hai', CHARACTER_DISPLAY_NAMES.anh)
    .replaceAll('Chị hai', CHARACTER_DISPLAY_NAMES.anh)
    .replaceAll('Bé út', CHARACTER_DISPLAY_NAMES.ut)
    .replace(/(^|[\s,.:;!?“"'(])Út(?=$|[\s,.:;!?“"')])/g, `$1${CHARACTER_DISPLAY_NAMES.ut}`);
}
