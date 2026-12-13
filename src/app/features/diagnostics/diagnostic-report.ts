import { HospitalDetails } from '../../core/services/hospital-config';
import { DxOrder } from './diagnostics-api';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function stamp(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const mon = d.toLocaleString('en-GB', { month: 'short' });
  const h = d.getHours() % 12 || 12;
  return `${mon} ${d.getDate()} ${d.getFullYear()} ${String(h).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}${d.getHours() >= 12 ? 'PM' : 'AM'}`;
}

const documentHead = (title: string) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page { size: A4; margin: 10mm 12mm; }
    * { box-sizing: border-box; } body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #111; margin: 0; }
    .hd { text-align: center; border-bottom: 1px solid #444; padding-bottom: 8px; } .logo { max-height: 70px; max-width: 220px; display: block; margin: 0 auto 4px; }
    .hn { font-size: 18px; font-weight: 700; letter-spacing: .04em; } .ha { font-size: 11px; color: #444; margin-top: 2px; }
    .pt { display: grid; grid-template-columns: 1.1fr 1fr; gap: 0 18px; padding: 8px 0; border-bottom: 1px solid #444; }
    .kv { display: grid; grid-template-columns: 130px 1fr; padding: 1.5px 0; } .kv span { color: #333; } .kv b { font-weight: 600; }
    .cols { display: grid; grid-template-columns: 2.6fr 1.4fr .8fr 1.4fr; font-weight: 700; padding: 6px 0; border-bottom: 1px solid #444; }
    .dept { text-align: center; font-size: 14px; margin: 8px 0 6px; } .sample { margin: 4px 0; } .test { font-size: 14px; margin: 3px 0 4px; }
    table.vals { width: 100%; border-collapse: collapse; } table.vals td { padding: 3px 4px; vertical-align: top; }
    td.nm { width: 41%; padding-left: 14px; text-transform: uppercase; } td.val { width: 22%; font-weight: 600; } td.val.abn { font-weight: 700; } td.rng { width: 22%; }
    td.grp { font-weight: 700; padding-top: 8px; text-transform: uppercase; } .note { margin: 8px 0; line-height: 1.5; } .note p { margin: 2px 0 8px; }
    .end { text-align: center; margin: 14px 0; font-weight: 600; } .sig { display: flex; justify-content: space-between; margin-top: 36px; padding: 0 6px; } .sig div { min-width: 40%; } .sig .r { text-align: left; }
    .ft { border-top: 1px solid #444; margin-top: 14px; padding-top: 4px; font-size: 10.5px; display: flex; justify-content: space-between; }
    .tag { text-align: center; margin-top: 18px; font-size: 11px; color: #333; }
  .rpt { page-break-after: always; break-after: page; } .rpt:last-child { page-break-after: auto; break-after: auto; }
  </style></head><body>`;

/** One report, as the markup of a single page. */
function reportSection(o: DxOrder, hospital: HospitalDetails, printedBy: string): string {
  const sex = o.gender ?? '';
  const left: [string, string][] = [
    ['Patient Name', (o.patientName ?? '').toUpperCase()], ['Age / Sex', [o.ageText, sex].filter(Boolean).join('/')], ['IP/Reg.No/UHID', [o.admissionNumber, o.uhid].filter(Boolean).join(' / ')],
    ['Lab No', o.orderNumber], ['Bill Creation Date', stamp(o.createdAtUtc)], ['Mobile No', o.mobile ?? ''], ['UHID', o.uhid], ['Consultant', o.doctorName ?? ''], ['Sponsor', o.sponsor ?? ''],
  ];
  const right: [string, string][] = [
    ['Bill No', o.billNumber ?? ''], [o.department === 'Radiology' ? 'Case Registered' : 'Sample Collected', stamp(o.sampleCollectedAtUtc)], [o.department === 'Radiology' ? 'Case Received' : 'Sample Received', stamp(o.sampleCollectedAtUtc)],
    ['Referred By', o.doctorName ?? ''], ['Bedcategory/Bed', o.bed ?? ''], ['Reg No', o.uhid], ['IPNo', o.admissionNumber ?? ''], [o.department === 'Radiology' ? 'Case / Film No' : 'Box No', o.boxNumber ?? ''],
  ];
  const block = (rows: [string, string][]) => rows.map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><b>: ${esc(v)}</b></div>`).join('');

  let body = '';
  if (o.department === 'Radiology') {
    body = `<div class="test">${esc(o.testName)}</div>
      <div class="note"><b>FINDINGS</b><p>${esc(o.findings ?? '').replace(/\n/g, '<br>')}</p><b>IMPRESSION</b><p>${esc(o.impression ?? '').replace(/\n/g, '<br>')}</p></div>`;
  } else {
    let last = '';
    const rows = o.results.map(r => {
      const head = r.group && r.group !== last ? `<tr><td class="grp" colspan="4">${esc(r.group)}</td></tr>` : '';
      last = r.group ?? last;
      const mark = r.flag === 'High' ? ' ↑' : r.flag === 'Low' ? ' ↓' : '';
      return `${head}<tr><td class="nm">${esc(r.name)}</td><td class="val${r.flag === 'High' || r.flag === 'Low' || r.flag === 'Abnormal' ? ' abn' : ''}">${esc(r.value)}${mark}</td><td>${esc(r.unit)}</td><td class="rng">${esc(r.range)}</td></tr>`;
    }).join('');
    body = `<div class="sample">Type Of Sample &nbsp;&nbsp;: ${esc(o.sample ?? '')}</div><div class="test">${esc(o.testName)}</div><table class="vals">${rows}</table>
      ${o.findings ? `<div class="note"><b>COMMENTS</b><p>${esc(o.findings).replace(/\n/g, '<br>')}</p></div>` : ''}`;
  }

  const logo = hospital.logoUrl ? `<img class="logo" src="${esc(hospital.logoUrl)}" alt="">` : '';
  return `    <div class="hd">${logo}<div class="hn">${esc(hospital.name)}</div>${hospital.address ? `<div class="ha">${esc(hospital.address)}${hospital.phone ? ' · ' + esc(hospital.phone) : ''}</div>` : ''}</div>
    <div class="pt"><div>${block(left)}</div><div>${block(right)}</div></div>
    <div class="cols"><span>${o.department === 'Radiology' ? 'Report' : 'Test Name'}</span><span>${o.department === 'Radiology' ? '' : 'Results'}</span><span>${o.department === 'Radiology' ? '' : 'Units'}</span><span>${o.department === 'Radiology' ? '' : 'Bio. Ref. Interval'}</span></div>
    <div class="dept">${esc(o.category ?? (o.department === 'Radiology' ? 'Radiology' : 'Laboratory'))}</div>
    ${body}
    <div class="end">----------------End of the Report----------------</div>
    <div class="sig"><div><b>${esc(o.preparedBy ?? '')}</b><br>Prepared by</div><div class="r"><b>${esc(o.verifiedBy ?? '')}</b><br>${esc(o.verifiedByTitle ?? '')}<br>Verified By</div></div>
    <div class="ft"><span>Print D &amp; T : ${esc(stamp(new Date().toISOString()))} &nbsp; Printed By : ${esc(printedBy)}</span><span>Page 1 of 1</span></div>
    <div class="tag">${esc(hospital.name)}</div>`;
}

/** Prints one report, or several as a single print job with each report on its own page. */
export function printDiagnosticReport(orders: DxOrder | DxOrder[], hospital: HospitalDetails, printedBy: string): void {
  const list = Array.isArray(orders) ? orders : [orders];
  if (!list.length) return;
  const title = list.length === 1 ? `${list[0].orderNumber} · ${list[0].patientName}` : `${list.length} reports`;
  const html = documentHead(title) + list.map(o => `<div class="rpt">${reportSection(o, hospital, printedBy)}</div>`).join('') + '</body></html>';
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) { alert('Allow pop-ups for this site to print the report.'); return; }
  // The page's content-security-policy forbids inline scripts, so printing is started from here once the report has loaded.
  w.onload = () => { w.focus(); w.print(); };
  w.document.open(); w.document.write(html); w.document.close();
}
