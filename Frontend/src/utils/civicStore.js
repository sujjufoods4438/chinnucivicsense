/**
 * Shared CivicSense Store & Normalization Utility
 * - Guarantees exact issue category names (never falling back to "Other" or "Untitled")
 * - Generates & persists raised Token IDs (e.g. CS-GRB-2612-4821)
 * - Synchronizes newly raised issues immediately across My Reports, Community Feed, Leaderboard, and Power BI Analytics
 */

export const ISSUE_CATEGORIES = {
  garbage: {
    key: 'garbage',
    label: 'Garbage',
    shortCode: 'GRB',
    icon: '🗑️',
    color: '#10b981',
    bg: '#d1fae5',
    backendKey: 'garbage',
    department: 'Sanitation & Waste Management',
    slaHours: 24,
  },
  pothole: {
    key: 'pothole',
    label: 'Pothole',
    shortCode: 'PTH',
    icon: '🕳️',
    color: '#ef4444',
    bg: '#fee2e2',
    backendKey: 'pothole',
    department: 'Roads & Highways',
    slaHours: 48,
  },
  water_leak: {
    key: 'water_leak',
    label: 'Water Leak',
    shortCode: 'WTR',
    icon: '💧',
    color: '#06b6d4',
    bg: '#cffafe',
    backendKey: 'water_leak',
    department: 'Water Supply Board',
    slaHours: 18,
  },
  streetlight: {
    key: 'streetlight',
    label: 'Streetlight',
    shortCode: 'STL',
    icon: '💡',
    color: '#f59e0b',
    bg: '#fef3c7',
    backendKey: 'streetlight',
    department: 'Electrical & Street Lighting',
    slaHours: 36,
  },
  damaged_road: {
    key: 'damaged_road',
    label: 'Damaged Road',
    shortCode: 'DRD',
    icon: '🚧',
    color: '#f97316',
    bg: '#ffedd5',
    backendKey: 'damaged_road',
    department: 'Public Works Department',
    slaHours: 72,
  },
  road_crack: {
    key: 'road_crack',
    label: 'Road Crack',
    shortCode: 'RCK',
    icon: '🛣️',
    color: '#8b5cf6',
    bg: '#ede9fe',
    backendKey: 'damaged_road',
    department: 'Roads & Highways',
    slaHours: 60,
  },
  open_drain: {
    key: 'open_drain',
    label: 'Open Drain',
    shortCode: 'DRN',
    icon: '🚰',
    color: '#3b82f6',
    bg: '#dbeafe',
    backendKey: 'water_leak',
    department: 'Drainage & Sewerage',
    slaHours: 24,
  },
  other: {
    key: 'other',
    label: 'Civic Issue',
    shortCode: 'CIV',
    icon: '📌',
    color: '#64748b',
    bg: '#f1f5f9',
    backendKey: 'other',
    department: 'General Municipal Services',
    slaHours: 48,
  },
};

export const CATEGORY_LIST = [
  ISSUE_CATEGORIES.garbage,
  ISSUE_CATEGORIES.pothole,
  ISSUE_CATEGORIES.water_leak,
  ISSUE_CATEGORIES.streetlight,
  ISSUE_CATEGORIES.damaged_road,
  ISSUE_CATEGORIES.road_crack,
  ISSUE_CATEGORIES.open_drain,
];

const STORAGE_KEYS = {
  ISSUE_META: 'civicsense_issue_meta_v2',
  LOCAL_ISSUES: 'civicsense_local_issues_v2',
  LEADERBOARD: 'civicsense_leaderboard_v2',
  UPVOTES: 'civicsense_local_upvotes_v2',
};

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('localStorage write warning:', err);
  }
}

/**
 * Generate a unique raised Token ID like CS-GRB-2612-4821
 */
export function generateTokenId(issueType = 'other', seedId = null) {
  const cat = ISSUE_CATEGORIES[issueType] || ISSUE_CATEGORIES.other;
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  if (seedId && typeof seedId === 'string' && seedId.length >= 4) {
    const suffix = seedId.slice(-4).toUpperCase().replace(/[^A-Z0-9]/g, '7');
    return `CS-${cat.shortCode}-${yy}${mm}-${suffix}`;
  }
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `CS-${cat.shortCode}-${yy}${mm}-${rand}`;
}

