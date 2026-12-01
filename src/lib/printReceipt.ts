import { Invoice } from '../types';
import { formatCurrency, formatDate } from './utils';

interface ThermalStats {
  tokenNum: number;
  dateFormatted: string;
  timeFormatted: string;
  totalShakesInInvoice: number;
  isMember: boolean;
  memberConsumed: number;
  memberAllotted: number;
  memberBalance: number;
  todayShakesCount: number;
  dailyFreq: number;
}

function escapeHtml(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildThermalHtml(invoice: Invoice, stats: ThermalStats): string {
  const items = invoice.items || [];
  const tokenRef = escapeHtml((invoice.invoiceNumber || 'BILL-00001').replace('INV-', 'BILL-'));

  const itemsHtml = items
    .map(item => {
      const desc = escapeHtml(item.description || 'Item');
      const qty = item.quantity || 1;
      const typeLine = item.assignedPersonName
        ? `For ${escapeHtml(item.assignedPersonName)}`
        : 'Shake Counter / Cooling';
      const priceLine =
        item.total > 0 ? `<div class="item-price">${escapeHtml(formatCurrency(item.total))}</div>` : '';

      return `
        <div class="item-row">
          <div class="item-title">${qty}x ${desc}</div>
          <div class="item-sub">Type: ${typeLine}</div>
          ${priceLine}
        </div>
      `;
    })
    .join('');

  const amountPaid = invoice.amountPaid !== undefined ? invoice.amountPaid : invoice.total;
  const totalsHtml =
    invoice.total > 0
      ? `
      <div class="totals">
        <div class="tot-row"><span>Total Amount:</span><span class="bold">${escapeHtml(formatCurrency(invoice.total))}</span></div>
        <div class="tot-row"><span>Paid (${escapeHtml(invoice.paymentMethod)}):</span><span>${escapeHtml(formatCurrency(amountPaid))}</span></div>
        ${
          invoice.balanceDue > 0
            ? `<div class="tot-row bold"><span>Balance Due:</span><span>${escapeHtml(formatCurrency(invoice.balanceDue))}</span></div>`
            : ''
        }
      </div>
      <div class="divider"></div>
    `
      : '';

  const detailsLine = stats.isMember
    ? `Taken ${stats.memberConsumed}/${stats.memberAllotted} | Balance ${stats.memberBalance} | Today ${stats.todayShakesCount}/${stats.dailyFreq}`
    : `Walk-in Guest | Taken 1/1 | Balance 0 | Today 1/1`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Token #${stats.tokenNum} - ${escapeHtml(invoice.customerName)}</title>
  <style>
    @page {
      size: 80mm auto;
      margin: 2mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 6px;
      font-family: "Courier New", Courier, monospace;
      color: #000;
      background: #fff;
      width: 76mm;
      max-width: 100%;
    }
    .center { text-align: center; }
    .bold { font-weight: 900; }
    .header-title {
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 1px;
      text-transform: uppercase;
      margin: 0;
    }
    .token-big {
      font-size: 46px;
      font-weight: 900;
      line-height: 1.05;
      margin: 6px 0;
    }
    .meta {
      font-size: 11px;
      font-weight: 700;
      margin: 2px 0;
    }
    .cust-name {
      font-size: 13px;
      font-weight: 900;
      text-transform: uppercase;
      margin: 4px 0 0;
    }
    .box {
      border: 1.5px dashed #000;
      border-radius: 10px;
      padding: 10px;
      margin: 12px 0;
      text-align: left;
    }
    .box-title {
      font-size: 11px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      margin: 0 0 4px;
    }
    .box-main {
      font-size: 13px;
      font-weight: 900;
      margin: 0 0 4px;
    }
    .box-sub {
      font-size: 11px;
      font-weight: 700;
      margin: 0;
    }
    .divider {
      border-top: 1.5px dashed #000;
      margin: 10px 0;
    }
    .item-row {
      margin-bottom: 8px;
    }
    .item-title {
      font-size: 13px;
      font-weight: 900;
    }
    .item-sub {
      font-size: 11px;
      font-weight: 700;
    }
    .item-price {
      font-size: 11px;
      font-weight: 900;
      text-align: right;
    }
    .totals {
      font-size: 11px;
      margin: 6px 0;
    }
    .tot-row {
      display: flex;
      justify-content: space-between;
      margin: 2px 0;
    }
    .footer-token {
      font-size: 12px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <div class="center">
    <h1 class="header-title">SHAKE COUNTER TOKEN</h1>
    <div class="token-big">#${stats.tokenNum}</div>
    <p class="meta">${escapeHtml(stats.dateFormatted)}, ${escapeHtml(stats.timeFormatted)}</p>
    <p class="cust-name">Customer: ${escapeHtml(invoice.customerName)}</p>
  </div>

  <div class="box">
    <p class="box-title">SHAKE DETAILS</p>
    <p class="box-main">${stats.totalShakesInInvoice} shake(s) for token #${stats.tokenNum}</p>
    <p class="box-sub">${escapeHtml(detailsLine)}</p>
  </div>

  <div class="divider"></div>
  <div>${itemsHtml}</div>
  <div class="divider"></div>
  ${totalsHtml}

  <div class="center footer-token">Token: ${tokenRef}</div>
</body>
</html>`;
}

function buildStandardInvoiceHtml(invoice: Invoice): string {
  const items = invoice.items || [];
  const subtotal = invoice.subtotal ?? items.reduce((acc, i) => acc + (i.total || 0), 0);
  const discount = invoice.discount || 0;
  const grandTotal = Math.max(0, subtotal - discount);
  const amountPaid = invoice.amountPaid !== undefined ? invoice.amountPaid : grandTotal;
  const isRegistration = invoice.type === 'PROGRAM_REGISTRATION';

  const rowsHtml = items
    .map((item, idx) => {
      const isQuota = item.unitPrice === 0 || item.total === 0;
      const forPerson = item.assignedPersonName ? ` (For ${escapeHtml(item.assignedPersonName)})` : '';
      const quotaTag = isQuota ? ' <span class="badge-plan">Included in Plan</span>' : '';
      return `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(item.description || 'Item')}</strong>${forPerson}${quotaTag}</td>
          <td class="center">${item.quantity || 1}</td>
          <td class="right">${isQuota ? 'Rs. 0' : escapeHtml(formatCurrency(item.unitPrice || 0))}</td>
          <td class="right bold">${isQuota ? 'Rs. 0' : escapeHtml(formatCurrency(item.total || 0))}</td>
        </tr>
      `;
    })
    .join('');

  const regHighlightHtml = isRegistration
    ? `
      <div class="reg-grid">
        <div>
          <div class="lbl">JOINED DATE</div>
          <div class="val">${escapeHtml(formatDate(invoice.date))}</div>
        </div>
        <div>
          <div class="lbl">PAID TODAY</div>
          <div class="val green">${escapeHtml(formatCurrency(amountPaid))}</div>
        </div>
        <div>
          <div class="lbl">BALANCE DUE</div>
          <div class="val ${invoice.balanceDue > 0 ? 'red' : 'green'}">${
            invoice.balanceDue > 0 ? escapeHtml(formatCurrency(invoice.balanceDue)) : 'No Balance'
          }</div>
        </div>
      </div>
    `
    : '';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice ${escapeHtml(invoice.invoiceNumber)}</title>
  <style>
    @page {
      size: A4;
      margin: 14mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #fff;
      font-size: 12px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #064e3b;
      padding-bottom: 14px;
      margin-bottom: 16px;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 4px;
    }
    .logo {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: #065f46;
      color: #fde68a;
      font-weight: 900;
      font-size: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 900;
      color: #022c22;
    }
    .muted { color: #475569; margin: 2px 0; font-size: 11px; }
    .right { text-align: right; }
    .center { text-align: center; }
    .bold { font-weight: 800; }
    .status-pill {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      background: #d1fae5;
      color: #065f46;
      border: 1px solid #6ee7b7;
      margin-bottom: 6px;
    }
    .info-box {
      display: flex;
      justify-content: space-between;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 12px;
      padding: 12px 14px;
      margin-bottom: 14px;
    }
    .lbl {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      color: #065f46;
      margin-bottom: 3px;
    }
    .reg-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      text-align: center;
      padding: 10px;
      border: 1px solid #fcd34d;
      background: #fffbeb;
      border-radius: 12px;
      margin-bottom: 14px;
    }
    .reg-grid .val { font-size: 14px; font-weight: 900; }
    .green { color: #047857; }
    .red { color: #e11d48; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
    }
    th {
      text-align: left;
      font-size: 10px;
      text-transform: uppercase;
      color: #064e3b;
      background: #ecfdf5;
      border-bottom: 1.5px solid #cbd5e1;
      padding: 8px 6px;
    }
    td {
      padding: 9px 6px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .badge-plan {
      display: inline-block;
      font-size: 9px;
      font-weight: 800;
      padding: 1px 5px;
      border-radius: 4px;
      background: #d1fae5;
      color: #065f46;
      margin-left: 4px;
    }
    .summary-wrap {
      display: flex;
      justify-content: flex-end;
      border-top: 1px solid #cbd5e1;
      padding-top: 12px;
      margin-bottom: 18px;
    }
    .summary { width: 250px; }
    .sum-row {
      display: flex;
      justify-content: space-between;
      margin: 4px 0;
    }
    .sum-total {
      border-top: 1.5px solid #94a3b8;
      padding-top: 6px;
      margin-top: 6px;
      font-size: 14px;
      font-weight: 900;
    }
    .footer {
      text-align: center;
      padding: 12px;
      border-radius: 12px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      font-size: 11px;
      color: #334155;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand-row">
        <div class="logo">AF</div>
        <h1>AF NUTRITION CENTER</h1>
      </div>
      <div class="muted"><strong>Nutrition Business Operating System (NBOS)</strong></div>
      <div class="muted">${escapeHtml(invoice.branch)}</div>
      <div class="muted">Phone: +91 98412 34567</div>
    </div>
    <div class="right">
      <div class="status-pill">${escapeHtml(invoice.paymentStatus)}</div>
      <div style="font-size: 14px; font-weight: 900;">${escapeHtml(invoice.invoiceNumber)}</div>
      <div class="muted">Date: ${escapeHtml(formatDate(invoice.date))}</div>
      <div class="muted">Staff: ${escapeHtml(invoice.staffName)}</div>
    </div>
  </div>

  <div class="info-box">
    <div>
      <div class="lbl">Billed To</div>
      <div style="font-size: 14px; font-weight: 800;">${escapeHtml(invoice.customerName)}</div>
      <div class="muted">Phone: ${escapeHtml(invoice.customerPhone)}</div>
      <div class="muted">Customer ID: ${escapeHtml(invoice.customerId)}</div>
    </div>
    <div class="right">
      <div class="lbl">${isRegistration ? 'Enrollment & Payment' : 'Payment Details'}</div>
      ${isRegistration ? `<div class="bold green">Joined On: ${escapeHtml(formatDate(invoice.date))}</div>` : ''}
      <div class="bold">Mode: ${escapeHtml(invoice.paymentMethod)}</div>
      <div class="muted">Type: ${escapeHtml((invoice.type || '').replace(/_/g, ' '))}</div>
      ${invoice.orderId ? `<div class="muted">Order Ref: #${escapeHtml(invoice.orderId)}</div>` : ''}
    </div>
  </div>

  ${regHighlightHtml}

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Description / Item</th>
        <th class="center">Qty</th>
        <th class="right">Unit Price</th>
        <th class="right">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="summary-wrap">
    <div class="summary">
      <div class="sum-row"><span>Subtotal:</span><span class="bold">${escapeHtml(formatCurrency(subtotal))}</span></div>
      ${discount > 0 ? `<div class="sum-row green"><span>Discount:</span><span>-${escapeHtml(formatCurrency(discount))}</span></div>` : ''}
      <div class="sum-row sum-total"><span>Grand Total:</span><span class="green">${escapeHtml(formatCurrency(grandTotal))}</span></div>
      <div class="sum-row"><span>Amount Paid:</span><span class="bold green">${escapeHtml(formatCurrency(amountPaid))}</span></div>
      ${invoice.balanceDue > 0 ? `<div class="sum-row red bold"><span>Balance Due:</span><span>${escapeHtml(formatCurrency(invoice.balanceDue))}</span></div>` : ''}
    </div>
  </div>

  <div class="footer">
    <div class="bold" style="color: #022c22; margin-bottom: 3px;">Thank you for committing to your wellness at AF Nutrition Center!</div>
    <div>Fuel your active lifestyle every single day. For personalized meal adjustments, consult your wellness coach.</div>
  </div>
</body>
</html>`;
}

export function printInvoiceDocument(
  invoice: Invoice,
  mode: 'standard' | 'thermal',
  thermalStats: ThermalStats
): void {
  const html =
    mode === 'thermal'
      ? buildThermalHtml(invoice, thermalStats)
      : buildStandardInvoiceHtml(invoice);

  // Method 1: Isolated hidden iframe print (works cleanly inside modals and without popup blockers)
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc && iframe.contentWindow) {
      doc.open();
      doc.write(html);
      doc.close();

      const cleanup = () => {
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 1000);
      };

      const trigger = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          cleanup();
        } catch {
          cleanup();
          fallbackWindowPrint();
        }
      };

      if (doc.readyState === 'complete') {
        setTimeout(trigger, 60);
      } else {
        iframe.onload = () => setTimeout(trigger, 60);
      }
      return;
    }
  } catch {
    // Fall through to fallback
  }

  fallbackWindowPrint();
}

function fallbackWindowPrint() {
  try {
    document.body.classList.add('printing-invoice-modal');
    window.print();
  } finally {
    setTimeout(() => {
      document.body.classList.remove('printing-invoice-modal');
    }, 500);
  }
}
