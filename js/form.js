/* ==========================================================================
   form.js — 12-step schema, rendering, autosave and dynamic requirement lists
   ========================================================================== */
window.OX = window.OX || {};

/* ---------- schema ---------- */
(function () {
  const F = (k, label, type, extra) => Object.assign({ k, label, type: type || 'text' }, extra);
  const T = (k, label, ph, extra) => F(k, label, 'textarea', Object.assign({ ph }, extra));
  const S = (k, label, options, extra) => F(k, label, 'select', Object.assign({ options }, extra));
  const req = { required: true };
  const tech = (k, label, ph) => F(k, label, 'text', { ph, tech: true });

  OX.PROJECT_TYPES = ['Business Website', 'E-commerce Website', 'Web Application', 'Mobile Application', 'Desktop Software',
    'Management System', 'SaaS Platform', 'AI-Based Application', 'Custom Software', 'Other'];
  const PRIORITY = ['High', 'Medium', 'Low'];

  OX.NFR = [
    ['nfrPerformance', 'Performance Requirements', 'Main pages load within 3 seconds on a 4G connection.'],
    ['nfrSecurity', 'Security Requirements', 'All traffic uses HTTPS; passwords are stored only as salted hashes; access is restricted by role.'],
    ['nfrScalability', 'Scalability Requirements', 'Support at least 500 concurrent users without redesign.'],
    ['nfrAvailability', 'Availability Requirements', '99.5% monthly uptime, excluding announced maintenance.'],
    ['nfrUsability', 'Usability Requirements', 'A first-time user can complete the main task without training.'],
    ['nfrAccessibility', 'Accessibility Requirements', 'Meet WCAG 2.1 Level AA for public-facing screens.'],
    ['nfrBrowser', 'Browser Compatibility', 'Latest two versions of Chrome, Edge, Firefox and Safari.'],
    ['nfrDevice', 'Device Compatibility', 'Usable on screens from 360 px wide, including phones, tablets and desktops.'],
    ['nfrBackup', 'Backup Requirements', 'Automated daily backups retained for 30 days, with a tested restore procedure.'],
    ['nfrPrivacy', 'Data Privacy Requirements', 'Collect only necessary personal data and comply with applicable data-protection law.']
  ];

  OX.STEPS = [
    { title: 'Customer Information', short: 'Customer', intro: 'Who the project is for and how to reach them.', groups: [{ fields: [
      F('customerName', 'Customer / Company Name', 'text', req), F('contactPerson', 'Contact Person', 'text', req),
      F('email', 'Email Address', 'email', req), F('phone', 'Phone Number', 'tel', req),
      F('website', 'Company Website', 'url', { ph: 'www.example.com' }),
      F('industry', 'Industry / Business Category', 'text', { list: ['Retail', 'Healthcare', 'Education', 'Finance', 'Manufacturing', 'Logistics', 'Real Estate', 'Hospitality', 'Technology', 'Government / NGO'] }),
      S('commMethod', 'Preferred Communication Method', ['Email', 'Phone call', 'WhatsApp', 'Video meeting', 'In-person meeting']),
      T('address', 'Business Address', '', { rows: 2 })
    ] }] },

    { title: 'Project Overview', short: 'Overview', intro: 'Describe the idea in your own words. No technical language needed.', groups: [
      { fields: [
        F('projectName', 'Project Name', 'text', req), S('projectType', 'Project Type', OX.PROJECT_TYPES, req),
        T('description', 'Project Description', 'What should this product do?', req),
        T('background', 'Business Background', 'What does the business do today?'),
        T('problem', 'Current Problem', 'What is not working, slow or costly right now?'),
        T('solution', 'Proposed Solution', 'How do you imagine software solving it?'),
        T('objectives', 'Project Objectives', 'One objective per line'),
        T('audience', 'Target Audience', 'Who will use it?'),
        T('outcomes', 'Expected Business Outcomes', 'e.g. Reduce order processing time from 2 days to 4 hours'),
        S('priority', 'Project Priority', ['Critical', 'High', 'Medium', 'Low'])
      ] },
      { title: 'Scope boundaries', hint: 'Optional, but they prevent misunderstandings later. One item per line.', fields: [
        T('scopeOut', 'Out-of-Scope Items', 'What should NOT be built in this project?'),
        T('assumptions', 'Assumptions', 'e.g. Customer will supply product photos'),
        T('constraints', 'Business Constraints', 'Legal, budget, staffing or timing limits'),
        T('dependencies', 'Dependencies', 'Things the project waits on: approvals, third parties, content'),
        T('risks', 'Known Risks', 'Anything that could delay or derail the project'),
        T('openQuestions', 'Open Questions', 'Points still to be decided')
      ] }
    ] },

    { title: 'Functional Requirements', short: 'Features', intro: 'Every feature the product must offer. Each one gets an ID such as FR-001.', list: 'features' },

    { title: 'User Roles and Permissions', short: 'Roles', intro: 'Who uses the system, and what each person may do.', list: 'roles' },

    { title: 'Non-Functional Requirements', short: 'Quality', intro: 'How well the system should work. Suggestions stay marked as unconfirmed until the customer confirms them.', nfr: true,
      groups: [{ fields: OX.NFR.map(([k, label]) => T(k, label, '')) }] },

    { title: 'UI/UX and Design Preferences', short: 'Design', intro: 'How the product should look and feel.', groups: [{ fields: [
      S('designStyle', 'Preferred Design Style', ['Minimal and clean', 'Corporate / professional', 'Bold and vibrant', 'Playful', 'Premium / luxury', 'No preference']),
      F('colors', 'Preferred Colors', 'text', { ph: 'e.g. Navy blue and white' }),
      T('referenceSites', 'Reference Websites', 'Sites you like, and why'),
      S('logoAvail', 'Logo Availability', ['Yes, ready to share', 'Needs refresh', 'No, needs to be designed']),
      S('brandGuide', 'Existing Brand Guidelines', ['Yes', 'Partial', 'No']),
      S('theme', 'Light / Dark Theme Preference', ['Light', 'Dark', 'Both with a toggle', 'No preference']),
      S('mobile', 'Mobile Responsive Requirement', ['Required', 'Preferred', 'Not required']),
      T('a11yPref', 'Accessibility Preferences', 'e.g. Large text option, high contrast'),
      T('designNotes', 'Special Design Instructions', ''),
      T('ux', 'Preferred User Experience', 'Describe how it should feel to use the product')
    ] }] },

    { title: 'Technical Requirements', short: 'Technical', intro: 'Leave anything blank if unsure. We can recommend the best option.', recommend: true, groups: [{ fields: [
      tech('frontend', 'Preferred Frontend Technology', 'Optional'),
      tech('backend', 'Preferred Backend Technology', 'Optional'),
      tech('database', 'Preferred Database', 'Optional'),
      tech('hosting', 'Hosting Preference', 'e.g. Cloud, shared hosting, own server'),
      S('domain', 'Domain Availability', ['Already owned', 'Needs to be purchased', 'Not applicable']),
      F('authMethod', 'Authentication Method (how users sign in)', 'text', { list: ['Email and password', 'Mobile OTP', 'Google / social login', 'Single sign-on', 'No login needed'] }),
      F('paymentGateway', 'Payment Gateway', 'text', { list: ['Razorpay', 'Stripe', 'PayPal', 'PayU', 'Not required'] }),
      T('apis', 'Third-Party API Integrations', ''),
      T('externalSoftware', 'External Software Integrations', 'e.g. Tally, existing CRM'),
      T('techConstraints', 'Technical Constraints', '')
    ] }] },

    { title: 'Data and Content Requirements', short: 'Data', intro: 'What information the system will hold.', groups: [{ fields: [
      T('dataTypes', 'Types of Data to Be Stored', 'e.g. Customers, orders, invoices'),
      T('existingData', 'Existing Data Availability', 'Spreadsheets, old software, paper records…'),
      T('migration', 'Data Migration Requirements', ''),
      T('docUpload', 'Document Upload Requirements', ''),
      T('media', 'Image and Video Requirements', ''),
      T('cms', 'Content Management Requirements', 'What should your team be able to edit themselves?'),
      F('volume', 'Expected Data Volume', 'text', { ph: 'e.g. 10,000 records per year' }),
      T('dataExport', 'Data Export Requirements', 'e.g. Excel and PDF reports')
    ] }] },

    { title: 'Integrations and Special Features', short: 'Integrations', intro: 'Services to connect with, and the purpose of each.', list: 'integrations' },

    { title: 'Project Timeline and Budget', short: 'Timeline', intro: 'Expectations for schedule and investment.', groups: [{ fields: [
      F('startDate', 'Expected Start Date', 'date'), F('endDate', 'Expected Completion Date', 'date'),
      S('timeline', 'Preferred Delivery Timeline', ['Under 1 month', '1–3 months', '3–6 months', '6–12 months', 'More than 12 months', 'Flexible']),
      F('budget', 'Estimated Budget Range', 'text', { ph: 'Amount or range', currency: true }),
      S('budgetFlex', 'Budget Flexibility', ['Fixed', 'Somewhat flexible', 'Flexible', 'To be discussed']),
      S('advanceRequested', 'Advance Payment Requested?', ['Yes', 'No']),
      F('advanceAmount', 'Advance Amount', 'number', Object.assign({}, req, { ph: 'Enter amount', currency: true, min: '0.01', step: '0.01', conditional: 'advanceRequested' })),
      S('advanceWhen', 'When Is the Advance Due?', ['When the agreement is signed', 'At project kickoff', 'At a named milestone', 'Other / to be agreed'], Object.assign({}, req, { conditional: 'advanceRequested' })),
      T('paymentTerms', 'Remaining Payment Schedule / Terms', 'Describe when any remaining payments are due', { rows: 3 }),
      T('agreementNotes', 'Additional Agreement Terms', 'Optional terms agreed by both parties', { rows: 3 }),
      S('urgency', 'Urgency Level', ['Critical', 'High', 'Normal', 'Low']),
      T('milestones', 'Important Milestones', 'One per line, e.g. 15 March – First demo')
    ] }] },

    { title: 'Maintenance and Support', short: 'Support', intro: 'What happens after launch.', groups: [{ fields: [
      T('maintenance', 'Maintenance Requirements', ''), T('support', 'Technical Support Requirements', ''),
      F('supportDuration', 'Expected Support Duration', 'text', { ph: 'e.g. 12 months' }),
      T('bugFix', 'Bug Fixing Expectations', 'e.g. Critical bugs fixed within 24 hours'),
      T('enhancements', 'Future Enhancement Plans', ''), T('training', 'Training Requirements', ''),
      T('documentation', 'Documentation Requirements', 'e.g. User manual, admin guide')
    ] }] },

    { title: 'Additional Information', short: 'Finish', intro: 'Anything else we should know, then confirm.', files: true, confirm: true, groups: [{ fields: [
      T('additional', 'Additional Requirements', ''), T('instructions', 'Special Instructions', ''),
      T('existingDocs', 'Existing Documentation', ''), T('otherInfo', 'Other Important Information', '')
    ] }] }
  ];

  OX.CONFIRM_TEXT = 'I confirm that the information submitted here represents our current project requirements.';

  /* ---------- repeatable lists ---------- */
  const item = (name, extra) => Object.assign({ name }, extra);
  OX.LISTS = {
    features: {
      noun: 'feature', add: 'Add custom feature',
      fields: [F('name', 'Feature Name', 'text', req), S('priority', 'Priority', PRIORITY), T('description', 'Detailed Description', '', req),
        F('userRole', 'User Role', 'text', { roleList: true }), T('behaviour', 'Expected Behaviour', 'What should happen, step by step?'),
        T('inputs', 'Input Requirements', 'What the user provides'), T('outputs', 'Output Requirements', 'What the system shows or produces'),
        T('acceptance', 'Acceptance Criteria', 'How will we know it works? Include numbers where possible.'), T('notes', 'Additional Notes', '')],
      examples: [
        item('User Registration', { description: 'New users can create an account with their basic details and verify ownership of their email or phone.' }),
        item('Login and Authentication', { description: 'Registered users can sign in securely, sign out, and reset a forgotten password.' }),
        item('User Dashboard', { description: 'Signed-in users see a summary of their own activity, records and pending actions.' }),
        item('Admin Dashboard', { description: 'Administrators can view key figures and manage users, content and records.' }),
        item('Payment Integration', { description: 'Customers can pay online and receive a payment confirmation and receipt.' }),
        item('Notifications', { description: 'The system informs users about important events through in-app, email or SMS messages.' }),
        item('Search and Filtering', { description: 'Users can search records by keyword and narrow results with filters.' }),
        item('Reports and Analytics', { description: 'Authorised users can view and export reports for a chosen date range.' }),
        item('Profile Management', { description: 'Users can view and update their own profile details and password.' })
      ]
    },
    roles: {
      noun: 'role', add: 'Add custom role',
      fields: [F('name', 'Role Name', 'text', req), T('description', 'Description', ''), T('permissions', 'Permissions', 'e.g. Create, view, edit, delete, approve'),
        T('modules', 'Accessible Modules', 'e.g. Orders, Reports')],
      examples: [
        item('Super Admin', { description: 'Full control of the system, including administrators and configuration.' }),
        item('Administrator', { description: 'Manages users, content and day-to-day operations.' }),
        item('Manager', { description: 'Oversees a team or department and approves actions.' }),
        item('Customer', { description: 'Uses the services and manages their own records.' }),
        item('Staff', { description: 'Performs daily operational tasks.' }),
        item('Guest', { description: 'Browses public content without signing in.' })
      ]
    },
    integrations: {
      noun: 'integration', add: 'Add other integration',
      fields: [F('name', 'Integration / Special Feature', 'text', req), S('priority', 'Priority', PRIORITY), T('purpose', 'Purpose', 'Why is it needed?'),
        T('requirements', 'Requirements', 'What data is exchanged, and when?')],
      examples: ['WhatsApp', 'Email Services', 'SMS Gateway', 'Google Maps', 'Payment Gateways', 'AI Integrations', 'CRM', 'ERP', 'Social Media', 'Other APIs'].map((n) => item(n))
    }
  };
})();

