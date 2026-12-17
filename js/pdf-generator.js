/* ==========================================================================
   pdf-generator.js
   1) buildModel()  turns submitted data into a neutral document model
   2) renderPdf()   draws that model with jsPDF + AutoTable
   3) renderHtml()  draws the same model as a print-friendly HTML layout
   Nothing is invented: absent information prints as "To Be Confirmed".
   ========================================================================== */
window.OX = window.OX || {};

OX.Pdf = (function () {
  'use strict';

  const TBC = 'To Be Confirmed';
  const val = (v) => (v && String(v).trim() ? String(v).trim() : TBC);
  const lines = (v) => String(v || '').split(/\n+/).map((s) => s.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  const fmtDate = (v) => {
    if (!v) return TBC;
    const d = new Date(v.length === 10 ? v + 'T00:00:00' : v);
    return isNaN(d) ? v : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
  };

  /* ---------------------------------------------------------------- model */
  const H = (text) => ({ t: 'h', text });
  const P = (text) => ({ t: 'p', text });
  const NOTE = (text) => ({ t: 'note', text });
  const LIST = (items) => (items.length ? { t: 'list', items } : P(TBC));
  const TABLE = (head, rows, widths) => ({ t: 'table', head, rows, widths });
  const KV = (rows, title) => ({ t: 'kv', rows, title });
  const statusLabel = (s) => (s === 'suggested' ? 'Suggested (pending confirmation)' : 'Confirmed');

  function buildModel(srs, settings) {
    const d = srs.snapshot;
    const company = settings.companyName || 'Oxiford Technologies';
    const project = val(d.projectName);
    const customer = val(d.customerName);
    const sections = [];
    const sec = (title, blocks) => sections.push({ title, blocks: blocks.filter(Boolean) });

    const features = d.features.map((f, i) => Object.assign({ rid: OX.reqId(i) }, f));
    const confirmed = features.filter((f) => f.status !== 'suggested');
    const suggested = features.filter((f) => f.status === 'suggested');
    const counts = OX.Validate.priorityCounts(features);

    const summary = `${project} is ${d.projectType ? 'a ' + d.projectType + ' project' : 'a software project'} for ${customer}. `
      + `This document records ${confirmed.length} confirmed and ${suggested.length} suggested functional requirement(s) `
      + `(${counts.High} high, ${counts.Medium} medium, ${counts.Low} low priority, ${counts.Unclassified} unclassified), `
      + `${d.roles.length} user role(s) and ${d.integrations.length} integration(s).`;

    sec('Introduction', [
      H('Purpose'), P(`This Software Requirements Specification defines the requirements for ${project}. It is the shared reference between ${customer} and ${company} for planning, design, development, testing and acceptance.`),
      H('Scope'), P(summary), d.description ? P(d.description) : P(TBC),
      H('Intended Audience'), LIST(['Customer stakeholders and approvers at ' + customer, company + ' project managers and business analysts', 'Designers, developers and testers', 'Support and maintenance staff']),
      H('Definitions and Abbreviations'), TABLE(['Term', 'Meaning'], [
        ['SRS', 'Software Requirements Specification'], ['FR', 'Functional Requirement'], ['NFR', 'Non-Functional Requirement'],
        ['UI / UX', 'User Interface / User Experience'], ['API', 'Application Programming Interface'],
        ['Confirmed', 'Information stated or confirmed by the customer'],
        ['Suggested', 'Proposed item that the customer has not yet confirmed; not part of the agreed scope'],
        [TBC, 'Information not yet provided']], [40, null])
    ]);

    sec('Customer and Business Overview', [
      KV([['Customer / Company', customer], ['Contact Person', val(d.contactPerson)], ['Email', val(d.email)], ['Phone', val(d.phone)],
        ['Website', val(d.website)], ['Business Address', val(d.address)], ['Industry', val(d.industry)], ['Preferred Communication', val(d.commMethod)]])
    ]);

    sec('Project Overview', [
      KV([['Project Name', project], ['Project Type', val(d.projectType)], ['Project Priority', val(d.priority)], ['Target Audience', val(d.audience)]]),
      H('Background'), P(val(d.background)),
      H('Problem Statement'), P(val(d.problem)),
      H('Proposed Solution'), P(val(d.solution)),
      H('Objectives'), LIST(lines(d.objectives)),
      H('Expected Outcomes'), LIST(lines(d.outcomes))
    ]);

    const inScope = confirmed.map((f) => `${f.rid}  ${val(f.name)}`)
      .concat(d.integrations.filter((x) => x.status !== 'suggested').map((x) => 'Integration: ' + val(x.name)));
    const notYet = suggested.map((f) => `${f.rid}  ${val(f.name)}`)
      .concat(d.integrations.filter((x) => x.status === 'suggested').map((x) => 'Integration: ' + val(x.name)));
    sec('Project Scope', [
      H('In-Scope Items'), LIST(inScope),
      notYet.length ? NOTE('Suggested items below are NOT in the agreed scope until the customer confirms them.') : null,
      notYet.length ? LIST(notYet) : null,
      H('Out-of-Scope Items'), LIST(lines(d.scopeOut)),
      H('Assumptions'), LIST(lines(d.assumptions)),
      H('Constraints'), LIST(lines(d.constraints).concat(lines(d.techConstraints))),
      H('Dependencies'), LIST(lines(d.dependencies))
    ]);

    const frBlocks = [];
    if (!features.length) frBlocks.push(P(TBC));
    else {
      frBlocks.push(H('Requirement Summary'), TABLE(['ID', 'Feature', 'Priority', 'Status'],
        features.map((f) => [f.rid, val(f.name), val(f.priority), statusLabel(f.status)]), [20, null, 24, 42]));
      frBlocks.push(H('Detailed Requirements'));
      features.forEach((f) => {
        const rows = [['Requirement ID', f.rid], ['Feature Name', val(f.name)], ['Detailed Description', val(f.description)],
          ['User Role', val(f.userRole)], ['Expected Behaviour', val(f.behaviour)], ['Input', val(f.inputs)],
          ['Expected Output', val(f.outputs)], ['Priority', val(f.priority)], ['Status', statusLabel(f.status)]];
        if (f.notes) rows.push(['Additional Notes', f.notes]);
        frBlocks.push(KV(rows, `${f.rid}  ${val(f.name)}`));
      });
    }
    sec('Functional Requirements', frBlocks);

    sec('User Roles and Permissions', [
      d.roles.length ? TABLE(['Role', 'Description', 'Permissions', 'Accessible Modules'], d.roles.map((r) => [
        val(r.name) + (r.status === 'suggested' ? '\n(Suggested)' : ''), val(r.description), val(r.permissions), val(r.modules)]), [32, null, 40, 36]) : P(TBC)
    ]);

    const nfrBlocks = [];
    let n = 0;
    OX.NFR.forEach(([k, label]) => {
      const rows = [];
      if (d[k]) lines(d[k]).forEach((text) => rows.push([`NFR-${String(++n).padStart(3, '0')}`, text, 'Confirmed']));
      if (d.nfrSuggested[k]) rows.push([`NFR-${String(++n).padStart(3, '0')}`, d.nfrSuggested[k], 'Suggested (pending confirmation)']);
      if (!rows.length) rows.push(['—', TBC, '—']);
      nfrBlocks.push(H(label.replace(' Requirements', '')), TABLE(['ID', 'Requirement', 'Status'], rows, [22, null, 36]));
    });
    sec('Non-Functional Requirements', nfrBlocks);

    sec('User Interface and Design Requirements', [KV([
      ['Design Style', val(d.designStyle)], ['Preferred Colors', val(d.colors)], ['Reference Websites', val(d.referenceSites)],
      ['Logo Availability', val(d.logoAvail)], ['Brand Guidelines', val(d.brandGuide)], ['Theme', val(d.theme)],
      ['Mobile Responsive', val(d.mobile)], ['Accessibility Preferences', val(d.a11yPref)], ['Special Instructions', val(d.designNotes)],
      ['Preferred User Experience', val(d.ux)]])]);

    const integrationNames = d.integrations.map((x) => x.name).filter(Boolean).join(', ');
    sec('Technical Architecture Preferences', [
      d.recommendStack ? NOTE(`The customer has asked ${company} to recommend the best technology stack. The recommendation will need customer approval.`) : null,
      KV([['Frontend', val(d.frontend)], ['Backend', val(d.backend)], ['Database', val(d.database)], ['Hosting', val(d.hosting)],
        ['Domain', val(d.domain)], ['Authentication', val(d.authMethod)], ['Payment Gateway', val(d.paymentGateway)],
        ['Third-Party APIs', val(d.apis)], ['External Software', val(d.externalSoftware)], ['Integrations', val(integrationNames)],
        ['Technical Constraints', val(d.techConstraints)]])
    ]);

    sec('Data Management Requirements', [KV([
      ['Data to Be Stored', val(d.dataTypes)], ['Existing Data', val(d.existingData)], ['Data Migration', val(d.migration)],
      ['Document Uploads', val(d.docUpload)], ['Images and Video', val(d.media)], ['Content Management', val(d.cms)],
      ['Expected Data Volume', val(d.volume)], ['Data Export', val(d.dataExport)]])]);

    sec('External Integration Requirements', [
      d.integrations.length ? TABLE(['Integration', 'Purpose', 'Requirements', 'Priority'], d.integrations.map((x) => [
        val(x.name) + (x.status === 'suggested' ? '\n(Suggested)' : ''), val(x.purpose), val(x.requirements), val(x.priority)]), [36, 50, null, 22]) : P(TBC)
    ]);

    const ms = lines(d.milestones);
    sec('Project Timeline and Milestones', [
      KV([['Expected Start Date', fmtDate(d.startDate)], ['Expected Completion Date', fmtDate(d.endDate)], ['Delivery Timeline', val(d.timeline)], ['Urgency', val(d.urgency)]]),
      H('Important Milestones'), ms.length ? TABLE(['#', 'Milestone'], ms.map((m, i) => [String(i + 1), m]), [14, null]) : P(TBC)
    ]);

    sec('Budget and Commercial Considerations', [
      KV([['Estimated Budget Range', d.budget ? `${settings.currency} — ${d.budget}` : TBC], ['Budget Flexibility', val(d.budgetFlex)],
        ['Advance Payment Requested', val(d.advanceRequested)],
        ['Advance Amount', d.advanceRequested === 'No' ? 'Not applicable' : d.advanceRequested === 'Yes' && d.advanceAmount ? `${settings.currency} ${d.advanceAmount}` : TBC],
        ['Advance Due', d.advanceRequested === 'No' ? 'Not applicable' : d.advanceRequested === 'Yes' ? val(d.advanceWhen) : TBC],
        ['Remaining Payment Schedule / Terms', val(d.paymentTerms)]]),
      NOTE(`The budget and payment details recorded here are not a quotation or a substitute for a signed commercial agreement. Any advance payment and schedule must be reviewed and agreed by both parties.`)
    ]);

    sec('Maintenance and Support Requirements', [KV([
      ['Maintenance', val(d.maintenance)], ['Technical Support', val(d.support)], ['Support Duration', val(d.supportDuration)],
      ['Bug Fixing', val(d.bugFix)], ['Future Enhancements', val(d.enhancements)], ['Training', val(d.training)], ['Documentation', val(d.documentation)]])]);

    sec('Risks and Dependencies', [
      H('Risks Identified by the Customer'), LIST(lines(d.risks)),
      H('Dependencies'), LIST(lines(d.dependencies)),
      H('Potential Risks (analyst observations, to be reviewed)'),
      LIST([
        (suggested.length || Object.values(d.nfrSuggested).some(Boolean)) ? 'Unconfirmed suggested items may change scope, effort or cost.' : null,
        features.some((f) => !f.acceptance) ? 'Requirements without acceptance criteria may lead to disagreement at delivery.' : null,
        !d.endDate ? 'No completion date has been agreed, so the schedule cannot yet be validated.' : null,
        !d.budget ? 'No budget indication has been given, so scope cannot yet be checked for affordability.' : null,
        d.migration ? 'Data migration effort depends on the quality and format of existing data.' : null,
        d.integrations.length ? 'Third-party services depend on provider access, fees and API changes.' : null
      ].filter(Boolean))
    ]);

    sec('Acceptance Criteria', [
      H('Requirement-Specific Criteria'),
      features.length ? TABLE(['ID', 'Feature', 'Acceptance Criteria'], features.map((f) => [f.rid, val(f.name), val(f.acceptance)]), [20, 45, null]) : P(TBC),
      H('General Criteria (suggested, pending confirmation)'),
      LIST(['All confirmed High priority requirements are implemented and pass agreed test cases.',
        'No open critical defects remain at the time of sign-off.',
        'The customer has completed user acceptance testing and recorded approval in writing.'])
    ]);

    const questions = lines(d.openQuestions);
    // One row per form section, plus one per incomplete functional requirement.
    const gaps = [];
    OX.STEPS.forEach((st) => {
      const missing = (st.groups || []).flatMap((g) => g.fields)
        .filter((f) => !d[f.k] && f.k !== 'openQuestions' && !(f.conditional && d[f.conditional] !== 'Yes') && !(st.nfr && d.nfrSuggested[f.k]) && !(f.tech && d.recommendStack))
        .map((f) => f.label.replace(' (how users sign in)', ''));
      if (missing.length) gaps.push([st.title, missing.join(', ')]);
    });
    if (!d.roles.length) gaps.push(['User Roles and Permissions', 'No user roles defined']);
    features.forEach((f) => {
      const miss = [['userRole', 'user role'], ['behaviour', 'expected behaviour'], ['priority', 'priority'], ['acceptance', 'acceptance criteria']]
        .filter(([k]) => !f[k]).map((x) => x[1]);
      if (f.status === 'suggested') miss.unshift('customer confirmation');
      if (miss.length) gaps.push([`${f.rid}  ${val(f.name)}`, miss.join(', ')]);
    });
    sec('Open Questions and Pending Clarifications', [
      H('Questions Raised'), questions.length ? LIST(questions) : P('No open questions were recorded.'),
      H('Pending Clarifications'), gaps.length ? TABLE(['Area', 'To be confirmed'], gaps, [55, null]) : P('None.')
    ]);

    sec('Customer Approval and Sign-off', [
      P(`By signing below, the parties agree that this document (${srs.docId}, version ${srs.version}) describes the current requirements. Items marked “Suggested” or “${TBC}” are excluded from the agreed scope until confirmed in writing. Later changes will follow a change request process.`),
      d.confirmed ? NOTE(`Submission confirmation recorded on ${fmtDate(srs.generatedAt)}: “${OX.CONFIRM_TEXT}” This electronic tick is not a signature.`) : null,
      { t: 'sign', parties: [['For the Customer', customer, d.contactPerson], ['For ' + company, company, '']] }
    ]);

    sec('Appendix', [
      H('A. Additional Requirements'), P(val(d.additional)),
      H('B. Special Instructions'), P(val(d.instructions)),
      H('C. Existing Documentation'), P(val(d.existingDocs)),
      H('D. Reference Files (names recorded; files shared separately)'), LIST(d.refFiles.map((f) => f.name)),
      H('E. Other Important Information'), P(val(d.otherInfo))
    ]);

    return {
      title: 'Software Requirements Specification',
      project, customer, company, docId: srs.docId, version: srs.version, date: fmtDate(srs.generatedAt),
      settings, sections,
      control: [['Document ID', srs.docId], ['Version', srs.version], ['Prepared by', settings.preparedBy || company],
        ['Prepared for', customer], ['Status', srs.status || 'Issued for customer review'], ['Preparation Date', fmtDate(srs.generatedAt)]],
      revisions: srs.revisions.map((r) => [r.version, fmtDate(r.date), r.by, r.description]),
      confidentiality: `This document contains confidential information belonging to ${customer} and ${company}. It may not be copied or disclosed to third parties without written permission.`
    };
  }

  /* ---------------------------------------------------------------- PDF */
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16));
  const tint = (c, k) => c.map((v) => Math.round(v + (255 - v) * k));

  /* The built-in PDF fonts cover Western (WinAnsi) characters only. */
  const EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  let replaced = 0;
  function clean(s) {
    return String(s == null ? '' : s)
      .replace(/₹\s?/g, 'INR ').replace(/→/g, '->').replace(/←/g, '<-').replace(/≥/g, '>=').replace(/≤/g, '<=')
      .replace(/[\u2010-\u2012]/g, '-').replace(/\t/g, ' ').replace(/\r/g, '')
      .replace(/[^\n\x20-\x7E\xA0-\xFF]/gu, (ch) => { if (EXTRA.includes(ch)) return ch; replaced += 1; return '?'; });
  }

  function renderPdf(model, logo) {
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF library did not load. Check your internet connection and reload.');
    replaced = 0;
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    if (!doc.autoTable) throw new Error('The PDF table plugin did not load. Check your internet connection and reload.');

    const W = 210, HH = 297, M = 18, CW = W - M * 2, TOP = 24, BOTTOM = HH - 22;
    const primary = rgb(model.settings.primaryColor);
    const accent = rgb(model.settings.accentColor);
    const ink = [35, 39, 47], grey = [110, 116, 128], line = [220, 223, 230];
    let y = TOP;

    const font = (size, style, color) => { doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); doc.setTextColor(...(color || ink)); };
    const wrap = (text, width) => doc.splitTextToSize(clean(text), width);
    const newPage = () => { doc.addPage(); y = TOP; };
    const ensure = (h) => { if (y + h > BOTTOM) newPage(); };
    const addLogo = (x, yy, size) => {
      if (!logo) return false;
      try {
        const p = doc.getImageProperties(logo);
        const k = size / Math.max(p.width, p.height);
        doc.addImage(logo, p.fileType, x, yy, p.width * k, p.height * k, 'logo', 'FAST');
        return true;
      } catch (e) { return false; }
    };

    /* ---- cover ---- */
    doc.setFillColor(...primary); doc.rect(0, 0, 8, HH, 'F');
    doc.setFillColor(...accent); doc.rect(8, 0, 1.6, HH, 'F');
    if (!addLogo(24, 20, 34)) {
      doc.setDrawColor(...line); doc.rect(24, 20, 34, 34); font(8, 'normal', grey); doc.text('Company logo', 41, 38, { align: 'center' });
    }
    font(13, 'bold', primary); doc.text(wrap(model.company.toUpperCase(), 118), 64, 35);
    font(9, 'normal', grey); doc.text(wrap(model.settings.tagline, 118), 64, 42);
    y = 92;
    font(27, 'bold', primary);
    wrap(model.title, 150).forEach((t) => { doc.text(t, 24, y); y += 11.5; });
    doc.setFillColor(...accent); doc.rect(24, y - 4, 30, 1.2, 'F');
    y += 10;
    let size = 19;
    font(size, 'normal', ink);
    while (wrap(model.project, 164).length > 3 && size > 12) { size -= 1; font(size, 'normal', ink); }
    wrap(model.project, 164).slice(0, 5).forEach((t) => { doc.text(t, 24, y); y += size * 0.45; });
    y = Math.max(y + 14, 180);
    [['PREPARED FOR', model.customer], ['DOCUMENT VERSION', model.version], ['PREPARATION DATE', model.date], ['DOCUMENT ID', model.docId]].forEach(([k, v]) => {
      font(7.5, 'bold', grey); doc.text(k, 24, y);
      font(11, 'normal', ink);
      const t = wrap(v, 120).slice(0, 2);
      doc.text(t, 72, y); y += 5 + t.length * 4.5;
    });
    doc.setDrawColor(...line); doc.line(24, 252, W - M, 252);
    font(8, 'bold', primary); doc.text('CONFIDENTIAL', 24, 259);
    font(8, 'normal', grey); doc.text(wrap(model.confidentiality, CW - 6).slice(0, 4), 24, 264);
    const contact = [model.settings.website, model.settings.email, model.settings.phone].filter(Boolean).join('   |   ');
    if (contact) doc.text(wrap(contact, CW - 6).slice(0, 1), 24, 283);

    /* ---- shared table style ---- */
    function table(opts) {
      if (y > BOTTOM - 28) newPage();
      doc.autoTable(Object.assign({
        startY: y,
        margin: { left: M, right: M, top: TOP, bottom: HH - BOTTOM },
        theme: 'grid',
        showHead: 'everyPage',
        rowPageBreak: 'auto',
        styles: { font: 'helvetica', fontSize: 8.8, cellPadding: 2.4, textColor: ink, lineColor: line, lineWidth: 0.15, overflow: 'linebreak', valign: 'top' },
        headStyles: { fillColor: primary, textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [245, 246, 249] },
        didParseCell: (h) => {
          const text = h.cell.text.join(' ');
          if (h.section === 'body' && (text === TBC || text.startsWith('Suggested') || text.includes('(Suggested)'))) {
            h.cell.styles.textColor = [146, 108, 30]; h.cell.styles.fontStyle = 'italic';
          }
        }
      }, opts));
      y = doc.lastAutoTable.finalY + 6;
    }
    const widthStyles = (widths) => (widths || []).reduce((o, w, i) => { if (w) o[i] = { cellWidth: w }; return o; }, {});

    function paragraph(text, o) {
      o = o || {};
      const indent = o.indent || 0;
      const tbc = text === TBC;
      font(o.size || 10, tbc || o.italic ? 'italic' : 'normal', tbc ? [146, 108, 30] : o.color);
      wrap(text, CW - indent).forEach((t) => {
        if (y + 5 > BOTTOM) { newPage(); font(o.size || 10, tbc || o.italic ? 'italic' : 'normal', tbc ? [146, 108, 30] : o.color); }
        doc.text(t, M + indent, y); y += 5;
      });
      y += o.gap === undefined ? 2.5 : o.gap;
    }

    /** Rough height of a block, so that a heading is never stranded at a page foot. */
    function estimate(b) {
      if (!b) return 0;
      font(8.8);
      if (b.t === 'kv') {
        const h = b.rows.reduce((sum, r) => sum + wrap(r[1], CW - 51).length * 3.6 + 4.9, b.title ? 8.5 : 0) + 3;
        return h > BOTTOM - TOP - 30 ? 40 : h;
      }
      if (b.t === 'table') return 28;
      if (b.t === 'sign') return 68;
      return 14;
    }
    function need(blocks) {
      let h = 0;
      for (const b of blocks) {
        if (b.t === 'h') { h += 10; continue; }
        return h + estimate(b);
      }
      return h;
    }

    function sectionTitle(text, num, keep) {
      if (y > TOP) y += 4;
      ensure(Math.min(18 + (keep || 14), BOTTOM - TOP));
      font(15, 'bold', primary);
      const t = wrap(`${num ? num + '.  ' : ''}${text}`, CW);
      doc.text(t, M, y + 2); y += t.length * 6.5 + 1;
      doc.setDrawColor(...accent); doc.setLineWidth(0.7); doc.line(M, y, M + 22, y);
      doc.setLineWidth(0.15); y += 8;
    }

    /* ---- document control + reserved contents page ---- */
    newPage();
    sectionTitle('Document Control');
    table({ body: model.control.map((r) => r.map(clean)), columnStyles: { 0: { cellWidth: 45, fontStyle: 'bold' } } });
    y += 4;
    font(11, 'bold', primary); doc.text('Revision History', M, y); y += 4;
    table({ head: [['Version', 'Date', 'Author', 'Description']], body: model.revisions.map((r) => r.map(clean)), columnStyles: widthStyles([20, 34, 40]) });

    newPage();
    const tocPage = doc.getNumberOfPages();

    /* ---- body ---- */
    newPage();
    const toc = [];
    model.sections.forEach((s, si) => {
      const num = si + 1;
      let sub = 0;
      // Keep the sign-off section together on one page.
      if (s.blocks.some((b) => b.t === 'sign') && y > 140) newPage();
      sectionTitle(s.title, num, need(s.blocks));
      toc.push({ num, title: s.title, page: doc.getNumberOfPages() });

      s.blocks.forEach((b, bi) => {
        if (b.t === 'h') {
          sub += 1;
          ensure(Math.min(need(s.blocks.slice(bi)) + 4, BOTTOM - TOP));
          y += 1.5;
          font(11.2, 'bold', primary);
          const t = wrap(`${num}.${sub}  ${b.text}`, CW);
          doc.text(t, M, y); y += t.length * 5 + 2;
        } else if (b.t === 'p') paragraph(b.text);
        else if (b.t === 'note') paragraph(b.text, { size: 9, italic: true, color: grey });
        else if (b.t === 'list') {
          b.items.forEach((item) => {
            ensure(6);
            font(10);
            doc.setFillColor(...accent); doc.circle(M + 2, y - 1.2, 0.7, 'F');
            paragraph(item, { indent: 6, gap: 1 });
          });
          y += 2;
        } else if (b.t === 'table') {
          table({ head: [b.head], body: b.rows.map((r) => r.map(clean)), columnStyles: widthStyles(b.widths) });
        } else if (b.t === 'kv') {
          const opts = {
            body: b.rows.map((r) => r.map(clean)),
            columnStyles: { 0: { cellWidth: 46, fontStyle: 'bold', textColor: primary } },
            pageBreak: 'avoid'   // keep a requirement block together when it fits on one page
          };
          if (b.title) {
            opts.head = [[{ content: clean(b.title), colSpan: 2 }]];
            opts.headStyles = { fillColor: tint(primary, 0.9), textColor: primary, fontStyle: 'bold' };
          }
          table(opts);
        } else if (b.t === 'sign') {
          ensure(68);
          y += 4;
          const bw = (CW - 8) / 2;
          b.parties.forEach(([label, org, person], i) => {
            const x = M + i * (bw + 8);
            doc.setDrawColor(...line); doc.roundedRect(x, y, bw, 58, 2, 2);
            font(10, 'bold', primary); doc.text(wrap(label, bw - 8).slice(0, 1), x + 4, y + 7);
            font(9, 'normal', grey); doc.text(wrap(org, bw - 8).slice(0, 2), x + 4, y + 12.5);
            [['Name', person], ['Designation', ''], ['Signature', ''], ['Date', '']].forEach(([k, v], j) => {
              const yy = y + 27 + j * 9;
              font(8.5, 'normal', grey); doc.text(k, x + 4, yy);
              doc.line(x + 26, yy + 1, x + bw - 4, yy + 1);
              if (v) { font(9); doc.text(wrap(v, bw - 32).slice(0, 1), x + 27, yy); }
            });
          });
          y += 64;
        }
      });
    });

    /* ---- table of contents ---- */
    doc.setPage(tocPage);
    y = TOP;
    sectionTitle('Table of Contents');
    toc.forEach((e) => {
      font(10.5);
      const label = `${e.num}.  ${e.title}`;
      doc.text(label, M, y);
      const page = String(e.page);
      doc.text(page, W - M, y, { align: 'right' });
      doc.setDrawColor(190, 194, 204); doc.setLineDashPattern([0.3, 1.4], 0);
      doc.line(M + doc.getTextWidth(label) + 3, y, W - M - doc.getTextWidth(page) - 3, y);
      doc.setLineDashPattern([], 0);
      doc.link(M, y - 5, CW, 7, { pageNumber: e.page });
      y += 9;
    });

    /* ---- header and footer on every content page ---- */
    const total = doc.getNumberOfPages();
    for (let i = 2; i <= total; i += 1) {
      doc.setPage(i);
      let hx = M;
      if (addLogo(M, 7, 9)) hx += 12;
      font(8, 'bold', primary); doc.text(wrap(model.company, 70).slice(0, 1), hx, 13);
      font(8, 'normal', grey); doc.text(wrap(`${model.project}  |  ${model.docId} v${model.version}`, 100).slice(0, 1), W - M, 13, { align: 'right' });
      doc.setDrawColor(...line); doc.line(M, 17.5, W - M, 17.5); doc.line(M, HH - 15, W - M, HH - 15);
      font(7.5, 'normal', grey);
      doc.text(wrap(model.settings.footer, CW - 32).slice(0, 2), M, HH - 10.5);
      doc.text(`Page ${i} of ${total}`, W - M, HH - 10.5, { align: 'right' });
    }

    doc.setProperties({ title: clean(`SRS - ${model.project}`), author: clean(model.company), subject: model.docId });
    return { doc, pages: total, replaced };
  }

  function buildAgreementModel(srs, settings) {
    const d = srs.snapshot;
    const company = settings.companyName || 'Oxiford Technologies';
    const customer = val(d.customerName);
    const scope = d.features.filter((f) => f.status !== 'suggested' && f.name).map((f) => f.name);
    const integrations = d.integrations.filter((x) => x.status !== 'suggested' && x.name).map((x) => 'Integration: ' + x.name);
    return {
      project: val(d.projectName),
      customer,
      company,
      customerContact: [d.contactPerson, d.email, d.phone, d.address].filter(Boolean).join('\n') || TBC,
      companyContact: [settings.preparedBy || company, settings.email, settings.phone, settings.address].filter(Boolean).join('\n') || TBC,
      date: fmtDate(srs.generatedAt),
      srsId: srs.docId,
      srsVersion: srs.version,
      scope: scope.concat(integrations),
      exclusions: lines(d.scopeOut),
      startDate: fmtDate(d.startDate),
      endDate: fmtDate(d.endDate),
      timeline: val(d.timeline),
      advanceRequested: val(d.advanceRequested),
      advanceAmount: d.advanceRequested === 'No' ? 'Not applicable' : d.advanceRequested === 'Yes' && d.advanceAmount ? `${settings.currency} ${d.advanceAmount}` : TBC,
      advanceWhen: d.advanceRequested === 'Yes' ? val(d.advanceWhen) : TBC,
      paymentTerms: val(d.paymentTerms),
      budget: d.budget ? `${settings.currency} ${d.budget} (customer estimate; not a quotation)` : TBC,
      additionalTerms: val(d.agreementNotes),
      settings
    };
  }

  function renderAgreementPdf(model, logo, signatures) {
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF library did not load. Check your internet connection and reload.');
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const W = 210, H = 297, M = 18, CW = W - M * 2, BOTTOM = 266;
    const primary = rgb(model.settings.primaryColor);
    const accent = rgb(model.settings.accentColor);
    const ink = [35, 39, 47], grey = [110, 116, 128], line = [220, 223, 230];
    let y = 28;
    const font = (size, style, color) => { doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); doc.setTextColor(...(color || ink)); };
    const wrap = (text, width) => doc.splitTextToSize(clean(text), width);
    const addLogo = () => {
      if (!logo) return;
      try {
        const p = doc.getImageProperties(logo);
        const k = 12 / Math.max(p.width, p.height);
        doc.addImage(logo, p.fileType, M, 7, p.width * k, p.height * k, 'logo', 'FAST');
      } catch (e) { /* A missing or unsupported logo does not prevent document generation. */ }
    };
    const newPage = () => { doc.addPage(); y = 28; };
    const ensure = (height) => { if (y + height > BOTTOM) newPage(); };
    const paragraph = (text, options) => {
      const o = options || {};
      font(o.size || 9.5, o.style || 'normal', o.color || ink);
      wrap(text, CW - (o.indent || 0)).forEach((row) => {
        ensure(5);
        doc.text(row, M + (o.indent || 0), y);
        y += o.leading || 4.7;
      });
      y += o.gap === undefined ? 2 : o.gap;
    };
    const heading = (text) => {
      ensure(14);
      y += 2;
      font(12, 'bold', primary);
      doc.text(clean(text), M, y);
      y += 7;
      doc.setDrawColor(...accent); doc.setLineWidth(0.5); doc.line(M, y, M + 20, y);
      y += 5;
    };
    const field = (label, value) => {
      ensure(10);
      font(9, 'bold', primary);
      doc.text(clean(label) + ':', M, y);
      const labelWidth = Math.min(53, doc.getTextWidth(clean(label) + ':') + 3);
      font(9, 'normal', ink);
      const rows = wrap(value || TBC, CW - labelWidth);
      doc.text(rows, M + labelWidth, y);
      y += Math.max(rows.length * 4.5, 4.5) + 2;
    };
    const list = (items, fallback) => {
      const entries = items.length ? items : [fallback || TBC];
      entries.forEach((item) => paragraph('• ' + item, { indent: 3, gap: 1 }));
    };

    doc.setFillColor(...primary); doc.rect(0, 0, W, 18, 'F');
    addLogo();
    font(9, 'bold', [255, 255, 255]);
    doc.text(wrap(model.company, 145).slice(0, 1), W - M, 12, { align: 'right' });
    font(22, 'bold', primary); doc.text('PROJECT AGREEMENT CERTIFICATE', M, y); y += 10;
    paragraph('Draft agreement summary for review and signature', { size: 10, style: 'italic', color: grey });
    field('Project', model.project);
    field('Customer', model.customer);
    field('Service provider', model.company);
    field('Prepared on', model.date);
    field('Related SRS', `${model.srsId} · Version ${model.srsVersion}`);

    heading('1. Parties and purpose');
    paragraph(`This document records the project understanding between ${model.customer} (the Customer) and ${model.company} (the Service Provider) for the software project identified above.`);
    field('Customer contact', model.customerContact);
    field('Service provider contact', model.companyContact);

    heading('2. Project scope and deliverables');
    paragraph('The issued Software Requirements Specification identified above describes the detailed requirements. The confirmed items recorded in that specification form the current scope summary below; suggested or unconfirmed items are not included unless both parties later agree in writing.');
    list(model.scope, 'No confirmed feature or integration names were recorded; refer to the issued SRS for scope details.');
    if (model.exclusions.length) {
      paragraph('Recorded exclusions:', { style: 'bold', gap: 1 });
      list(model.exclusions);
    }

    heading('3. Schedule and acceptance');
    field('Expected start date', model.startDate);
    field('Expected completion date', model.endDate);
    field('Preferred delivery timeline', model.timeline);
    paragraph('The parties should review the schedule and dependencies before signing. Delivery and acceptance criteria are described in the related SRS and remain subject to written agreement by both parties.');

    heading('4. Commercial and payment details');
    field('Advance payment requested', model.advanceRequested);
    if (model.advanceRequested === 'Yes') {
      field('Advance amount', model.advanceAmount);
      field('Advance due', model.advanceWhen);
    }
    field('Remaining payment schedule / terms', model.paymentTerms);
    field('Estimated budget', model.budget);

    heading('5. Changes and additional terms');
    paragraph('Any change to the agreed scope, schedule or payment details should be recorded and accepted in writing by both parties before it is treated as part of this agreement.');
    field('Additional terms supplied by the parties', model.additionalTerms);
    paragraph('This certificate is a draft summary generated from the project information and SRS snapshot. It is not legal advice or a substitute for a complete contract. The parties should review and agree all terms, including any missing commercial or legal terms, before signing.', { size: 8.5, style: 'italic', color: grey });

    ensure(120);
    heading('6. Signatures');
    paragraph('By signing, each representative confirms that they are authorised to sign and that the parties have reviewed and agreed the terms above.', { gap: 5 });
    const boxW = (CW - 8) / 2, boxH = 70;
    [[M, 'For the Customer', model.customer, signatures && signatures.customer],
      [M + boxW + 8, 'For the Service Provider', model.company, signatures && signatures.provider]]
      .forEach(([x, label, party, signature]) => {
      doc.setDrawColor(...line); doc.roundedRect(x, y, boxW, boxH, 2, 2);
      font(9, 'bold', primary); doc.text(wrap(label, boxW - 8).slice(0, 1), x + 4, y + 7);
      font(8.5, 'normal', ink); doc.text(wrap(party, boxW - 8).slice(0, 2), x + 4, y + 13);
      if (typeof signature === 'string' && signature.indexOf('data:image/png;base64,') === 0) {
        doc.addImage(signature, 'PNG', x + 32, y + 41, boxW - 36, 8, undefined, 'FAST');
      }
      [['Name', 25], ['Designation', 37], ['Electronic signature', 50], ['Date', 63]].forEach(([labelText, offset]) => {
        font(7.5, 'normal', grey); doc.text(labelText, x + 4, y + offset);
        doc.setDrawColor(...line); doc.line(x + 32, y + offset + 1, x + boxW - 4, y + offset + 1);
      });
    });

    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i += 1) {
      doc.setPage(i);
      if (i > 1) {
        doc.setFillColor(...primary); doc.rect(0, 0, W, 18, 'F');
        addLogo();
        font(8.5, 'bold', [255, 255, 255]);
        doc.text(wrap(model.company, 145).slice(0, 1), W - M, 12, { align: 'right' });
      }
      doc.setDrawColor(...line); doc.line(M, H - 15, W - M, H - 15);
      font(7.5, 'normal', grey);
      doc.text(clean(`${model.project} · Draft agreement summary · ${model.srsId}`), M, H - 9);
      doc.text(`Page ${i} of ${total}`, W - M, H - 9, { align: 'right' });
    }
    doc.setProperties({ title: clean(`Agreement Certificate - ${model.project}`), author: clean(model.company), subject: model.srsId });
    return { doc, pages: total };
  }

  function filename(model) {
    const slug = model.project.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60).toUpperCase() || 'PROJECT';
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return `OXIFORD_SRS_${slug}_${date}.pdf`;
  }

  function agreementFilename(model) {
    const slug = model.project.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60).toUpperCase() || 'PROJECT';
    return `OXIFORD_AGREEMENT_${slug}_${model.srsId}.pdf`;
  }

  /* ---------------------------------------------------------------- HTML */
  function renderHtml(model, logo) {
    const e = OX.esc;
    const cell = (c) => `<td${c === TBC || /^Suggested|\(Suggested\)/.test(c) ? ' class="flag"' : ''}>${e(c)}</td>`;
    const table = (head, rows, cls) => `<table class="${cls || ''}">${head ? `<thead><tr>${head}</tr></thead>` : ''}<tbody>${rows.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody></table>`;
    const ths = (h) => h.map((x) => `<th>${e(x)}</th>`).join('');
    const block = (b, num, sub) => {
      if (b.t === 'h') return `<h3>${num}.${sub}&nbsp; ${e(b.text)}</h3>`;
      if (b.t === 'p') return `<p${b.text === TBC ? ' class="flag"' : ''}>${e(b.text)}</p>`;
      if (b.t === 'note') return `<p class="note">${e(b.text)}</p>`;
      if (b.t === 'list') return `<ul>${b.items.map((i) => `<li>${e(i)}</li>`).join('')}</ul>`;
      if (b.t === 'table') return table(ths(b.head), b.rows);
      if (b.t === 'kv') return table(b.title ? `<th colspan="2">${e(b.title)}</th>` : '', b.rows, 'kv');
      return `<div class="sign">${b.parties.map(([l, o, p]) => `<div><b>${e(l)}</b><span>${e(o)}</span><p>Name: ${e(p || '')}</p><p>Designation:</p><p>Signature:</p><p>Date:</p></div>`).join('')}</div>`;
    };
    return `<div class="doc" style="--doc-primary:${model.settings.primaryColor};--doc-accent:${model.settings.accentColor}">
      <section class="doc-cover">
        <header>${logo ? `<img src="${logo}" alt="">` : ''}<div><b>${e(model.company)}</b><span>${e(model.settings.tagline)}</span></div></header>
        <h1>${e(model.title)}</h1><h2>${e(model.project)}</h2>
        <dl><dt>Prepared for</dt><dd>${e(model.customer)}</dd><dt>Version</dt><dd>${e(model.version)}</dd><dt>Date</dt><dd>${e(model.date)}</dd><dt>Document ID</dt><dd>${e(model.docId)}</dd></dl>
        <p class="note"><b>Confidential.</b> ${e(model.confidentiality)}</p>
      </section>
      <section class="doc-page"><h2>Document Control</h2>${table('', model.control, 'kv')}<h3>Revision History</h3>${table(ths(['Version', 'Date', 'Author', 'Description']), model.revisions)}</section>
      <section class="doc-page"><h2>Table of Contents</h2><ol>${model.sections.map((s) => `<li>${e(s.title)}</li>`).join('')}</ol></section>
      <section class="doc-body">${model.sections.map((s, i) => { let sub = 0; return `<h2>${i + 1}.&nbsp; ${e(s.title)}</h2>${s.blocks.map((b) => { if (b.t === 'h') sub += 1; return block(b, i + 1, sub); }).join('')}`; }).join('')}
        <p class="note doc-foot">${e(model.settings.footer)}</p></section>
    </div>`;
  }

  return { buildModel, renderPdf, buildAgreementModel, renderAgreementPdf, agreementFilename, renderHtml, filename, fmtDate };
})();
