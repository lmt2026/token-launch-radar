// Token Launch Radar — dashboard, radar-3. Reads window.RADAR (written by
// main.ts), renders the board, a detail view per protocol, the movers, the
// full 758-protocol ledger, a live-token comparison and the ranking method.
// No network: every byte comes from data.js.
//
// What the board is, in one paragraph, for anyone reading this source: the
// implied value is a fitted size curve, log10(market cap) = a + b x
// log10(TVL), fitted by least squares on the 128 live tokens in the snapshot
// that carry a usable market cap. The 7-day growth term, the age term and a
// category-calibrated multiple were each fitted and scored on the same two
// held-out splits (a hash split and a walk-forward split by listing age);
// none of them beat the size curve on both, so none moves the value. Growth
// drives the momentum tag and the movers view instead, age drives the launch
// odds, and the category peer table is shown as market context. The launch
// odds are a Weibull survival curve fitted to every dated protocol's age and
// whether it has a token: the hazard falls with age, so an old protocol with
// no token is less likely to launch in the next two years than a young one.
// Every farm plan is costed on its own chain's gas tier, with the carry on
// the capital while it sits, and judged against the quartiles of the
// break-even share across the board: Farm, Thin or Pricey. Every one of the
// snapshot's 758 protocols sits in one of four named lanes — ranked, already
// trading, set aside, versioned pool — and the ledger view shows all of them.
//
// Hash routes, so a view can be linked and screenshotted:
//   #detail=<slug>           one protocol's detail view
//   #view=live | #view=movers | #view=ledger | #view=method
//   #cat=<category> #chain=<chain> #q=<text> #watch=1   board filters
//   #sort=implied:desc | expected:desc | odds:desc | tvl:desc | growth:desc | age:desc | rank:asc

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
  function oddsPct(n) {
    return (n * 100).toFixed(0) + '%';
  }
  function ageText(days) {
    if (days == null) return 'unknown';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }
  function tagHtml(r) {
    var cls = r.momentum === 'Heating up' ? 'tag hot' : r.momentum === 'Cooling' ? 'tag cold' : r.momentum === 'New' ? 'tag new' : 'tag';
    var vcls = r.verdict === 'Farm' ? 'verdict farm' : r.verdict === 'Pricey' ? 'verdict pricey' : 'verdict thin';
    return ' <span class="' + cls + '">' + esc(r.momentum) + '</span> <span class="' + vcls + '">' + esc(r.verdict) + '</span>';
  }
  function parseHash() {
    var out = { view: 'board', detail: null, cat: '', chain: '', q: '', watch: false, sort: 'rank:asc', minTvl: 0, lane: '', lq: '' };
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
      else if (k === 'lane') out.lane = v;
      else if (k === 'lq') out.lq = v;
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
    if (s.lane) parts.push('lane=' + encodeURIComponent(s.lane));
    if (s.lq) parts.push('lq=' + encodeURIComponent(s.lq));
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
        if (key === 'expected') return r.expected_value_usd;
        if (key === 'odds') return r.odds_2y;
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
    var mc = D.model_check;
    var L = D.ledger;
    document.getElementById('stats').innerHTML =
      '<div class="stat"><b>' + D.board_size + '</b><span>ranked protocols</span></div>' +
      '<div class="stat"><b>' + D.watchlist_size + '</b><span>on the watchlist</span></div>' +
      '<div class="stat"><b>' + D.early_size + '</b><span>early finds below the floor</span></div>' +
      '<div class="stat"><b>' + money(top.implied_value_usd) + '</b><span>top implied value</span></div>';
    document.getElementById('src').textContent =
      'Snapshot: ' + D.source + ' · as of ' + D.as_of + ' · watchlist floor ' + moneyFull(D.floor_usd) + ' TVL · model ' + D.model_version + '.';
    var strip = document.getElementById('strip');
    if (strip) {
      strip.innerHTML =
        '<div class="strip-line"><b>' + L.total + ' protocols accounted for:</b> ' + L.ranked + ' ranked · ' + L.live + ' already trading · ' + L.set_aside + ' set aside · ' + L.versioned + ' versioned pools. Nothing in the snapshot is left out — the ledger tab lists every one.</div>' +
        '<div class="strip-line check">Model check: size curve beats the flat baseline on both held-out splits — miss ×' + mc.hash_split.miss_x + ' (hash) / ×' + mc.walk_forward.miss_x + ' (walk-forward) vs ×' + mc.hash_split.flat_miss_x + ' / ×' + mc.walk_forward.flat_miss_x + ' flat · 90% intervals cover ' + Math.round(mc.hash_split.coverage_90 * 100) + '% / ' + Math.round(mc.walk_forward.coverage_90 * 100) + '% held out · fitted on ' + mc.value_fit.n_live + ' live tokens (R² ' + mc.value_fit.r2.toFixed(2) + ', so the point is an order of magnitude, not a price) · launch odds Brier ' + mc.odds_fit.brier_held_out + '.</div>';
    }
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
    };
    var html = '<div class="filters">' +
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
        th('Implied value', 'implied', 'num') + th('Expected', 'expected', 'num') + th('Odds', 'odds', 'num') +
        th('TVL', 'tvl', 'num') + th('7d', 'growth', 'num') +
        th('Age', 'age', 'num') + '<th>Chains</th>' + '</tr></thead><tbody>';
      list.forEach(function (r) {
        html += '<tr data-slug="' + esc(r.slug) + '"><td><span class="rank' + (r.rank <= 3 ? ' top3' : '') + '">' + r.rank + '</span></td>' +
          '<td><b>' + esc(r.name) + '</b>' + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') + tagHtml(r) +
          '<br><span class="muted">' + esc(r.slug) + '</span></td>' +
          '<td>' + esc(r.category || '—') + '</td>' +
          '<td class="num val">' + moneyFull(r.implied_value_usd) + '</td>' +
          '<td class="num">' + money(r.expected_value_usd) + '</td>' +
          '<td class="num">' + oddsPct(r.odds_2y) + '</td>' +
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
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var prev = idx > 0 ? D.rows[idx - 1] : null;
    var next = idx < D.rows.length - 1 ? D.rows[idx + 1] : null;
    var nav = '<div class="detail-nav"><button class="back" id="back">← Back to the board</button><span class="prevnext">' +
      (prev ? '<button class="navbtn" id="prev">← #' + prev.rank + ' ' + esc(prev.name) + '</button>' : '') +
      (next ? '<button class="navbtn" id="next">#' + next.rank + ' ' + esc(next.name) + ' →</button>' : '') + '</span></div>';
    var vcls = r.verdict === 'Farm' ? 'verdict farm' : r.verdict === 'Pricey' ? 'verdict pricey' : 'verdict thin';
    var flags = r.risk_flags.length
      ? '<h3>Risk flags</h3><ul class="flags">' + r.risk_flags.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>'
      : '';
    var peers = r.nearest_peers.length
      ? '<h3>Nearest priced peers — live tokens in ' + esc(r.category || 'this category') + ', closest in size</h3>' +
        '<div class="tablewrap"><table class="model-table"><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Mcap / TVL</th></tr></thead><tbody>' +
        r.nearest_peers.map(function (p) {
          return '<tr><td><b>' + esc(p.name) + '</b><br><span class="muted">' + esc(p.slug) + '</span></td><td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + p.mcap_tvl.toFixed(2) + '×</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="muted">These are the live tokens the market actually prices nearest this protocol\'s size — the context behind the ' + r.confidence + '-confidence grade, not a value input.</p>'
      : '<h3>Nearest priced peers</h3><p class="muted">No live token with a usable market cap trades in ' + esc(r.category || 'this category') + ' — this row is priced on the global curve alone, which is why its confidence is low.</p>';
    app.innerHTML = nav + '<section class="detail">' +
      '<h2>' + esc(r.name) + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') + tagHtml(r) + '</h2>' +
      '<p class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'Uncategorized') + ' · ' + esc(r.chains.join(', ') || 'no chain listed') + ' · slug ' + esc(r.slug) + '</p>' +
      '<div class="kv">' +
      '<div><b class="val">' + moneyFull(r.implied_value_usd) + '</b><span>implied value</span></div>' +
      '<div><b>' + money(r.expected_value_usd) + '</b><span>expected value (implied × odds)</span></div>' +
      '<div><b>' + oddsPct(r.odds_2y) + '</b><span>launch odds, next 2 years</span></div>' +
      '<div><b>' + money(r.value_low_usd) + ' – ' + money(r.value_high_usd) + '</b><span>90% interval</span></div>' +
      '<div><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div><b>' + (r.change_7d == null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</b><span>TVL change, 7 days</span></div>' +
      '<div><b>' + ageText(r.age_days) + '</b><span>tracked since ' + esc(r.listed_at || 'unknown') + '</span></div>' +
      '<div><b>' + r.chains.length + '</b><span>chains</span></div>' +
      '<div><b>' + r.peer_multiple.toFixed(2) + '×</b><span>category median mcap / TVL (' + esc(r.category || 'Uncategorized') + ')</span></div>' +
      '<div><b>' + r.confidence + '</b><span>peer confidence</span></div>' +
      '<div><b>$' + r.farm_total_usd.toFixed(2) + '</b><span>plan cost, ' + r.farm_hours + ' hours</span></div>' +
      '<div><b>1 in ' + r.break_even_one_in.toLocaleString('en-US') + '</b><span>break-even share of supply</span></div></div>' +
      '<h3>Farm plan — what to do <button class="copybtn" id="copy-plan">Copy plan</button></h3><ol class="steps">' + steps + '</ol>' +
      '<p class="note">This protocol records no token in the snapshot. That is the record, not proof it has none — and no farm plan can promise an airdrop. Never pay to claim, and never connect a wallet holding funds you cannot lose.</p>' +
      '<h3>How the value is built</h3>' +
      '<table class="model-table"><tbody>' +
      '<tr><td>Size curve — TVL ' + money(r.tvl_usd) + ' on the fitted curve log(mcap) = ' + D.model_check.value_fit.intercept.toFixed(2) + ' + ' + D.model_check.value_fit.slope.toFixed(2) + ' × log(TVL)</td><td>' + moneyFull(r.implied_value_usd) + '</td></tr>' +
      '<tr><td>90% interval — live tokens scatter widely around the curve (R² ' + D.model_check.value_fit.r2.toFixed(2) + '), so the point is an order of magnitude, not a price</td><td>' + money(r.value_low_usd) + ' – ' + money(r.value_high_usd) + '</td></tr>' +
      '<tr><td>7-day growth — ' + (r.change_7d == null ? 'unreported' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + ' in 7 days; as a value term it won one held-out split and lost the other, so it stays out of the value and sets the momentum tag instead</td><td>' + esc(r.momentum) + '</td></tr>' +
      '<tr><td>Launch odds — ' + oddsPct(r.odds_2y) + ' in the next 2 years, from the age curve: older with no token means less likely soon</td><td>× ' + r.odds_2y.toFixed(2) + '</td></tr>' +
      '<tr><td><b>Expected value — implied × odds</b></td><td><b class="val">' + moneyFull(r.expected_value_usd) + '</b></td></tr>' +
      '<tr><td>Verdict — the plan breaks even at 1 in ' + r.break_even_one_in.toLocaleString('en-US') + ' of the supply, against the board\'s quartiles</td><td><span class="' + vcls + '">' + esc(r.verdict) + '</span></td></tr>' +
      '</tbody></table>' +
      flags + peers +
      '</section>';
    document.getElementById('back').addEventListener('click', function () { setHash({ detail: null }); });
    var prevBtn = document.getElementById('prev');
    if (prevBtn) prevBtn.addEventListener('click', function () { setHash({ detail: prev.slug }); });
    var nextBtn = document.getElementById('next');
    if (nextBtn) nextBtn.addEventListener('click', function () { setHash({ detail: next.slug }); });
    var copyBtn = document.getElementById('copy-plan');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var text = 'Farm plan — ' + r.name + ' (Token Launch Radar, rank #' + r.rank + ', implied value ' + moneyFull(r.implied_value_usd) + ', verdict ' + r.verdict + ')\n' +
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

  function renderMovers() {
    var table = function (title, sub, rows) {
      var h = '<h3>' + title + '</h3><p class="sub">' + sub + '</p><div class="tablewrap"><table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Implied value</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        h += '<tr data-slug="' + esc(r.slug) + '"><td><span class="rank">' + r.rank + '</span></td>' +
          '<td><b>' + esc(r.name) + '</b><br><span class="muted">' + esc(r.slug) + '</span></td>' +
          '<td>' + esc(r.category || '—') + '</td><td class="num">' + money(r.tvl_usd) + '</td>' +
          '<td class="num">' + pct(r.change_7d) + '</td><td class="num val">' + moneyFull(r.implied_value_usd) + '</td></tr>';
      });
      return h + '</tbody></table></div>';
    };
    app.innerHTML = '<section class="detail"><h2>Movers — where the TVL went this week</h2>' +
      '<p class="sub">The 7-day move is the one signal the value model does not use — it failed the held-out tests as a price term — so it is shown here on its own, where a farmer can read it as momentum. A fast riser is where the crowd is going; a fast faller is where mercenary capital is leaving.</p>' +
      table('Rising fastest', 'The ten ranked protocols whose TVL grew most in 7 days.', D.movers_up) +
      table('Falling fastest', 'The ten ranked protocols whose TVL fell most in 7 days.', D.movers_down) +
      '</section>';
    app.querySelectorAll('tr[data-slug]').forEach(function (el) {
      el.addEventListener('click', function () { setHash({ detail: el.getAttribute('data-slug') }); });
    });
  }

  function ledgerRows() {
    var out = [];
    D.rows.forEach(function (r) { out.push({ slug: r.slug, name: r.name, category: r.category, tvl_usd: r.tvl_usd, lane: 'Ranked', note: 'rank #' + r.rank + ', implied ' + money(r.implied_value_usd) }); });
    D.ledger_live.forEach(function (r) { out.push({ slug: r.slug, name: r.name, category: r.category, tvl_usd: r.tvl_usd, lane: 'Already trading', note: r.mcap_usd == null ? 'token trades, no usable market cap' : 'market cap ' + money(r.mcap_usd) }); });
    D.set_aside.forEach(function (r) { out.push({ slug: r.slug, name: r.name, category: r.category, tvl_usd: r.tvl_usd, lane: 'Set aside', note: r.reason }); });
    D.versioned.forEach(function (r) { out.push({ slug: r.slug, name: r.name, category: r.category, tvl_usd: r.tvl_usd, lane: 'Versioned pool', note: r.reason }); });
    return out;
  }

  function renderLedger() {
    var L = D.ledger;
    var all = ledgerRows();
    var q = state.lq.trim().toLowerCase();
    var rows = all.filter(function (r) {
      if (state.lane && r.lane !== state.lane) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var total = rows.length;
    var list = rows.slice(0, shown);
    var lanes = ['Ranked', 'Already trading', 'Set aside', 'Versioned pool'];
    var opts = '<option value="">All lanes</option>' + lanes.map(function (v) {
      return '<option value="' + esc(v) + '"' + (state.lane === v ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
    var html = '<section class="detail"><h2>The ledger — every protocol in the snapshot</h2>' +
      '<p class="sub">Four named lanes, ' + L.total + ' protocols, none left out. A board that hides what it leaves out cannot be checked; this one can.</p>' +
      '<div class="kv">' +
      '<div><b>' + L.ranked + '</b><span>ranked — pre-token, farmable</span></div>' +
      '<div><b>' + L.live + '</b><span>already trading</span></div>' +
      '<div><b>' + L.set_aside + '</b><span>set aside — wrapped, staked or bridged</span></div>' +
      '<div><b>' + L.versioned + '</b><span>versioned pools</span></div></div>' +
      '<div class="filters"><label>Search <input type="search" id="f-lq" placeholder="name or slug" value="' + esc(state.lq) + '"></label>' +
      '<label>Lane <select id="f-lane">' + opts + '</select></label>' +
      '<span class="count">' + total + ' of ' + L.total + ' protocols</span></div>';
    if (total === 0) {
      html += '<div class="detail empty">No protocol matches. Clear the search or widen the lane.</div>';
    } else {
      html += '<div class="tablewrap"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th>Lane</th><th>Why it sits here</th></tr></thead><tbody>';
      list.forEach(function (r) {
        html += '<tr><td><b>' + esc(r.name) + '</b><br><span class="muted">' + esc(r.slug) + '</span></td>' +
          '<td>' + esc(r.category || '—') + '</td><td class="num">' + money(r.tvl_usd) + '</td>' +
          '<td>' + esc(r.lane) + '</td><td>' + esc(r.note) + '</td></tr>';
      });
      html += '</tbody></table></div>';
      if (total > shown) html += '<button class="more" id="more">Show more (' + (total - shown) + ' left)</button>';
    }
    html += '</section>';
    app.innerHTML = html;
    var lq = document.getElementById('f-lq');
    if (lq) lq.addEventListener('input', function () {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { shown = PAGE; setHash({ lq: lq.value }); }, 300);
    });
    var lane = document.getElementById('f-lane');
    if (lane) lane.addEventListener('change', function () { shown = PAGE; setHash({ lane: lane.value }); });
    var more = document.getElementById('more');
    if (more) more.addEventListener('click', function () { shown += PAGE; render(); });
  }

  function renderLive() {
    var html = '<section class="detail"><h2>Already trading — the market\'s own values</h2>' +
      '<p class="sub">These protocols already have a token, so the board does not rank them. They are the peers the model is fitted on: the 128 of them with a usable market cap set the size curve, and the rest are listed in the ledger.</p>' +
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
    var mc = D.model_check;
    var peers = D.peer_table.map(function (p) {
      return '<tr><td>' + esc(p.category) + '</td><td class="num">' + p.multiple.toFixed(2) + '×</td><td class="num">' + p.peers + '</td></tr>';
    }).join('');
    var terms = mc.term_tests.map(function (t) {
      return '<tr><td>' + esc(t.term) + '</td><td class="num">×' + t.hash_miss_x + '</td><td class="num">×' + t.walk_miss_x + '</td><td>dropped</td></tr>';
    }).join('');
    app.innerHTML = '<section class="method"><h2>How the radar ranks</h2>' +
      '<p>Every number below is computed from the snapshot itself — the same figures the board shows. No protocol is special-cased by name, and no list of "hot" names is baked in: when the snapshot changes, the ranking changes with it.</p>' +
      '<h3>The formula</h3><div class="formula">implied value = 10 ^ (' + mc.value_fit.intercept.toFixed(2) + ' + ' + mc.value_fit.slope.toFixed(2) + ' × log10(TVL))</div>' +
      '<p>The size curve is fitted by least squares on the ' + mc.value_fit.n_live + ' live tokens with a usable market cap. R² ' + mc.value_fit.r2.toFixed(2) + ', residual spread ' + mc.value_fit.resid_std.toFixed(2) + ' in log10 — wide, because live tokens scatter far around any size curve. The 90% interval on every row is the point times or divided by ×' + mc.value_fit.interval_factor.toFixed(1) + '. Treat the point as an order of magnitude, not a price.</p>' +
      '<h3>Held-out tests — the model earns its keep twice</h3>' +
      '<div class="tablewrap"><table><thead><tr><th>Test</th><th class="num">Train</th><th class="num">Test</th><th class="num">Median miss</th><th class="num">Flat baseline</th><th class="num">90% cover</th></tr></thead><tbody>' +
      '<tr><td>Hash split — every fifth slug held out</td><td class="num">' + mc.hash_split.n_train + '</td><td class="num">' + mc.hash_split.n_test + '</td><td class="num">×' + mc.hash_split.miss_x + '</td><td class="num">×' + mc.hash_split.flat_miss_x + '</td><td class="num">' + Math.round(mc.hash_split.coverage_90 * 100) + '%</td></tr>' +
      '<tr><td>Walk-forward — fitted on the older half, tested on the newer half</td><td class="num">' + mc.walk_forward.n_train + '</td><td class="num">' + mc.walk_forward.n_test + '</td><td class="num">×' + mc.walk_forward.miss_x + '</td><td class="num">×' + mc.walk_forward.flat_miss_x + '</td><td class="num">' + Math.round(mc.walk_forward.coverage_90 * 100) + '%</td></tr>' +
      '</tbody></table></div>' +
      '<p>The flat baseline is one median multiple for every protocol. The size curve beats it on both splits, so it stays. A term is kept only if it beats the size curve on both splits too — and these did not:</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Candidate term</th><th class="num">Hash miss</th><th class="num">Walk miss</th><th>Kept?</th></tr></thead><tbody>' + terms + '</tbody></table></div>' +
      '<p>So growth does not move the value — it moves the momentum tag and the movers view. Age does not move the value — it moves the launch odds. The category multiple does not move the value — the peer table below is market context, and the detail view shows each row\'s nearest priced peers in its category instead.</p>' +
      '<h3>Launch odds — how likely a token in the next 2 years</h3><p>A Weibull survival curve over protocol age, fitted to all ' + mc.odds_fit.n_dated + ' dated protocols (shape ' + mc.odds_fit.shape_k + ', scale ' + mc.odds_fit.scale_years + ' years). The shape is below 1, so the hazard falls with age: a protocol that has run years with no token is less likely to launch soon than a young one. Held-out Brier score ' + mc.odds_fit.brier_held_out + '. Expected value is implied × odds. Rows with an unknown listing date take the board\'s median odds.</p>' +
      '<h3>Peer multiple — what the market pays per dollar of TVL</h3>' +
      '<p>For each category, the median market-cap / TVL ratio of the live tokens in that category with a usable market cap. The global median is ' + D.global_peer_multiple.toFixed(2) + '×. The table is context for the reader, not an input to the value.</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Category</th><th class="num">Peer multiple</th><th class="num">Peers</th></tr></thead><tbody>' + peers + '</tbody></table></div>' +
      '<h3>Farm verdicts — costed, then judged against the board</h3><p>Every plan is priced on its own chain\'s gas tier (Ethereum about $8 a transaction, rollups about $0.30, Solana about $0.05, other chains about $0.50 — tiers, not quotes), plus the carry on the capital at 4% a year while it sits. The break-even share is the plan\'s cost divided by the expected value: the slice of the token supply a farmer would need for the plan to pay for itself. The verdict comes from the quartiles of that share across the board: the cheapest quarter is Farm, the dearest quarter Pricey, the rest Thin.</p>' +
      '<h3>Coverage</h3><p>The board holds ' + D.board_size + ' pre-token protocols: all ' + D.watchlist_size + ' on the snapshot\'s watchlist (TVL at or above ' + moneyFull(D.floor_usd) + ', no token recorded, not a wrapped, staked or bridged product of a token that trades) plus ' + D.early_size + ' early finds below that floor. ' + D.live_size + ' already-trading protocols are kept apart and shown at the market\'s own value. The ledger accounts for all ' + D.ledger.total + ' protocols in the snapshot: ' + D.ledger.ranked + ' ranked, ' + D.ledger.live + ' already trading, ' + D.ledger.set_aside + ' set aside, ' + D.ledger.versioned + ' versioned pools.</p>' +
      '<h3>Set aside — not ranked as launches</h3>' +
      '<p>' + D.set_aside_size + ' pre-token protocols are listed in the ledger instead of on the board: they are wrapped, staked or bridged products of a token that already trades (WBTC is Bitcoin on Ethereum; Binance staked ETH is ETH in a staking product), so their "token" is the underlying asset, not a fresh launch. Nothing is hidden.</p>' +
      '<p class="note">An implied value is the radar\'s own claim about what a token would be worth if the protocol\'s record stayed as it is. It is not a prediction that a token will be issued, or when — and a protocol the snapshot says records no token may still have one its record does not carry. The snapshot carries no points programmes, no funding, no team and no launch dates, so the radar cannot see them either: what it can see is size, age, growth, chains and category, and it says so where each one is used.</p>' +
      '</section>';
  }

  function render() {
    app.setAttribute('aria-busy', 'false');
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === (state.detail ? 'board' : state.view));
    });
    if (state.detail) renderDetail();
    else if (state.view === 'live') renderLive();
    else if (state.view === 'movers') renderMovers();
    else if (state.view === 'ledger') renderLedger();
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
