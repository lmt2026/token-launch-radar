// Token Launch Radar — dashboard. Reads window.RADAR (written by main.ts),
// renders the board, a detail view per protocol, a live-token comparison and
// the ranking method. No network: every byte comes from data.js.
//
// Hash routes, so a view can be linked and screenshotted:
//   #detail=<slug>           one protocol's detail view
//   #view=live | #view=method
//   #cat=<category> #chain=<chain> #q=<text> #watch=1   board filters
//   #sort=implied:desc | tvl:desc | growth:desc | age:desc | rank:asc

(function () {
  'use strict';
  var D = window.RADAR;
  var app = document.getElementById('app');
  var PAGE = 100;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  function moneyFull(n) {
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n) {
    if (n == null) return '<span class="muted">n/a</span>';
    var cls = n > 0 ? 'up' : n < 0 ? 'down' : 'muted';
    return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(1) + '%</span>';
  }
  function ageText(days) {
    if (days == null) return 'unknown';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }
  function parseHash() {
    var out = { view: 'board', detail: null, cat: '', chain: '', q: '', watch: false, sort: 'rank:asc', minTvl: 0 };
    var h = location.hash.replace(/^#/, '');
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      var k = kv[0], v = decodeURIComponent(kv[1] || '');
      if (k === 'detail') out.detail = v;
      else if (k === 'view') out.view = v;
      else if (k === 'cat') out.cat = v;
      else if (k === 'chain') out.chain = v;
      else if (k === 'q') out.q = v;
      else if (k === 'watch') out.watch = v === '1';
      else if (k === 'sort') out.sort = v;
      else if (k === 'min') out.minTvl = Number(v) || 0;
    });
    return out;
  }
  function setHash(patch) {
    var s = parseHash();
    for (var k in patch) s[k] = patch[k];
    var parts = [];
    if (s.detail) parts.push('detail=' + encodeURIComponent(s.detail));
    if (s.view !== 'board' || s.detail) parts.push('view=' + s.view);
    if (s.cat) parts.push('cat=' + encodeURIComponent(s.cat));
    if (s.chain) parts.push('chain=' + encodeURIComponent(s.chain));
    if (s.q) parts.push('q=' + encodeURIComponent(s.q));
    if (s.watch) parts.push('watch=1');
    if (s.sort !== 'rank:asc') parts.push('sort=' + s.sort);
    if (s.minTvl) parts.push('min=' + s.minTvl);
    location.hash = parts.join('&');
  }

  var state = parseHash();
  var shown = PAGE;
  var searchTimer = null;
  var refocusQ = false;

  function categories() {
    var seen = {};
    D.rows.forEach(function (r) { if (r.category) seen[r.category] = 1; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var seen = {};
    D.rows.forEach(function (r) { r.chains.forEach(function (c) { seen[c] = 1; }); });
    return Object.keys(seen).sort();
  }
  function sortRows(rows, sort) {
    var parts = sort.split(':');
    var key = parts[0], dir = parts[1] === 'desc' ? -1 : 1;
    var cmp;
    if (key === 'name' || key === 'category') {
      cmp = function (a, b) {
        var x = (key === 'name' ? a.name : (a.category || '')).toLowerCase();
        var y = (key === 'name' ? b.name : (b.category || '')).toLowerCase();
        return x < y ? -1 : x > y ? 1 : a.rank - b.rank;
      };
    } else {
      var val = function (r) {
        if (key === 'implied') return r.implied_value_usd;
        if (key === 'tvl') return r.tvl_usd;
        if (key === 'growth') return r.change_7d == null ? -Infinity : r.change_7d;
        if (key === 'age') return r.age_days == null ? -1 : r.age_days;
        return r.rank;
      };
      cmp = function (a, b) {
        var d = val(a) - val(b);
        return d !== 0 ? d : a.rank - b.rank;
      };
    }
    return rows.slice().sort(function (a, b) { return cmp(a, b) * dir; });
  }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.minTvl && r.tvl_usd < state.minTvl) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  function renderStats() {
    var top = D.rows[0];
    document.getElementById('stats').innerHTML =
      '<div class="stat"><b>' + D.board_size + '</b><span>ranked protocols</span></div>' +
      '<div class="stat"><b>' + D.watchlist_size + '</b><span>on the watchlist</span></div>' +
      '<div class="stat"><b>' + D.early_size + '</b><span>early finds below the floor</span></div>' +
      '<div class="stat"><b>' + money(top.implied_value_usd) + '</b><span>top implied value</span></div>';
    document.getElementById('src').textContent =
      'Snapshot: ' + D.source + ' · as of ' + D.as_of + ' · watchlist floor ' + moneyFull(D.floor_usd) + ' TVL · model ' + D.model_version + '.';
  }

  function renderBoard() {
    var rows = sortRows(filteredRows(), state.sort);
    var total = rows.length;
    var list = rows.slice(0, shown);
    var cats = categories();
    var chs = chains();
    var opts = function (items, cur, all) {
      var h = '<option value="">' + all + '</option>';
      items.forEach(function (v) { h += '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; });
      return h;
    };
    var th = function (label, key, cls) {
      var arrow = state.sort === key + ':desc' ? ' ↓' : state.sort === key + ':asc' ? ' ↑' : '';
      return '<th data-sort="' + key + '" class="' + (cls || '') + '">' + label + arrow + '</th>';
    };    var html = '<div class="filters">' +
      '<label>Search <input type="search" id="f-q" placeholder="name or slug" value="' + esc(state.q) + '"></label>' +
      '<label>Category <select id="f-cat">' + opts(cats, state.cat, 'All') + '</select></label>' +
      '<label>Chain <select id="f-chain">' + opts(chs, state.chain, 'All') + '</select></label>' +
      '<label>Min TVL <select id="f-min">' +
        '<option value="0">Any</option>' +
        [[5000000, '$5M'], [50000000, '$50M'], [100000000, '$100M'], [1000000000, '$1B']].map(function (p) {
          return '<option value="' + p[0] + '"' + (state.minTvl === p[0] ? ' selected' : '') + '>' + p[1] + '+</option>';
        }).join('') + '</select></label>' +
      '<label class="chk"><input type="checkbox" id="f-watch"' + (state.watch ? ' checked' : '') + '> Watchlist only</label>' +
      '<span class="count">' + total + ' of ' + D.board_size + ' protocols</span></div>';
    if (total === 0) {
      html += '<div class="detail empty">No protocol matches these filters. Clear the search or widen the category.</div>';
    } else {
      html += '<div class="tablewrap"><table><thead><tr>' + th('#', 'rank') + th('Protocol', 'name') + th('Category', 'category') +
        th('Implied value', 'implied', 'num') + th('TVL', 'tvl', 'num') + th('7d', 'growth', 'num') +
        th('Age', 'age', 'num') + '<th>Chains</th>' + '</tr></thead><tbody>';
      list.forEach(function (r) {
        html += '<tr data-slug="' + esc(r.slug) + '"><td><span class="rank' + (r.rank <= 3 ? ' top3' : '') + '">' + r.rank + '</span></td>' +
          '<td><b>' + esc(r.name) + '</b>' + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') +
          '<br><span class="muted">' + esc(r.slug) + '</span></td>' +
          '<td>' + esc(r.category || '—') + '</td>' +
          '<td class="num val">' + moneyFull(r.implied_value_usd) + '</td>' +
          '<td class="num">' + money(r.tvl_usd) + '</td>' +
          '<td class="num">' + pct(r.change_7d) + '</td>' +
          '<td class="num">' + ageText(r.age_days) + '</td>' +
          '<td>' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td></tr>';
      });
      html += '</tbody></table></div>';
      if (total > shown) html += '<button class="more" id="more">Show more (' + (total - shown) + ' left)</button>';
    }
    app.innerHTML = html;
    if (refocusQ) {
      refocusQ = false;
      var qq = document.getElementById('f-q');
      if (qq) { qq.focus(); try { qq.setSelectionRange(qq.value.length, qq.value.length); } catch (e) { /* older browsers */ } }
    }
    var q = document.getElementById('f-q');
    if (q) q.addEventListener('input', function () {
      refocusQ = true;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { shown = PAGE; setHash({ q: q.value, detail: null }); }, 300);
    });
    var cat = document.getElementById('f-cat');
    if (cat) cat.addEventListener('change', function () { shown = PAGE; setHash({ cat: cat.value, detail: null }); });
    var chain = document.getElementById('f-chain');
    if (chain) chain.addEventListener('change', function () { shown = PAGE; setHash({ chain: chain.value, detail: null }); });
    var min = document.getElementById('f-min');
    if (min) min.addEventListener('change', function () { shown = PAGE; setHash({ minTvl: Number(min.value), detail: null }); });
    var watch = document.getElementById('f-watch');
    if (watch) watch.addEventListener('change', function () { shown = PAGE; setHash({ watch: watch.checked, detail: null }); });
    var more = document.getElementById('more');
    if (more) more.addEventListener('click', function () { shown += PAGE; render(); });
    app.querySelectorAll('th[data-sort]').forEach(function (el) {
      el.addEventListener('click', function () {
        var key = el.getAttribute('data-sort');
        var next = state.sort === key + ':desc' ? key + ':asc' : key + ':desc';
        setHash({ sort: next });
      });
    });
    app.querySelectorAll('tr[data-slug]').forEach(function (el) {
      el.addEventListener('click', function () { setHash({ detail: el.getAttribute('data-slug') }); });
    });
  }

  function renderDetail() {
    var r = null, idx = -1;
    D.rows.forEach(function (row, i) { if (row.slug === state.detail) { r = row; idx = i; } });
    if (!r) {
      app.innerHTML = '<div class="detail empty">No protocol with slug "' + esc(state.detail) + '" is on this board. <button class="back" id="back">Back to the board</button></div>';
      document.getElementById('back').addEventListener('click', function () { setHash({ detail: null }); });
      return;
    }
    var base = Math.round(r.tvl_usd * r.peer_multiple);
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var prev = idx > 0 ? D.rows[idx - 1] : null;
    var next = idx < D.rows.length - 1 ? D.rows[idx + 1] : null;
    var nav = '<div class="detail-nav"><button class="back" id="back">← Back to the board</button><span class="prevnext">' +
      (prev ? '<button class="navbtn" id="prev">← #' + prev.rank + ' ' + esc(prev.name) + '</button>' : '') +
      (next ? '<button class="navbtn" id="next">#' + next.rank + ' ' + esc(next.name) + ' →</button>' : '') + '</span></div>';
    app.innerHTML = nav + '<section class="detail">' +
      '<h2>' + esc(r.name) + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') + '</h2>' +
      '<p class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'Uncategorized') + ' · ' + esc(r.chains.join(', ') || 'no chain listed') + ' · slug ' + esc(r.slug) + '</p>' +
      '<div class="kv">' +
      '<div><b class="val">' + moneyFull(r.implied_value_usd) + '</b><span>implied value</span></div>' +
      '<div><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div><b>' + (r.change_7d == null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</b><span>TVL change, 7 days</span></div>' +
      '<div><b>' + ageText(r.age_days) + '</b><span>tracked since ' + esc(r.listed_at || 'unknown') + '</span></div>' +
      '<div><b>' + r.chains.length + '</b><span>chains</span></div>' +
      '<div><b>' + (r.peer_multiple).toFixed(2) + '×</b><span>peer multiple (' + esc(r.category || 'Uncategorized') + ')</span></div></div>' +
      '<h3>How the value is built</h3>' +
      '<table class="model-table"><tbody>' +
      '<tr><td>Base — TVL ' + money(r.tvl_usd) + ' × peer multiple ' + r.peer_multiple.toFixed(2) + '×</td><td>' + moneyFull(base) + '</td></tr>' +
      '<tr><td>Growth factor — 7d ' + (r.change_7d == null ? 'unreported' : r.change_7d.toFixed(1) + '%') + '</td><td>× ' + r.growth_multiplier.toFixed(2) + '</td></tr>' +
      '<tr><td>Maturity factor — ' + ageText(r.age_days) + ' on record</td><td>× ' + r.maturity_multiplier.toFixed(2) + '</td></tr>' +
      '<tr><td>Breadth factor — ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + '</td><td>× ' + r.breadth_multiplier.toFixed(2) + '</td></tr>' +
      '<tr><td><b>Implied value</b></td><td><b class="val">' + moneyFull(r.implied_value_usd) + '</b></td></tr>' +
      '</tbody></table>' +
      '<h3>Farm plan — what to do <button class="copybtn" id="copy-plan">Copy plan</button></h3><ol class="steps">' + steps + '</ol>' +
      '<p class="note">This protocol records no token in the snapshot. That is the record, not proof it has none — and no farm plan can promise an airdrop. Never pay to claim, and never connect a wallet holding funds you cannot lose.</p>' +
      '</section>';
    document.getElementById('back').addEventListener('click', function () { setHash({ detail: null }); });
    var prevBtn = document.getElementById('prev');
    if (prevBtn) prevBtn.addEventListener('click', function () { setHash({ detail: prev.slug }); });
    var nextBtn = document.getElementById('next');
    if (nextBtn) nextBtn.addEventListener('click', function () { setHash({ detail: next.slug }); });
    var copyBtn = document.getElementById('copy-plan');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var text = 'Farm plan — ' + r.name + ' (Token Launch Radar, rank #' + r.rank + ', implied value ' + moneyFull(r.implied_value_usd) + ')\n' +
        r.farm_steps.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n');
      var done = function () { copyBtn.textContent = 'Copied ✓'; setTimeout(function () { copyBtn.textContent = 'Copy plan'; }, 2000); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      } else { fallbackCopy(text); done(); }
    });
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* clipboard unavailable */ }
    document.body.removeChild(ta);
  }

  function renderLive() {
    var html = '<section class="detail"><h2>Already trading — the market\'s own values</h2>' +
      '<p class="sub">These protocols already have a token, so the board does not rank them. They are the peers the model prices against: each one\'s market cap over its TVL is what sets its category\'s peer multiple.</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">Market cap</th><th class="num">TVL</th><th class="num">Mcap / TVL</th><th class="num">7d</th></tr></thead><tbody>';
    D.live.forEach(function (r) {
      html += '<tr><td><b>' + esc(r.name) + '</b><br><span class="muted">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + money(r.mcap_usd) + '</td><td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + (r.mcap_tvl == null ? '—' : r.mcap_tvl.toFixed(2) + '×') + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td></tr>';
    });
    html += '</tbody></table></div></section>';
    app.innerHTML = html;
  }

  function renderMethod() {
    var peers = D.peer_table.map(function (p) {
      return '<tr><td>' + esc(p.category) + '</td><td class="num">' + p.multiple.toFixed(2) + '×</td><td class="num">' + p.peers + '</td></tr>';
    }).join('');
    app.innerHTML = '<section class="method"><h2>How the radar ranks</h2>' +
      '<p>Every number below is computed from the snapshot itself — the same figures the board shows. No protocol is special-cased by name, and no list of "hot" names is baked in: when the snapshot changes, the ranking changes with it.</p>' +
      '<h3>The formula</h3><div class="formula">implied value = TVL × peer multiple × growth factor × maturity factor × breadth factor</div>' +
      '<h3>Peer multiple — what the market pays per dollar of TVL</h3>' +
      '<p>For each category, the median market-cap / TVL ratio of the protocols in that category whose token already trades (at least 3 peers, clamped to 0.05×–1.50×). Categories with too few peers use the global median, ' + D.global_peer_multiple.toFixed(2) + '×. The table below is the model\'s own output, not a hand-written list.</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Category</th><th class="num">Peer multiple</th><th class="num">Peers</th></tr></thead><tbody>' + peers + '</tbody></table></div>' +
      '<h3>Growth factor</h3><p>TVL change over 7 days, clamped to −50%…+150%, times a weight of ' + D.model.growth_weight + ': <code>1 + growth × ' + D.model.growth_weight + '</code>. A protocol growing fast is worth more than the same TVL standing still.</p>' +
      '<h3>Maturity factor</h3><p>How long DefiLlama has tracked the protocol: <code>0.70 + min(age, 1095 days) / 1095 × 0.30</code>. Older protocols have survived longer; unknown age counts as 365 days.</p>' +
      '<h3>Breadth factor</h3><p>One chain is the baseline; each extra chain up to four adds 2%: <code>1 + min(chains − 1, 4) × 0.02</code>. More chains means more places to farm and more surface for a launch.</p>' +
      '<h3>Coverage</h3><p>The board holds ' + D.board_size + ' pre-token protocols: all ' + D.watchlist_size + ' on the snapshot\'s watchlist (TVL at or above ' + moneyFull(D.floor_usd) + ', no token recorded, not a wrapped, staked or bridged product of a token that trades) plus ' + D.early_size + ' early finds below that floor. ' + D.live_size + ' already-trading protocols are kept apart and shown at the market\'s own value.</p>' +
      '<h3>Set aside — not ranked as launches</h3>' +
      '<p>' + D.set_aside_size + ' pre-token protocols are listed here instead of on the board: they are wrapped, staked or bridged products of a token that already trades (WBTC is Bitcoin on Ethereum; Binance staked ETH is ETH in a staking product), so their "token" is the underlying asset, not a fresh launch. Nothing is hidden — the full list is one click away.</p>' +
      '<details><summary>Show all ' + D.set_aside_size + ' set-aside protocols</summary><div class="tablewrap"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th>Why it is set aside</th></tr></thead><tbody>' +
      D.set_aside.map(function (p) {
        return '<tr><td><b>' + esc(p.name) + '</b><br><span class="muted">' + esc(p.slug) + '</span></td><td>' + esc(p.category || '—') + '</td><td class="num">' + money(p.tvl_usd) + '</td><td>' + esc(p.reason) + '</td></tr>';
      }).join('') + '</tbody></table></div></details>' +
      '<p class="note">An implied value is the radar\'s own claim about what a token would be worth if the protocol\'s record stayed as it is. It is not a prediction that a token will be issued, or when — and a protocol the snapshot says records no token may still have one its record does not carry.</p>' +
      '</section>';
  }

  function render() {
    app.setAttribute('aria-busy', 'false');
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === (state.detail ? 'board' : state.view));
    });
    if (state.detail) renderDetail();
    else if (state.view === 'live') renderLive();
    else if (state.view === 'method') renderMethod();
    else renderBoard();
  }

  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { setHash({ view: b.getAttribute('data-view'), detail: null }); });
  });
  window.addEventListener('hashchange', function () { state = parseHash(); shown = PAGE; render(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.detail) setHash({ detail: null });
  });

  renderStats();
  render();
})();
