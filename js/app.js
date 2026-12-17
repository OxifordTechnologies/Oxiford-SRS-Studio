/* ==========================================================================
   app.js — router, dashboard, projects, review, document preview, settings
   ========================================================================== */
window.OX = window.OX || {};

(function () {
  'use strict';

  const Store = OX.Store;
  const V = OX.Validate;
  const $ = (s, r) => (r || document).querySelector(s);

  /* ---------- helpers ---------- */
  OX.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esc = OX.esc;
  OX.icons = () => { if (window.lucide) window.lucide.createIcons(); };
  OX.navigate = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

  OX.toast = (message, type) => {
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = message;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3800);
  };

  OX.confirm = (o, onOk) => {
    const dlg = $('#modal');
    $('#modalTitle').textContent = o.title;
    $('#modalText').textContent = o.message;
    const ok = $('#modalOk');
    ok.textContent = o.ok || 'Confirm';
    ok.className = 'btn ' + (o.danger ? 'danger' : 'primary');
    dlg.returnValue = '';
    dlg.onclose = () => { if (dlg.returnValue === 'ok') onOk(); };
    dlg.showModal();
  };

  const date = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const ago = (iso) => {
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago';
    return date(iso);
  };
  const name = (p) => p.data.projectName || 'Untitled project';
  const statusTag = (s) => `<span class="status s-${s.toLowerCase().replace(/\s+/g, '-')}">${esc(s)}</span>`;
  const isDraft = (p) => p.status === 'Draft' || p.status === 'Requirements Collection';
  const meter = (n) => `<div class="meter" title="${n}% complete"><div class="bar"><span style="width:${n}%"></span></div><small>${n}%</small></div>`;
  const matches = (p, q) => !q || [name(p), p.data.customerName, p.data.contactPerson, p.data.projectType, p.srs && p.srs.docId]
    .join(' ').toLowerCase().includes(q.toLowerCase());

  function download(filename, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function newProject() {
    const p = Store.createProject();
    OX.navigate(`#/form/${p.id}/1`);
  }

  function continueDraft() {
    const d = Store.getProjects().filter(isDraft).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (!d) return OX.toast('There are no drafts to continue. Create a new project.');
    OX.navigate(`#/form/${d.id}/${d.currentStep}`);
  }

  /* ---------- project rows ---------- */
  function actions(p, full) {
    const b = (act, icon, label) => `<button class="icon-btn" data-act="${act}" data-id="${p.id}" title="${label}" aria-label="${label}"><i data-lucide="${icon}"></i></button>`;
    let html = b('open', 'folder-open', 'Open') + b('edit', 'pencil', 'Edit requirements');
    if (p.srs) html += b('pdf', 'download', 'Download SRS PDF');
    if (p.srs) html += b('agreement', 'file-signature', 'Preview and sign agreement certificate');
    if (full) html += b('dup', 'copy', 'Duplicate') + b('json', 'file-json', 'Export JSON') + b('del', 'trash-2', 'Delete');
    return `<div class="row-actions">${html}</div>`;
  }

  function projectTable(list, full) {
    if (!list.length) return '<div class="empty"><i data-lucide="folder-search"></i><p>No projects to show.</p></div>';
    return `<div class="table-wrap"><table class="list"><thead><tr><th>Project</th><th>Status</th><th>Completion</th>${full ? '<th>Created</th>' : ''}<th>Updated</th><th>SRS</th><th><span class="sr">Actions</span></th></tr></thead><tbody>
      ${list.map((p) => `<tr>
        <td data-label="Project"><a href="#/project/${p.id}"><b>${esc(name(p))}</b></a><small>${esc(p.data.customerName || 'Customer to be confirmed')}${p.data.contactPerson ? ' · ' + esc(p.data.contactPerson) : ''}</small></td>
        <td data-label="Status">${full ? `<select class="status-select" data-status="${p.id}" aria-label="Project status">${OX.STATUSES.map((s) => `<option${s === p.status ? ' selected' : ''}>${s}</option>`).join('')}</select>` : statusTag(p.status)}</td>
        <td data-label="Completion">${meter(V.completion(p.data))}</td>
        ${full ? `<td data-label="Created">${date(p.createdAt)}</td>` : ''}
        <td data-label="Updated">${date(p.updatedAt)}</td>
        <td data-label="SRS">${p.srs ? `v${esc(p.srs.version)}${p.dirty ? ' <span class="tag gold">changed</span>' : ''}` : '—'}</td>
        <td>${actions(p, full)}</td></tr>`).join('')}
    </tbody></table></div>`;
  }

  /* ---------- views ---------- */
  const view = () => $('#view');
  const sorted = () => Store.getProjects().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  function dashboard() {
    const all = sorted();
    const stats = [
      ['Total Projects', all.length, 'layers'],
      ['Draft Projects', all.filter(isDraft).length, 'file-pen'],
      ['Completed Requirement Documents', all.filter((p) => p.srs).length, 'file-check-2'],
      ['Projects Awaiting Review', all.filter((p) => p.status === 'Under Review').length, 'clock']
    ];
    const recent = all.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
    const activity = Store.getActivity().slice(0, 8);
    view().innerHTML = `
      <div class="page-head"><div><h1>Dashboard</h1><p class="muted">${esc(Store.getSettings().tagline)}</p></div>
        <div class="actions">
          <button class="btn ghost" data-act="continue"><i data-lucide="history"></i>Continue Draft</button>
          <a class="btn ghost" href="#/projects"><i data-lucide="folder-kanban"></i>View All Projects</a>
          <button class="btn primary" data-act="new"><i data-lucide="plus"></i>Create New Project</button>
        </div></div>
      <div class="stats">${stats.map(([l, n, i]) => `<div class="card stat"><i data-lucide="${i}"></i><b>${n}</b><span>${l}</span></div>`).join('')}</div>
      <div class="dash">
        <section class="card"><div class="card-head"><h2>Recently Created Projects</h2>
          <input type="search" id="dashSearch" placeholder="Search projects…" aria-label="Search projects"></div>
          <div id="dashList">${projectTable(recent, false)}</div></section>
        <section class="card"><div class="card-head"><h2>Recent Activities</h2></div>
          ${activity.length ? `<ul class="activity">${activity.map((a) => `<li><span></span><div><p>${esc(a.text)}</p><small>${ago(a.at)}</small></div></li>`).join('')}</ul>` : '<div class="empty"><p>Activity will appear here.</p></div>'}
        </section>
      </div>`;
    $('#dashSearch').addEventListener('input', (e) => {
      const q = e.target.value;
      $('#dashList').innerHTML = projectTable(q ? all.filter((p) => matches(p, q)) : recent, false);
      OX.icons();
    });
  }

  let filter = { q: '', status: '' };
  function projects() {
    view().innerHTML = `
      <div class="page-head"><div><h1>Projects</h1><p class="muted">Create, edit, duplicate, export and track every engagement.</p></div>
        <div class="actions"><label class="btn ghost"><i data-lucide="upload"></i>Import JSON<input type="file" accept=".json,application/json" data-import hidden></label>
          <button class="btn primary" data-act="new"><i data-lucide="plus"></i>Create New Project</button></div></div>
      <section class="card">
        <div class="card-head"><input type="search" id="q" placeholder="Search by project, customer or document ID…" value="${esc(filter.q)}" aria-label="Search projects">
          <select id="st" aria-label="Filter by status"><option value="">All statuses</option>${OX.STATUSES.map((s) => `<option${s === filter.status ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
        <div id="plist"></div></section>`;
    const draw = () => {
      $('#plist').innerHTML = projectTable(sorted().filter((p) => matches(p, filter.q) && (!filter.status || p.status === filter.status)), true);
      OX.icons();
    };
    $('#q').addEventListener('input', (e) => { filter.q = e.target.value; draw(); });
    $('#st').addEventListener('change', (e) => { filter.status = e.target.value; draw(); });
    draw();
  }

  function detail(p) {
    const d = p.data;
    const counts = V.priorityCounts(d.features);
    view().innerHTML = `
      <div class="page-head"><div><h1>${esc(name(p))}</h1><p class="muted">${esc(d.customerName || 'Customer to be confirmed')}</p></div>
        <div class="actions">
          <a class="btn ghost" href="#/form/${p.id}/${p.currentStep}"><i data-lucide="pencil"></i>Edit Requirements</a>
          <a class="btn ghost" href="#/review/${p.id}"><i data-lucide="clipboard-check"></i>Review</a>
          ${p.srs ? `<a class="btn primary" href="#/document/${p.id}"><i data-lucide="file-text"></i>View SRS</a>` : ''}
        </div></div>
      <div class="dash">
        <section class="card pad"><h2>Project summary</h2>
          <p>${esc(name(p))} is ${d.projectType ? 'a ' + esc(d.projectType) : 'a project of type To Be Confirmed'} for ${esc(d.customerName || 'a customer to be confirmed')}, with ${d.features.length} functional requirement(s) (${counts.High} high, ${counts.Medium} medium, ${counts.Low} low), ${d.roles.length} user role(s) and ${d.integrations.length} integration(s).</p>
          <p class="pre">${esc(d.description || 'Description: To Be Confirmed')}</p>
          ${meter(V.completion(d))}
        </section>
        <section class="card pad"><h2>Details</h2>
          <dl class="facts">
            <dt>Contact</dt><dd>${esc([d.contactPerson, d.email, d.phone].filter(Boolean).join(' · ') || 'To Be Confirmed')}</dd>
            <dt>Status</dt><dd><select class="status-select" data-status="${p.id}" aria-label="Project status">${OX.STATUSES.map((s) => `<option${s === p.status ? ' selected' : ''}>${s}</option>`).join('')}</select></dd>
            <dt>Created</dt><dd>${date(p.createdAt)}</dd><dt>Last updated</dt><dd>${date(p.updatedAt)}</dd>
            <dt>SRS version</dt><dd>${p.srs ? `${esc(p.srs.version)} · ${esc(p.srs.docId)}` : 'Not generated'}</dd>
          </dl>
          <div class="row-actions left">
            ${p.srs ? `<button class="btn small" data-act="pdf" data-id="${p.id}"><i data-lucide="download"></i>Download PDF</button>` : ''}
            ${p.srs ? `<button class="btn small ghost" data-act="agreement" data-id="${p.id}"><i data-lucide="file-signature"></i>Preview & Sign Agreement</button>` : ''}
            <button class="btn small ghost" data-act="dup" data-id="${p.id}"><i data-lucide="copy"></i>Duplicate</button>
            <button class="btn small ghost" data-act="json" data-id="${p.id}"><i data-lucide="file-json"></i>Export JSON</button>
            <button class="btn small ghost" data-act="del" data-id="${p.id}"><i data-lucide="trash-2"></i>Delete</button>
          </div>
        </section>
      </div>`;
  }

  /* ---------- review ---------- */
  function review(p) {
    const d = p.data;
    const errors = V.all(d).filter((e) => e.key !== 'confirmed');
    const warns = V.warnings(d);
    const dupes = V.duplicates(d.features);
    const quality = V.quality(d.features);
    const counts = V.priorityCounts(d.features);
    const tbc = '<span class="tbc">To Be Confirmed</span>';
    const show = (v) => (V.filled(v) ? esc(v) : tbc);
    const issue = (e) => `<li><a href="#/form/${p.id}/${e.step}/check">Step ${e.step}</a><span>${esc(e.message)}</span></li>`;

    const sections = OX.STEPS.map((s, i) => {
      const n = i + 1;
      const bad = errors.some((e) => e.step === n);
      const prog = V.stepProgress(d, n);
      let body = '';
      if (s.recommend) body += `<p><b>Recommend the best technology stack:</b> ${d.recommendStack ? 'Yes' : 'Not requested'}</p>`;
      if (s.list) {
        const items = d[s.list];
        body += items.length ? items.map((it, j) => `<div class="rev-item"><h4>${s.list === 'features' ? OX.reqId(j) + ' · ' : ''}${show(it.name)}
          ${it.priority ? `<span class="tag p-${esc(it.priority.toLowerCase())}">${esc(it.priority)}</span>` : ''}${it.status === 'suggested' ? '<span class="tag gold">Suggested · not confirmed</span>' : ''}</h4>
          <dl class="facts">${OX.LISTS[s.list].fields.filter((f) => !['name', 'priority'].includes(f.k)).map((f) => `<dt>${esc(f.label)}</dt><dd>${show(it[f.k])}</dd>`).join('')}</dl></div>`).join('') : `<p>${tbc}</p>`;
      }
      if (s.groups) {
        body += `<dl class="facts">${s.groups.flatMap((g) => g.fields).map((f) => `<dt>${esc(f.label)}</dt><dd>${show(d[f.k])}${s.nfr && d.nfrSuggested[f.k] ? `<div><span class="tag gold">Suggested · not confirmed</span> ${esc(d.nfrSuggested[f.k])}</div>` : ''}</dd>`).join('')}</dl>`;
      }
      if (s.files) body += `<p><b>Reference files:</b> ${d.refFiles.length ? esc(d.refFiles.map((f) => f.name).join(', ')) : tbc}</p>`;
      const label = bad ? ['bad', 'Required fields missing'] : prog > 0.85 ? ['ok', 'Complete'] : ['partial', 'Incomplete'];
      return `<details class="card rev ${label[0]}"${bad || n <= 4 ? ' open' : ''}>
        <summary><span class="num">${n}</span><h3>${esc(s.title)}</h3><span class="state">${label[1]}</span></summary>
        <div class="rev-body">${body}<a class="btn small ghost" href="#/form/${p.id}/${n}"><i data-lucide="pencil"></i>Edit section</a></div></details>`;
    }).join('');

    const mark = (b) => (b ? '<i data-lucide="check" class="yes"></i>' : '<i data-lucide="x" class="no"></i>');

    view().innerHTML = `
      <div class="page-head"><div><h1>Requirements review</h1><p class="muted">${esc(name(p))} · ${V.completion(d)}% complete</p></div>
        <div class="actions"><a class="btn ghost" href="#/form/${p.id}/${p.currentStep}"><i data-lucide="arrow-left"></i>Back to form</a></div></div>
      <section class="card pad"><h2>Summary</h2>
        <p><b>${esc(d.customerName || 'Customer: To Be Confirmed')}</b> — ${esc(d.contactPerson || 'contact to be confirmed')}, ${esc(d.email || 'email to be confirmed')}.</p>
        <p>${d.features.length} features (${counts.High} High, ${counts.Medium} Medium, ${counts.Low} Low, ${counts.Unclassified} unclassified), ${d.roles.length} roles, ${d.integrations.length} integrations.</p></section>
      ${errors.length ? `<section class="card pad alert bad"><h2>Missing required information (${errors.length})</h2><ul class="issues">${errors.map(issue).join('')}</ul></section>` : ''}
      ${warns.length || dupes.length ? `<section class="card pad alert"><h2>Incomplete or worth checking (${warns.length + dupes.length})</h2><ul class="issues">
        ${dupes.map((x) => issue({ step: 3, message: `${OX.reqId(x.a)} and ${OX.reqId(x.b)} look like duplicates (${x.score}% match).` })).join('')}${warns.map(issue).join('')}</ul></section>` : ''}
      ${quality.length ? `<section class="card"><div class="card-head"><h2>Requirement quality checklist</h2></div><div class="table-wrap"><table class="list quality">
        <thead><tr><th>Requirement</th><th>Clear description</th><th>Measurable outcome</th><th>Priority</th><th>Acceptance criteria</th></tr></thead><tbody>
        ${quality.map((q) => `<tr><td data-label="Requirement"><b>${q.id}</b> ${esc(q.name)}</td><td data-label="Clear description">${mark(q.checks.clear)}</td><td data-label="Measurable outcome">${mark(q.checks.measurable)}</td><td data-label="Priority">${mark(q.checks.priority)}</td><td data-label="Acceptance criteria">${mark(q.checks.acceptance)}</td></tr>`).join('')}
        </tbody></table></div><p class="hint pad">A basic automated check: a description needs 8+ words without vague terms; an outcome needs a number or testable condition. Use judgement.</p></section>` : ''}
      ${sections}
      <section class="card pad submit-box">
        <h2>Submit and generate SRS</h2>
        <label class="check"><input type="checkbox" id="revConfirm"${d.confirmed ? ' checked' : ''}><span>${esc(OX.CONFIRM_TEXT)}</span></label>
        <button class="btn primary" id="submitBtn"${errors.length ? ' disabled' : ''}><i data-lucide="file-check-2"></i>Submit and generate SRS PDF</button>
        ${errors.length ? '<p class="error">Complete the required fields listed above to enable submission.</p>' : ''}
      </section>`;

    $('#revConfirm').addEventListener('change', (e) => { p.data.confirmed = e.target.checked; Store.saveProject(p); });
    $('#submitBtn').addEventListener('click', () => {
      if (!p.data.confirmed) return OX.toast('Tick the customer confirmation box before submitting.', 'error');
      OX.confirm({ title: 'Submit requirements?', message: 'A final SRS document will be generated from the information shown here.', ok: 'Submit' }, () => submit(p));
    });
  }

  function submit(p) {
    if (V.all(p.data).length) return OX.toast('Some required information is still missing.', 'error');
    const settings = Store.getSettings();
    const by = settings.preparedBy || settings.companyName;
    const now = new Date().toISOString();
    let { docId, version, revisions } = p.srs || {};
    if (!p.srs) {
      docId = Store.nextDocId();
      version = settings.defaultVersion || '1.0';
      revisions = [{ version, date: now, by, description: 'Initial issue' }];
    } else if (p.dirty) {
      const parts = String(version).split('.');
      parts[parts.length > 1 ? parts.length - 1 : 0] = String((parseInt(parts[parts.length - 1], 10) || 0) + 1);
      version = parts.length > 1 ? parts.join('.') : version + '.1';
      revisions = revisions.concat({ version, date: now, by, description: 'Requirements updated and resubmitted' });
    }
    const snapshotSettings = Object.assign({}, settings, { logo: '' });
    p.srs = { docId, version, revisions, generatedAt: now, snapshot: Store.clone(p.data), settings: snapshotSettings };
    p.agreementSignatures = { customer: '', provider: '' };
    p.dirty = false;
    p.status = 'Under Review';
    if (!Store.saveProject(p)) OX.toast('Browser storage is full. Export this project as JSON now.', 'error');
    Store.log(`Generated SRS ${docId} v${version} for “${name(p)}”`, p.id);
    OX.navigate('#/document/' + p.id);
  }

  /* ---------- document preview ---------- */
  let pdfUrl = null;
  let agreementPreviewUrl = null;

  /** Build the PDF from the submitted snapshot. */
  function build(p) {
    const settings = Object.assign({}, p.srs.settings);
    const logo = Store.getLogo();
    const model = OX.Pdf.buildModel(p.srs, settings);
    return { model, logo, result: OX.Pdf.renderPdf(model, logo) };
  }

  function downloadPdf(p) {
    try {
      const { model, result } = build(p);
      result.doc.save(OX.Pdf.filename(model));
      Store.log(`Downloaded SRS for “${name(p)}”`, p.id);
    } catch (e) { OX.toast(e.message, 'error'); }
  }

  function buildAgreement(p, signatures) {
    const settings = Object.assign({}, p.srs.settings);
    const model = OX.Pdf.buildAgreementModel(p.srs, settings);
    const result = OX.Pdf.renderAgreementPdf(model, Store.getLogo(), signatures || p.agreementSignatures);
    return { model, result };
  }

  function downloadAgreement(p, signatures) {
    try {
      const { model, result } = buildAgreement(p, signatures);
      result.doc.save(OX.Pdf.agreementFilename(model));
      Store.log(`Downloaded agreement certificate for “${name(p)}”`, p.id);
    } catch (e) { OX.toast(e.message, 'error'); }
  }

  function renderAgreementPreview(p, signatures) {
    try {
      const { result } = buildAgreement(p, signatures);
      if (agreementPreviewUrl) URL.revokeObjectURL(agreementPreviewUrl);
      agreementPreviewUrl = URL.createObjectURL(result.doc.output('blob'));
      $('#agreementPreview').src = agreementPreviewUrl;
      const openPreview = $('#openAgreementPreview');
      openPreview.href = agreementPreviewUrl;
      openPreview.hidden = false;
      $('#downloadAgreement').disabled = !signatures.customer && !signatures.provider;
    } catch (e) {
      OX.toast(e.message, 'error');
    }
  }

  function agreementView(p) {
    if (!p.srs) {
      view().innerHTML = `<div class="card pad empty"><p>No agreement certificate is available until an SRS is generated.</p><a class="btn primary" href="#/review/${p.id}">Review and submit</a></div>`;
      return;
    }

    view().innerHTML = `
      <div class="page-head"><div><h1>Agreement certificate</h1><p class="muted">Preview the certificate, add signatures, then download the signed PDF.</p></div>
        <div class="actions">
          <a class="btn ghost" href="#/project/${p.id}"><i data-lucide="arrow-left"></i>Back to Project</a>
          <button class="btn primary" id="downloadAgreement" disabled><i data-lucide="download"></i>Download signed certificate</button>
        </div></div>
      <div class="agreement-workspace">
        <section class="card agreement-preview-panel">
          <div class="card-head"><h2>Certificate preview</h2><a id="openAgreementPreview" class="btn small ghost" href="#" target="_blank" rel="noopener" hidden>Open in new tab</a><span class="muted">${esc(p.srs.docId)} · v${esc(p.srs.version)}</span></div>
          <iframe id="agreementPreview" title="Agreement certificate PDF preview"></iframe>
        </section>
        <section class="card pad agreement-sign-panel">
          <h2>Electronic signatures</h2>
          <p class="muted">Draw with a mouse, touch screen, or stylus. Signatures are saved with this project in this browser.</p>
          <div class="agreement-signature">
            <div class="agreement-signature-head"><h3>For the Customer</h3><button class="btn small ghost" type="button" data-clear-signature="customer">Clear</button></div>
            <canvas id="customerSignature" class="signature-pad" width="600" height="150" role="img" aria-label="Customer electronic signature area"></canvas>
          </div>
          <div class="agreement-signature">
            <div class="agreement-signature-head"><h3>For the Service Provider</h3><button class="btn small ghost" type="button" data-clear-signature="provider">Clear</button></div>
            <canvas id="providerSignature" class="signature-pad" width="600" height="150" role="img" aria-label="Service provider electronic signature area"></canvas>
          </div>
          <p class="agreement-signature-note">A drawn signature image is not identity-verified or a substitute for a legally compliant e-signature service.</p>
          <p id="agreementSignatureStatus" class="muted" aria-live="polite">Draw at least one signature to enable downloading.</p>
        </section>
      </div>`;

    const signatures = Object.assign({ customer: '', provider: '' }, p.agreementSignatures);
    p.agreementSignatures = signatures;
    const padEntries = [
      { key: 'customer', canvas: $('#customerSignature') },
      { key: 'provider', canvas: $('#providerSignature') }
    ];

    function saveSignatures() {
      p.agreementSignatures = Object.assign({}, signatures);
      if (!Store.saveProject(p)) OX.toast('Could not save signatures to browser storage. Download the certificate before leaving this page.', 'error');
      const signedCount = [signatures.customer, signatures.provider].filter(Boolean).length;
      $('#agreementSignatureStatus').textContent = signedCount === 2
        ? 'Both parties have signed. Review the PDF preview before downloading.'
        : signedCount === 1
          ? 'One party has signed. Add the other signature if required.'
          : 'Draw at least one signature to enable downloading.';
      renderAgreementPreview(p, signatures);
    }

    padEntries.forEach(({ key, canvas }) => {
      const context = canvas.getContext('2d');
      context.lineWidth = 3;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.strokeStyle = '#0B1A36';
      if (signatures[key]) {
        const image = new Image();
        image.onload = () => context.drawImage(image, 0, 0, canvas.width, canvas.height);
        image.src = signatures[key];
      }

      let drawing = false;
      const point = (event) => {
        const rect = canvas.getBoundingClientRect();
        return {
          x: (event.clientX - rect.left) * canvas.width / rect.width,
          y: (event.clientY - rect.top) * canvas.height / rect.height
        };
      };
      canvas.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        drawing = true;
        canvas.setPointerCapture(event.pointerId);
        const pos = point(event);
        context.beginPath();
        context.arc(pos.x, pos.y, 1.5, 0, Math.PI * 2);
        context.fillStyle = '#0B1A36';
        context.fill();
        context.beginPath();
        context.moveTo(pos.x, pos.y);
      });
      canvas.addEventListener('pointermove', (event) => {
        if (!drawing) return;
        const pos = point(event);
        context.lineTo(pos.x, pos.y);
        context.stroke();
      });
      const finish = () => {
        if (!drawing) return;
        drawing = false;
        signatures[key] = canvas.toDataURL('image/png');
        saveSignatures();
      };
      canvas.addEventListener('pointerup', finish);
      canvas.addEventListener('pointercancel', finish);
    });

    view().querySelectorAll('[data-clear-signature]').forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.dataset.clearSignature;
        const canvas = key === 'customer' ? $('#customerSignature') : $('#providerSignature');
        canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
        signatures[key] = '';
        saveSignatures();
      });
    });
    $('#downloadAgreement').addEventListener('click', () => downloadAgreement(p, signatures));
    renderAgreementPreview(p, signatures);
  }

  function documentView(p) {
    if (!p.srs) { view().innerHTML = `<div class="card pad empty"><p>No SRS has been generated for this project yet.</p><a class="btn primary" href="#/review/${p.id}">Review and submit</a></div>`; return; }
    const model = OX.Pdf.buildModel(p.srs, p.srs.settings);
    let built = null;
    let error = '';
    try { built = build(p); } catch (e) { error = e.message; }
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = built ? URL.createObjectURL(built.result.doc.output('blob')) : null;
    // Phone browsers generally cannot display a PDF inside a page.
    const inline = built && !window.matchMedia('(max-width: 900px)').matches && navigator.pdfViewerEnabled !== false;

    view().innerHTML = `
      <div class="page-head no-print"><div><h1>SRS document</h1><p class="muted">${esc(model.docId)} · v${esc(model.version)} · ${esc(model.date)}${built ? ` · ${built.result.pages} pages` : ''}</p></div>
        <div class="actions">
          <a class="btn ghost" href="#/project/${p.id}"><i data-lucide="arrow-left"></i>Back to Project</a>
          <a class="btn ghost" href="#/form/${p.id}/1"><i data-lucide="pencil"></i>Edit Requirements</a>
          <button class="btn ghost" id="regen"><i data-lucide="refresh-cw"></i>Regenerate PDF</button>
          <button class="btn ghost" id="print"><i data-lucide="printer"></i>Print Document</button>
          <a class="btn ghost" href="#/agreement/${p.id}"><i data-lucide="file-signature"></i>Preview & Sign Agreement Certificate</a>
          <button class="btn primary" id="dl"${built ? '' : ' disabled'}><i data-lucide="download"></i>Download PDF</button>
        </div></div>
      ${p.dirty ? `<div class="notice warn no-print"><span>Requirements have changed since version ${esc(p.srs.version)} was issued. This preview shows the issued version.</span><a class="btn small" href="#/review/${p.id}">Review and resubmit</a></div>` : ''}
      ${error ? `<div class="notice warn no-print"><span>${esc(error)} The print layout below still works.</span></div>` : ''}
      ${built && built.result.replaced ? `<div class="notice warn no-print"><span>${built.result.replaced} character(s) outside the Latin alphabet (or emoji) appear as “?” in the PDF. The print layout shows them correctly: use Print Document and “Save as PDF”.</span></div>` : ''}
      <div class="tabs no-print">${built ? '<button data-tab="pdf">PDF preview</button>' : ''}<button data-tab="html">Print layout</button></div>
      <div id="pdfPane" class="no-print">${inline ? `<iframe title="SRS PDF preview" src="${pdfUrl}"></iframe>` : built ? `<div class="card pad empty"><p>This screen cannot show the PDF inline.</p><a class="btn primary" href="${pdfUrl}" target="_blank" rel="noopener">Open PDF</a></div>` : ''}</div>
      <div id="printRoot">${OX.Pdf.renderHtml(model, Store.getLogo())}</div>`;

    const tab = (t) => {
      view().querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
      $('#pdfPane').hidden = t !== 'pdf';
      $('#printRoot').classList.toggle('screen-hidden', t !== 'html');
    };
    view().querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));
    tab(inline ? 'pdf' : 'html');
    $('#dl').addEventListener('click', () => downloadPdf(p));
    $('#print').addEventListener('click', () => window.print());
    $('#regen').addEventListener('click', () => {
      // Re-apply current company settings to the submitted requirements.
      p.srs.settings = Object.assign({}, Store.getSettings(), { logo: '' });
      Store.saveProject(p);
      Store.log(`Regenerated SRS for “${name(p)}”`, p.id);
      documentView(p);
      OX.icons();
      OX.toast('PDF regenerated with current company settings.');
    });
  }

  /* ---------- settings ---------- */
  function settingsView() {
    const s = Store.getSettings();
    const f = (k, label, type, wide) => `<div class="field${wide ? ' wide' : ''}"><label for="s_${k}">${label}</label>${type === 'textarea'
      ? `<textarea id="s_${k}" name="${k}" rows="2">${esc(s[k])}</textarea>`
      : `<input id="s_${k}" name="${k}" type="${type || 'text'}" value="${esc(s[k])}">`}</div>`;
    let logo = s.logo;
    view().innerHTML = `
      <div class="page-head"><div><h1>Settings & company profile</h1><p class="muted">Applied to the app and to every newly generated or regenerated document.</p></div></div>
      <form id="settingsForm" class="card pad">
        <div class="logo-row"><img id="logoPrev" src="${Store.getLogo()}" alt="Company logo">
          <div><label class="btn ghost small"><i data-lucide="image-up"></i>Upload logo<input type="file" id="logoInput" accept="image/png,image/jpeg" hidden></label>
          <button type="button" class="btn ghost small" id="logoReset">Use default logo</button><p class="hint">PNG or JPEG. Resized automatically.</p></div></div>
        <div class="grid">
          ${f('companyName', 'Company Name')}${f('preparedBy', 'Documents “Prepared by”')}${f('email', 'Email', 'email')}${f('phone', 'Phone', 'tel')}
          ${f('website', 'Website')}${f('tagline', 'Company Tagline')}${f('address', 'Company Address', 'textarea', true)}${f('footer', 'Document Footer', 'textarea', true)}
          ${f('defaultVersion', 'Default Document Version')}
          <div class="field"><label for="s_currency">Default Currency</label><select id="s_currency" name="currency">${['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'].map((c) => `<option${c === s.currency ? ' selected' : ''}>${c}</option>`).join('')}</select></div>
          ${f('primaryColor', 'Primary Brand Color', 'color')}${f('accentColor', 'Accent Brand Color', 'color')}
        </div>
        <div class="step-nav"><button type="button" class="btn ghost" id="resetSettings">Restore defaults</button><button class="btn primary" type="submit"><i data-lucide="save"></i>Save settings</button></div>
      </form>
      <section class="card pad"><h2>Data & backup</h2>
        <p class="muted">Data lives only in this browser. Clearing site data deletes it, so export a backup regularly.</p>
        <div class="row-actions left">
          <button class="btn" id="backup"><i data-lucide="download"></i>Export all data (JSON)</button>
          <label class="btn ghost"><i data-lucide="upload"></i>Import JSON<input type="file" accept=".json,application/json" data-import hidden></label>
          <button class="btn ghost" id="wipe"><i data-lucide="trash-2"></i>Delete all data</button>
        </div></section>`;

    $('#logoInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 420 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        logo = c.toDataURL('image/png');
        $('#logoPrev').src = logo;
        OX.toast('Logo ready. Click Save settings to apply it.');
      };
      img.onerror = () => OX.toast('That image could not be read.', 'error');
      img.src = url;
    });
    $('#logoReset').addEventListener('click', () => { logo = ''; $('#logoPrev').src = window.OX_DEFAULT_LOGO; });
    $('#settingsForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const next = Object.assign({}, s, Object.fromEntries(new FormData(e.target)), { logo });
      if (!next.companyName.trim()) return OX.toast('Company name is required.', 'error');
      if (next.email && !e.target.email.checkValidity()) return OX.toast('Enter a valid company email.', 'error');
      if (!Store.saveSettings(next)) return OX.toast('Could not save: browser storage is full or blocked.', 'error');
      Store.log('Updated company settings');
      applyBrand();
      OX.toast('Settings saved');
    });
    $('#resetSettings').addEventListener('click', () => OX.confirm({ title: 'Restore default settings?', message: 'Company profile, logo and colors return to their defaults.', ok: 'Restore', danger: true }, () => {
      Store.saveSettings(Object.assign({}, Store.DEFAULT_SETTINGS)); applyBrand(); route(); OX.toast('Defaults restored');
    }));
    $('#backup').addEventListener('click', () => download('oxiford_srs_backup.json', JSON.stringify(Store.exportAll(), null, 2)));
    $('#wipe').addEventListener('click', () => OX.confirm({ title: 'Delete all data?', message: 'Every project, setting and activity entry in this browser will be permanently removed.', ok: 'Delete everything', danger: true }, () => {
      Store.clearAll(); applyBrand(); OX.navigate('#/dashboard'); OX.toast('All data deleted');
    }));
  }

  function applyBrand() {
    const s = Store.getSettings();
    document.documentElement.style.setProperty('--navy', s.primaryColor);
    document.documentElement.style.setProperty('--gold', s.accentColor);
    $('#brandLogo').src = Store.getLogo();
    $('#brandName').textContent = s.companyName;
  }

  /* ---------- router ---------- */
  function route() {
    OX.Form.unmount();
    if (agreementPreviewUrl) {
      URL.revokeObjectURL(agreementPreviewUrl);
      agreementPreviewUrl = null;
    }
    const [page, id, step, check] = location.hash.replace(/^#\/?/, '').split('/');
    const p = id ? Store.getProject(id) : null;
    const nav = ['projects', 'project', 'form', 'review', 'document', 'agreement'].includes(page) ? 'projects' : page === 'settings' ? 'settings' : 'dashboard';
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === nav));
    document.body.classList.remove('menu-open');

    if (['project', 'form', 'review', 'document', 'agreement'].includes(page) && !p) { OX.toast('Project not found.', 'error'); return OX.navigate('#/projects'); }
    if (page === 'projects') projects();
    else if (page === 'project') detail(p);
    else if (page === 'form') OX.Form.mount(view(), p, parseInt(step, 10), check === 'check');
    else if (page === 'review') review(p);
    else if (page === 'document') documentView(p);
    else if (page === 'agreement') agreementView(p);
    else if (page === 'settings') settingsView();
    else dashboard();
    OX.icons();
    window.scrollTo(0, 0);
  }

  /* ---------- global events ---------- */
  function onClick(e) {
    if (e.target.closest('#menuBtn')) return document.body.classList.toggle('menu-open');
    if (e.target.closest('#scrim')) return document.body.classList.remove('menu-open');
    const b = e.target.closest('[data-act]');
    if (!b || !b.closest('#app')) return;
    // Buttons inside the requirement form are handled by form.js.
    if (location.hash.startsWith('#/form/') && b.closest('#view')) return;
    const act = b.dataset.act;
    if (act === 'new') return newProject();
    if (act === 'continue') return continueDraft();
    if (act === 'logout') {
      b.disabled = true;
      fetch('/api/logout', { method: 'POST', credentials: 'same-origin' })
        .then((response) => {
          if (!response.ok) throw new Error('Sign-out failed.');
          location.replace('/login.html');
        })
        .catch(() => {
          b.disabled = false;
          OX.toast('Could not sign out. Please try again.', 'error');
        });
      return;
    }
    const p = Store.getProject(b.dataset.id);
    if (!p) return;
    if (act === 'open') OX.navigate('#/project/' + p.id);
    else if (act === 'edit') OX.navigate(`#/form/${p.id}/${p.currentStep}`);
    else if (act === 'pdf') downloadPdf(p);
    else if (act === 'agreement') OX.navigate(`#/agreement/${p.id}`);
    else if (act === 'dup') { Store.duplicateProject(p.id); OX.toast('Project duplicated'); OX.navigate('#/projects'); }
    else if (act === 'json') download(`oxiford_project_${name(p).replace(/[^\p{L}\p{N}]+/gu, '_')}.json`, JSON.stringify(Store.exportProject(p), null, 2));
    else if (act === 'del') {
      OX.confirm({ title: 'Delete project?', message: `“${name(p)}” and its SRS will be permanently deleted.`, ok: 'Delete', danger: true }, () => {
        Store.deleteProject(p.id); OX.toast('Project deleted'); OX.navigate('#/projects');
      });
    }
  }

  function onChange(e) {
    const t = e.target;
    if (t.dataset.status) {
      const p = Store.getProject(t.dataset.status);
      p.status = t.value;
      Store.saveProject(p);
      Store.log(`“${name(p)}” moved to ${p.status}`, p.id);
      OX.toast('Status updated');
    } else if (t.hasAttribute('data-import') && t.files[0]) {
      const file = t.files[0];
      if (file.size > 8 * 1024 * 1024) return OX.toast('That file is too large to be a project export.', 'error');
      file.text().then((text) => {
        const n = Store.importJson(text);
        OX.toast(`Imported ${n} project(s)`);
        OX.navigate('#/projects');
      }).catch((err) => OX.toast('Import failed: ' + err.message, 'error'));
      t.value = '';
    }
  }

  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', () => OX.Form.flush());
  window.addEventListener('pagehide', () => OX.Form.flush());
  window.addEventListener('ox:storage-error', () => OX.toast('Browser storage is full or blocked. Export your work as JSON.', 'error'));

  applyBrand();
  route();
})();
