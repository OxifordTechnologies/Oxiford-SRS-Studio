/* ==========================================================================
   validation.js — required fields, completion %, duplicates, quality checks
   Reads the form schema defined in form.js (OX.STEPS) at call time.
   ========================================================================== */
window.OX = window.OX || {};

OX.Validate = (function () {
  'use strict';

  const filled = (v) => typeof v === 'string' && v.trim() !== '';

  /** Returns an error message for one field, or '' when valid. */
  function field(f, value) {
    const v = (value || '').trim();
    if (f.required && !v) return f.label + ' is required.';
    if (!v) return '';
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Enter a valid email address.';
    if (f.type === 'tel' && (!/^[+()\-.\s\d]+$/.test(v) || v.replace(/\D/g, '').length < 7)) return 'Enter a valid phone number.';
    if (f.type === 'url' && !/^(https?:\/\/)?[^\s/$.?#][^\s]*\.[^\s]{2,}$/i.test(v)) return 'Enter a valid web address.';
    if (f.type === 'number' && (!Number.isFinite(Number(v)) || Number(v) < Number(f.min || 0))) return `Enter an amount of at least ${f.min || '0'}.`;
    return '';
  }

  /** Blocking errors for one step: [{key, message}] */
  function step(data, n) {
    const def = OX.STEPS[n - 1];
    const errors = [];
    (def.groups || []).forEach((g) => g.fields.forEach((f) => {
      if (f.conditional && data[f.conditional] !== 'Yes') return;
      const msg = field(f, data[f.k]);
      if (msg) errors.push({ key: f.k, message: msg });
    }));
    if (data.startDate && data.endDate && n === 10 && data.endDate < data.startDate) {
      errors.push({ key: 'endDate', message: 'Completion date cannot be before the start date.' });
    }
    if (n === 3) {
      if (!data.features.length) errors.push({ key: 'features', message: 'Add at least one functional requirement.' });
      data.features.forEach((ft, i) => {
        if (!filled(ft.name) || !filled(ft.description)) {
          errors.push({ key: ft.id, message: 'Feature ' + (i + 1) + ' needs a name and a description.' });
        }
      });
    }
    if (n === 4) data.roles.forEach((r, i) => { if (!filled(r.name)) errors.push({ key: r.id, message: 'Role ' + (i + 1) + ' needs a name.' }); });
    if (n === 9) data.integrations.forEach((x, i) => { if (!filled(x.name)) errors.push({ key: x.id, message: 'Integration ' + (i + 1) + ' needs a name.' }); });
    return errors;
  }

  /** Everything that blocks final submission. */
  function all(data) {
    const out = [];
    OX.STEPS.forEach((s, i) => step(data, i + 1).forEach((e) => out.push(Object.assign({ step: i + 1 }, e))));
    if (!data.confirmed) out.push({ step: 12, key: 'confirmed', message: 'Customer confirmation has not been given.' });
    return out;
  }

  /** Fraction (0..1) of a single step that has been filled in. */
  function stepProgress(data, n) {
    const def = OX.STEPS[n - 1];
    let total = 0;
    let done = 0;
    (def.groups || []).forEach((g) => g.fields.forEach((f) => {
      if (f.noProgress) return;
      const w = f.required ? 2 : 1;
      total += w;
      if (filled(data[f.k]) || (n === 7 && data.recommendStack && f.tech)) done += w;
    }));
    const list = def.list;
    if (list) {
      const items = data[list];
      const w = n === 3 ? 8 : 4;
      total += w;
      if (items.length) {
        const keys = list === 'features' ? ['name', 'description', 'userRole', 'behaviour', 'priority', 'acceptance']
          : list === 'roles' ? ['name', 'description', 'permissions'] : ['name', 'purpose', 'requirements'];
        let got = 0;
        items.forEach((it) => keys.forEach((k) => { if (filled(it[k])) got += 1; }));
        done += w * got / (items.length * keys.length);
      }
    }
    if (n === 12) { total += 2; if (data.confirmed) done += 2; }
    return total ? done / total : 0;
  }

  /** Overall completion percentage. Core steps weigh more. */
  function completion(data) {
    const weights = [3, 4, 5, 2, 2, 1, 1, 1, 1, 2, 1, 1];
    let sum = 0;
    let got = 0;
    weights.forEach((w, i) => { sum += w; got += w * stepProgress(data, i + 1); });
    return Math.round(100 * got / sum);
  }

  /* ---- duplicate detection (token overlap) ---- */
  const STOP = new Set('a an and are as at be by can for from in into is it of on or shall should that the their them they this to user users will with system able allow must'.split(' '));
  const tokens = (s) => new Set(String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)
    .filter((w) => w && !STOP.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)));
  function jaccard(a, b) {
    if (!a.size || !b.size) return 0;
    let n = 0;
    a.forEach((t) => { if (b.has(t)) n += 1; });
    return n / (a.size + b.size - n);
  }

  function duplicates(features) {
    const prep = features.map((f) => ({ n: tokens(f.name), d: tokens(f.description) }));
    const out = [];
    for (let i = 0; i < features.length; i += 1) {
      for (let j = i + 1; j < features.length; j += 1) {
        const name = jaccard(prep[i].n, prep[j].n);
        const desc = jaccard(prep[i].d, prep[j].d);
        if (name >= 0.65 || (prep[i].d.size >= 4 && desc >= 0.6)) out.push({ a: i, b: j, score: Math.round(100 * Math.max(name, desc)) });
      }
    }
    return out;
  }

  /* ---- requirement quality checklist ---- */
  const MEASURABLE = /\d|\bwithin\b|\bat least\b|\bat most\b|\bno more than\b|\bevery\b|\beach\b|\bonly\b|\bmust not\b/i;
  const VAGUE = /\b(fast|easy|user[- ]friendly|good|nice|modern|simple|quick|efficient|etc|and so on|as needed|appropriate)\b/i;

  function quality(features) {
    return features.map((f, i) => {
      const words = f.description.trim().split(/\s+/).filter(Boolean).length;
      const checks = {
        clear: words >= 8 && !VAGUE.test(f.description),
        measurable: MEASURABLE.test(f.behaviour + ' ' + f.acceptance + ' ' + f.outputs),
        priority: filled(f.priority),
        acceptance: filled(f.acceptance)
      };
      return { index: i, id: OX.reqId(i), name: f.name, checks, passed: Object.values(checks).filter(Boolean).length };
    });
  }

  const priorityCounts = (features) => features.reduce((c, f) => {
    c[f.priority || 'Unclassified'] = (c[f.priority || 'Unclassified'] || 0) + 1; return c;
  }, { High: 0, Medium: 0, Low: 0, Unclassified: 0 });

  /** Important information that is absent but does not block submission. */
  function warnings(data) {
    const out = [];
    const want = [[2, 'objectives', 'Project objectives'], [2, 'audience', 'Target audience'], [2, 'problem', 'Current problem'],
      [2, 'scopeOut', 'Out-of-scope items'], [5, 'nfrSecurity', 'Security requirements'], [5, 'nfrPerformance', 'Performance requirements'],
      [8, 'dataTypes', 'Types of data to be stored'], [10, 'endDate', 'Expected completion date'], [10, 'budget', 'Budget range'],
      [11, 'maintenance', 'Maintenance requirements']];
    want.forEach(([s, k, label]) => { if (!filled(data[k])) out.push({ step: s, message: label + ' not provided — will show as “To Be Confirmed”.' }); });
    if (!data.roles.length) out.push({ step: 4, message: 'No user roles defined.' });
    data.features.forEach((f, i) => {
      const miss = [['userRole', 'user role'], ['behaviour', 'expected behaviour'], ['priority', 'priority'], ['acceptance', 'acceptance criteria']]
        .filter(([k]) => !filled(f[k])).map((x) => x[1]);
      if (miss.length) out.push({ step: 3, message: OX.reqId(i) + ' ' + (f.name || '(unnamed)') + ': missing ' + miss.join(', ') + '.' });
    });
    const suggested = [...data.features, ...data.roles, ...data.integrations].filter((x) => x.status === 'suggested').length
      + Object.keys(data.nfrSuggested).filter((k) => data.nfrSuggested[k]).length;
    if (suggested) out.push({ step: 3, message: suggested + ' suggested item(s) not yet confirmed by the customer. They will be labelled as suggestions.' });
    return out;
  }

  return { filled, field, step, all, stepProgress, completion, duplicates, quality, priorityCounts, warnings };
})();

OX.reqId = (i) => 'FR-' + String(i + 1).padStart(3, '0');
