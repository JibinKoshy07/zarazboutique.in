const nodemailer = require('nodemailer');
const env = require('../config/env');

let transport = null;

/** Mail is optional: with no SMTP_HOST the API runs exactly as before. */
const isConfigured = () => Boolean(env.mail.host);

const getTransport = () => {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      secure: env.mail.secure,
      auth: env.mail.user ? { user: env.mail.user, pass: env.mail.password } : undefined,
    });
  }
  return transport;
};

const money = (value) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: env.payments.currency, maximumFractionDigits: 0 }).format(
    Number(value) || 0
  );

const esc = (value) =>
  String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));

const variant = (item) => [item.size, item.color].filter(Boolean).join(', ');

const buildOrderEmail = (order) => {
  const address = order.shippingAddress || {};
  const addressLines = [
    address.fullName || order.customer.name,
    address.line1,
    address.line2,
    [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
    address.country,
    address.phone || order.customer.phone,
  ].filter(Boolean);

  const subject = `New order ${order.orderNumber} — ${money(order.total)}`;
  const text = [
    `A new order was placed on Zaraz Boutique.`,
    '',
    `Order:    ${order.orderNumber}`,
    `Total:    ${money(order.total)} (${order.itemCount} item${order.itemCount === 1 ? '' : 's'})`,
    `Payment:  ${order.paymentMethod} / ${order.paymentStatus}`,
    `Customer: ${order.customer.name} <${order.customer.email}>`,
    '',
    'Items',
    ...order.items.map((item) => `  ${item.quantity} × ${item.productName}${variant(item) ? ` (${variant(item)})` : ''} — ${money(item.lineTotal)}`),
    '',
    'Ship to',
    ...addressLines.map((line) => `  ${line}`),
    ...(order.notes ? ['', `Notes: ${order.notes}`] : []),
  ].join('\n');

  const html = `
    <h2>New order ${esc(order.orderNumber)}</h2>
    <p>
      <strong>${esc(money(order.total))}</strong> · ${esc(order.itemCount)} item(s) ·
      ${esc(order.paymentMethod)} / ${esc(order.paymentStatus)}
    </p>
    <p>Customer: ${esc(order.customer.name)} &lt;${esc(order.customer.email)}&gt;</p>
    <table cellpadding="6" cellspacing="0" border="0" style="border-collapse:collapse">
      <thead>
        <tr><th align="left">Item</th><th align="left">Qty</th><th align="right">Total</th></tr>
      </thead>
      <tbody>
        ${order.items
          .map(
            (item) => `<tr>
          <td>${esc(item.productName)}${variant(item) ? ` <small>(${esc(variant(item))})</small>` : ''}</td>
          <td>${esc(item.quantity)}</td>
          <td align="right">${esc(money(item.lineTotal))}</td>
        </tr>`
          )
          .join('')}
      </tbody>
    </table>
    <h3>Ship to</h3>
    <p>${addressLines.map(esc).join('<br />')}</p>
    ${order.notes ? `<h3>Notes</h3><p>${esc(order.notes)}</p>` : ''}
  `;

  return { subject, text, html };
};

const sendOrderNotification = async (order) => {
  if (!isConfigured() || !env.mail.orderNotifications.length) return;
  const { subject, text, html } = buildOrderEmail(order);
  await getTransport().sendMail({
    from: env.mail.from,
    to: env.mail.orderNotifications.join(', '),
    replyTo: order.customer.email || undefined,
    subject,
    text,
    html,
  });
};

module.exports = { isConfigured, sendOrderNotification };
