// 機器學習演算法（自行實作，方便教學時逐步可視化）
(function (global) {
  // 可重現的亂數產生器，讓每位學生的訓練／測試切分都相同
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, seed) {
    const a = arr.slice();
    const rand = mulberry32(seed);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 依比例切出測試集，其餘為訓練集
  function trainTestSplit(rows, testRatio, seed) {
    const s = shuffle(rows, seed);
    const n = Math.round(rows.length * testRatio);
    return { test: s.slice(0, n), train: s.slice(n) };
  }

  // 建立 kNN 模型：kNN 沒有真正的「訓練」，只是把訓練資料記下來
  // standardize = true 時，每個特徵先轉成 z 分數，避免單位大的特徵主導距離
  function fitKNN(train, features, labelKey, standardize) {
    const stats = features.map((f) => {
      const v = train.map((r) => r[f]);
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1;
      return { mean, sd };
    });
    const transform = (raw) =>
      raw.map((x, i) => (standardize ? (x - stats[i].mean) / stats[i].sd : x));
    return {
      features,
      labelKey,
      rows: train,
      vecs: train.map((r) => transform(features.map((f) => r[f]))),
      labels: train.map((r) => r[labelKey]),
      transform,
    };
  }

  // 預測：找出距離最近的 k 筆訓練資料，多數決
  // raw = 依 features 順序排列的原始數值陣列
  function predictKNN(model, raw, k) {
    const q = model.transform(raw);
    const ds = model.vecs.map((v, i) => {
      let s = 0;
      for (let j = 0; j < v.length; j++) s += (v[j] - q[j]) ** 2;
      return { i, dist: Math.sqrt(s) };
    });
    ds.sort((a, b) => a.dist - b.dist);
    const nb = ds.slice(0, k);
    const votes = {};
    nb.forEach((n) => (votes[model.labels[n.i]] = (votes[model.labels[n.i]] || 0) + 1));
    // 平手時，由距離最近的那一方勝出
    let label = null;
    let best = -1;
    for (const n of nb) {
      const c = votes[model.labels[n.i]];
      if (c > best) {
        best = c;
        label = model.labels[n.i];
      }
    }
    return {
      label,
      votes,
      neighbors: nb.map((n) => ({ row: model.rows[n.i], dist: n.dist })),
    };
  }

  function accuracy(model, rows, k) {
    if (!rows.length) return 0;
    let ok = 0;
    for (const r of rows) {
      const p = predictKNN(model, model.features.map((f) => r[f]), k);
      if (p.label === r[model.labelKey]) ok++;
    }
    return ok / rows.length;
  }

  global.ML = { trainTestSplit, fitKNN, predictKNN, accuracy };
})(window);
