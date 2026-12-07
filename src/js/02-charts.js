/* ==========================================================================
   Grafik SVG ringan (tanpa pustaka eksternal → cepat, aman iframe, bisa offline)
   ========================================================================== */
var chartSeq = 0;
function niceMax(v) { if (v <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
function shortNum(v) { v = num(v); if (v >= 1e9) return (v / 1e9).toFixed(1).replace('.0', '') + 'M'; if (v >= 1e6) return (v / 1e6).toFixed(1).replace('.0', '') + 'jt'; if (v >= 1e3) return (v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace('.0', '') + 'rb'; return fmtNum(v); }
function axisMax(v, int) { if (int) { var m = Math.max(4, Math.ceil(v)); return Math.ceil(m / 4) * 4; } return niceMax(v); }
function chartEmpty(data) { return !data || !data.length || !data.some(function (d) { return num(d.v) > 0; }); }
function lineChart(data, o) {
  o = o || {}; var W = 560, H = o.h || 220, L = 38, R = 16, T = 26, B = 28, id = 'g' + (++chartSeq), fmt = o.fmt || fmtNum;
  if (chartEmpty(data)) return '<div class="muted small center" style="padding:30px">Belum ada data pada periode ini.</div>';
  var max = axisMax(Math.max.apply(null, data.map(function (d) { return num(d.v); })) * (o.int ? 1 : 1.05), o.int), n = data.length, iw = W - L - R, ih = H - T - B;
  var X = function (i) { return L + (n === 1 ? iw / 2 : i * iw / (n - 1)); }, Y = function (v) { return T + ih - (num(v) / max) * ih; };
  var pts = data.map(function (d, i) { return [X(i), Y(d.v)]; }), path = 'M' + pts[0][0] + ',' + pts[0][1];
  for (var i = 0; i < pts.length - 1; i++) { var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, c = function (y) { return Math.max(T, Math.min(T + ih, y)); }; path += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ',' + c(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ',' + c(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1); }
  var area = path + ' L' + pts[n - 1][0] + ',' + (T + ih) + ' L' + pts[0][0] + ',' + (T + ih) + ' Z', grid = '';
  for (var g = 0; g <= 4; g++) { var yv = T + ih - g * ih / 4; grid += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + yv + '" y2="' + yv + '"/><text x="' + (L - 8) + '" y="' + (yv + 4) + '" text-anchor="end">' + shortNum(max * g / 4) + '</text>'; }
  var labels = data.map(function (d, i) { return '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.l) + '</text>'; }).join('');
  var dots = data.map(function (d, i) { return '<circle class="pt" cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="4"><title>' + esc(d.l) + ': ' + esc(fmt(d.v)) + '</title></circle>' + (n <= 9 ? '<text class="vl" x="' + pts[i][0] + '" y="' + (pts[i][1] - 10) + '" text-anchor="middle">' + esc(fmt(d.v)) + '</text>' : ''); }).join('');
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Grafik garis') + '"><defs><linearGradient id="' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3DDC84" stop-opacity=".28"/><stop offset="1" stop-color="#3DDC84" stop-opacity="0"/></linearGradient></defs>' + grid + '<path d="' + area + '" fill="url(#' + id + ')"/><path class="ln" d="' + path + '"/>' + dots + labels + '</svg>';
}
function barChart(data, o) {
  o = o || {}; var W = 560, H = o.h || 220, L = 38, R = 12, T = 22, B = 28, id = 'b' + (++chartSeq), fmt = o.fmt || fmtNum;
  if (chartEmpty(data)) return '<div class="muted small center" style="padding:30px">Belum ada data pada periode ini.</div>';
  var max = axisMax(Math.max.apply(null, data.map(function (d) { return num(d.v); })) * (o.int ? 1 : 1.05), o.int), n = data.length, iw = W - L - R, ih = H - T - B, bw = Math.min(40, iw / n * .55), grid = '';
  for (var g = 0; g <= 4; g++) { var yv = T + ih - g * ih / 4; grid += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + yv + '" y2="' + yv + '"/><text x="' + (L - 8) + '" y="' + (yv + 4) + '" text-anchor="end">' + shortNum(max * g / 4) + '</text>'; }
  var bars = data.map(function (d, i) { var cx = L + (i + .5) * iw / n, h = Math.max(num(d.v) ? 3 : 0, num(d.v) / max * ih); return '<rect x="' + (cx - bw / 2) + '" y="' + (T + ih - h) + '" width="' + bw + '" height="' + h + '" rx="6" fill="url(#' + id + ')"><title>' + esc(d.l) + ': ' + esc(fmt(d.v)) + '</title></rect>' + (n <= 12 && num(d.v) ? '<text class="vl" x="' + cx + '" y="' + (T + ih - h - 6) + '" text-anchor="middle">' + esc(shortNum(d.v)) + '</text>' : '') + '<text x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.l) + '</text>'; }).join('');
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Grafik batang') + '"><defs><linearGradient id="' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3DDC84"/><stop offset="1" stop-color="#22D3EE" stop-opacity=".75"/></linearGradient></defs>' + grid + bars + '</svg>';
}
function hbars(data, o) {
  o = o || {}; if (!data || !data.length) return '<div class="muted small center" style="padding:20px">Belum ada data.</div>';
  return '<div class="hb">' + data.map(function (d) { return '<div class="hb-r"><span class="trunc" title="' + esc(d.l) + '">' + esc(d.l) + '</span>' + bar(num(d.v)) + '<b class="right">' + esc(o.fmt ? o.fmt(d.v) : Math.round(d.v) + '%') + '</b></div>'; }).join('') + '</div>';
}
function funnel(data) {
  var max = Math.max.apply(null, data.map(function (d) { return d.v; })) || 1;
  return '<div class="fun">' + data.map(function (d, i) { var p = d.v / max * 100, conv = i && data[i - 1].v ? Math.round(d.v / data[i - 1].v * 100) : null; return '<div class="fun-r"><span>' + esc(d.l) + '</span><div class="bar" title="' + esc(d.l) + ': ' + d.v + '"><i style="width:' + Math.max(p, d.v ? 3 : 0) + '%"></i></div><b class="right">' + d.v + '</b></div>' + (conv !== null ? '<div class="tiny dim" style="margin:-4px 0 0 80px">↳ ' + conv + '% dari tahap sebelumnya</div>' : ''); }).join('') + '</div>';
}
