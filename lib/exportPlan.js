// 把行程计划导出成 Word 或 PDF，全部在浏览器里生成。Word 库比较大，用到时才加载
// plan = { title, route, summary, facts, stats: [[标签, 数值]], legs: [[路段, 交通, 距离, 时间, 日期]], costs: [[类别, 金额]],
//          stops: [{ heading, costs, sights, foods, hotels }], notes, labels }

const FONTS = { en: 'Calibri', zh: 'Microsoft YaHei', ja: 'Yu Gothic', fr: 'Calibri' };

export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const fileName = (title, extension) => `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'trip'}.${extension}`;

const INK = '4A3B32';
const ACCENT = 'E0526A';
const CREAM = 'FFF3D6';
const LINE = 'E5D8C0';
const LISTS = ['sights', 'foods', 'hotels'];

export async function exportWord(plan, lang) {
  const {
    AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph,
    ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
  } = await import('docx');
  const font = { ascii: FONTS.en, hAnsi: FONTS.en, eastAsia: FONTS[lang] };
  const WIDTH = 9638; // A4 去掉页边距后的宽度（twip）
  const edge = { style: BorderStyle.SINGLE, size: 4, color: LINE };
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const text = (value, run = {}, paragraph = {}) => new Paragraph({ ...paragraph, children: [new TextRun({ text: value, ...run })] });
  const table = (widths, rows) =>
    new Table({
      width: { size: WIDTH, type: WidthType.DXA },
      columnWidths: widths,
      borders: { top: edge, bottom: edge, left: none, right: none, insideHorizontal: edge, insideVertical: none },
      rows,
    });
  const cell = (width, children, fill) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      margins: { top: 90, bottom: 90, left: 140, right: 140 },
      ...(fill && { shading: { fill, type: ShadingType.CLEAR, color: 'auto' } }),
      children,
    });
  const heading = (value) => new Paragraph({ heading: HeadingLevel.HEADING_1, text: value, keepNext: true });

  // 总览数字：上面大字是数值，下面小字是说明
  const statWidth = Math.floor(WIDTH / Math.max(1, plan.stats.length));
  const stats = plan.stats.length
    ? [table(plan.stats.map(() => statWidth), [new TableRow({
        children: plan.stats.map(([label, value]) => cell(statWidth, [
          text(value, { bold: true, size: 30, color: ACCENT }, { alignment: AlignmentType.CENTER }),
          text(label, { size: 18 }, { alignment: AlignmentType.CENTER }),
        ], CREAM)),
      })])]
    : [];

  const widths = [3838, 1700, 1400, 1400, 1300];
  const legs = plan.legs.length
    ? [
        heading(plan.labels.itinerary),
        table(widths, [plan.labels.columns, ...plan.legs].map((row, i) => new TableRow({
          tableHeader: i === 0,
          cantSplit: true,
          children: row.map((value, c) => cell(widths[c], [text(value, { bold: i === 0, size: 19 })], i === 0 ? CREAM : undefined)),
        }))),
      ]
    : [];

  const stop = (item) => [
    heading(item.heading),
    ...(item.costs ? [text(item.costs, { size: 19, color: ACCENT })] : []),
    ...LISTS.filter((key) => item[key].length).flatMap((key) => [
      text(plan.labels[key], { bold: true }, { spacing: { before: 160, after: 60 }, keepNext: true }),
      ...item[key].map((entry) => text(`☐  ${entry}`, {}, { indent: { left: 240 } })),
    ]),
  ];

  const doc = new Document({
    styles: {
      default: { document: { run: { font, size: 21, color: INK }, paragraph: { spacing: { after: 60, line: 276 } } } },
      paragraphStyles: [
        {
          id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { font, size: 28, bold: true, color: INK },
          paragraph: { spacing: { before: 360, after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: ACCENT, space: 4 } } },
        },
      ],
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [new TextRun({ children: [`${plan.title}  ·  `, PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES], size: 16, color: '9A8B80' })],
          })],
        }),
      },
      children: [
        text(plan.title, { bold: true, size: 48 }, { spacing: { after: 40 } }),
        text(plan.route, { size: 22, color: ACCENT }, { spacing: { after: 240 } }),
        ...stats,
        ...legs,
        ...plan.stops.filter((s) => s.costs || LISTS.some((key) => s[key].length)).flatMap(stop),
        ...(plan.costs.length
          ? [heading(plan.labels.budget), table([WIDTH - 2400, 2400], plan.costs.map(([label, value]) =>
              new TableRow({ children: [cell(WIDTH - 2400, [text(label)]), cell(2400, [text(value, { bold: true }, { alignment: AlignmentType.RIGHT })])] })))]
          : []),
        ...(plan.notes ? [heading(plan.labels.notes), ...plan.notes.split('\n').map((line) => text(line))] : []),
      ],
    }],
  });
  saveFile(await Packer.toBlob(doc), fileName(plan.title, 'docx'));
}