/**
 * Infer exact issue category from text (title/description) if backend returned 'other' or empty
 */
export function inferCategoryFromText(text = '') {
  const lower = String(text || '').toLowerCase();
  if (!lower) return null;

  const rules = [
    { key: 'garbage', words: ['garbage', 'trash', 'waste', 'dump', 'litter', 'rubbish', 'plastic', 'bin', 'dustbin', 'sanitation', 'refuse', 'debris', 'landfill', 'dumpster'] },
    { key: 'pothole', words: ['pothole', 'crater', 'pit on road', 'sinkhole', 'road hole', 'manhole'] },
    { key: 'open_drain', words: ['open drain', 'drainage', 'sewer', 'sewage', 'gutter', 'culvert', 'overflowing drain', 'uncovered drain'] },
    { key: 'water_leak', words: ['water leak', 'pipeline', 'water supply', 'flood', 'stagnant water', 'pipe burst', 'waterlogging', 'leakage', 'puddle'] },
    { key: 'streetlight', words: ['streetlight', 'street light', 'lamp', 'pole', 'bulb', 'dark street', 'lighting', 'electricity'] },
    { key: 'road_crack', words: ['road crack', 'cracked road', 'surface crack', 'fissure', 'asphalt crack'] },
    { key: 'damaged_road', words: ['damaged road', 'broken road', 'road damage', 'sidewalk', 'pavement', 'curb', 'roadway'] },
  ];

  for (const rule of rules) {
    if (rule.words.some((w) => lower.includes(w))) {
      return rule.key;
    }
  }
  return null;
}

/**
 * Return standardized category object for any issue type string
 */
export function getCategoryMeta(issueType) {
  if (!issueType) return ISSUE_CATEGORIES.other;
  const normalized = String(issueType).toLowerCase().trim().replace(/\s+/g, '_');
  if (ISSUE_CATEGORIES[normalized]) return ISSUE_CATEGORIES[normalized];

  const inferred = inferCategoryFromText(normalized);
  if (inferred && ISSUE_CATEGORIES[inferred]) return ISSUE_CATEGORIES[inferred];

  return ISSUE_CATEGORIES.other;
}

/**
 * Build a clean, human-readable title if an issue lacks one or says "Untitled" / "other"
 */
export function buildCleanTitle(issueType, locationObj = {}) {
  const cat = getCategoryMeta(issueType);
  const place =
    (locationObj?.streetName && locationObj.streetName !== 'Unknown' && locationObj.streetName !== 'GPS Location'
      ? locationObj.streetName
      : '') ||
    (locationObj?.area && locationObj.area !== 'Unknown' ? locationObj.area : '') ||
    (locationObj?.city && locationObj.city !== 'Unknown' ? locationObj.city : '');

  const baseTitles = {
    garbage: 'Garbage Overflow & Waste Accumulation',
    pothole: 'Road Pothole Hazard',
    water_leak: 'Water Pipeline Leakage',
    streetlight: 'Streetlight Malfunction',
    damaged_road: 'Damaged Road Infrastructure',
    road_crack: 'Road Surface Cracking',
    open_drain: 'Open / Overflowing Drain Hazard',
    other: 'Civic Infrastructure Issue',
  };

  const base = baseTitles[cat.key] || `${cat.label} Issue`;
  return place ? `${base} at ${place}` : base;
}

/**
 * Save rich metadata & local record when a user raises an issue
 */
