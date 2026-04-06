import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// ── Color palette ──────────────────────────────────────────────
const C = {
  darkBrown:  [62,  44,  35],
  midBrown:   [93,  74,  54],
  saddle:     [139, 69,  19],
  gold:       [218, 165, 32],
  cream:      [253, 245, 230],
  lightCream: [245, 235, 215],
  white:      [255, 255, 255],
  text:       [51,  51,  51],
  subtext:    [120, 100, 80],
  green:      [76,  175, 80],
  yellow:     [255, 193, 7],
  red:        [244, 67,  54],
  purple:     [156, 39,  176],
  blue:       [33,  150, 243],
};

function setFill(doc, arr)  { doc.setFillColor(arr[0], arr[1], arr[2]); }
function setDraw(doc, arr)  { doc.setDrawColor(arr[0], arr[1], arr[2]); }
function setTextC(doc, arr) { doc.setTextColor(arr[0], arr[1], arr[2]); }

// ── Load logo from /public ─────────────────────────────────────
async function loadLogo() {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width  = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/jpeg'));
    };
    img.onerror = () => resolve(null);
    img.src = `${window.location.origin}/logo.jpg`;
  });
}

// ── Capture chart canvases to images ──────────────────────────
export function captureCharts(refs) {
  const result = {};
  Object.entries(refs).forEach(([key, ref]) => {
    try {
      if (ref?.current) result[key] = ref.current.toDataURL('image/png', 1.0);
    } catch (e) { /* skip */ }
  });
  return result;
}

// ── Page header ────────────────────────────────────────────────
function drawPageHeader(doc, title, subtitle, pageW, logoDataUrl) {
  setFill(doc, C.darkBrown);
  doc.rect(0, 0, pageW, 42, 'F');
  setFill(doc, C.gold);
  doc.rect(0, 42, pageW, 3, 'F');

  if (logoDataUrl) {
    try { doc.addImage(logoDataUrl, 'JPEG', 8, 5, 30, 30); } catch (e) { /* fallback */ }
  } else {
    setFill(doc, C.saddle);
    doc.circle(23, 21, 12, 'F');
    setTextC(doc, C.white);
    doc.setFontSize(9); doc.setFont('helvetica', 'bold');
    doc.text('NW', 23, 24, { align: 'center' });
  }

  setTextC(doc, C.cream);
  doc.setFontSize(15); doc.setFont('helvetica', 'bold');
  doc.text(title, 44, 18);
  setTextC(doc, C.gold);
  doc.setFontSize(8.5); doc.setFont('helvetica', 'normal');
  doc.text(subtitle, 44, 28);
  setTextC(doc, [200, 180, 150]);
  doc.setFontSize(7);
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageW - 10, 28, { align: 'right' });
}

// ── Section heading ────────────────────────────────────────────
function sectionHeading(doc, text, y, pageW) {
  setFill(doc, C.midBrown);
  doc.rect(10, y, pageW - 20, 9, 'F');
  setTextC(doc, C.cream);
  doc.setFontSize(9); doc.setFont('helvetica', 'bold');
  doc.text(text, 15, y + 6.2);
  return y + 14;
}

// ── Stat box ───────────────────────────────────────────────────
function statBox(doc, label, value, x, y, w, h, accentColor) {
  setFill(doc, C.cream); setDraw(doc, accentColor);
  doc.setLineWidth(0.4);
  doc.roundedRect(x, y, w, h, 2, 2, 'FD');
  setFill(doc, accentColor);
  doc.roundedRect(x, y, 3, h, 1, 1, 'F');
  setTextC(doc, C.subtext);
  doc.setFontSize(7); doc.setFont('helvetica', 'normal');
  doc.text(label, x + 6, y + 6);
  setTextC(doc, C.darkBrown);
  doc.setFontSize(13); doc.setFont('helvetica', 'bold');
  doc.text(String(value ?? 0), x + 6, y + 15);
}

// ── Noise level color ──────────────────────────────────────────
function noiseLevelColor(level) {
  const map = { green: C.green, yellow: C.yellow, red: C.red, critical: C.purple };
  return map[level?.toLowerCase()] || C.subtext;
}