// PDF 用浏览器自带的打印功能生成：中日文直接用系统字体，不用打包字库
export function exportPdf(plan, lang) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
  document.body.append(frame);
  const doc = frame.contentDocument;
  doc.documentElement.lang = lang;
  doc.title = plan.title; // 另存为 PDF 时的默认文件名
  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A4; margin: 16mm 16mm 18mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; color: #4a3b32; font: 10.5pt/1.55 -apple-system, 'Segoe UI', 'PingFang SC', 'Hiragino Sans', 'Microsoft YaHei', sans-serif; }
    header { padding: 16pt 18pt; background: #fff3d6; border-radius: 12pt; border-left: 6pt solid #e0526a; }
    h1 { margin: 0; font-size: 22pt; line-height: 1.25; }
    header p { margin: 4pt 0 0; color: #b23d54; font-size: 11pt; }
    .stats { display: flex; gap: 8pt; margin-top: 10pt; }
    .stats div { flex: 1; padding: 9pt 4pt; text-align: center; border: 1pt solid #e5d8c0; border-radius: 10pt; }
    .stats b { display: block; font-size: 15pt; color: #e0526a; }
    .stats span { font-size: 8.5pt; opacity: 0.75; }
    h2 { margin: 18pt 0 8pt; padding-bottom: 3pt; font-size: 13pt; border-bottom: 1.5pt solid #e0526a; break-after: avoid; }
    table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
    th { text-align: left; background: #fff3d6; }
    th, td { padding: 5pt 7pt; border-bottom: 0.75pt solid #e5d8c0; vertical-align: top; }
    tr { break-inside: avoid; }
    td.amount { text-align: right; font-weight: 600; }
    .cost { margin: 0 0 4pt; color: #b23d54; font-size: 9.5pt; }
    .lists { display: flex; gap: 14pt; }
    .lists section { flex: 1; min-width: 0; }
    h3 { margin: 4pt 0 3pt; font-size: 10pt; break-after: avoid; }
    ul { margin: 0; padding: 0; list-style: none; }
    li { padding: 2pt 0 2pt 15pt; text-indent: -15pt; break-inside: avoid; }
    li::before { content: ''; display: inline-block; width: 8pt; height: 8pt; margin-right: 7pt; border: 1pt solid #4a3b32; border-radius: 2pt; }
    .notes { white-space: pre-wrap; }
  `;
  doc.head.append(style);
  // 一律用 textContent，内容不会被当作 HTML
  const add = (parent, tag, text, className) => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  };

  const header = add(doc.body, 'header');
  add(header, 'h1', plan.title);
  add(header, 'p', plan.route);
  const stats = add(doc.body, 'div', undefined, 'stats');
  for (const [label, value] of plan.stats) {
    const box = add(stats, 'div');
    add(box, 'b', value);
    add(box, 'span', label);
  }
  if (plan.legs.length) {
    add(doc.body, 'h2', plan.labels.itinerary);
    const table = add(doc.body, 'table');
    const head = add(add(table, 'thead'), 'tr');
    plan.labels.columns.forEach((name) => add(head, 'th', name));
    const body = add(table, 'tbody');
    for (const row of plan.legs) {
      const line = add(body, 'tr');
      row.forEach((value) => add(line, 'td', value));
    }
  }
  for (const stop of plan.stops) {
    const filled = ['sights', 'foods', 'hotels'].filter((key) => stop[key].length);
    if (!filled.length && !stop.costs) continue;
    add(doc.body, 'h2', stop.heading);
    if (stop.costs) add(doc.body, 'p', stop.costs, 'cost');
    const lists = add(doc.body, 'div', undefined, 'lists');
    for (const key of filled) {
      const section = add(lists, 'section');
      add(section, 'h3', plan.labels[key]);
      const list = add(section, 'ul');
      stop[key].forEach((item) => add(list, 'li', item));
    }
  }
  if (plan.costs.length) {
    add(doc.body, 'h2', plan.labels.budget);
    const table = add(doc.body, 'table');
    for (const [label, value] of plan.costs) {
      const line = add(table, 'tr');
      add(line, 'td', label);
      add(line, 'td', value, 'amount');
    }
  }
  if (plan.notes) {
    add(doc.body, 'h2', plan.labels.notes);
    add(doc.body, 'p', plan.notes, 'notes');
  }
  frame.contentWindow.addEventListener('afterprint', () => frame.remove());
  frame.contentWindow.focus();
  frame.contentWindow.print();
}
