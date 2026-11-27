// 把 CIFAR-10 官方二進位檔轉成教學用的精簡版（只用 Node 內建模組，不需安裝套件）
// 用法：node tools/make-cifar-mini.js <cifar-10-batches-bin 資料夾> [每類訓練張數] [每類測試張數]
// 產出：data/cifar10-train.png、data/cifar10-test.png（32×32 小圖拼成的大圖）與 data/cifar10-mini.json（標籤）
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const [srcDir, perTrainArg, perTestArg] = process.argv.slice(2);
if (!srcDir) {
  console.error('用法：node tools/make-cifar-mini.js <cifar-10-batches-bin 資料夾> [每類訓練張數] [每類測試張數]');
  process.exit(1);
}
const PER_TRAIN = +(perTrainArg || 500);
const PER_TEST = +(perTestArg || 100);
const COLS = 100; // 拼圖每列 100 張
const REC = 1 + 3072; // 1 byte 標籤 + 32×32×3（R、G、B 三個平面）
const CLASSES = ['airplane', 'automobile', 'bird', 'cat', 'deer', 'dog', 'frog', 'horse', 'ship', 'truck'];
const outDir = path.join(__dirname, '..', 'data');

// 依檔案順序挑出每一類的前 n 張，類別數量平均
function pick(files, perClass) {
  const count = new Array(10).fill(0);
  const picked = [];
  for (const f of files) {
    const buf = fs.readFileSync(path.join(srcDir, f));
    for (let off = 0; off + REC <= buf.length; off += REC) {
      const label = buf[off];
      if (count[label] >= perClass) continue;
      count[label]++;
      picked.push({ label, pixels: buf.subarray(off + 1, off + REC) });
      if (picked.length === perClass * 10) return picked;
    }
  }
  throw new Error(`資料不足：每類只找到 ${count.join(', ')} 張`);
}

// ---------- 最小 PNG 編碼器（RGB 8-bit） ----------
const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}
// 每一列試 5 種濾波，取絕對值總和最小者（PNG 規格建議的做法），壓縮率較好
function encodePNG(rgb, w, h) {
  const stride = w * 3;
  const out = Buffer.alloc((stride + 1) * h);
  const cand = Array.from({ length: 5 }, () => Buffer.alloc(stride));
  for (let y = 0; y < h; y++) {
    const row = rgb.subarray(y * stride, (y + 1) * stride);
    const prev = y ? rgb.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    let best = 0, bestSum = Infinity;
    for (let f = 0; f < 5; f++) {
      const c = cand[f];
      let sum = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= 3 ? row[i - 3] : 0, b = prev[i], cc = i >= 3 ? prev[i - 3] : 0;
        const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, cc);
        const v = (row[i] - pred) & 0xff;
        c[i] = v;
        sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) { bestSum = sum; best = f; }
    }
    out[y * (stride + 1)] = best;
    cand[best].copy(out, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit、RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(out, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// 把多張 32×32 小圖拼成一張大圖：第 i 張在第 (i % COLS) 欄、第 floor(i / COLS) 列
function sprite(images) {
  const rows = Math.ceil(images.length / COLS);
  const w = COLS * 32, h = rows * 32;
  const rgb = Buffer.alloc(w * h * 3);
  images.forEach((img, i) => {
    const ox = (i % COLS) * 32, oy = Math.floor(i / COLS) * 32;
    for (let p = 0; p < 1024; p++) {
      const x = p % 32, y = (p / 32) | 0;
      const o = ((oy + y) * w + ox + x) * 3;
      rgb[o] = img.pixels[p];
      rgb[o + 1] = img.pixels[1024 + p];
      rgb[o + 2] = img.pixels[2048 + p];
    }
  });
  return encodePNG(rgb, w, h);
}

const train = pick(['data_batch_1.bin', 'data_batch_2.bin'], PER_TRAIN);
const test = pick(['test_batch.bin'], PER_TEST);
fs.mkdirSync(outDir, { recursive: true });
for (const [name, set] of [['train', train], ['test', test]]) {
  const png = sprite(set);
  fs.writeFileSync(path.join(outDir, `cifar10-${name}.png`), png);
  console.log(`cifar10-${name}.png：${set.length} 張，${(png.length / 1024 / 1024).toFixed(2)} MB`);
}
fs.writeFileSync(path.join(outDir, 'cifar10-mini.json'), JSON.stringify({
  source: 'CIFAR-10（Krizhevsky, 2009）https://www.cs.toronto.edu/~kriz/cifar.html',
  classes: CLASSES,
  cols: COLS,
  train: { count: train.length, labels: train.map((d) => d.label) },
  test: { count: test.length, labels: test.map((d) => d.label) },
}));
console.log('cifar10-mini.json 完成');