// ── Embed a chart image into the PDF ──────────────────────────
// Returns new y after the chart block
function addChartImage(doc, imgData, label, y, pageW, margin, chartH = 70) {
  const pageH = doc.internal.pageSize.getHeight();
  const footerH = 14;
  // New page if not enough space
  if (y + chartH + 16 > pageH - footerH) {
    doc.addPage();
    y = 14;
  }
  // Label
  setTextC(doc, C.midBrown);
  doc.setFontSize(8); doc.setFont('helvetica', 'bold');
  doc.text(label, margin, y + 5);
  y += 8;
  // Border box
  setFill(doc, C.cream); setDraw(doc, C.gold);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, pageW - margin * 2, chartH, 2, 2, 'FD');
  // Chart image
  try {
    doc.addImage(imgData, 'PNG', margin + 1, y + 1, pageW - margin * 2 - 2, chartH - 2);
  } catch (e) {
    setTextC(doc, C.subtext);
    doc.setFontSize(8); doc.setFont('helvetica', 'italic');
    doc.text('Chart not available', pageW / 2, y + chartH / 2, { align: 'center' });
  }
  return y + chartH + 5;
}

// ── Accurate summary text ──────────────────────────────────────
function buildSummary(data, aiSummary, periodTitle) {
  const u  = data?.userStats   || {};
  const r  = data?.reportStats || {};
  const cats = data?.noiseCategories || [];
  const ai = aiSummary?.summary || {};

  const totalReports  = r.totalReports   || 0;
  const periodReports = r.periodReports  || 0;
  const resolved      = r.resolvedReports || 0;
  const totalUsers    = u.totalUsers     || 0;
  const newUsers      = u.newUsers       || 0;
  const activeUsers   = u.activeUsers    || 0;
  const resRate       = periodReports > 0 ? Math.round((resolved / periodReports) * 100) : 0;

  const levels   = [...(r.noiseLevels || [])].sort((a, b) => b.count - a.count);
  const dominant = levels[0];
  const dominantLabel = dominant
    ? `${dominant.level.charAt(0).toUpperCase() + dominant.level.slice(1)} (${dominant.count} reports)`
    : 'N/A';
  const topCat = [...cats].sort((a, b) => b.count - a.count)[0];
  const topCatLabel = topCat ? `${topCat.name} (${topCat.count})` : 'N/A';
  const avgDb   = ai.avgDecibel ? `${ai.avgDecibel} dB` : null;
  const topDet  = aiSummary?.topDetections?.[0]?.detection || null;
  const topDist = aiSummary?.distanceDistribution?.[0]?.category || null;

  let s = `During the ${periodTitle} period, the NoiseWatch system recorded ${periodReports} noise report${periodReports !== 1 ? 's' : ''} out of ${totalReports} total reports in the database. `;
  s += `The platform currently has ${totalUsers} registered user${totalUsers !== 1 ? 's' : ''}, with ${newUsers} new registration${newUsers !== 1 ? 's' : ''} and ${activeUsers} active user${activeUsers !== 1 ? 's' : ''} during this period. `;
  if (periodReports > 0) {
    s += `Of the ${periodReports} reports this period, ${resolved} were resolved, representing a ${resRate}% resolution rate. `;
    s += `The most prevalent noise level was ${dominantLabel}. `;
    if (topCat) s += `The top noise category reported was ${topCatLabel}. `;
  } else {
    s += `No noise reports were submitted during this period. `;
  }
  if (avgDb)   s += `AI analysis detected an average noise level of ${avgDb}. `;
  if (topDet)  s += `The most frequently detected sound type was "${topDet}". `;
  if (topDist) s += `Most noise sources were classified as "${topDist}" in terms of distance. `;
  if (periodReports === 0) {
    s += `Overall, this was a quiet period with no reported noise incidents.`;
  } else if (resRate >= 80) {
    s += `Overall, the system performed well with a high resolution rate, indicating effective noise management.`;
  } else if (resRate >= 50) {
    s += `Overall, noise management is progressing with a moderate resolution rate. Continued monitoring is recommended.`;
  } else {
    s += `Overall, there is a backlog of unresolved reports. Immediate attention is recommended to address pending noise complaints.`;
  }
  return s;
}

