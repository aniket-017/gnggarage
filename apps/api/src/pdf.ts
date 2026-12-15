import PDFDocument from 'pdfkit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq, inArray } from 'drizzle-orm';
import type { JobDetail } from '@gng/shared';
import { db, schema as s } from './db/index.js';
import { readStored } from './files.js';
import { HttpError, getJobDetail } from './services.js';

/**
 * Bill and estimate PDFs, drawn with PDFKit (no browser needed on the server).
 * - Garage has a GSTIN and the bill has GST → "Tax Invoice" with HSN/SAC, CGST and SGST.
 * - Otherwise → plain "Bill" (or "Estimate"), no tax columns.
 * Have an accountant check this layout before the pilot.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.resolve(here, '../assets/fonts');
const FONT = path.join(FONT_DIR, 'NotoSansDevanagari-Regular.ttf');
const FONT_BOLD = path.join(FONT_DIR, 'NotoSansDevanagari-Bold.ttf');

const NAVY = '#0E1A2B';
const AMBER = '#F5A524';
const SOFT = '#5D6776';
const LINE = '#D9DDE3';
const TINT = '#F3F4F6';

/** SAC for "maintenance and repair services of motor vehicles". */
const LABOUR_SAC = '998714';

const STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};

const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyText = (q: number) => (Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/0+$/, ''));

