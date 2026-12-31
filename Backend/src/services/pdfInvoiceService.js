import PDFDocument from 'pdfkit';

/**
 * Generates a real, professional ProofLoop PDF invoice from MongoDB invoice data.
 */
export function generateInvoicePdfBuffer(invoice) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const customer = invoice.customerId || {};
    const sr = invoice.serviceRequestId || {};
    const tech = sr.technicianId || {};

    // Brand Header
    doc.rect(0, 0, doc.page.width, 84).fill('#166534');
    doc.fillColor('#FFFFFF').fontSize(22).font('Helvetica-Bold').text('ProofLoop', 48, 24);
    doc.fontSize(10).font('Helvetica').fillColor('#DCFCE7').text('Evidence-First Field Task Copilot · Tax Invoice', 48, 52);
    doc.fillColor('#FFFFFF').fontSize(14).font('Helvetica-Bold').text(invoice.invoiceNumber || 'INVOICE', 360, 28, {
      align: 'right',
      width: 187,
    });
    doc.fontSize(9).font('Helvetica').fillColor('#DCFCE7').text(`Status: ${String(invoice.paymentStatus || 'pending').toUpperCase()}`, 360, 50, {
      align: 'right',
      width: 187,
    });

    doc.fillColor('#1E293B');
    let y = 110;

    // Customer & Service Metadata
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#64748B').text('BILL TO', 48, y);
    doc.text('SERVICE DETAILS', 320, y);
    y += 14;

    doc.fontSize(10).font('Helvetica-Bold').fillColor('#1E293B').text(customer.name || 'Customer', 48, y);
    doc.font('Helvetica').text(`Request: ${sr.requestNumber || '—'}`, 320, y);
    y += 14;

    doc.fontSize(9).fillColor('#475569').text(customer.email || '—', 48, y);
    doc.text(`Service: ${sr.serviceTitle || '—'}`, 320, y);
    y += 13;

    doc.text(customer.phone || '—', 48, y);
    doc.text(`Category: ${sr.categoryId?.name || '—'}`, 320, y);
    y += 13;

    if (customer.address) {
      doc.text(`${customer.address}, ${customer.city || ''} ${customer.postalCode || ''}`, 48, y, { width: 250 });
    }
    doc.text(`Technician: ${tech.name || 'Assigned Technician'}`, 320, y);
    y += 22;

    doc.text(`Issued: ${invoice.generatedAt ? new Date(invoice.generatedAt).toLocaleDateString() : '—'}`, 48, y);
    doc.text(`Due Date: ${invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : '—'}`, 320, y);
    y += 26;

    // Line Items Table Header
    doc.rect(48, y, 499, 24).fill('#F8FAF9');
    doc.fillColor('#166534').fontSize(9).font('Helvetica-Bold');
    doc.text('DESCRIPTION', 56, y + 7);
    doc.text('TYPE', 300, y + 7);
    doc.text('QTY', 370, y + 7, { width: 40, align: 'right' });
    doc.text('UNIT', 415, y + 7, { width: 55, align: 'right' });
    doc.text('TOTAL', 475, y + 7, { width: 65, align: 'right' });
    y += 30;

    doc.font('Helvetica').fillColor('#1E293B').fontSize(9);
    const items = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
    for (const item of items) {
      doc.text(item.description || 'Service Item', 56, y, { width: 235 });
      doc.text(String(item.category || 'labour').toUpperCase(), 300, y);
      doc.text(String(item.quantity ?? 1), 370, y, { width: 40, align: 'right' });
      doc.text(`${invoice.currency || 'INR'} ${Number(item.unitCost ?? 0).toFixed(2)}`, 415, y, { width: 55, align: 'right' });
      doc.text(`${invoice.currency || 'INR'} ${Number(item.total ?? 0).toFixed(2)}`, 475, y, { width: 65, align: 'right' });
      y += 20;
      doc.moveTo(48, y - 4).lineTo(547, y - 4).strokeColor('#E2E8E5').stroke();
    }

    y += 14;
    const summaryX = 360;
    const valX = 470;
    const valW = 72;

    doc.fontSize(9).fillColor('#475569').font('Helvetica');
    doc.text('Subtotal:', summaryX, y);
    doc.text(`${invoice.currency || 'INR'} ${Number(invoice.subtotal ?? 0).toFixed(2)}`, valX, y, { width: valW, align: 'right' });
    y += 16;

    doc.text('Tax:', summaryX, y);
    doc.text(`${invoice.currency || 'INR'} ${Number(invoice.tax ?? 0).toFixed(2)}`, valX, y, { width: valW, align: 'right' });
    y += 16;

    doc.text('Discount:', summaryX, y);
    doc.text(`- ${invoice.currency || 'INR'} ${Number(invoice.discount ?? 0).toFixed(2)}`, valX, y, { width: valW, align: 'right' });
    y += 20;

    doc.rect(summaryX - 10, y - 4, 197, 26).fill('#166534');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(11);
    doc.text('TOTAL PAYABLE:', summaryX, y + 3);
    doc.text(`${invoice.currency || 'INR'} ${Number(invoice.totalAmount ?? 0).toFixed(2)}`, valX - 10, y + 3, {
      width: valW + 10,
      align: 'right',
    });
    y += 34;

    doc.fillColor('#1E293B').fontSize(9).font('Helvetica');
    doc.text(`Paid Amount: ${invoice.currency || 'INR'} ${Number(invoice.paidAmount ?? 0).toFixed(2)}`, summaryX, y);
    const balance = Math.max(0, Number(invoice.totalAmount ?? 0) - Number(invoice.paidAmount ?? 0));
    doc.text(`Balance Due: ${invoice.currency || 'INR'} ${balance.toFixed(2)}`, summaryX, y + 14);

    // Footer
    doc.fontSize(8).fillColor('#64748B').text(
      'Generated automatically by ProofLoop upon manager report approval. Payment amounts are verified exclusively on the backend.',
      48,
      doc.page.height - 60,
      { align: 'center', width: 499 }
    );

    doc.end();
  });
}

export const pdfInvoiceService = { generateInvoicePdfBuffer };