// ── Build conclusion / action items ───────────────────────────
function buildConclusion(data, aiSummary) {
  const r    = data?.reportStats || {};
  const cats = data?.noiseCategories || [];
  const ai   = aiSummary?.summary || {};

  const periodReports = r.periodReports  || 0;
  const resolved      = r.resolvedReports || 0;
  const resRate       = periodReports > 0 ? Math.round((resolved / periodReports) * 100) : 0;
  const pending       = (r.reportStatus || []).find(s => s.status === 'pending')?.count || 0;
  const actionReq     = (r.reportStatus || []).find(s => s.status === 'action_required')?.count || 0;
  const criticalCount = (r.noiseLevels  || []).find(n => n.level === 'critical')?.count || 0;
  const topCat        = [...cats].sort((a, b) => b.count - a.count)[0];
  const avgDb         = ai.avgDecibel || 0;

  const actions = [];
  const observations = [];

  // Critical noise
  if (criticalCount > 0) {
    actions.push(`URGENT: ${criticalCount} critical noise report${criticalCount > 1 ? 's' : ''} require immediate investigation and response.`);
  }
  // Action required reports
  if (actionReq > 0) {
    actions.push(`${actionReq} report${actionReq > 1 ? 's' : ''} are marked "Action Required" and must be addressed by the admin team.`);
  }
  // Low resolution rate
  if (periodReports > 0 && resRate < 50) {
    actions.push(`Resolution rate is critically low at ${resRate}%. Prioritize resolving the ${pending} pending report${pending !== 1 ? 's' : ''} to improve response performance.`);
  } else if (periodReports > 0 && resRate < 80) {
    actions.push(`Resolution rate is at ${resRate}%. Consider allocating more resources to clear the ${pending} pending report${pending !== 1 ? 's' : ''}.`);
  }
  // High decibel average
  if (avgDb >= 80) {
    actions.push(`Average AI-detected noise level is ${avgDb} dB, which exceeds safe thresholds. Targeted enforcement in high-noise areas is recommended.`);
  } else if (avgDb >= 65) {
    actions.push(`Average AI-detected noise level is ${avgDb} dB. Continued monitoring of noise-prone areas is advised.`);
  }
  // Top category
  if (topCat && topCat.count > 1) {
    actions.push(`"${topCat.name}" is the most reported noise category with ${topCat.count} reports. Consider focused community awareness or enforcement in affected areas.`);
  }

  // Positive observations
  if (resRate >= 80 && periodReports > 0) {
    observations.push(`Strong resolution rate of ${resRate}% indicates effective noise management this period.`);
  }
  if (periodReports === 0) {
    observations.push(`No noise reports were filed this period — the community noise environment appears stable.`);
  }
  if (criticalCount === 0 && periodReports > 0) {
    observations.push(`No critical-level noise reports were recorded, suggesting noise levels remain within manageable ranges.`);
  }

  return { actions, observations };
}