function dateText(d: Date) {
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

/** 12345 → "Twelve Thousand Three Hundred Forty-Five" (Indian lakh/crore system). */
export function amountInWords(n: number): string {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
    'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? '-' + ones[x % 10] : ''));
  const three = (x: number) => {
    const h = Math.floor(x / 100);
    const r = x % 100;
    return [h ? ones[h] + ' Hundred' : '', r ? two(r) : ''].filter(Boolean).join(' ');
  };
  let x = Math.round(n);
  if (x === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(x / 10_000_000);
  x %= 10_000_000;
  const lakh = Math.floor(x / 100_000);
  x %= 100_000;
  const thousand = Math.floor(x / 1000);
  x %= 1000;
  if (crore) parts.push(three(crore) + ' Crore');
  if (lakh) parts.push(two(lakh) + ' Lakh');
  if (thousand) parts.push(two(thousand) + ' Thousand');
  if (x) parts.push(three(x));
  return parts.join(' ');
}

type Col = { key: string; label: string; width: number; align: 'left' | 'right' | 'center' };

export async function renderJobPdf(garageId: string, jobId: string, kind: 'bill' | 'estimate'): Promise<{ pdf: Buffer; filename: string }> {
  const job = await getJobDetail(db, garageId, jobId);
  if (kind === 'bill' && !job.invoice) throw new HttpError(404, 'Bill not made yet');
  const [garage] = await db.select().from(s.garages).where(eq(s.garages.id, garageId));
  const [invoice] = job.invoice ? await db.select().from(s.invoices).where(eq(s.invoices.id, job.invoice.id)) : [];

  // HSN codes come from stock items.
  const invIds = job.items.map((i) => i.inventoryItemId).filter((x): x is string => !!x);
  const stock = invIds.length
    ? await db
        .select({ id: s.inventoryItems.id, hsn: s.inventoryItems.hsn })
        .from(s.inventoryItems)
        .where(and(eq(s.inventoryItems.garageId, garageId), inArray(s.inventoryItems.id, invIds)))
    : [];
  const hsnOf = (i: JobDetail['items'][number]) =>
    i.kind === 'labour' ? LABOUR_SAC : stock.find((x) => x.id === i.inventoryItemId)?.hsn ?? '';

  const gstin = garage.gstin?.trim().toUpperCase() || '';
  const taxInvoice = !!gstin && job.totals.gst > 0;
  const title = kind === 'estimate' ? 'ESTIMATE' : taxInvoice ? 'TAX INVOICE' : 'BILL';
  const number = kind === 'bill' ? job.invoice!.number : `EST-${job.number}`;
  const when = kind === 'bill' && invoice ? invoice.createdAt : new Date();

  let logo: Buffer | null = null;
  if (garage.logoUrl) {
    try {
      logo = await readStored(garage.logoUrl);
    } catch {
      logo = null;
    }
  }

  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `${title} ${number}`, Author: garage.name } });
  doc.registerFont('r', FONT);
  doc.registerFont('b', FONT_BOLD);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const L = doc.page.margins.left;
  const R = doc.page.width - doc.page.margins.right;
  const W = R - L;
  const BOTTOM = doc.page.height - doc.page.margins.bottom;

  /* ----- Header: logo + garage, title on the right ----- */
  doc.rect(0, 0, doc.page.width, 6).fill(AMBER);
  let y = 32;
  let textX = L;
  if (logo) {
    try {
      doc.image(logo, L, y, { fit: [72, 72] });
      textX = L + 84;
    } catch {
      // unsupported image: skip the logo
    }
  }
  const headW = W * 0.6 - (textX - L);
  doc.fillColor(NAVY).font('b').fontSize(18).text(garage.name, textX, y, { width: headW });
  let hy = doc.y + 2;
  doc.font('r').fontSize(9.5).fillColor(SOFT);
  const headLines = [
    garage.address,
    `Phone: ${garage.phone}`,
    gstin ? `GSTIN: ${gstin}` : null,
    gstin && STATES[gstin.slice(0, 2)] ? `State: ${STATES[gstin.slice(0, 2)]} (${gstin.slice(0, 2)})` : null,
  ].filter(Boolean) as string[];
  for (const line of headLines) {
    doc.text(line, textX, hy, { width: headW });
    hy = doc.y + 1;
  }

  doc.font('b').fontSize(16).fillColor(NAVY).text(title, L + W * 0.6, 32, { width: W * 0.4, align: 'right' });
  doc.font('r').fontSize(10).fillColor(SOFT);
  const metaRight = [
    [kind === 'estimate' ? 'Estimate no.' : 'Bill no.', number],
    ['Date', dateText(when)],
    ['Job card', `#${job.number}`],
  ];
  let my = doc.y + 4;
  for (const [k, v] of metaRight) {
    doc.font('r').fillColor(SOFT).text(k, L + W * 0.6, my, { width: W * 0.2, align: 'right' });
    doc.font('b').fillColor(NAVY).text(v, L + W * 0.8, my, { width: W * 0.2, align: 'right' });
    my += 15;
  }
  y = Math.max(hy, my, logo ? 32 + 72 : 0) + 14;
  doc.moveTo(L, y).lineTo(R, y).lineWidth(1).strokeColor(LINE).stroke();
  y += 12;

  /* ----- Customer and vehicle ----- */
  const boxW = (W - 12) / 2;
  const vehicleName = [job.vehicle.make, job.vehicle.model].filter(Boolean).join(' ');
  const blocks: [string, string[]][] = [
    [kind === 'estimate' ? 'Customer' : 'Bill to', [job.customer?.name ?? 'Customer', job.customer?.phone ? `Phone: ${job.customer.phone}` : ''].filter(Boolean)],
    ['Vehicle', [job.vehicle.plate, vehicleName, job.kmIn ? `${job.kmIn.toLocaleString('en-IN')} km` : ''].filter(Boolean)],
  ];
  let blockBottom = y;
  blocks.forEach(([label, lines], i) => {
    const x = L + i * (boxW + 12);
    doc.font('b').fontSize(8.5).fillColor(SOFT).text(label.toUpperCase(), x + 10, y + 8, { width: boxW - 20, characterSpacing: 0.6 });
    let ly = doc.y + 2;
    lines.forEach((line, j) => {
      doc.font(j === 0 ? 'b' : 'r').fontSize(j === 0 ? 12 : 10).fillColor(NAVY).text(line, x + 10, ly, { width: boxW - 20 });
      ly = doc.y + 1;
    });
    blockBottom = Math.max(blockBottom, ly + 8);
  });
  blocks.forEach((_, i) => {
    doc.roundedRect(L + i * (boxW + 12), y, boxW, blockBottom - y, 6).lineWidth(0.8).strokeColor(LINE).stroke();
  });
  y = blockBottom + 12;

  if (job.complaints.length) {
    doc.font('b').fontSize(9.5).fillColor(SOFT).text('Complaints: ', L, y, { continued: true });
    doc.font('r').fillColor(NAVY).text(job.complaints.join(', '), { width: W });
    y = doc.y + 10;
  }

  /* ----- Items table ----- */
  const cols: Col[] = taxInvoice
    ? [
        { key: 'n', label: '#', width: 22, align: 'center' },
        { key: 'name', label: 'Item / work', width: 0, align: 'left' },
        { key: 'hsn', label: 'HSN/SAC', width: 62, align: 'left' },
        { key: 'qty', label: 'Qty', width: 40, align: 'right' },
        { key: 'rate', label: 'Rate', width: 70, align: 'right' },
        { key: 'gst', label: 'GST %', width: 44, align: 'right' },
        { key: 'amt', label: 'Taxable value', width: 82, align: 'right' },
      ]
    : [
        { key: 'n', label: '#', width: 22, align: 'center' },
        { key: 'name', label: 'Item / work', width: 0, align: 'left' },
        { key: 'kind', label: 'Type', width: 56, align: 'left' },
        { key: 'qty', label: 'Qty', width: 44, align: 'right' },
        { key: 'rate', label: 'Rate', width: 80, align: 'right' },
        { key: 'amt', label: 'Amount', width: 90, align: 'right' },
      ];
  const fixed = cols.reduce((a, c) => a + c.width, 0);
  cols.find((c) => c.key === 'name')!.width = W - fixed;
  const PAD = 6;

  const drawHeader = () => {
    doc.rect(L, y, W, 22).fill(NAVY);
    let x = L;
    for (const c of cols) {
      doc.font('b').fontSize(9).fillColor('#FFFFFF').text(c.label, x + PAD, y + 6, { width: c.width - PAD * 2, align: c.align, lineBreak: false });
      x += c.width;
    }
    y += 22;
  };
  drawHeader();

  job.items.forEach((it, i) => {
    const line = Math.round(it.qty * it.rate);
    const cells: Record<string, string> = {
      n: String(i + 1),
      name: it.name,
      kind: it.kind === 'labour' ? 'Labour' : 'Part',
      hsn: hsnOf(it),
      qty: qtyText(it.qty),
      rate: inr(it.rate),
      gst: `${it.gstRate}%`,
      amt: inr(line),
    };
    doc.font('r').fontSize(10);
    const nameH = doc.heightOfString(cells.name, { width: cols.find((c) => c.key === 'name')!.width - PAD * 2 });
    const rowH = Math.max(22, nameH + 10);
    if (y + rowH > BOTTOM - 40) {
      doc.addPage();
      y = doc.page.margins.top;
      drawHeader();
    }
    if (i % 2 === 1) doc.rect(L, y, W, rowH).fill(TINT);
    let x = L;
    for (const c of cols) {
      doc.font(c.key === 'amt' ? 'b' : 'r').fontSize(10).fillColor(c.key === 'kind' || c.key === 'hsn' ? SOFT : NAVY);
      doc.text(cells[c.key], x + PAD, y + 5, { width: c.width - PAD * 2, align: c.align });
      x += c.width;
    }
    y += rowH;
    doc.moveTo(L, y).lineTo(R, y).lineWidth(0.5).strokeColor(LINE).stroke();
  });

  /* ----- Totals ----- */
  const t = job.totals;
  const total = kind === 'bill' ? job.invoice!.total : t.total;
  const rows: [string, string, boolean?][] = [];
  rows.push(['Parts', inr(t.parts)]);
  rows.push(['Labour', inr(t.labour)]);
  if (taxInvoice) {
    rows.push(['Taxable value', inr(t.parts + t.labour)]);
    rows.push(['CGST', inr(t.gst / 2)]);
    rows.push(['SGST', inr(t.gst / 2)]);
  } else if (t.gst > 0) {
    rows.push(['GST', inr(t.gst)]);
  }
  rows.push([kind === 'estimate' ? 'Estimated total' : 'Total', inr(total), true]);
  if (kind === 'bill') {
    const paid = job.invoice!.paid;
    rows.push(['Paid', inr(paid)]);
    if (total - paid > 0) rows.push(['Balance due', inr(total - paid), true]);
  }

  const needed = rows.length * 20 + 90;
  if (y + needed > BOTTOM) {
    doc.addPage();
    y = doc.page.margins.top;
  }
  y += 12;
  const tx = L + W * 0.5;
  const tw = W * 0.5;
  const totalsTop = y;
  for (const [label, value, strong] of rows) {
    if (strong) {
      doc.rect(tx, y - 2, tw, 24).fill(label === 'Balance due' ? '#FFF4DE' : TINT);
    }
    doc.font(strong ? 'b' : 'r').fontSize(strong ? 12 : 10).fillColor(strong ? NAVY : SOFT);
    doc.text(label, tx + 10, y + (strong ? 3 : 2), { width: tw / 2 });
    doc.fillColor(NAVY).text(value, tx + tw / 2, y + (strong ? 3 : 2), { width: tw / 2 - 10, align: 'right' });
    y += strong ? 26 : 19;
  }

  // Amount in words, left of the totals.
  doc.font('b').fontSize(8.5).fillColor(SOFT).text('AMOUNT IN WORDS', L, totalsTop + 2, { width: W * 0.46, characterSpacing: 0.6 });
  doc.font('r').fontSize(10).fillColor(NAVY).text(`Rupees ${amountInWords(total)} Only`, L, doc.y + 2, { width: W * 0.46 });
  if (taxInvoice) {
    doc.font('r').fontSize(8.5).fillColor(SOFT).text('Tax shown as CGST + SGST (supply within the state).', L, doc.y + 6, { width: W * 0.46 });
  }

  /* ----- Footer ----- */
  y = Math.max(y, doc.y) + 30;
  if (y + 70 > BOTTOM) {
    doc.addPage();
    y = doc.page.margins.top;
  }
  const note =
    kind === 'estimate'
      ? 'This is an estimate. The final bill can change if more work or parts are needed. Please reply YES on WhatsApp to approve.'
      : 'Thank you for your visit. Please keep this bill for warranty and service history.';
  doc.font('r').fontSize(9.5).fillColor(SOFT).text(note, L, y, { width: W * 0.55 });
  doc.font('r').fontSize(9.5).fillColor(SOFT).text(`For ${garage.name}`, L + W * 0.6, y, { width: W * 0.4, align: 'right' });
  doc.moveTo(L + W * 0.72, y + 44).lineTo(R, y + 44).lineWidth(0.8).strokeColor(LINE).stroke();
  doc.font('r').fontSize(8.5).fillColor(SOFT).text('Authorised signatory', L + W * 0.6, y + 48, { width: W * 0.4, align: 'right' });
  // Footer line sits in the bottom margin; lift the margin so PDFKit doesn't start a new page.
  const keepBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  doc.font('r').fontSize(8).fillColor('#8A93A1').text('Computer-generated document. Made with GNG Garage.', L, doc.page.height - 28, { width: W, align: 'center', lineBreak: false });
  doc.page.margins.bottom = keepBottom;

  doc.end();
  const pdf = await done;
  const safe = number.replace(/[^A-Za-z0-9-]/g, '');
  return { pdf, filename: `${kind === 'estimate' ? 'Estimate' : 'Bill'}-${safe}.pdf` };
}
