/* ==========================================================================
   storage.js — data layer (localStorage)
   Every read/write goes through OX.Store. To move to a backend, replace the
   bodies of these functions with fetch() calls (see README.md).
   ========================================================================== */
window.OX = window.OX || {};

OX.STATUSES = ['Draft', 'Requirements Collection', 'Under Review', 'Approved', 'In Development', 'Completed'];

OX.Store = (function () {
  'use strict';

  const KEY = { projects: 'ox_projects_v1', settings: 'ox_settings_v1', activity: 'ox_activity_v1', seq: 'ox_docseq_v1' };

  const DEFAULT_SETTINGS = {
    companyName: 'Oxiford Technologies',
    logo: '',
    address: '',
    email: '',
    phone: '',
    website: '',
    tagline: 'Transforming Ideas Into Structured Software Solutions.',
    footer: 'Confidential. Prepared by Oxiford Technologies for the named customer only.',
    preparedBy: 'Oxiford Technologies',
    defaultVersion: '1.0',
    currency: 'INR',
    primaryColor: '#0B1A36',
    accentColor: '#B8954A'
  };

  /* ---- low level ---- */
  let memory = {};          // fallback if localStorage is blocked
  let persistent = true;

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      persistent = false;
      return key in memory ? memory[key] : fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      persistent = false;
      memory[key] = value;
      window.dispatchEvent(new CustomEvent('ox:storage-error', { detail: e }));
      return false;
    }
  }

  const uid = (prefix) => (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const str = (v) => (typeof v === 'string' ? v : v === 0 || v ? String(v) : '');
  const safeId = (v, prefix) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(v) ? v : uid(prefix));
  const safeImage = (v) => (typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '');
  const safeColor = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);

  /* ---- normalisation (also protects against malformed imported JSON) ---- */
  function normalizeItem(item, keys, prefix) {
    const out = { id: safeId(item && item.id, prefix) };
    keys.forEach((k) => { out[k] = str(item && item[k]); });
    out.status = item && item.status === 'suggested' ? 'suggested' : 'confirmed';
    return out;
  }

  const ITEM_KEYS = {
    features: ['name', 'description', 'userRole', 'behaviour', 'inputs', 'outputs', 'acceptance', 'priority', 'notes'],
    roles: ['name', 'description', 'permissions', 'modules'],
    integrations: ['name', 'purpose', 'requirements', 'priority']
  };

  function normalizeData(d) {
    d = d && typeof d === 'object' ? d : {};
    const out = {};
    Object.keys(d).forEach((k) => {
      if (/^[A-Za-z0-9_]{1,40}$/.test(k) && typeof d[k] === 'string') out[k] = d[k];
    });
    out.confirmed = d.confirmed === true;
    out.recommendStack = d.recommendStack === true;
    out.nfrSuggested = {};
    if (d.nfrSuggested && typeof d.nfrSuggested === 'object') {
      Object.keys(d.nfrSuggested).forEach((k) => {
        if (/^[A-Za-z0-9_]{1,40}$/.test(k)) out.nfrSuggested[k] = str(d.nfrSuggested[k]);
      });
    }
    Object.keys(ITEM_KEYS).forEach((list) => {
      out[list] = (Array.isArray(d[list]) ? d[list] : []).map((i) => normalizeItem(i, ITEM_KEYS[list], list.slice(0, 3)));
    });
    out.refFiles = (Array.isArray(d.refFiles) ? d.refFiles : []).map((f) => ({
      name: str(f && f.name), size: Number(f && f.size) || 0, type: str(f && f.type)
    }));
    return out;
  }

  function normalizeSrs(s) {
    if (!s || typeof s !== 'object' || !s.snapshot) return null;
    const settings = Object.assign({}, DEFAULT_SETTINGS);
    Object.keys(DEFAULT_SETTINGS).forEach((k) => { if (s.settings && typeof s.settings[k] === 'string') settings[k] = s.settings[k]; });
    settings.logo = '';   // the current company logo is applied at render time
    return {
      docId: str(s.docId).replace(/[^A-Za-z0-9-]/g, '') || nextDocId(),
      version: str(s.version) || '1.0',
      generatedAt: str(s.generatedAt) || new Date().toISOString(),
      revisions: (Array.isArray(s.revisions) ? s.revisions : []).map((r) => ({
        version: str(r && r.version), date: str(r && r.date), by: str(r && r.by), description: str(r && r.description)
      })),
      snapshot: normalizeData(s.snapshot),
      settings
    };
  }

  function normalizeProject(p) {
    p = p && typeof p === 'object' ? p : {};
    const now = new Date().toISOString();
    const date = (v) => (v && !isNaN(Date.parse(v)) ? new Date(v).toISOString() : now);
    return {
      id: safeId(p.id, 'prj'),
      createdAt: date(p.createdAt),
      updatedAt: date(p.updatedAt),
      status: OX.STATUSES.includes(p.status) ? p.status : 'Draft',
      currentStep: Math.min(12, Math.max(1, parseInt(p.currentStep, 10) || 1)),
      dirty: p.dirty === true,
      data: normalizeData(p.data),
      srs: normalizeSrs(p.srs),
      agreementSignatures: {
        customer: safeImage(p.agreementSignatures && p.agreementSignatures.customer),
        provider: safeImage(p.agreementSignatures && p.agreementSignatures.provider)
      }
    };
  }

  /* ---- projects ---- */
  const getProjects = () => read(KEY.projects, []).map(normalizeProject);
  const getProject = (id) => getProjects().find((p) => p.id === id) || null;

  function saveProject(project, keepTimestamp) {
    const list = read(KEY.projects, []);
    if (!keepTimestamp) project.updatedAt = new Date().toISOString();
    const i = list.findIndex((p) => p.id === project.id);
    if (i >= 0) list[i] = project; else list.unshift(project);
    return write(KEY.projects, list);
  }

  function createProject() {
    const p = normalizeProject({ data: {} });
    saveProject(p);
    log('Created a new project', p.id);
    return p;
  }

  function duplicateProject(id) {
    const src = getProject(id);
    if (!src) return null;
    const copy = clone(src);
    copy.id = uid('prj');
    copy.createdAt = new Date().toISOString();
    copy.status = 'Draft';
    copy.srs = null;
    copy.agreementSignatures = { customer: '', provider: '' };
    copy.dirty = false;
    copy.data.projectName = (copy.data.projectName || 'Untitled project') + ' (Copy)';
    copy.data.confirmed = false;
    saveProject(copy);
    log('Duplicated project “' + (src.data.projectName || 'Untitled project') + '”', copy.id);
    return copy;
  }

  function deleteProject(id) {
    const p = getProject(id);
    write(KEY.projects, read(KEY.projects, []).filter((x) => x.id !== id));
    if (p) log('Deleted project “' + (p.data.projectName || 'Untitled project') + '”');
  }

  /* ---- document IDs: OX-SRS-YYYY-NNN ---- */
  function nextDocId() {
    const year = new Date().getFullYear();
    const seq = read(KEY.seq, {});
    const used = read(KEY.projects, []).map((p) => p.srs && p.srs.docId);
    let n = seq[year] || 0;
    let id;
    do { n += 1; id = 'OX-SRS-' + year + '-' + String(n).padStart(3, '0'); } while (used.includes(id));
    seq[year] = n;
    write(KEY.seq, seq);
    return id;
  }

  /* ---- settings ---- */
  function getSettings() {
    const s = Object.assign({}, DEFAULT_SETTINGS, read(KEY.settings, {}));
    s.logo = safeImage(s.logo);
    s.primaryColor = safeColor(s.primaryColor, DEFAULT_SETTINGS.primaryColor);
    s.accentColor = safeColor(s.accentColor, DEFAULT_SETTINGS.accentColor);
    return s;
  }
  const saveSettings = (s) => write(KEY.settings, s);
  const getLogo = () => getSettings().logo || window.OX_DEFAULT_LOGO || '';

  /* ---- activity feed ---- */
  const getActivity = () => read(KEY.activity, []);
  function log(text, projectId) {
    const list = getActivity();
    list.unshift({ text, projectId: projectId || '', at: new Date().toISOString() });
    write(KEY.activity, list.slice(0, 40));
  }

  /* ---- import / export ---- */
  const exportProject = (p) => ({ format: 'oxiford-srs', formatVersion: 1, exportedAt: new Date().toISOString(), projects: [p] });
  const exportAll = () => ({ format: 'oxiford-srs', formatVersion: 1, exportedAt: new Date().toISOString(), settings: getSettings(), projects: getProjects() });

  /** Imports always create new copies on ID clash, so nothing is overwritten. */
  function importJson(text) {
    const json = JSON.parse(text);
    if (!json || json.format !== 'oxiford-srs' || !Array.isArray(json.projects)) {
      throw new Error('This is not an Oxiford SRS Studio export file.');
    }
    const ids = new Set(getProjects().map((p) => p.id));
    let count = 0;
    let failed = false;
    json.projects.forEach((raw) => {
      const p = normalizeProject(raw);
      if (ids.has(p.id)) p.id = uid('prj');
      ids.add(p.id);
      if (saveProject(p, true)) count += 1; else failed = true;
    });
    if (failed) throw new Error('Browser storage is full or blocked; not all projects were saved.');
    log('Imported ' + count + ' project(s) from JSON');
    return count;
  }

  function clearAll() {
    Object.values(KEY).forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });
    memory = {};
  }

  return {
    DEFAULT_SETTINGS, ITEM_KEYS, uid, clone, safeImage,
    getProjects, getProject, saveProject, createProject, duplicateProject, deleteProject,
    nextDocId, getSettings, saveSettings, getLogo,
    getActivity, log, exportProject, exportAll, importJson, normalizeData, clearAll,
    isPersistent: () => persistent
  };
})();