// ── MAIN: Generate PDF ─────────────────────────────────────────
// chartImages: { userChart, userTypeChart, noiseLevelChart, reportStatusChart,
//               noiseCategoryChart, reportTrendChart, decibelChart, distanceChart }
export async function generateAnalyticsPDF(data, aiSummary, periodTitle, chartImages = {}, topLocations = []) {
  const logoDataUrl = await loadLogo();
  const doc    = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW  = doc.internal.pageSize.getWidth();
  const pageH  = doc.internal.pageSize.getHeight();
  const margin = 10;
  const footerH = 14;
  let y = 0;

  const u    = data?.userStats       || {};
  const r    = data?.reportStats     || {};
  const cats = data?.noiseCategories || [];

  // helper: ensure enough space, add page if needed
  const ensureSpace = (needed) => {
    if (y + needed > pageH - footerH) {
      doc.addPage();
      y = 14;
    }
  };

  // ── Page 1 header ──────────────────────────────────────────
  drawPageHeader(doc, 'NOISEWATCH ANALYTICS REPORT', `Period: ${periodTitle}`, pageW, logoDataUrl);
  y = 52;

  // ── Executive Summary ──────────────────────────────────────
  y = sectionHeading(doc, 'EXECUTIVE SUMMARY', y, pageW);
  const summaryText = buildSummary(data, aiSummary, periodTitle);
  doc.setFontSize(8.5); doc.setFont('helvetica', 'normal');
  const sumLines = doc.splitTextToSize(summaryText, pageW - margin * 2 - 8);
  const sumBoxH  = sumLines.length * 4.5 + 8;
  ensureSpace(sumBoxH + 6);
  setFill(doc, C.lightCream); setDraw(doc, C.gold); doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, pageW - margin * 2, sumBoxH, 2, 2, 'FD');
  setFill(doc, C.gold);
  doc.roundedRect(margin, y, 3, sumBoxH, 1, 1, 'F');
  setTextC(doc, C.text);
  doc.text(sumLines, margin + 6, y + 6);
  y += sumBoxH + 6;

  // ── Key Statistics ─────────────────────────────────────────
  ensureSpace(60);
  y = sectionHeading(doc, 'KEY STATISTICS', y, pageW);
  const boxW  = (pageW - margin * 2 - 6) / 4;
  const boxH2 = 20;
  const stats = [
    { label: 'Total Users',    value: u.totalUsers    || 0,  color: C.saddle   },
    { label: 'Active Users',   value: u.activeUsers   || 0,  color: C.gold     },
    { label: 'New Users',      value: u.newUsers      || 0,  color: C.midBrown },
    { label: 'Period Reports', value: r.periodReports || 0,  color: C.saddle   },
    { label: 'Total Reports',  value: r.totalReports  || 0,  color: C.midBrown },
    { label: 'Resolved',       value: r.resolvedReports || 0, color: C.green   },
    { label: 'AI Analyzed',    value: aiSummary?.summary?.totalAiReports || 0, color: C.blue },
    { label: 'Avg Decibel',    value: aiSummary?.summary?.avgDecibel ? `${aiSummary.summary.avgDecibel} dB` : 'N/A', color: C.purple },
  ];
  stats.forEach((s, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    statBox(doc, s.label, s.value, margin + col * (boxW + 2), y + row * (boxH2 + 3), boxW, boxH2, s.color);
  });
  y += Math.ceil(stats.length / 4) * (boxH2 + 3) + 6;

  // ── Charts Section ─────────────────────────────────────────
  ensureSpace(20);
  y = sectionHeading(doc, 'ANALYTICS CHARTS', y, pageW);

  const chartDefs = [
    { key: 'userChart',         label: 'User & Report Activity',   h: 75 },
    { key: 'reportTrendChart',  label: 'Report Trend',             h: 75 },
    { key: 'userTypeChart',     label: 'User Distribution',        h: 70 },
    { key: 'reportStatusChart', label: 'Report Status',            h: 70 },
    { key: 'noiseLevelChart',   label: 'Noise Level Distribution', h: 70 },
    { key: 'noiseCategoryChart',label: 'Top Noise Categories',     h: 70 },
    { key: 'decibelChart',      label: 'Top AI Detections',        h: 65 },
    { key: 'distanceChart',     label: 'Distance Distribution',    h: 65 },
  ];

  for (const { key, label, h } of chartDefs) {
    if (chartImages[key]) {
      y = addChartImage(doc, chartImages[key], label, y, pageW, margin, h);
    }
  }

  // ── Data Tables ────────────────────────────────────────────
  if (r.noiseLevels?.length) {
    ensureSpace(40);
    y = sectionHeading(doc, 'NOISE LEVEL BREAKDOWN', y, pageW);
    autoTable(doc, {
      startY: y, margin: { left: margin, right: margin },
      head: [['Level', 'Count', 'Percentage']],
      body: r.noiseLevels.map(n => [
        n.level?.charAt(0).toUpperCase() + n.level?.slice(1), n.count, `${Math.round(n.percentage || 0)}%`
      ]),
      headStyles: { fillColor: C.saddle, textColor: C.white, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: C.text },
      alternateRowStyles: { fillColor: C.cream },
      columnStyles: { 0: { cellWidth: 50 }, 1: { cellWidth: 30, halign: 'center' }, 2: { cellWidth: 40, halign: 'center' } },
      didParseCell: (h) => {
        if (h.section === 'body' && h.column.index === 0) {
          h.cell.styles.textColor = noiseLevelColor(h.cell.raw);
          h.cell.styles.fontStyle = 'bold';
        }
      },
      theme: 'grid',
    });
    y = doc.lastAutoTable.finalY + 6;
  }

  if (r.reportStatus?.length) {
    ensureSpace(40);
    y = sectionHeading(doc, 'REPORT STATUS', y, pageW);
    autoTable(doc, {
      startY: y, margin: { left: margin, right: margin },
      head: [['Status', 'Count', 'Percentage']],
      body: r.reportStatus.map(s => [
        s.status?.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase()), s.count, `${Math.round(s.percentage || 0)}%`
      ]),
      headStyles: { fillColor: C.saddle, textColor: C.white, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: C.text },
      alternateRowStyles: { fillColor: C.cream },
      theme: 'grid',
    });
    y = doc.lastAutoTable.finalY + 6;
  }

  if (cats.length) {
    ensureSpace(40);
    y = sectionHeading(doc, 'TOP NOISE CATEGORIES', y, pageW);
    autoTable(doc, {
      startY: y, margin: { left: margin, right: margin },
      head: [['#', 'Category', 'Reports']],
      body: cats.slice(0, 10).map((c, i) => [i + 1, c.name, c.count]),
      headStyles: { fillColor: C.saddle, textColor: C.white, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: C.text },
      alternateRowStyles: { fillColor: C.cream },
      columnStyles: { 0: { cellWidth: 12, halign: 'center' }, 2: { cellWidth: 30, halign: 'center' } },
      theme: 'grid',
    });
    y = doc.lastAutoTable.finalY + 6;
  }

  // ── Top Reported Locations ─────────────────────────────────
  if (topLocations.length) {
    ensureSpace(40);
    y = sectionHeading(doc, 'TOP 5 MOST REPORTED LOCATIONS', y, pageW);
    const maxCount = topLocations[0]?.count || 1;
    autoTable(doc, {
      startY: y, margin: { left: margin, right: margin },
      head: [['Rank', 'Location (Street, City)', 'Reports', 'Share']],
      body: topLocations.map((loc, i) => [
        `#${i + 1}`,
        loc.location,
        loc.count,
        `${Math.round((loc.count / maxCount) * 100)}%`,
      ]),
      headStyles: { fillColor: C.saddle, textColor: C.white, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: C.text },
      alternateRowStyles: { fillColor: C.cream },
      columnStyles: {
        0: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 22, halign: 'center' },
      },
      didParseCell: (h) => {
        if (h.section === 'body' && h.column.index === 0) {
          const rank = h.row.index;
          h.cell.styles.textColor = rank === 0 ? C.red : rank === 1 ? C.saddle : rank === 2 ? C.gold : C.text;
        }
      },
      theme: 'grid',
    });
    y = doc.lastAutoTable.finalY + 6;
  }

  if (aiSummary?.topDetections?.length || aiSummary?.distanceDistribution?.length) {
    ensureSpace(40);
    y = sectionHeading(doc, 'AI ANALYSIS', y, pageW);
    if (aiSummary.topDetections?.length) {
      setTextC(doc, C.midBrown); doc.setFontSize(8); doc.setFont('helvetica', 'bold');
      doc.text('Top AI Detections', margin, y); y += 4;
      autoTable(doc, {
        startY: y, margin: { left: margin, right: margin },
        head: [['Detection', 'Count']],
        body: aiSummary.topDetections.map(d => [d.detection, d.count]),
        headStyles: { fillColor: C.midBrown, textColor: C.white, fontStyle: 'bold', fontSize: 8 },
        bodyStyles: { fontSize: 8, textColor: C.text },
        alternateRowStyles: { fillColor: C.cream }, theme: 'grid',
      });
      y = doc.lastAutoTable.finalY + 4;
    }
    if (aiSummary.distanceDistribution?.length) {
      setTextC(doc, C.midBrown); doc.setFontSize(8); doc.setFont('helvetica', 'bold');
      doc.text('Distance Distribution', margin, y); y += 4;
      autoTable(doc, {
        startY: y, margin: { left: margin, right: margin },
        head: [['Category', 'Count']],
        body: aiSummary.distanceDistribution.map(d => [d.category, d.count]),
        headStyles: { fillColor: C.midBrown, textColor: C.white, fontStyle: 'bold', fontSize: 8 },
        bodyStyles: { fontSize: 8, textColor: C.text },
        alternateRowStyles: { fillColor: C.cream }, theme: 'grid',
      });
      y = doc.lastAutoTable.finalY + 6;
    }
  }

  if (u.userByType?.length) {
    ensureSpace(40);
    y = sectionHeading(doc, 'USER TYPE BREAKDOWN', y, pageW);
    autoTable(doc, {
      startY: y, margin: { left: margin, right: margin },
      head: [['Type', 'Count', 'Percentage']],
      body: u.userByType.map(t => [
        t.type === 'user' ? 'Regular Users' : 'Admin Users', t.count, `${Math.round(t.percentage || 0)}%`
      ]),
      headStyles: { fillColor: C.saddle, textColor: C.white, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: C.text },
      alternateRowStyles: { fillColor: C.cream }, theme: 'grid',
    });
    y = doc.lastAutoTable.finalY + 6;
  }

  // ── Conclusion & Action Items ──────────────────────────────
  const { actions, observations } = buildConclusion(data, aiSummary);
  ensureSpace(60);
  y = sectionHeading(doc, 'CONCLUSION & RECOMMENDED ACTIONS', y, pageW);

  if (actions.length > 0) {
    // Red-tinted action box
    setFill(doc, [255, 235, 235]); setDraw(doc, C.red); doc.setLineWidth(0.3);
    const actionLines = actions.map((a, i) => doc.splitTextToSize(`${i + 1}. ${a}`, pageW - margin * 2 - 12));
    const flatLines   = actionLines.flat();
    const actionBoxH  = flatLines.length * 4.5 + 12;
    ensureSpace(actionBoxH + 6);
    doc.roundedRect(margin, y, pageW - margin * 2, actionBoxH, 2, 2, 'FD');
    setFill(doc, C.red);
    doc.roundedRect(margin, y, 3, actionBoxH, 1, 1, 'F');
    setTextC(doc, [180, 30, 30]);
    doc.setFontSize(8); doc.setFont('helvetica', 'bold');
    doc.text('IMMEDIATE ACTIONS REQUIRED', margin + 6, y + 6);
    setTextC(doc, C.text); doc.setFont('helvetica', 'normal');
    let lineY = y + 11;
    actions.forEach((a, i) => {
      const wrapped = doc.splitTextToSize(`${i + 1}. ${a}`, pageW - margin * 2 - 12);
      doc.text(wrapped, margin + 6, lineY);
      lineY += wrapped.length * 4.5;
    });
    y += actionBoxH + 5;
  }

  if (observations.length > 0) {
    setFill(doc, [235, 255, 235]); setDraw(doc, C.green); doc.setLineWidth(0.3);
    const obsLines  = observations.map(o => doc.splitTextToSize(`• ${o}`, pageW - margin * 2 - 12));
    const flatObs   = obsLines.flat();
    const obsBoxH   = flatObs.length * 4.5 + 12;
    ensureSpace(obsBoxH + 6);
    doc.roundedRect(margin, y, pageW - margin * 2, obsBoxH, 2, 2, 'FD');
    setFill(doc, C.green);
    doc.roundedRect(margin, y, 3, obsBoxH, 1, 1, 'F');
    setTextC(doc, [30, 120, 30]);
    doc.setFontSize(8); doc.setFont('helvetica', 'bold');
    doc.text('POSITIVE OBSERVATIONS', margin + 6, y + 6);
    setTextC(doc, C.text); doc.setFont('helvetica', 'normal');
    let lineY = y + 11;
    observations.forEach(o => {
      const wrapped = doc.splitTextToSize(`• ${o}`, pageW - margin * 2 - 12);
      doc.text(wrapped, margin + 6, lineY);
      lineY += wrapped.length * 4.5;
    });
    y += obsBoxH + 5;
  }

  // ── Footer on every page ───────────────────────────────────
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    setFill(doc, C.darkBrown);
    doc.rect(0, pageH - 10, pageW, 10, 'F');
    setFill(doc, C.gold);
    doc.rect(0, pageH - 10, pageW, 1, 'F');
    setTextC(doc, C.gold);
    doc.setFontSize(7); doc.setFont('helvetica', 'normal');
    doc.text('NoiseWatch Admin System  —  Confidential', margin, pageH - 3.5);
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 3.5, { align: 'right' });
  }

  return doc;
}