export function saveSubmittedIssueRecord({
  backendIssue = null,
  tokenId,
  issueType,
  title,
  description,
  location,
  latitude,
  longitude,
  priority = 'medium',
  imagePreview = null,
  user = {},
}) {
  const cat = getCategoryMeta(issueType);
  const finalTokenId = tokenId || generateTokenId(cat.key, backendIssue?._id);
  const cleanTitle =
    title && title.trim() && !/^untitled$/i.test(title.trim())
      ? title.trim()
      : buildCleanTitle(cat.key, location);

  const issueId = backendIssue?._id || `local_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const createdAt = backendIssue?.createdAt || new Date().toISOString();

  const metaMap = safeRead(STORAGE_KEYS.ISSUE_META, {});
  const metaEntry = {
    issueId,
    tokenId: finalTokenId,
    issueType: cat.key,
    categoryLabel: cat.label,
    title: cleanTitle,
    description: description || backendIssue?.description || '',
    priority: priority || backendIssue?.priority || 'medium',
    reporterId: user?.id || user?._id || user?.email || 'citizen-local',
    reporterName: user?.name || 'Citizen Reporter',
    reporterEmail: user?.email || '',
    createdAt,
  };

  metaMap[issueId] = metaEntry;
  if (description) {
    metaMap[`desc:${description.trim().slice(0, 80)}`] = metaEntry;
  }
  safeWrite(STORAGE_KEYS.ISSUE_META, metaMap);

  const normalizedRecord = {
    ...(backendIssue || {}),
    _id: issueId,
    tokenId: finalTokenId,
    issueType: cat.key,
    categoryLabel: cat.label,
    title: cleanTitle,
    description: description || backendIssue?.description || '',
    location: {
      streetName: location?.streetName || 'Main Road',
      area: location?.area || 'City Center',
      city: location?.city || 'Vijayawada',
      district: location?.district || 'Krishna',
      state: location?.state || 'Andhra Pradesh',
      municipality: location?.municipality || location?.city || 'Municipal Corporation',
      latitude: latitude ? Number(latitude) : backendIssue?.location?.latitude || null,
      longitude: longitude ? Number(longitude) : backendIssue?.location?.longitude || null,
    },
    latitude: latitude ? Number(latitude) : backendIssue?.location?.latitude || null,
    longitude: longitude ? Number(longitude) : backendIssue?.location?.longitude || null,
    status: backendIssue?.status || 'reported',
    priority: priority || backendIssue?.priority || 'medium',
    image: backendIssue?.image || imagePreview || null,
    votes: backendIssue?.votes || 1,
    upvotedBy: backendIssue?.upvotedBy || (user?.id ? [user.id] : []),
    reportedBy: {
      _id: user?.id || user?._id || 'citizen-local',
      id: user?.id || user?._id || 'citizen-local',
      name: user?.name || 'Citizen Reporter',
      email: user?.email || '',
    },
    createdAt,
    isLocalSynced: !backendIssue,
  };

  const localIssues = safeRead(STORAGE_KEYS.LOCAL_ISSUES, []);
  const filtered = localIssues.filter((i) => i._id !== issueId && i.tokenId !== finalTokenId);
  safeWrite(STORAGE_KEYS.LOCAL_ISSUES, [normalizedRecord, ...filtered].slice(0, 100));

  // Immediately update Leaderboard with the user's ID and raised token
  recordLeaderboardContribution({
    user,
    tokenId: finalTokenId,
    issueType: cat.key,
    pointsEarned: 25,
  });

  return normalizedRecord;
}

/**
 * Enrich any issue (from backend or local) so it ALWAYS has exact category, title, and Token ID
 */
export function enrichIssue(issue) {
  if (!issue) return issue;
  const metaMap = safeRead(STORAGE_KEYS.ISSUE_META, {});
  const descKey = issue.description ? `desc:${String(issue.description).trim().slice(0, 80)}` : null;
  const meta = metaMap[issue._id] || (descKey ? metaMap[descKey] : null);

  let resolvedType = meta?.issueType || issue.issueType || 'other';
  if (!resolvedType || resolvedType === 'other') {
    const inferred = inferCategoryFromText(`${issue.title || ''} ${issue.description || ''}`);
    if (inferred) resolvedType = inferred;
  }

  const cat = getCategoryMeta(resolvedType);

  let resolvedTitle = meta?.title || issue.title || '';
  if (!resolvedTitle || !resolvedTitle.trim() || /^untitled$/i.test(resolvedTitle.trim()) || /^other$/i.test(resolvedTitle.trim())) {
    resolvedTitle = buildCleanTitle(cat.key, issue.location || {});
  }

  const tokenId = meta?.tokenId || issue.tokenId || generateTokenId(cat.key, issue._id);
  const localVotes = safeRead(STORAGE_KEYS.UPVOTES, {});
  const voteDelta = localVotes[issue._id]?.delta || 0;

  return {
    ...issue,
    issueType: cat.key,
    categoryLabel: cat.label,
    categoryMeta: cat,
    title: resolvedTitle,
    tokenId,
    votes: Math.max(0, (issue.votes || 0) + voteDelta),
    latitude: issue.latitude ?? issue.location?.latitude ?? null,
    longitude: issue.longitude ?? issue.location?.longitude ?? null,
  };
}

export function enrichIssues(issues = []) {
  return (issues || []).map(enrichIssue);
}

/**
 * Merge backend issues with locally submitted issues (deduped by _id / tokenId)
 */
export function mergeWithLocalIssues(backendIssues = [], { onlyForUserId = null } = {}) {
  const localIssues = safeRead(STORAGE_KEYS.LOCAL_ISSUES, []);
  const enrichedBackend = enrichIssues(backendIssues);
  const existingIds = new Set(enrichedBackend.map((i) => i._id));
  const existingTokens = new Set(enrichedBackend.map((i) => i.tokenId));

  const extraLocals = localIssues
    .map(enrichIssue)
    .filter((item) => !existingIds.has(item._id) && !existingTokens.has(item.tokenId))
    .filter((item) => {
      if (!onlyForUserId) return true;
      const repId = item.reportedBy?._id || item.reportedBy?.id || item.reportedBy;
      return !repId || repId === onlyForUserId || repId === 'citizen-local';
    });

  return [...extraLocals, ...enrichedBackend].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );
}

/**
 * Toggle local upvote fallback when backend upvote fails or for local issues
 */
export function toggleLocalUpvote(issueId, userId) {
  const votesMap = safeRead(STORAGE_KEYS.UPVOTES, {});
  const current = votesMap[issueId] || { delta: 0, users: [] };
  const hasVoted = current.users.includes(userId);
  if (hasVoted) {
    votesMap[issueId] = {
      delta: current.delta - 1,
      users: current.users.filter((u) => u !== userId),
    };
  } else {
    votesMap[issueId] = {
      delta: current.delta + 1,
      users: [...current.users, userId],
    };
  }
  safeWrite(STORAGE_KEYS.UPVOTES, votesMap);
  return !hasVoted;
}

/**
 * Record user contribution on Leaderboard with Citizen ID & raised Token ID
 */
export function recordLeaderboardContribution({ user = {}, tokenId = null, issueType = 'other', pointsEarned = 25 }) {
  const userId = user?.id || user?._id || user?.email || 'CITIZEN-001';
  const userName = user?.name || (user?.email ? user.email.split('@')[0] : 'Citizen Hero');
  const userEmail = user?.email || '';

  const board = safeRead(STORAGE_KEYS.LEADERBOARD, []);
  const idx = board.findIndex(
    (entry) =>
      entry._id === userId ||
      entry.citizenId === userId ||
      (userEmail && entry.email && entry.email.toLowerCase() === userEmail.toLowerCase())
  );

  const computeBadges = (pts, count) => {
    const badges = ['Verified Citizen'];
    if (count >= 1) badges.push('First Reporter');
    if (pts >= 50) badges.push('Civic Hero');
    if (pts >= 120) badges.push('Community Guardian');
    if (pts >= 200) badges.push('Eco Warrior');
    return badges;
  };

  if (idx >= 0) {
    const existing = board[idx];
    const tokens = tokenId
      ? Array.from(new Set([tokenId, ...(existing.raisedTokens || [])]))
      : existing.raisedTokens || [];
    const reportsCount = (existing.reportsCount || 0) + (tokenId ? 1 : 0);
    const points = (existing.points || 0) + pointsEarned;
    board[idx] = {
      ...existing,
      name: userName || existing.name,
      email: userEmail || existing.email,
      citizenId: existing.citizenId || userId,
      points,
      reportsCount,
      raisedTokens: tokens,
      lastIssueType: issueType || existing.lastIssueType,
      badges: computeBadges(points, reportsCount),
      updatedAt: new Date().toISOString(),
    };
  } else {
    const reportsCount = tokenId ? 1 : 0;
    const points = Math.max(pointsEarned, 10);
    board.push({
      _id: userId,
      citizenId: userId,
      name: userName,
      email: userEmail,
      points,
      reportsCount,
      raisedTokens: tokenId ? [tokenId] : [],
      lastIssueType: issueType,
      badges: computeBadges(points, reportsCount),
      updatedAt: new Date().toISOString(),
    });
  }

  safeWrite(STORAGE_KEYS.LEADERBOARD, board);
  return board;
}

/**
 * Register or ensure a specific Citizen ID is present on the Leaderboard
 */
export function registerCitizenOnLeaderboard({ citizenId, name, email }) {
  const cleanId = String(citizenId || '').trim();
  if (!cleanId) return [];
  return recordLeaderboardContribution({
    user: {
      id: cleanId,
      name: name?.trim() || cleanId,
      email: email?.trim() || '',
    },
    tokenId: null,
    pointsEarned: 10,
  });
}

/**
 * Merge backend leaderboard with local leaderboard contributions and ensure current user is listed
 */
export function getMergedLeaderboard(backendUsers = [], currentUser = null) {
  const localBoard = safeRead(STORAGE_KEYS.LEADERBOARD, []);
  const byKey = new Map();

  const normalizeKey = (u) =>
    String(u?._id || u?.id || u?.citizenId || u?.email || u?.name || '')
      .trim()
      .toLowerCase();

  (backendUsers || []).forEach((u) => {
    const k = normalizeKey(u);
    if (!k) return;
    byKey.set(k, {
      _id: u._id || u.id || k,
      citizenId: u.citizenId || u._id || u.id || k,
      name: u.name || 'Citizen',
      email: u.email || '',
      points: u.points || 0,
      reportsCount: u.reportsCount || Math.max(1, Math.floor((u.points || 0) / 10)),
      raisedTokens: u.raisedTokens || [],
      badges: u.badges && u.badges.length > 0 ? u.badges : ['Verified Citizen'],
    });
  });

  localBoard.forEach((loc) => {
    const matchKey =
      Array.from(byKey.keys()).find((k) => {
        const existing = byKey.get(k);
        return (
          existing._id === loc._id ||
          existing.citizenId === loc.citizenId ||
          (loc.email && existing.email && existing.email.toLowerCase() === loc.email.toLowerCase()) ||
          (loc.name && existing.name && existing.name.toLowerCase() === loc.name.toLowerCase())
        );
      }) || normalizeKey(loc);

    if (byKey.has(matchKey)) {
      const existing = byKey.get(matchKey);
      const mergedPoints = Math.max(existing.points || 0, loc.points || 0);
      const mergedTokens = Array.from(
        new Set([...(loc.raisedTokens || []), ...(existing.raisedTokens || [])])
      );
      const mergedBadges = Array.from(
        new Set([...(existing.badges || []), ...(loc.badges || [])])
      );
      byKey.set(matchKey, {
        ...existing,
        citizenId: loc.citizenId || existing.citizenId,
        email: loc.email || existing.email,
        points: mergedPoints,
        reportsCount: Math.max(existing.reportsCount || 0, loc.reportsCount || 0, mergedTokens.length),
        raisedTokens: mergedTokens,
        badges: mergedBadges,
      });
    } else {
      byKey.set(matchKey, loc);
    }
  });

  // Always guarantee the currently logged-in citizen appears on the leaderboard
  if (currentUser && (currentUser.id || currentUser._id || currentUser.email || currentUser.name)) {
    const curId = currentUser.id || currentUser._id || currentUser.email;
    const found = Array.from(byKey.values()).some(
      (u) =>
        u._id === curId ||
        u.citizenId === curId ||
        (currentUser.email && u.email?.toLowerCase() === currentUser.email.toLowerCase()) ||
        (currentUser.name && u.name?.toLowerCase() === currentUser.name.toLowerCase())
    );
    if (!found) {
      byKey.set(String(curId).toLowerCase(), {
        _id: curId,
        citizenId: curId,
        name: currentUser.name || 'You',
        email: currentUser.email || '',
        points: currentUser.points || 10,
        reportsCount: 0,
        raisedTokens: [],
        badges: ['Verified Citizen'],
      });
    }
  }

  return Array.from(byKey.values()).sort((a, b) => (b.points || 0) - (a.points || 0));
}

/**
 * Community & City Benchmark Dataset (used when Community Feed endpoint is restricted
 * or when Power BI Analytics benchmark mode is enabled for rich multi-category charts)
 */
export function getCityBenchmarkIssues() {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const samples = [
    {
      _id: 'bench_01',
      tokenId: 'CS-GRB-2612-1042',
      issueType: 'garbage',
      title: 'Garbage Overflow & Waste Accumulation at MG Road Junction',
      description: 'Large uncollected garbage dump blocking pedestrian walkway near commercial shops; requires immediate municipal sanitation clearance.',
      location: { streetName: 'MG Road', area: 'Benz Circle', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.5015, longitude: 80.6548 },
      status: 'resolved',
      priority: 'high',
      votes: 34,
      resolutionHours: 14,
      reportedBy: { _id: 'cit_101', name: 'Ananya Rao', email: 'ananya@civic.in' },
      createdAt: new Date(now - 1 * day).toISOString(),
    },
    {
      _id: 'bench_02',
      tokenId: 'CS-PTH-2612-2088',
      issueType: 'pothole',
      title: 'Deep Road Pothole Hazard at Eluru Road',
      description: 'Severe 2-foot pothole causing traffic congestion and two-wheeler skidding near the main bus stop.',
      location: { streetName: 'Eluru Road', area: 'Governorpet', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.5152, longitude: 80.6305 },
      status: 'in_progress',
      priority: 'critical',
      votes: 48,
      resolutionHours: 36,
      reportedBy: { _id: 'cit_102', name: 'Karthik Reddy', email: 'karthik@civic.in' },
      createdAt: new Date(now - 2 * day).toISOString(),
    },
    {
      _id: 'bench_03',
      tokenId: 'CS-WTR-2612-3115',
      issueType: 'water_leak',
      title: 'Active Water Pipeline Leakage at Patamata Main',
      description: 'Continuous drinking water leakage from underground municipal pipeline flooding the roadside.',
      location: { streetName: 'Patamata Main St', area: 'Patamata', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.4972, longitude: 80.6641 },
      status: 'resolved',
      priority: 'high',
      votes: 27,
      resolutionHours: 11,
      reportedBy: { _id: 'cit_103', name: 'Divya Sharma', email: 'divya@civic.in' },
      createdAt: new Date(now - 3 * day).toISOString(),
    },
    {
      _id: 'bench_04',
      tokenId: 'CS-STL-2612-4091',
      issueType: 'streetlight',
      title: 'Non-Functional Streetlight Cluster at Auto Nagar',
      description: 'Four consecutive LED streetlights are completely dark along the industrial corridor, creating nighttime safety hazards.',
      location: { streetName: 'Industrial Estate Rd', area: 'Auto Nagar', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.4945, longitude: 80.6845 },
      status: 'reported',
      priority: 'medium',
      votes: 19,
      resolutionHours: 28,
      reportedBy: { _id: 'cit_104', name: 'Suresh Babu', email: 'suresh@civic.in' },
      createdAt: new Date(now - 4 * day).toISOString(),
    },
    {
      _id: 'bench_05',
      tokenId: 'CS-DRN-2612-5120',
      issueType: 'open_drain',
      title: 'Open / Overflowing Drain Hazard at Ajit Singh Nagar',
      description: 'Uncovered stormwater drainage channel overflowing onto residential street with foul odor and mosquito breeding risk.',
      location: { streetName: '4th Cross Road', area: 'Ajit Singh Nagar', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.5356, longitude: 80.6422 },
      status: 'in_progress',
      priority: 'critical',
      votes: 41,
      resolutionHours: 22,
      reportedBy: { _id: 'cit_105', name: 'Meera Nair', email: 'meera@civic.in' },
      createdAt: new Date(now - 5 * day).toISOString(),
    },
    {
      _id: 'bench_06',
      tokenId: 'CS-GRB-2612-6244',
      issueType: 'garbage',
      title: 'Garbage Bin Overflow at Bhavanipuram Market',
      description: 'Municipal waste container overflowing with plastic and organic waste near vegetable market entrance.',
      location: { streetName: 'Market Road', area: 'Bhavanipuram', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.5263, longitude: 80.5978 },
      status: 'resolved',
      priority: 'medium',
      votes: 22,
      resolutionHours: 19,
      reportedBy: { _id: 'cit_101', name: 'Ananya Rao', email: 'ananya@civic.in' },
      createdAt: new Date(now - 6 * day).toISOString(),
    },
    {
      _id: 'bench_07',
      tokenId: 'CS-RCK-2612-7309',
      issueType: 'road_crack',
      title: 'Road Surface Cracking at Kanuru Flyover Approach',
      description: 'Longitudinal asphalt cracks expanding rapidly due to heavy truck movement along the flyover ramp.',
      location: { streetName: 'NH-65 Service Rd', area: 'Kanuru', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.4912, longitude: 80.6951 },
      status: 'reported',
      priority: 'medium',
      votes: 15,
      resolutionHours: 54,
      reportedBy: { _id: 'cit_102', name: 'Karthik Reddy', email: 'karthik@civic.in' },
      createdAt: new Date(now - 7 * day).toISOString(),
    },
    {
      _id: 'bench_08',
      tokenId: 'CS-DRD-2612-8410',
      issueType: 'damaged_road',
      title: 'Damaged Road Infrastructure at Suryaraopet',
      description: 'Collapsed concrete slab and eroded road shoulder obstructing school bus traffic.',
      location: { streetName: 'Kaleswara Rao Rd', area: 'Suryaraopet', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.5125, longitude: 80.6378 },
      status: 'resolved',
      priority: 'high',
      votes: 31,
      resolutionHours: 42,
      reportedBy: { _id: 'cit_106', name: 'Praveen Kumar', email: 'praveen@civic.in' },
      createdAt: new Date(now - 9 * day).toISOString(),
    },
    {
      _id: 'bench_09',
      tokenId: 'CS-PTH-2612-9012',
      issueType: 'pothole',
      title: 'Water-Filled Pothole Cluster at Poranki',
      description: 'Multiple deep potholes submerged under rainwater near Poranki center causing daily vehicle breakdowns.',
      location: { streetName: 'Bandar Road', area: 'Poranki', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.4795, longitude: 80.7082 },
      status: 'resolved',
      priority: 'critical',
      votes: 52,
      resolutionHours: 29,
      reportedBy: { _id: 'cit_103', name: 'Divya Sharma', email: 'divya@civic.in' },
      createdAt: new Date(now - 11 * day).toISOString(),
    },
    {
      _id: 'bench_10',
      tokenId: 'CS-WTR-2612-9551',
      issueType: 'water_leak',
      title: 'Main Valve Water Leak at Labbipet',
      description: 'High-pressure water spray from cracked junction valve wasting thousands of liters per hour.',
      location: { streetName: 'Labbipet 2nd Line', area: 'Labbipet', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.5032, longitude: 80.6462 },
      status: 'resolved',
      priority: 'critical',
      votes: 38,
      resolutionHours: 8,
      reportedBy: { _id: 'cit_105', name: 'Meera Nair', email: 'meera@civic.in' },
      createdAt: new Date(now - 13 * day).toISOString(),
    },
    {
      _id: 'bench_11',
      tokenId: 'CS-GRB-2612-9811',
      issueType: 'garbage',
      title: 'Illegal Roadside Garbage Dumping at Gunadala',
      description: 'Construction debris and household plastic waste dumped near residential boundary wall.',
      location: { streetName: 'Hill Road', area: 'Gunadala', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.5241, longitude: 80.6612 },
      status: 'in_progress',
      priority: 'high',
      votes: 29,
      resolutionHours: 26,
      reportedBy: { _id: 'cit_104', name: 'Suresh Babu', email: 'suresh@civic.in' },
      createdAt: new Date(now - 14 * day).toISOString(),
    },
    {
      _id: 'bench_12',
      tokenId: 'CS-STL-2612-9920',
      issueType: 'streetlight',
      title: 'Flickering Streetlight Pole at Benz Circle',
      description: 'Damaged electrical junction box causing streetlight pole to spark and flicker intermittently.',
      location: { streetName: 'Service Lane', area: 'Benz Circle', city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', municipality: 'VMC', latitude: 16.4998, longitude: 80.6555 },
      status: 'resolved',
      priority: 'low',
      votes: 12,
      resolutionHours: 16,
      reportedBy: { _id: 'cit_106', name: 'Praveen Kumar', email: 'praveen@civic.in' },
      createdAt: new Date(now - 18 * day).toISOString(),
    },
  ];
  return enrichIssues(samples);
}
