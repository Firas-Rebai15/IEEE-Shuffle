/* ═══════════════════════════════════════════════════════════════
   IEEE SHUFFLE — script.js
   Architecture: StorageManager → MemberManager → BoardGenerator → UIController
   ═══════════════════════════════════════════════════════════════ */

'use strict';

/* ════════════════════════════════════════
   CONSTANTS & CONFIG
════════════════════════════════════════ */

const POSITIONS = ['Chair', 'Vice Chair', 'Treasurer', 'HR Manager', 'Secretary', 'Graphic Designer', 'Video Editor'];

const POSITION_ICONS = {
  'Chair': '👑', 'Vice Chair': '🥈', 'Treasurer': '💰',
  'HR Manager': '🤝', 'Secretary': '📝', 'Graphic Designer': '🎨', 'Video Editor': '🎬'
};

/* Position scoring weights: each key maps to stat weights summing to 1.0 */
const POSITION_WEIGHTS = {
  'Chair':            { leadership: 0.40, softSkills: 0.30, hardWork: 0.20, hardSkills: 0.05, creativity: 0.05 },
  'Vice Chair':       { leadership: 0.35, softSkills: 0.25, hardWork: 0.25, hardSkills: 0.10, creativity: 0.05 },
  'Treasurer':        { leadership: 0.10, softSkills: 0.20, hardWork: 0.30, hardSkills: 0.35, creativity: 0.05 },
  'HR Manager':       { leadership: 0.30, softSkills: 0.40, hardWork: 0.20, hardSkills: 0.05, creativity: 0.05 },
  'Secretary':        { leadership: 0.10, softSkills: 0.30, hardWork: 0.35, hardSkills: 0.20, creativity: 0.05 },
  'Graphic Designer': { leadership: 0.05, softSkills: 0.15, hardWork: 0.05, hardSkills: 0.35, creativity: 0.40 },
  'Video Editor':     { leadership: 0.05, softSkills: 0.05, hardWork: 0.20, hardSkills: 0.35, creativity: 0.35 }
};

/* Experience bonuses */
const SAME_ROLE_BONUS    = 0.15;
const RELATED_ROLE_BONUS = 0.07;

/* Related position pairs */
const RELATED_POSITIONS = [
  ['Chair', 'Vice Chair'],
  ['Graphic Designer', 'Video Editor'],
  ['HR Manager', 'Secretary']
];

/* Funny mode: stat to MAXIMIZE for each position (intentionally ironic) */
const FUNNY_MISMATCH_TARGET = {
  'Chair':            'creativity',
  'Vice Chair':       'hardSkills',
  'Treasurer':        'creativity',
  'HR Manager':       'hardSkills',
  'Secretary':        'leadership',
  'Graphic Designer': 'hardWork',
  'Video Editor':     'softSkills'
};