/* ---------- form controller ---------- */
OX.Form = (function () {
  'use strict';

  let project = null;
  let stepNo = 1;
  let root = null;
  let timer = null;
  let pending = false;
  let showErrors = false;
  const open = new Set();   // expanded requirement cards

  const esc = (s) => OX.esc(s);
  const icons = () => OX.icons();
  const data = () => project.data;

  /* ---- autosave ---- */
  function touch() {
    pending = true;
    if (project.srs) project.dirty = true;
    if (project.status === 'Draft') project.status = 'Requirements Collection';
    setSaveState('Saving…');
    clearTimeout(timer);
    timer = setTimeout(flush, 500);
  }

  /** Any requirement change withdraws the earlier confirmation. */
  function changed() {
    if (data().confirmed && project.srs) {
      data().confirmed = false;
      const box = root.querySelector('#confirmBox');
      if (box) box.checked = false;
    }
    touch();
  }

  function flush() {
    clearTimeout(timer);
    if (!project || !pending) return;
    pending = false;
    // Do not resurrect a project that has since been deleted.
    if (!OX.Store.getProject(project.id)) return;
    const ok = OX.Store.saveProject(project);
    setSaveState(ok ? 'All changes saved' : 'Not saved: storage full or blocked');
    updateProgress();
  }

  function setSaveState(text) {
    const el = document.getElementById('saveState');
    if (el) el.textContent = text;
  }

  /* ---- templates ---- */
  function control(f, value, attrs, id) {
    const v = value || '';
    const common = `id="${id}" ${attrs}`;
    if (f.type === 'textarea') return `<textarea ${common} rows="${f.rows || 3}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea>`;
    if (f.type === 'select') {
      const opts = f.options.includes(v) || !v ? f.options : f.options.concat(v);
      return `<select ${common}><option value="">Select…</option>${opts.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    }
    const type = f.type === 'url' ? 'text' : f.type;
    let list = '';
    let listAttr = '';
    const options = f.roleList ? data().roles.map((r) => r.name).filter(Boolean) : f.list;
    if (options) {
      listAttr = ` list="dl_${id}"`;
      list = `<datalist id="dl_${id}">${options.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>`;
    }
    return `<input type="${type}" ${common}${listAttr} value="${esc(v)}" placeholder="${esc(f.ph || '')}">${list}`;
  }

  function fieldHtml(f) {
    const id = 'f_' + f.k;
    const wide = f.type === 'textarea' ? ' wide' : '';
    const currency = f.currency ? ` (${esc(OX.Store.getSettings().currency)})` : '';
    const conditional = f.conditional && data()[f.conditional] !== 'Yes';
    let extra = '';
    if (OX.STEPS[stepNo - 1].nfr) extra = suggestionHtml(f.k);
    return `<div class="field${wide}" data-field="${f.k}"${conditional ? ' hidden' : ''}>
      <label for="${id}">${esc(f.label)}${currency}${f.required ? ' <span class="req">*</span>' : ''}</label>
      ${control(f, data()[f.k], `data-key="${f.k}"${f.min ? ` min="${f.min}"` : ''}${f.step ? ` step="${f.step}"` : ''}`, id)}
      <p class="error" id="err_${f.k}"></p>${extra}</div>`;
  }

  function suggestionHtml(k) {
    const pendingText = data().nfrSuggested[k];
    if (pendingText) {
      return `<div class="suggestion pending"><span class="tag gold">Suggested · not confirmed</span><p>${esc(pendingText)}</p>
        <div><button type="button" class="btn small" data-act="nfr-confirm" data-k="${k}"><i data-lucide="check"></i>Customer confirms</button>
        <button type="button" class="btn small ghost" data-act="nfr-dismiss" data-k="${k}">Remove</button></div></div>`;
    }
    const text = OX.NFR.find((n) => n[0] === k)[2];
    return `<div class="suggestion"><p><b>Suggestion:</b> ${esc(text)}</p>
      <button type="button" class="btn small ghost" data-act="nfr-suggest" data-k="${k}">Note as suggestion</button></div>`;
  }

  function cardHtml(list, it, i) {
    const def = OX.LISTS[list];
    const isOpen = open.has(it.id);
    const idLabel = list === 'features' ? OX.reqId(i) : String(i + 1).padStart(2, '0');
    const fields = def.fields.map((f) => {
      const id = `${it.id}_${f.k}`;
      return `<div class="field${f.type === 'textarea' ? ' wide' : ''}"><label for="${id}">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</label>
        ${control(f, it[f.k], `data-item="${it.id}" data-k="${f.k}"`, id)}</div>`;
    }).join('');
    return `<article class="req-card${isOpen ? ' open' : ''}" data-id="${it.id}">
      <header>
        <button type="button" class="req-toggle" data-act="toggle" data-id="${it.id}" aria-expanded="${isOpen}">
          <span class="req-id">${idLabel}</span>
          <span class="req-title">${esc(it.name || 'Untitled ' + def.noun)}</span>
          ${it.priority ? `<span class="tag p-${esc(it.priority.toLowerCase())}">${esc(it.priority)}</span>` : ''}
          ${it.status === 'suggested' ? '<span class="tag gold">Suggested</span>' : ''}
          <i data-lucide="chevron-down" class="chev"></i>
        </button>
        <button type="button" class="icon-btn" data-act="remove" data-id="${it.id}" title="Delete ${def.noun}" aria-label="Delete ${def.noun}"><i data-lucide="trash-2"></i></button>
      </header>
      ${isOpen ? `<div class="req-body">
        ${it.status === 'suggested' ? `<div class="notice gold"><span>This came from a suggested template. Edit it, then confirm once the customer agrees.</span>
          <button type="button" class="btn small" data-act="confirm-item" data-id="${it.id}"><i data-lucide="check"></i>Customer confirms</button></div>` : ''}
        <div class="grid">${fields}</div></div>` : ''}
    </article>`;
  }

  function listHtml(list) {
    const def = OX.LISTS[list];
    const items = data()[list];
    const names = new Set(items.map((i) => i.name.trim().toLowerCase()));
    const chips = def.examples.map((e, i) => `<button type="button" class="chip" data-act="example" data-i="${i}"${names.has(e.name.toLowerCase()) ? ' disabled' : ''}>
      <i data-lucide="plus"></i>${esc(e.name)}</button>`).join('');
    let dupes = '';
    if (list === 'features') {
      const d = OX.Validate.duplicates(items);
      if (d.length) dupes = `<div class="notice warn"><i data-lucide="copy"></i><span>Possible duplicates: ${d.map((x) => `${OX.reqId(x.a)} and ${OX.reqId(x.b)} (${x.score}% match)`).join('; ')}.</span></div>`;
    }
    return `<div class="examples"><span>Quick add (starts as a suggestion):</span><div>${chips}</div></div>
      <div id="dupes">${dupes}</div>
      <p class="error" id="err_${list}"></p>
      <div class="req-list">${items.map((it, i) => cardHtml(list, it, i)).join('') || `<div class="empty"><i data-lucide="list-plus"></i><p>No ${def.noun}s yet.</p></div>`}</div>
      <button type="button" class="btn add" data-act="add"><i data-lucide="plus"></i>${def.add}</button>`;
  }

  function filesHtml() {
    const files = data().refFiles;
    return `<div class="field wide"><label for="refInput">Reference Files</label>
      <input type="file" id="refInput" multiple>
      <p class="hint">Only file names and sizes are recorded. Files are not uploaded or stored by this browser-only version, so ask the customer to email them.</p>
      <ul class="files">${files.map((f, i) => `<li><i data-lucide="paperclip"></i><span>${esc(f.name)} <small>${(f.size / 1024).toFixed(0)} KB</small></span>
        <button type="button" class="icon-btn" data-act="file-remove" data-i="${i}" aria-label="Remove file"><i data-lucide="x"></i></button></li>`).join('')}</ul></div>`;
  }

  function bodyHtml() {
    const s = OX.STEPS[stepNo - 1];
    let html = '';
    if (s.recommend) {
      html += `<label class="check card-check"><input type="checkbox" id="recommendBox"${data().recommendStack ? ' checked' : ''}>
        <span><b>Recommend the best technology stack</b><small>Oxiford will propose suitable technologies for your approval.</small></span></label>`;
    }
    if (s.list) html += listHtml(s.list);
    (s.groups || []).forEach((g) => {
      if (g.title) html += `<div class="group-title"><h3>${esc(g.title)}</h3><p>${esc(g.hint || '')}</p></div>`;
      html += `<div class="grid">${g.fields.map(fieldHtml).join('')}</div>`;
    });
    if (s.files) html += `<div class="grid">${filesHtml()}</div>`;
    if (s.confirm) {
      html += `<label class="check card-check"><input type="checkbox" id="confirmBox"${data().confirmed ? ' checked' : ''}>
        <span><b>Customer confirmation</b><small>${esc(OX.CONFIRM_TEXT)}</small></span></label>`;
    }
    return html;
  }

  /* ---- rendering ---- */
  function render() {
    const s = OX.STEPS[stepNo - 1];
    root.innerHTML = `
      <div class="page-head">
        <div><h1>${esc(data().projectName || 'New project')}</h1><p class="muted" id="saveState">All changes saved</p></div>
        <div class="actions">
          <button type="button" class="btn ghost" data-act="exit"><i data-lucide="save"></i>Save & close</button>
          <button type="button" class="btn ghost" data-act="review"><i data-lucide="clipboard-check"></i>Review</button>
        </div>
      </div>
      <div class="progress-row"><div class="bar"><span id="bar"></span></div><b id="pct"></b></div>
      <ol class="stepper">${OX.STEPS.map((st, i) => `<li><button type="button" data-act="goto" data-n="${i + 1}" class="${i + 1 === stepNo ? 'current' : ''}" ${i + 1 === stepNo ? 'aria-current="step"' : ''}>
        <span class="num">${i + 1}</span><span>${esc(st.short)}</span></button></li>`).join('')}</ol>
      <form class="card step-card" novalidate autocomplete="off">
        <div class="step-head"><span class="eyebrow">Step ${stepNo} of 12</span><h2>${esc(s.title)}</h2><p class="muted">${esc(s.intro)}</p></div>
        ${bodyHtml()}
        <div class="step-nav">
          <button type="button" class="btn ghost" data-act="prev"${stepNo === 1 ? ' disabled' : ''}><i data-lucide="arrow-left"></i>Previous</button>
          <button type="submit" class="btn primary">${stepNo === 12 ? 'Review requirements' : 'Next'}<i data-lucide="arrow-right"></i></button>
        </div>
      </form>`;
    updateProgress();
    icons();
    if (showErrors) paintErrors();
    const cur = root.querySelector('.stepper .current');
    if (cur) cur.parentElement.parentElement.scrollLeft = cur.offsetLeft - 80;
  }

  function updateProgress() {
    if (!root || !project) return;
    const pct = OX.Validate.completion(data());
    const bar = root.querySelector('#bar');
    if (!bar) return;
    bar.style.width = pct + '%';
    root.querySelector('#pct').textContent = pct + '% complete';
    root.querySelectorAll('.stepper button').forEach((b) => {
      const n = +b.dataset.n;
      b.classList.toggle('done', OX.Validate.stepProgress(data(), n) > 0.5 && !OX.Validate.step(data(), n).length);
    });
  }

  function paintErrors() {
    const errors = OX.Validate.step(data(), stepNo);
    root.querySelectorAll('.error').forEach((e) => { e.textContent = ''; });
    root.querySelectorAll('.invalid').forEach((e) => e.classList.remove('invalid'));
    errors.forEach((e) => {
      const msg = root.querySelector('#err_' + e.key);
      if (msg) { msg.textContent = e.message; msg.parentElement.classList.add('invalid'); }
      const card = root.querySelector(`.req-card[data-id="${e.key}"]`);
      if (card) card.classList.add('invalid');
    });
    return errors;
  }

  /** Re-render only the step (keeps scroll position). */
  function refresh() {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  function go(n) {
    flush();
    showErrors = false;
    OX.navigate(`#/form/${project.id}/${n}`);
  }

  /* ---- events ---- */
  function onInput(e) {
    if (!project) return;                 // late event from a screen being closed
    const t = e.target;
    if ((t.type === 'file' || t.type === 'checkbox') && e.type !== 'change') return;
    if (t.id === 'refInput') {
      Array.from(t.files).forEach((f) => data().refFiles.push({ name: f.name, size: f.size, type: f.type }));
      changed(); refresh();
    } else if (t.id === 'confirmBox') {
      data().confirmed = t.checked; touch();
    } else if (t.id === 'recommendBox') {
      data().recommendStack = t.checked; changed();
    } else if (t.dataset.key) {
      if (data()[t.dataset.key] === t.value) return;
      data()[t.dataset.key] = t.value; changed();
      if (t.dataset.key === 'advanceRequested') refresh();
      if (showErrors) paintErrors();
    } else if (t.dataset.item) {
      const list = OX.STEPS[stepNo - 1].list;
      const it = data()[list].find((x) => x.id === t.dataset.item);
      if (!it) return;
      const isNew = it[t.dataset.k] !== t.value;
      if (isNew) { it[t.dataset.k] = t.value; changed(); }
      const card = t.closest('.req-card');
      if (t.dataset.k === 'name') card.querySelector('.req-title').textContent = t.value || 'Untitled ' + OX.LISTS[list].noun;
      if (showErrors) paintErrors();
      // Refresh badges / duplicate notice once the field is committed.
      if (e.type === 'change' && list === 'features' && ['name', 'description', 'priority'].includes(t.dataset.k)) updateCardMeta(card, it);
    }
  }

  function updateCardMeta(card, it) {
    card.querySelectorAll('.req-toggle .tag').forEach((x) => x.remove());
    const chev = card.querySelector('.chev');
    const tag = (cls, text) => { const s = document.createElement('span'); s.className = 'tag ' + cls; s.textContent = text; chev.before(s); };
    if (it.priority) tag('p-' + it.priority.toLowerCase(), it.priority);
    if (it.status === 'suggested') tag('gold', 'Suggested');
    const d = OX.Validate.duplicates(data().features);
    const box = root.querySelector('#dupes');
    box.innerHTML = d.length ? `<div class="notice warn"><span>Possible duplicates: ${d.map((x) => `${OX.reqId(x.a)} and ${OX.reqId(x.b)} (${x.score}% match)`).join('; ')}.</span></div>` : '';
  }

  function addItem(list, template, status) {
    const it = { id: OX.Store.uid(list.slice(0, 3)), status };
    OX.Store.ITEM_KEYS[list].forEach((k) => { it[k] = (template && template[k]) || ''; });
    data()[list].push(it);
    open.clear(); open.add(it.id);
    changed(); refresh();
    const card = root.querySelector(`.req-card[data-id="${it.id}"]`);
    card.scrollIntoView({ block: 'nearest' });
    if (!template) card.querySelector('input').focus();
  }

  function onClick(e) {
    if (!project) return;
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const list = OX.STEPS[stepNo - 1].list;
    const items = list ? data()[list] : [];
    if (act === 'goto') go(+b.dataset.n);
    else if (act === 'prev') go(stepNo - 1);
    else if (act === 'exit') { flush(); OX.toast('Draft saved'); OX.navigate('#/projects'); }
    else if (act === 'review') { flush(); OX.navigate('#/review/' + project.id); }
    else if (act === 'add') addItem(list, null, 'confirmed');
    else if (act === 'example') addItem(list, OX.LISTS[list].examples[+b.dataset.i], 'suggested');
    else if (act === 'toggle') { if (open.has(b.dataset.id)) open.delete(b.dataset.id); else open.add(b.dataset.id); refresh(); }
    else if (act === 'confirm-item') { items.find((x) => x.id === b.dataset.id).status = 'confirmed'; changed(); refresh(); }
    else if (act === 'remove') {
      const it = items.find((x) => x.id === b.dataset.id);
      OX.confirm({ title: 'Delete this item?', message: `“${it.name || 'Untitled'}” will be removed from the requirements.`, ok: 'Delete', danger: true }, () => {
        data()[list] = data()[list].filter((x) => x.id !== it.id);
        changed(); refresh();
      });
    } else if (act === 'nfr-suggest') {
      data().nfrSuggested[b.dataset.k] = OX.NFR.find((n) => n[0] === b.dataset.k)[2]; changed(); refresh();
    } else if (act === 'nfr-dismiss') {
      delete data().nfrSuggested[b.dataset.k]; changed(); refresh();
    } else if (act === 'nfr-confirm') {
      const k = b.dataset.k;
      data()[k] = [data()[k], data().nfrSuggested[k]].filter(Boolean).join('\n');
      delete data().nfrSuggested[k]; changed(); refresh();
    } else if (act === 'file-remove') { data().refFiles.splice(+b.dataset.i, 1); changed(); refresh(); }
  }

  function onSubmit(e) {
    e.preventDefault();
    showErrors = true;
    const errors = paintErrors();
    if (errors.length) {
      // Open the first faulty requirement card so the user can fix it.
      const list = OX.STEPS[stepNo - 1].list;
      if (list && data()[list].some((x) => x.id === errors[0].key) && !open.has(errors[0].key)) { open.add(errors[0].key); refresh(); }
      OX.toast(errors[0].message, 'error');
      const bad = root.querySelector('.invalid');
      if (bad) bad.scrollIntoView({ block: 'center' });
      return;
    }
    if (stepNo === 12) { flush(); OX.navigate('#/review/' + project.id); } else go(stepNo + 1);
  }

  /** Mount the form for a project at a given step. */
  function mount(container, p, n, highlight) {
    project = p;
    stepNo = Math.min(12, Math.max(1, n || p.currentStep || 1));
    showErrors = !!highlight;
    if (project.currentStep !== stepNo) { project.currentStep = stepNo; OX.Store.saveProject(project, true); }
    root = document.createElement('div');
    container.replaceChildren(root);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onInput);
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    render();
  }

  function unmount() { flush(); project = null; root = null; }

  return { mount, unmount, flush };
})();
