import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureRepeat(tex, rx, ry) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tạo bộ texture thủ tục cục bộ nhẹ (256/512px) theo phong cách "Mái Nhà Ấm Áp".
 * Dùng một lần lúc khởi tạo scene để tránh cấp phát lặp lại mỗi khung hình.
 */
export function createHouseTextures() {
  // 1. Gạch nền bếp màu kem ấm (256×256)
  const kCanvas = makeCanvas(256, 256);
  const kCtx = kCanvas.getContext('2d');
  kCtx.fillStyle = '#F6EAD8';
  kCtx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const shade = (x + y) % 2 === 0 ? '#F9EFE0' : '#F2E3CD';
      kCtx.fillStyle = shade;
      kCtx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
    }
  }
  kCtx.strokeStyle = '#DFCDB4';
  kCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += step) {
    kCtx.beginPath(); kCtx.moveTo(i, 0); kCtx.lineTo(i, 256); kCtx.stroke();
    kCtx.beginPath(); kCtx.moveTo(0, i); kCtx.lineTo(256, i); kCtx.stroke();
  }
  const kitchenTile = configureRepeat(new THREE.CanvasTexture(kCanvas), 3.2, 2.8);

  // 2. Gạch ốp tường bếp nhỏ (256×256)
  const bCanvas = makeCanvas(256, 256);
  const bCtx = bCanvas.getContext('2d');
  bCtx.fillStyle = '#F6EBDA';
  bCtx.fillRect(0, 0, 256, 256);
  bCtx.strokeStyle = '#E0D0B9';
  bCtx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    bCtx.beginPath(); bCtx.moveTo(i, 0); bCtx.lineTo(i, 256); bCtx.stroke();
    bCtx.beginPath(); bCtx.moveTo(0, i); bCtx.lineTo(256, i); bCtx.stroke();
  }
  const backsplashTile = configureRepeat(new THREE.CanvasTexture(bCanvas), 2.5, 1.0);

  // 3. Sàn gỗ mật ong / gỗ sồi ấm (256×256)
  const wCanvas = makeCanvas(256, 256);
  const wCtx = wCanvas.getContext('2d');
  const plankColors = ['#D8A772', '#CF9B64', '#DBA977', '#C9955E', '#D5A26B', '#CE9A63', '#D9A773', '#CC965F'];
  const plankH = 32;
  for (let i = 0; i < 8; i++) {
    wCtx.fillStyle = plankColors[i];
    wCtx.fillRect(0, i * plankH, 256, plankH);
    // Sớ gỗ dịu
    wCtx.strokeStyle = 'rgba(130, 82, 38, 0.14)';
    wCtx.lineWidth = 1.5;
    wCtx.beginPath();
    wCtx.moveTo(0, i * plankH + 10);
    wCtx.bezierCurveTo(85, i * plankH + 6, 170, i * plankH + 15, 256, i * plankH + 9);
    wCtx.stroke();
    wCtx.beginPath();
    wCtx.moveTo(0, i * plankH + 22);
    wCtx.bezierCurveTo(95, i * plankH + 26, 165, i * plankH + 18, 256, i * plankH + 23);
    wCtx.stroke();
    // Khe ghép ngang & dọc
    wCtx.strokeStyle = 'rgba(105, 65, 28, 0.22)';
    wCtx.lineWidth = 2;
    wCtx.beginPath(); wCtx.moveTo(0, i * plankH); wCtx.lineTo(256, i * plankH); wCtx.stroke();
    const seamX = ((i * 97) % 200) + 28;
    wCtx.beginPath(); wCtx.moveTo(seamX, i * plankH); wCtx.lineTo(seamX, (i + 1) * plankH); wCtx.stroke();
  }
  const oakWood = configureRepeat(new THREE.CanvasTexture(wCanvas), 2.8, 2.8);

  // 4. Cỏ sân vườn xanh dịu có loang nắng nhẹ (512×512)
  const gCanvas = makeCanvas(512, 512);
  const gCtx = gCanvas.getContext('2d');
  gCtx.fillStyle = '#89AA63';
  gCtx.fillRect(0, 0, 512, 512);
  // Mảng nắng & râm mềm
  const patches = [
    [130, 120, 140, 'rgba(174, 200, 114, 0.28)'],
    [350, 260, 155, 'rgba(165, 194, 108, 0.24)'],
    [220, 410, 120, 'rgba(92, 122, 62, 0.16)'],
    [420, 90, 110, 'rgba(90, 120, 58, 0.15)']
  ];
  for (const [cx, cy, rad, col] of patches) {
    const grd = gCtx.createRadialGradient(cx, cy, 10, cx, cy, rad);
    grd.addColorStop(0, col);
    grd.addColorStop(1, 'rgba(137, 170, 99, 0)');
    gCtx.fillStyle = grd;
    gCtx.beginPath(); gCtx.arc(cx, cy, rad, 0, Math.PI * 2); gCtx.fill();
  }
  // Chấm cỏ & hoa trắng li ti
  for (let i = 0; i < 360; i++) {
    const rx = (i * 173) % 512;
    const ry = (i * 293) % 512;
    gCtx.fillStyle = i % 2 === 0 ? 'rgba(104, 136, 68, 0.34)' : 'rgba(182, 208, 122, 0.28)';
    gCtx.fillRect(rx, ry, 3, 7);
  }
  const gardenGrass = configureRepeat(new THREE.CanvasTexture(gCanvas), 1, 1);

  // 5. Chăn kẻ caro kem - xanh sage (256×256)
  const pCanvas = makeCanvas(256, 256);
  const pCtx = pCanvas.getContext('2d');
  pCtx.fillStyle = '#F7F1E2';
  pCtx.fillRect(0, 0, 256, 256);
  const cell = 32;
  for (let i = 0; i < 256; i += cell * 2) {
    pCtx.fillStyle = 'rgba(143, 170, 132, 0.48)';
    pCtx.fillRect(i, 0, cell, 256);
    pCtx.fillRect(0, i, 256, cell);
  }
  const sagePlaid = configureRepeat(new THREE.CanvasTexture(pCanvas), 1.6, 1.8);

  // 6. Thảm dệt màu kem cát (256×256)
  const rCanvas = makeCanvas(256, 256);
  const rCtx = rCanvas.getContext('2d');
  rCtx.fillStyle = '#E6CFA8';
  rCtx.fillRect(0, 0, 256, 256);
  rCtx.strokeStyle = 'rgba(163, 128, 86, 0.22)';
  rCtx.lineWidth = 2;
  for (let y = 8; y < 256; y += 12) {
    rCtx.beginPath(); rCtx.moveTo(0, y); rCtx.lineTo(256, y); rCtx.stroke();
  }
  rCtx.strokeStyle = '#C6A67C';
  rCtx.lineWidth = 8;
  rCtx.strokeRect(10, 10, 236, 236);
  const wovenRug = configureRepeat(new THREE.CanvasTexture(rCanvas), 1, 1);

  // 7. Gạch bông gió terracotta trang trí tường sân (256×256)
  const brCanvas = makeCanvas(256, 256);
  const brCtx = brCanvas.getContext('2d');
  brCtx.fillStyle = '#C87856';
  brCtx.fillRect(0, 0, 256, 256);
  brCtx.fillStyle = '#73503C';
  for (let gy = 0; gy < 2; gy++) {
    for (let gx = 0; gx < 2; gx++) {
      const ox = gx * 128 + 64;
      const oy = gy * 128 + 64;
      brCtx.strokeStyle = '#E6AE90';
      brCtx.lineWidth = 8;
      brCtx.strokeRect(gx * 128 + 6, gy * 128 + 6, 116, 116);
      // Họa tiết cánh hoa thoi
      for (let a = 0; a < 4; a++) {
        const ang = (a * Math.PI) / 2;
        brCtx.save();
        brCtx.translate(ox, oy);
        brCtx.rotate(ang);
        brCtx.beginPath();
        brCtx.moveTo(0, -10);
        brCtx.lineTo(22, -36);
        brCtx.lineTo(0, -50);
        brCtx.lineTo(-22, -36);
        brCtx.closePath();
        brCtx.fill();
        brCtx.restore();
      }
      brCtx.beginPath();
      brCtx.arc(ox, oy, 11, 0, Math.PI * 2);
      brCtx.fill();
    }
  }
  const breezeBlock = configureRepeat(new THREE.CanvasTexture(brCanvas), 1.8, 0.8);

  return {
    kitchenTile,
    backsplashTile,
    oakWood,
    gardenGrass,
    sagePlaid,
    wovenRug,
    breezeBlock,
    dispose() {
      [kitchenTile, backsplashTile, oakWood, gardenGrass, sagePlaid, wovenRug, breezeBlock].forEach((t) => t.dispose());
    }
  };
}