// ── Download ───────────────────────────────────────────────────
export async function downloadAnalyticsPDF(data, aiSummary, periodTitle, chartImages = {}, topLocations = []) {
  const doc = await generateAnalyticsPDF(data, aiSummary, periodTitle, chartImages, topLocations);
  doc.save(`NoiseWatch_Analytics_${periodTitle.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ── Email — sends PDF via backend (nodemailer/Gmail) ──────────
export async function emailAnalyticsReport(data, aiSummary, periodTitle, recipientEmail, chartImages = {}, topLocations = []) {
  if (!recipientEmail) throw new Error('Recipient email is required.');

  const doc      = await generateAnalyticsPDF(data, aiSummary, periodTitle, chartImages, topLocations);
  const pdfBase64 = doc.output('datauristring').split(',')[1]; // strip data:... prefix

  const summary = {
    'Period':         periodTitle,
    'Total Users':    data?.userStats?.totalUsers    || 0,
    'Period Reports': data?.reportStats?.periodReports || 0,
    'Total Reports':  data?.reportStats?.totalReports  || 0,
    'Resolved':       data?.reportStats?.resolvedReports || 0,
  };

  const API_BASE_URL = (await import('../utils/api')).default;

  const token = localStorage.getItem('userToken');
  const res = await fetch(`${API_BASE_URL}/analytics/send-report-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ to: recipientEmail, pdfBase64, periodTitle, summary }),
  });

  const result = await res.json();
  if (!result.success) throw new Error(result.error || 'Failed to send email.');
  return result;
}