/* ════════════════════════════════════════
   STORAGE MANAGER
════════════════════════════════════════ */
const StorageManager = (() => {
  const KEY_MEMBERS = 'ieee_shuffle_members';
  const KEY_THEME   = 'ieee_shuffle_theme';

  function getMembers() {
    try { return JSON.parse(localStorage.getItem(KEY_MEMBERS)) || []; }
    catch { return []; }
  }

  function saveMembers(members) {
    localStorage.setItem(KEY_MEMBERS, JSON.stringify(members));
  }

  function getTheme() { return localStorage.getItem(KEY_THEME) || 'dark'; }
  function saveTheme(theme) { localStorage.setItem(KEY_THEME, theme); }

  function exportJSON(members) {
    const blob = new Blob([JSON.stringify(members, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = 'ieee_shuffle_members_' + Date.now() + '.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJSON(file, callback) {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = JSON.parse(e.target.result);
        if (!Array.isArray(data)) throw new Error('Invalid format');
        callback(null, data);
      } catch (err) { callback(err, null); }
    };
    reader.readAsText(file);
  }

  return { getMembers, saveMembers, getTheme, saveTheme, exportJSON, importJSON };
})();


/* ════════════════════════════════════════
   MEMBER MANAGER
════════════════════════════════════════ */
const MemberManager = (() => {
  let members = StorageManager.getMembers();

  function getAll()      { return [...members]; }
  function getById(id)   { return members.find(m => m.id === id) || null; }

  function add(memberData) {
    const member = {
      id: 'mbr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      createdAt: Date.now(),
      ...memberData
    };
    members.push(member);
    StorageManager.saveMembers(members);
    return member;
  }

  function update(id, memberData) {
    const idx = members.findIndex(m => m.id === id);
    if (idx === -1) return null;
    members[idx] = { ...members[idx], ...memberData };
    StorageManager.saveMembers(members);
    return members[idx];
  }

  function remove(id) {
    members = members.filter(m => m.id !== id);
    StorageManager.saveMembers(members);
  }

  function replaceAll(newMembers) {
    members = newMembers.map(m => ({
      id:        m.id || ('mbr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
      createdAt: m.createdAt || Date.now(),
      name:      m.name     || 'Unknown',
      photo:     m.photo    || null,
      position:  m.position || 'None',
      chapter:   m.chapter  || 'None',
      stats: {
        leadership: clamp(m.stats && m.stats.leadership != null ? m.stats.leadership : 3, 1, 5),
        softSkills: clamp(m.stats && m.stats.softSkills  != null ? m.stats.softSkills  : 3, 1, 5),
        hardWork:   clamp(m.stats && m.stats.hardWork    != null ? m.stats.hardWork    : 3, 1, 5),
        hardSkills: clamp(m.stats && m.stats.hardSkills  != null ? m.stats.hardSkills  : 3, 1, 5),
        creativity: clamp(m.stats && m.stats.creativity  != null ? m.stats.creativity  : 3, 1, 5)
      }
    }));
    StorageManager.saveMembers(members);
  }

  function filter(opts) {
    if (!opts) opts = {};
    var search   = opts.search   || '';
    var chapter  = opts.chapter  || '';
    var position = opts.position || '';
    var sort     = opts.sort     || 'name-asc';

    var result = members.slice();
    if (search) {
      var q = search.toLowerCase();
      result = result.filter(function(m) { return m.name.toLowerCase().indexOf(q) !== -1; });
    }
    if (chapter)  result = result.filter(function(m) { return m.chapter  === chapter; });
    if (position) result = result.filter(function(m) { return m.position === position; });

    var parts   = sort.split('-');
    var sortKey = parts[0];
    var sortDir = parts[1];

    result.sort(function(a, b) {
      if (sortKey === 'name') {
        var va = a.name.toLowerCase(), vb = b.name.toLowerCase();
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      } else if (sortKey === 'date') {
        return sortDir === 'asc' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt;
      } else {
        var sa = a.stats[sortKey] || 0, sb = b.stats[sortKey] || 0;
        return sortDir === 'asc' ? sa - sb : sb - sa;
      }
    });
    return result;
  }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  return { getAll, getById, add, update, remove, replaceAll, filter };
})();


/* ════════════════════════════════════════
   BOARD GENERATOR - RANDOMIZED OPTIMIZATION POOL
   Generates different boards every shuffle
════════════════════════════════════════ */
const BoardGenerator = (() => {
  const POOL_SIZE = 1000;
  const TOP_PERCENT = 0.05;

  function scoreForPosition(member, position) {
    var weights = POSITION_WEIGHTS[position];
    var stats = member.stats;
    var score = 0;

    Object.keys(weights).forEach(function (stat) {
      score += ((stats[stat] - 1) / 4) * weights[stat];
    });

    if (member.position === position) {
      score = Math.min(1, score + SAME_ROLE_BONUS);
    } else {
      RELATED_POSITIONS.forEach(function (pair) {
        if (pair.includes(member.position) && pair.includes(position)) {
          score = Math.min(1, score + RELATED_ROLE_BONUS);
        }
      });
    }

    return score;
  }

  function shuffleArray(array) {
    var copy = array.slice();

    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = copy[i];
      copy[i] = copy[j];
      copy[j] = temp;
    }

    return copy;
  }

  function createRandomBoard(members) {
    var shuffledMembers = shuffleArray(members);

    return POSITIONS.map(function (position, index) {
      var member = shuffledMembers[index];
      var score = scoreForPosition(member, position);

      return {
        position: position,
        member: member,
        score: score
      };
    });
  }

  function totalScore(board) {
    if (!board.length) return 0;

    return board.reduce(function (sum, item) {
      return sum + item.score;
    }, 0) / board.length;
  }

  function mismatchScore(board) {
    if (!board.length) return 0;

    return board.reduce(function (sum, item) {
      return sum + (1 - item.score);
    }, 0) / board.length;
  }

  function chaosScore(board) {
    var chaos = 0;

    board.forEach(function (item) {
      var member = item.member;
      var position = item.position;
      var stats = member.stats;

      if (position === 'Chair') {
        chaos += (6 - stats.leadership) / 5;
      }

      if (position === 'Treasurer') {
        chaos += stats.creativity / 5;
      }

      if (position === 'Graphic Designer') {
        chaos += (6 - stats.creativity) / 5;
      }

      if (position === 'Video Editor') {
        chaos += (6 - stats.creativity) / 5;
      }

      if (position === 'HR Manager') {
        chaos += (6 - stats.softSkills) / 5;
      }

      if (position === 'Secretary') {
        chaos += stats.leadership / 5;
      }
    });

    return chaos / board.length;
  }

  function generatePool(members) {
    var pool = [];

    for (var i = 0; i < POOL_SIZE; i++) {
      var board = createRandomBoard(members);

      pool.push({
        board: board,
        suitability: totalScore(board),
        mismatch: mismatchScore(board),
        chaos: chaosScore(board)
      });
    }

    return pool;
  }

  function pickRandomFrom(list) {
    if (!list.length) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  function addExplanations(board, mode) {
    return board.map(function (item) {
      return {
        position: item.position,
        member: item.member,
        score: item.score,
        explanation: buildExplanation(mode, item.member, item.position, item.score)
      };
    });
  }

  function generateBest(members) {
    if (members.length < POSITIONS.length) {
      alert('You need at least ' + POSITIONS.length + ' members.');
      return [];
    }

    var pool = generatePool(members);

    pool.sort(function (a, b) {
      return b.suitability - a.suitability;
    });

    var topCount = Math.max(1, Math.ceil(pool.length * TOP_PERCENT));
    var topBoards = pool.slice(0, topCount);

    var selected = pickRandomFrom(topBoards);
    return addExplanations(selected.board, 'best');
  }

  function generateWorst(members) {
    if (members.length < POSITIONS.length) {
      alert('You need at least ' + POSITIONS.length + ' members.');
      return [];
    }

    var pool = generatePool(members);

    pool.sort(function (a, b) {
      return a.suitability - b.suitability;
    });

    var bottomCount = Math.max(1, Math.ceil(pool.length * TOP_PERCENT));
    var worstBoards = pool.slice(0, bottomCount);

    var selected = pickRandomFrom(worstBoards);
    return addExplanations(selected.board, 'worst');
  }

  function generateRandom(members) {
    if (members.length < POSITIONS.length) {
      alert('You need at least ' + POSITIONS.length + ' members.');
      return [];
    }

    var board = createRandomBoard(members);
    return addExplanations(board, 'random');
  }

  function generateFunny(members) {
    if (members.length < POSITIONS.length) {
      alert('You need at least ' + POSITIONS.length + ' members.');
      return [];
    }

    var pool = generatePool(members);

    pool.sort(function (a, b) {
      return b.chaos - a.chaos;
    });

    var funnyCount = Math.max(1, Math.ceil(pool.length * TOP_PERCENT));
    var funnyBoards = pool.slice(0, funnyCount);

    var selected = pickRandomFrom(funnyBoards);
    return addExplanations(selected.board, 'funny');
  }

  function generateWeird(members) {
    if (members.length < POSITIONS.length) {
      alert('You need at least ' + POSITIONS.length + ' members.');
      return [];
    }

    var pool = generatePool(members);

    pool.sort(function (a, b) {
      var scoreA = a.chaos + a.mismatch;
      var scoreB = b.chaos + b.mismatch;
      return scoreB - scoreA;
    });

    var weirdCount = Math.max(1, Math.ceil(pool.length * TOP_PERCENT));
    var weirdBoards = pool.slice(0, weirdCount);

    var selected = pickRandomFrom(weirdBoards);
    return addExplanations(selected.board, 'weird');
  }

  function buildExplanation(mode, member, position, score) {
    var pct = Math.round(score * 100);
    var name = member.name.split(' ')[0];
    var s = member.stats;

    var statEntries = [
      ['leadership', s.leadership],
      ['softSkills', s.softSkills],
      ['hardWork', s.hardWork],
      ['hardSkills', s.hardSkills],
      ['creativity', s.creativity]
    ];

    statEntries.sort(function (a, b) {
      return b[1] - a[1];
    });

    var topStat = statEntries[0][0];
    var worstStat = statEntries[statEntries.length - 1][0];

    var statLabels = {
      leadership: 'leadership',
      softSkills: 'soft skills',
      hardWork: 'hard work',
      hardSkills: 'hard skills',
      creativity: 'creativity'
    };

    if (mode === 'best') {
      return name + ' is a strong fit for ' + position +
        ' with a ' + pct + '% suitability score. Their strongest point is ' +
        statLabels[topStat] + '.';
    }

    if (mode === 'worst') {
      return name + ' is a weak fit for ' + position +
        ' with only ' + pct + '% suitability. Their strongest skill, ' +
        statLabels[topStat] + ', does not help much here.';
    }

    if (mode === 'random') {
      return 'Random shuffle selected ' + name + ' as ' + position +
        '. No strategy, just IEEE destiny.';
    }

    if (mode === 'funny') {
      return name + ' became ' + position +
        ' because chaos wanted it. Their strongest stat is ' +
        statLabels[topStat] + ', so this choice is funny but possible.';
    }

    if (mode === 'weird') {
      return name + ' as ' + position +
        ' is weird because their weakest stat is ' +
        statLabels[worstStat] + '. Suitability: ' + pct + '%.';
    }

    return name + ' → ' + position + ' (' + pct + '%)';
  }

  return {
    generateBest,
    generateWorst,
    generateRandom,
    generateFunny,
    generateWeird,
    totalScore,
    scoreForPosition
  };
})();




/* ════════════════════════════════════════
   UI CONTROLLER
════════════════════════════════════════ */
const UIController = (() => {

  var currentPage     = 'dashboard';
  var editingMemberId = null;
  var formStats       = { leadership: 3, softSkills: 3, hardWork: 3, hardSkills: 3, creativity: 3 };
  var formPhotoBase64 = null;
  var filterState     = { search: '', chapter: '', position: '', sort: 'name-asc' };
  var confirmCallback = null;
  var dom             = {};

  function init() {
    cacheDOM();
    applyTheme(StorageManager.getTheme());
    bindEvents();
    navigateTo('dashboard');
  }

  function cacheDOM() {
    dom.pageDashboard        = document.getElementById('page-dashboard');
    dom.pageMembers          = document.getElementById('page-members');
    dom.pageShuffle          = document.getElementById('page-shuffle');
    dom.pageTitle            = document.getElementById('page-title');
    dom.sidebar              = document.getElementById('sidebar');
    dom.sidebarToggleBtn     = document.getElementById('sidebar-toggle-btn');
    dom.sidebarMobileBtn     = document.getElementById('sidebar-mobile-btn');
    dom.navItems             = document.querySelectorAll('.nav-item');
    dom.memberCountBadge     = document.getElementById('members-count-badge');
    dom.themeToggleBtn       = document.getElementById('theme-toggle-btn');
    dom.themeIcon            = document.getElementById('theme-icon');
    dom.themeLabel           = document.getElementById('theme-label');
    dom.searchInput          = document.getElementById('search-input');
    dom.filterChapter        = document.getElementById('filter-chapter');
    dom.filterPosition       = document.getElementById('filter-position');
    dom.sortSelect           = document.getElementById('sort-select');
    dom.addMemberBtn         = document.getElementById('add-member-btn');
    dom.emptyAddBtn          = document.getElementById('empty-add-btn');
    dom.membersGrid          = document.getElementById('members-grid');
    dom.membersEmpty         = document.getElementById('members-empty');
    dom.memberModal          = document.getElementById('member-modal');
    dom.modalTitle           = document.getElementById('modal-title');
    dom.memberForm           = document.getElementById('member-form');
    dom.memberName           = document.getElementById('member-name');
    dom.memberPosition       = document.getElementById('member-position');
    dom.memberChapter        = document.getElementById('member-chapter');
    dom.photoInput           = document.getElementById('photo-input');
    dom.photoPreview         = document.getElementById('photo-preview');
    dom.photoRemoveBtn       = document.getElementById('photo-remove-btn');
    dom.formCancelBtn        = document.getElementById('form-cancel-btn');
    dom.formSubmitBtn        = document.getElementById('form-submit-btn');
    dom.modalCloseBtn        = document.getElementById('modal-close-btn');
    dom.confirmModal         = document.getElementById('confirm-modal');
    dom.confirmTitle         = document.getElementById('confirm-title');
    dom.confirmMessage       = document.getElementById('confirm-message');
    dom.confirmCancel        = document.getElementById('confirm-cancel');
    dom.confirmOk            = document.getElementById('confirm-ok');
    dom.shuffleModeCards     = document.querySelectorAll('.shuffle-mode-card');
    dom.boardLoading         = document.getElementById('board-loading');
    dom.boardResult          = document.getElementById('board-result');
    dom.boardModeTitle       = document.getElementById('board-mode-title');
    dom.boardSubtitle        = document.getElementById('board-subtitle');
    dom.boardTotalScore      = document.getElementById('board-total-score');
    dom.boardCardsGrid       = document.getElementById('board-cards-grid');
    dom.shuffleEmpty         = document.getElementById('shuffle-empty');
    dom.shuffleGoMembersBtn  = document.getElementById('shuffle-go-members-btn');
    dom.exportBtn            = document.getElementById('export-btn');
    dom.importInput          = document.getElementById('import-input');
    dom.dcTotal              = document.getElementById('dc-total');
    dom.dcLeadership         = document.getElementById('dc-leadership');
    dom.dcSoftSkills         = document.getElementById('dc-softskills');
    dom.dcHardWork           = document.getElementById('dc-hardwork');
    dom.dcHardSkills         = document.getElementById('dc-hardskills');
    dom.dcCreativity         = document.getElementById('dc-creativity');
    dom.chapterChart         = document.getElementById('chapter-chart');
    dom.positionChart        = document.getElementById('position-chart');
    dom.skillsBarChart       = document.getElementById('skills-bar-chart');
  }

  /* ════════════════════════════════════════
     EVENTS
  ════════════════════════════════════════ */
  function bindEvents() {
    dom.navItems.forEach(function(item) {
      item.addEventListener('click', function(e) {
        e.preventDefault();
        navigateTo(item.dataset.page);
        dom.sidebar.classList.remove('mobile-open');
      });
    });

    dom.sidebarToggleBtn.addEventListener('click', function() {
      dom.sidebar.classList.toggle('collapsed');
    });
    dom.sidebarMobileBtn.addEventListener('click', function() {
      dom.sidebar.classList.toggle('mobile-open');
    });

    dom.themeToggleBtn.addEventListener('click', toggleTheme);

    dom.addMemberBtn.addEventListener('click', openAddModal);
    dom.emptyAddBtn.addEventListener('click', openAddModal);
    dom.memberForm.addEventListener('submit', handleFormSubmit);
    dom.formCancelBtn.addEventListener('click', closeModal);
    dom.modalCloseBtn.addEventListener('click', closeModal);
    dom.memberModal.addEventListener('click', function(e) { if (e.target === dom.memberModal) closeModal(); });

    dom.photoInput.addEventListener('change', handlePhotoUpload);
    dom.photoRemoveBtn.addEventListener('click', removePhoto);

    /* Star rating inputs */
    document.querySelectorAll('.stat-stars').forEach(function(container) {
      var statKey = container.dataset.stat;
      container.querySelectorAll('.star').forEach(function(star) {
        star.addEventListener('click', function() {
          setStatValue(statKey, parseInt(star.dataset.val));
        });
        star.addEventListener('mouseover', function() {
          highlightStars(container, parseInt(star.dataset.val));
        });
        star.addEventListener('mouseout', function() {
          highlightStars(container, formStats[statKey]);
        });
      });
    });

    dom.searchInput.addEventListener('input', debounce(function() {
      filterState.search = dom.searchInput.value;
      renderMembersGrid();
    }, 200));
    dom.filterChapter.addEventListener('change', function() {
      filterState.chapter = dom.filterChapter.value;
      renderMembersGrid();
    });
    dom.filterPosition.addEventListener('change', function() {
      filterState.position = dom.filterPosition.value;
      renderMembersGrid();
    });
    dom.sortSelect.addEventListener('change', function() {
      filterState.sort = dom.sortSelect.value;
      renderMembersGrid();
    });

    dom.confirmCancel.addEventListener('click', function() {
      dom.confirmModal.classList.add('hidden');
      confirmCallback = null;
    });
    dom.confirmOk.addEventListener('click', function() {
      dom.confirmModal.classList.add('hidden');
      if (typeof confirmCallback === 'function') confirmCallback();
      confirmCallback = null;
    });
    dom.confirmModal.addEventListener('click', function(e) {
      if (e.target === dom.confirmModal) { dom.confirmModal.classList.add('hidden'); confirmCallback = null; }
    });

    dom.shuffleModeCards.forEach(function(card) {
      card.addEventListener('click', function() { generateBoard(card.dataset.mode); });
    });
    dom.shuffleGoMembersBtn.addEventListener('click', function() { navigateTo('members'); });

    dom.exportBtn.addEventListener('click', function() {
      var members = MemberManager.getAll();
      if (!members.length) { showToast('No members to export.', 'info'); return; }
      StorageManager.exportJSON(members);
      showToast('Members exported successfully.', 'success');
    });

    dom.importInput.addEventListener('change', function(e) {
      var file = e.target.files[0];
      if (!file) return;
      StorageManager.importJSON(file, function(err, data) {
        if (err) { showToast('Invalid JSON file.', 'error'); return; }
        showConfirm(
          'Import Members',
          'This will replace all ' + MemberManager.getAll().length + ' current members with ' + data.length + ' imported members. Continue?',
          function() {
            MemberManager.replaceAll(data);
            updateAll();
            showToast('Imported ' + data.length + ' members.', 'success');
          }
        );
      });
      dom.importInput.value = '';
    });
  }

  /* ════════════════════════════════════════
     NAVIGATION
  ════════════════════════════════════════ */
  function navigateTo(page) {
    currentPage = page;
    var titles = { dashboard: 'Dashboard', members: 'Members', shuffle: 'Shuffle' };
    dom.pageTitle.textContent = titles[page] || page;

    dom.pageDashboard.classList.toggle('hidden', page !== 'dashboard');
    dom.pageMembers.classList.toggle('hidden',   page !== 'members');
    dom.pageShuffle.classList.toggle('hidden',   page !== 'shuffle');

    dom.navItems.forEach(function(item) {
      item.classList.toggle('active', item.dataset.page === page);
    });

    if (page === 'dashboard') renderDashboard();
    if (page === 'members')   renderMembersGrid();
    if (page === 'shuffle')   renderShufflePage();

    updateMemberBadge();
  }

  /* ════════════════════════════════════════
     THEME
  ════════════════════════════════════════ */
  function toggleTheme() {
    var current = document.documentElement.dataset.theme;
    var next = (current === 'dark') ? 'light' : 'dark';
    applyTheme(next);
    StorageManager.saveTheme(next);
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    dom.themeIcon.textContent  = (theme === 'dark') ? '☀️' : '🌙';
    dom.themeLabel.textContent = (theme === 'dark') ? 'Light Mode' : 'Dark Mode';
  }

  /* ════════════════════════════════════════
     DASHBOARD
  ════════════════════════════════════════ */
  function renderDashboard() {
    var members = MemberManager.getAll();
    var count   = members.length;
    dom.dcTotal.textContent = count;

    if (count === 0) {
      dom.dcLeadership.textContent = '—';
      dom.dcSoftSkills.textContent = '—';
      dom.dcHardWork.textContent   = '—';
      dom.dcHardSkills.textContent = '—';
      dom.dcCreativity.textContent = '—';
      dom.chapterChart.innerHTML   = '<p style="color:var(--text-muted);font-size:13px;padding:12px 0;">No data yet.</p>';
      dom.positionChart.innerHTML  = '<p style="color:var(--text-muted);font-size:13px;padding:12px 0;">No data yet.</p>';
      dom.skillsBarChart.innerHTML = '<p style="color:var(--text-muted);font-size:13px;padding:12px 0;">No data yet.</p>';
      return;
    }

    function avg(stat) {
      var total = 0;
      members.forEach(function(m) { total += m.stats[stat]; });
      return (total / count).toFixed(1);
    }

    dom.dcLeadership.textContent = avg('leadership');
    dom.dcSoftSkills.textContent = avg('softSkills');
    dom.dcHardWork.textContent   = avg('hardWork');
    dom.dcHardSkills.textContent = avg('hardSkills');
    dom.dcCreativity.textContent = avg('creativity');

    /* Chapter chart */
    var chapterCounts = {};
    members.forEach(function(m) {
      var key = m.chapter || 'None';
      chapterCounts[key] = (chapterCounts[key] || 0) + 1;
    });
    renderBarChart(dom.chapterChart, chapterCounts);

    /* Position chart */
    var posCounts = {};
    members.forEach(function(m) {
      var key = m.position || 'None';
      posCounts[key] = (posCounts[key] || 0) + 1;
    });
    renderBarChart(dom.positionChart, posCounts);

    /* Skills breakdown */
    var skillsData = [
      { key: 'leadership', label: 'Leadership', emoji: '🎯' },
      { key: 'softSkills', label: 'Soft Skills', emoji: '🤝' },
      { key: 'hardWork',   label: 'Hard Work',   emoji: '⚡' },
      { key: 'hardSkills', label: 'Hard Skills', emoji: '🔧' },
      { key: 'creativity', label: 'Creativity',  emoji: '🎨' }
    ];
    dom.skillsBarChart.innerHTML = skillsData.map(function(s) {
      var avgVal = parseFloat(avg(s.key));
      var pct    = ((avgVal - 1) / 4) * 100;
      return '<div class="skill-bar-row">' +
               '<div class="skill-bar-label">' + s.emoji + ' ' + s.label + '</div>' +
               '<div class="skill-bar-track">' +
                 '<div class="skill-bar-fill ' + s.key + '" style="width:' + pct + '%"></div>' +
               '</div>' +
               '<div class="skill-bar-val">' + avgVal + '</div>' +
             '</div>';
    }).join('');
  }

  function renderBarChart(container, counts) {
    var entries = Object.entries(counts).sort(function(a, b) { return b[1] - a[1]; });
    var max = 1;
    entries.forEach(function(e) { if (e[1] > max) max = e[1]; });
    container.innerHTML = entries.map(function(e) {
      var label = e[0], val = e[1];
      var pct = (val / max) * 100;
      return '<div class="chart-bar-row">' +
               '<div class="chart-bar-label" title="' + label + '">' + label + '</div>' +
               '<div class="chart-bar-track">' +
                 '<div class="chart-bar-fill" style="width:' + pct + '%"></div>' +
               '</div>' +
               '<div class="chart-bar-val">' + val + '</div>' +
             '</div>';
    }).join('');
  }

  /* ════════════════════════════════════════
     MEMBERS PAGE
  ════════════════════════════════════════ */
  function renderMembersGrid() {
    var allMembers = MemberManager.getAll();
    var members    = MemberManager.filter(filterState);

    if (allMembers.length === 0) {
      dom.membersGrid.innerHTML = '';
      dom.membersEmpty.classList.remove('hidden');
      updateMemberBadge();
      return;
    }
    dom.membersEmpty.classList.add('hidden');

    if (members.length === 0) {
      dom.membersGrid.innerHTML = '<div style="grid-column:1/-1"><div class="empty-state">' +
        '<div class="empty-illustration">🔍</div>' +
        '<h3>No results found</h3>' +
        '<p>Try adjusting your search or filters.</p></div></div>';
      return;
    }

    dom.membersGrid.innerHTML = members.map(function(m) { return memberCardHTML(m); }).join('');

    dom.membersGrid.querySelectorAll('.btn-card-edit').forEach(function(btn) {
      btn.addEventListener('click', function() { openEditModal(btn.dataset.id); });
    });
    dom.membersGrid.querySelectorAll('.btn-card-delete').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var id = btn.dataset.id;
        var m  = MemberManager.getById(id);
        showConfirm(
          'Delete ' + (m ? m.name : 'member') + '?',
          'This action cannot be undone.',
          function() {
            MemberManager.remove(id);
            updateAll();
            showToast('Member deleted.', 'info');
          }
        );
      });
    });

    updateMemberBadge();
  }

  function memberCardHTML(m) {
    var avatarHTML = m.photo
      ? '<img class="member-avatar" src="' + m.photo + '" alt="' + escapeHTML(m.name) + '" />'
      : '<div class="member-avatar-placeholder">' + getInitials(m.name) + '</div>';

    var chapterBadge  = (m.chapter  && m.chapter  !== 'None') ? '<span class="badge badge-chapter">'  + m.chapter  + '</span>' : '';
    var positionBadge = (m.position && m.position !== 'None') ? '<span class="badge badge-position">' + m.position + '</span>' : '';

    var statsArr = [
      { key: 'leadership', label: 'Leadership' },
      { key: 'softSkills', label: 'Soft Skills' },
      { key: 'hardWork',   label: 'Hard Work' },
      { key: 'hardSkills', label: 'Hard Skills' },
      { key: 'creativity', label: 'Creativity' }
    ];

    var statsHTML = statsArr.map(function(s) {
      var pct = ((m.stats[s.key] - 1) / 4) * 100;
      return '<div class="mini-stat-row">' +
               '<span class="mini-stat-label">' + s.label + '</span>' +
               '<div class="mini-stat-bar-track">' +
                 '<div class="mini-stat-bar-fill ' + s.key + '" style="width:' + pct + '%"></div>' +
               '</div>' +
               '<span class="mini-stat-val">' + m.stats[s.key] + '</span>' +
             '</div>';
    }).join('');

    return '<div class="member-card" data-id="' + m.id + '">' +
             '<div class="member-card-header">' +
               avatarHTML +
               '<div class="member-card-info">' +
                 '<div class="member-card-name">' + escapeHTML(m.name) + '</div>' +
                 '<div class="member-card-sub">' + (m.chapter !== 'None' ? m.chapter : '') + '</div>' +
               '</div>' +
             '</div>' +
             '<div class="member-card-badges">' + chapterBadge + positionBadge + '</div>' +
             '<div class="member-card-stats">' + statsHTML + '</div>' +
             '<div class="member-card-actions">' +
               '<button class="btn-card-action btn-card-edit" data-id="' + m.id + '">✏️ Edit</button>' +
               '<button class="btn-card-action btn-card-delete" data-id="' + m.id + '">🗑️ Delete</button>' +
             '</div>' +
           '</div>';
  }

  function updateMemberBadge() {
    dom.memberCountBadge.textContent = MemberManager.getAll().length;
  }

  /* ════════════════════════════════════════
     MEMBER MODAL
  ════════════════════════════════════════ */
  function openAddModal() {
    editingMemberId = null;
    formStats = { leadership: 3, softSkills: 3, hardWork: 3, hardSkills: 3, creativity: 3 };
    formPhotoBase64 = null;
    dom.modalTitle.textContent    = 'Add Member';
    dom.formSubmitBtn.textContent = 'Add Member';
    dom.memberName.value          = '';
    dom.memberPosition.value      = 'None';
    dom.memberChapter.value       = 'None';
    resetPhotoUI();
    refreshAllStars();
    dom.memberModal.classList.remove('hidden');
    setTimeout(function() { dom.memberName.focus(); }, 50);
  }

  function openEditModal(id) {
    var m = MemberManager.getById(id);
    if (!m) return;
    editingMemberId = id;
    formStats = {
      leadership: m.stats.leadership,
      softSkills: m.stats.softSkills,
      hardWork:   m.stats.hardWork,
      hardSkills: m.stats.hardSkills,
      creativity: m.stats.creativity
    };
    formPhotoBase64 = m.photo || null;
    dom.modalTitle.textContent    = 'Edit Member';
    dom.formSubmitBtn.textContent = 'Save Changes';
    dom.memberName.value          = m.name;
    dom.memberPosition.value      = m.position || 'None';
    dom.memberChapter.value       = m.chapter  || 'None';

    if (formPhotoBase64) {
      dom.photoPreview.innerHTML = '<img src="' + formPhotoBase64 + '" alt="Photo" style="width:100%;height:100%;object-fit:cover;" />';
      dom.photoRemoveBtn.classList.remove('hidden');
    } else {
      resetPhotoUI();
    }

    refreshAllStars();
    dom.memberModal.classList.remove('hidden');
    setTimeout(function() { dom.memberName.focus(); }, 50);
  }

  function closeModal() {
    dom.memberModal.classList.add('hidden');
    editingMemberId = null;
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    var name = dom.memberName.value.trim();
    if (!name) { showToast('Please enter a name.', 'error'); dom.memberName.focus(); return; }

    var memberData = {
      name:     name,
      position: dom.memberPosition.value,
      chapter:  dom.memberChapter.value,
      photo:    formPhotoBase64,
      stats:    {
        leadership: formStats.leadership,
        softSkills: formStats.softSkills,
        hardWork:   formStats.hardWork,
        hardSkills: formStats.hardSkills,
        creativity: formStats.creativity
      }
    };

    if (editingMemberId) {
      MemberManager.update(editingMemberId, memberData);
      showToast('Member updated.', 'success');
    } else {
      MemberManager.add(memberData);
      showToast('Member added!', 'success');
    }

    closeModal();
    updateAll();
  }

  function handlePhotoUpload(e) {
    var file = e.target.files[0];
    if (!file) return;
    if (file.size > 300 * 1024) {
      showToast('Photo must be under 300 KB.', 'error');
      dom.photoInput.value = '';
      return;
    }
    var reader = new FileReader();
    reader.onload = function(ev) {
      formPhotoBase64 = ev.target.result;
      dom.photoPreview.innerHTML = '<img src="' + formPhotoBase64 + '" alt="Preview" style="width:100%;height:100%;object-fit:cover;" />';
      dom.photoRemoveBtn.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  }

  function removePhoto() {
    formPhotoBase64 = null;
    dom.photoInput.value = '';
    resetPhotoUI();
  }

  function resetPhotoUI() {
    dom.photoPreview.innerHTML = '<span class="photo-placeholder-icon">👤</span>';
    dom.photoRemoveBtn.classList.add('hidden');
  }

  function setStatValue(statKey, val) {
    formStats[statKey] = val;
    var container = document.querySelector('.stat-stars[data-stat="' + statKey + '"]');
    if (container) {
      highlightStars(container, val);
      var label = container.closest('.stat-input-row').querySelector('.stat-value-label');
      if (label) label.textContent = val;
    }
  }

  function highlightStars(container, val) {
    container.querySelectorAll('.star').forEach(function(star) {
      star.classList.toggle('active', parseInt(star.dataset.val) <= val);
    });
  }

  function refreshAllStars() {
    document.querySelectorAll('.stat-stars').forEach(function(container) {
      var statKey = container.dataset.stat;
      highlightStars(container, formStats[statKey]);
      var label = container.closest('.stat-input-row').querySelector('.stat-value-label');
      if (label) label.textContent = formStats[statKey];
    });
  }

  /* ════════════════════════════════════════
     SHUFFLE PAGE
  ════════════════════════════════════════ */
  function renderShufflePage() {
    var members   = MemberManager.getAll();
    var hasEnough = members.length >= POSITIONS.length;

    dom.shuffleModeCards.forEach(function(c) {
      c.style.opacity       = hasEnough ? '1' : '0.4';
      c.style.pointerEvents = hasEnough ? 'auto' : 'none';
    });
    dom.shuffleEmpty.classList.toggle('hidden', hasEnough);
    dom.boardResult.classList.add('hidden');
    dom.boardLoading.classList.add('hidden');
  }

  function generateBoard(mode) {
    var members = MemberManager.getAll();
    if (members.length < POSITIONS.length) {
      showToast('Need at least ' + POSITIONS.length + ' members to generate a board.', 'error');
      return;
    }

    dom.boardLoading.classList.remove('hidden');
    dom.boardResult.classList.add('hidden');

    setTimeout(function() {
      var board;
      try {
        switch (mode) {
          case 'best':   board = BoardGenerator.generateBest(members);   break;
          case 'worst':  board = BoardGenerator.generateWorst(members);  break;
          case 'random': board = BoardGenerator.generateRandom(members); break;
          case 'funny':  board = BoardGenerator.generateFunny(members);  break;
          case 'weird':  board = BoardGenerator.generateWeird(members);  break;
          default:       board = BoardGenerator.generateRandom(members);
        }
      } catch (err) {
        dom.boardLoading.classList.add('hidden');
        showToast('Error generating board. Try again.', 'error');
        console.error(err);
        return;
      }

      dom.boardLoading.classList.add('hidden');
      renderBoard(mode, board);
    }, 90);
  }

  function renderBoard(mode, board) {
    var modeMeta = {
      best:   { title: '🏆 Best Board',   sub: 'Globally optimized using the Hungarian Algorithm — no greedy guessing.' },
      worst:  { title: '💔 Worst Board',  sub: 'Intentionally the least suitable ExCom possible.' },
      random: { title: '🎲 Random Board', sub: 'Completely random — no method to the madness.' },
      funny:  { title: '😂 Funny Board',  sub: 'Hilarious mismatches for the amusement of your branch.' },
      weird:  { title: '🤪 Weird Board',  sub: 'Maximum mismatch. Maximum chaos. Zero apologies.' }
    };

    var meta = modeMeta[mode] || modeMeta.random;
    dom.boardModeTitle.textContent = meta.title;
    dom.boardSubtitle.textContent  = meta.sub;

    var avgScore = BoardGenerator.totalScore(board);
    dom.boardTotalScore.textContent = 'Avg Fit: ' + Math.round(avgScore * 100) + '%';

    dom.boardCardsGrid.innerHTML = board.map(function(entry, i) {
      return boardCardHTML(entry, i);
    }).join('');

    dom.boardResult.classList.remove('hidden');
    dom.boardResult.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function boardCardHTML(entry, index) {
    var pos   = entry.position;
    var m     = entry.member;
    var score = entry.score;
    var expl  = entry.explanation;
    var pct   = Math.round(score * 100);

    var avatarHTML = m.photo
      ? '<img class="board-pos-avatar" src="' + m.photo + '" alt="' + escapeHTML(m.name) + '" />'
      : '<div class="board-pos-avatar-placeholder">' + getInitials(m.name) + '</div>';

    var statsArr = [
      { key: 'leadership', label: 'Leadership' },
      { key: 'softSkills', label: 'Soft Skills' },
      { key: 'hardWork',   label: 'Hard Work' },
      { key: 'hardSkills', label: 'Hard Skills' },
      { key: 'creativity', label: 'Creativity' }
    ];

    var statsRows = statsArr.map(function(s) {
      var val = m.stats[s.key];
      var stars = '';
      for (var i = 0; i < 5; i++) {
        stars += '<span class="board-stat-star ' + (i < val ? 'lit' : 'dim') + '">★</span>';
      }
      return '<div class="board-stat-row">' +
               '<span class="board-stat-label">' + s.label + '</span>' +
               '<div class="board-stat-stars">' + stars + '</div>' +
             '</div>';
    }).join('');

    var chapterTag  = m.chapter  !== 'None' ? m.chapter  : '';
    var positionTag = m.position !== 'None' ? 'Previously: ' + m.position : 'No prior position';
    var metaText    = chapterTag ? chapterTag + ' · ' + positionTag : positionTag;

    return '<div class="board-pos-card" style="animation-delay:' + (index * 0.06) + 's">' +
             '<div class="board-pos-header">' +
               '<span class="board-pos-icon">' + (POSITION_ICONS[pos] || '📌') + '</span>' +
               '<span class="board-pos-title">' + pos + '</span>' +
               '<span class="board-pos-score-badge">' + pct + '%</span>' +
             '</div>' +
             '<div class="board-pos-body">' +
               '<div class="board-pos-member">' +
                 avatarHTML +
                 '<div>' +
                   '<div class="board-pos-name">' + escapeHTML(m.name) + '</div>' +
                   '<div class="board-pos-meta">' + escapeHTML(metaText) + '</div>' +
                 '</div>' +
               '</div>' +
               '<div class="board-pos-stats">' + statsRows + '</div>' +
               '<div class="board-explanation">' + escapeHTML(expl) + '</div>' +
             '</div>' +
           '</div>';
  }

  /* ════════════════════════════════════════
     CONFIRM MODAL
  ════════════════════════════════════════ */
  function showConfirm(title, message, onConfirm) {
    dom.confirmTitle.textContent   = title;
    dom.confirmMessage.textContent = message;
    confirmCallback = onConfirm;
    dom.confirmModal.classList.remove('hidden');
  }

  /* ════════════════════════════════════════
     TOAST
  ════════════════════════════════════════ */
  function showToast(message, type) {
    if (!type) type = 'info';
    var icons = { success: '✅', error: '❌', info: 'ℹ️' };
    var toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.innerHTML = '<span class="toast-icon">' + (icons[type] || 'ℹ️') + '</span><span>' + escapeHTML(message) + '</span>';
    document.getElementById('toast-container').appendChild(toast);
    setTimeout(function() {
      toast.classList.add('removing');
      setTimeout(function() { toast.remove(); }, 300);
    }, 3000);
  }

  /* ════════════════════════════════════════
     UTILITIES
  ════════════════════════════════════════ */
  function updateAll() {
    updateMemberBadge();
    if (currentPage === 'dashboard') renderDashboard();
    if (currentPage === 'members')   renderMembersGrid();
    if (currentPage === 'shuffle')   renderShufflePage();
  }

  function getInitials(name) {
    var parts = name.trim().split(' ');
    var initials = '';
    for (var i = 0; i < Math.min(2, parts.length); i++) {
      if (parts[i] && parts[i][0]) initials += parts[i][0].toUpperCase();
    }
    return initials || '?';
  }

  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function debounce(fn, delay) {
    var timer;
    return function() {
      var args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function() { fn.apply(null, args); }, delay);
    };
  }

  return { init: init };
})();


/* ════════════════════════════════════════
   BOOTSTRAP
════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', function() {
  UIController.init();
});
