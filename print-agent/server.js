const express = require('express');
const cors = require('cors');
const net = require('net');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const app = express();

const PORT = 3001;

// =====================================================
// PRINTER SETTINGS  (edit config.json - no need to touch this file)
// =====================================================
// Each printer can be:
//   USB      -> { "name": "Windows printer name" }
//   Network  -> { "ip": "192.168.1.50", "port": 9100 }
//
// kitchenMode:
//   "separate" = kitchen tickets go to the kitchen printer
//   "same"     = kitchen tickets go to the counter printer
//                (use this when there is only ONE printer)
//   "off"      = no automatic kitchen ticket
const CONFIG_PATH = path.join(__dirname, 'config.json');

const DEFAULT_CONFIG = {
  counterPrinter: { ip: '192.168.1.87', port: 9100 },
  kitchenPrinter: { ip: '192.168.1.88', port: 9100 },
  kitchenMode: 'separate',
  kitchenColumns: 48
};

// Re-read on every request, so changing config.json takes effect
// immediately (no restart needed).
function loadConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return {
      counterPrinter: { ...DEFAULT_CONFIG.counterPrinter, ...(raw.counterPrinter || {}) },
      kitchenPrinter: { ...DEFAULT_CONFIG.kitchenPrinter, ...(raw.kitchenPrinter || {}) },
      kitchenMode: raw.kitchenMode || DEFAULT_CONFIG.kitchenMode,
      kitchenColumns: Number(raw.kitchenColumns) || DEFAULT_CONFIG.kitchenColumns
    };
  } catch (error) {
    console.warn('config.json not readable, using defaults:', error.message);
    return DEFAULT_CONFIG;
  }
}

function normalizePrinter(p, title) {
  if (p && p.name) {
    return { name: String(p.name), label: `${title} (USB: ${p.name})` };
  }
  return { ip: p.ip, port: Number(p.port) || 9100, label: `${title} (${p.ip})` };
}

function getCounterPrinter() {
  return normalizePrinter(loadConfig().counterPrinter, 'counter printer');
}

function getKitchenPrinter() {
  const cfg = loadConfig();
  if (cfg.kitchenMode === 'same') {
    return { ...getCounterPrinter(), label: 'kitchen ticket on counter printer' };
  }
  return normalizePrinter(cfg.kitchenPrinter, 'kitchen printer');
}

// Chrome/Edge may ask for permission before a website (https) is allowed
// to talk to this local agent. This header tells the browser it is OK.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  if (req.method !== 'OPTIONS') {
    console.log(`[request] ${req.method} ${req.url}  from: ${req.headers.origin || 'direct (browser address bar)'}`);
  }
  next();
});

app.use(cors({
  origin: true,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type']
}));

app.use(express.json({ limit: '1mb' }));


// =====================================================
// ESC/POS COMMANDS
// =====================================================

const ESC = '\x1B';
const GS = '\x1D';


// =====================================================
// HELPER FUNCTIONS
// =====================================================

function line(text = '') {
  return text + '\n';
}


function center(text = '') {
  return (
    ESC + 'a' + '\x01' +
    text +
    '\n' +
    ESC + 'a' + '\x00'
  );
}


function bold(text = '') {
  return (
    ESC + 'E' + '\x01' +
    text +
    ESC + 'E' + '\x00'
  );
}


// Wrap text so long item names and addresses
// do not run outside the 80mm receipt.
function wrapText(text, width = 42) {

  const value = String(text || '').trim();

  if (!value) {
    return ['-'];
  }

  const words = value.split(/\s+/);

  const lines = [];

  let current = '';

  for (const word of words) {

    if (!current) {

      current = word;

    } else if (
      (current + ' ' + word).length <= width
    ) {

      current += ' ' + word;

    } else {

      lines.push(current);

      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}


// =====================================================
// BUILD RECEIPT
// =====================================================

function buildReceipt(order) {

  let output = '';

  // Initialize printer
  output += ESC + '@';

  // Normal text
  output += ESC + '!' + '\x00';


  // ===================================================
  // HEADER
  // ===================================================

  output += center(
    bold('THE CRUST PIZZA')
  );

  output += line(
    `Order # ${order.orderNumber || '-'}`
  );

  output += line(
    `Type: ${order.orderType || '-'}`
  );

  output += line(
    `${order.date || ''} ${order.time || ''}`.trim()
  );


  // ===================================================
  // DELIVERY DETAILS
  // ===================================================

  const orderType = String(
    order.orderType || ''
  ).trim().toLowerCase();

  if (orderType === 'delivery') {

    output += line(
      '------------------------------'
    );

    output += line(
      bold('DELIVERY DETAILS')
    );


    output += line(
      `Name: ${order.customerName || '-'}`
    );


    output += line(
      `Phone: ${order.customerPhone || '-'}`
    );


    const addressLines = wrapText(
      order.deliveryAddress || '-',
      42
    );


    output += line(
      `Address: ${addressLines[0]}`
    );


    for (
      let i = 1;
      i < addressLines.length;
      i++
    ) {

      output += line(
        `         ${addressLines[i]}`
      );
    }
  }


  // ===================================================
  // ITEMS
  // ===================================================

  output += line(
    '------------------------------'
  );


  for (const item of order.items || []) {

    const quantity =
      Number(item.quantity || 0);

    const price =
      Number(item.price || 0);

    const amount =
      price * quantity;


    const itemLines =
      wrapText(
        item.name || '-',
        25
      );


    output += line(
      `${itemLines[0]} x${quantity} Rs.${amount.toLocaleString()}`
    );


    for (
      let i = 1;
      i < itemLines.length;
      i++
    ) {

      output += line(
        `  ${itemLines[i]}`
      );
    }
  }


  // ===================================================
  // TOTALS
  // ===================================================

  output += line(
    '------------------------------'
  );


  const subtotal =
    Number(order.subtotal || 0);

  const discount =
    Number(order.discount || 0);

  const total =
    Number(order.total || 0);


  output += line(
    `Subtotal: Rs.${subtotal.toLocaleString()}`
  );


  if (discount > 0) {

    output += line(
      `Discount: Rs.${discount.toLocaleString()}`
    );
  }


  output += line(
    bold(
      `TOTAL: Rs.${total.toLocaleString()}`
    )
  );


  // ===================================================
  // PAYMENT
  // ===================================================

  output += line(
    '------------------------------'
  );


  const paymentMethod =
    order.paymentMethod === 'Other'
      ? 'Online'
      : (order.paymentMethod || '-');


  output += line(
    `Payment: ${paymentMethod}`
  );


  if (paymentMethod === 'Cash') {

    output += line(
      `Received: Rs.${Number(
        order.amountReceived || 0
      ).toLocaleString()}`
    );


    output += line(
      `Change: Rs.${Number(
        order.change || 0
      ).toLocaleString()}`
    );
  }


  // ===================================================
  // NOTES
  // ===================================================

  if (order.orderNotes) {

    output += line(
      `Notes: ${order.orderNotes}`
    );
  }


  // ===================================================
  // FOOTER
  // ===================================================

  output += line(
    '------------------------------'
  );

  output += center(
    'Thank you!'
  );

  output += '\n';

  // Feed paper slightly
  output += '\n\n';

  // Cut paper
  output += GS + 'V' + '\x00';


  return Buffer.from(
    output,
    'utf8'
  );
}


// =====================================================
// BUILD KITCHEN TICKET
// =====================================================
// A kitchen ticket is deliberately different from the customer
// receipt: bigger item text, no prices/payment info, just what the
// kitchen needs to cook (order #, type, time, items, notes).

function buildKitchenTicket(order) {

  // kitchenColumns: 48 for 80mm paper (default), 32 for 58mm paper.
  // Set it in config.json if the kitchen printer is a different size.
  const cols = loadConfig().kitchenColumns;

  // Big text = double width + double height. Each big letter uses 2 columns.
  const BIG = GS + '!' + '\x11';
  const NORMAL = GS + '!' + '\x00';
  const bigCols = Math.floor(cols / 2);

  const rule = (ch) => line(ch.repeat(cols));

  let output = '';

  // Initialize printer
  output += ESC + '@';

  output += BIG + center(bold('KITCHEN')) + NORMAL;

  output += rule('=');

  output += BIG + bold(`ORDER # ${order.orderNumber || '-'}`) + '\n' + NORMAL;

  output += BIG + bold(String(order.orderType || '-').toUpperCase()) + '\n' + NORMAL;

  output += line(bold(`${order.date || ''} ${order.time || ''}`.trim()));

  if (order.customerName) {
    output += line(bold(`Customer: ${order.customerName}`));
  }

  output += rule('-');

  // Items in BIG text so they can be read from across the kitchen.
  for (const item of order.items || []) {

    const quantity = Number(item.quantity || 0);

    const prefix = `${quantity} x `;

    const itemLines = wrapText(item.name || '-', Math.max(bigCols - prefix.length, 8));

    output += BIG + bold(`${prefix}${itemLines[0]}`) + '\n' + NORMAL;

    for (let i = 1; i < itemLines.length; i++) {
      output += BIG + bold(`${' '.repeat(prefix.length)}${itemLines[i]}`) + '\n' + NORMAL;
    }

    output += '\n';
  }

  output += rule('-');

  if (order.orderNotes) {
    output += BIG + bold('NOTE:') + '\n' + NORMAL;
    for (const noteLine of wrapText(order.orderNotes, bigCols)) {
      output += BIG + bold(noteLine) + '\n' + NORMAL;
    }
    output += rule('-');
  }

  // Feed paper so the ticket is fully out before the cut
  output += '\n\n\n\n';

  // Cut paper
  output += GS + 'V' + '\x00';

  return Buffer.from(output, 'utf8');
}


// =====================================================
// SEND DATA TO PRINTER
// =====================================================

// Generic sender: works for any printer IP/port, so the same code
// path is reused for both the counter printer and the kitchen printer.
function sendToPrinterAt(ip, port, data, label = 'printer') {

  return new Promise(
    (resolve, reject) => {

      const socket =
        new net.Socket();


      socket.setTimeout(8000);


      socket.connect(
        port,
        ip,
        () => {

          console.log(
            `Connected to ${label} (${ip}:${port}).`
          );


          socket.write(
            data,
            () => {

              console.log(
                `Data sent to ${label}.`
              );

              socket.end();
            }
          );
        }
      );


      socket.on(
        'close',
        () => {

          console.log(
            `${label} connection closed.`
          );

          resolve();
        }
      );


      socket.on(
        'timeout',
        () => {

          socket.destroy();

          reject(
            new Error(
              `${label} connection timed out.`
            )
          );
        }
      );


      socket.on(
        'error',
        (error) => {

          reject(error);
        }
      );
    }
  );
}

// Send raw bytes to a USB printer installed in Windows (by its Windows name).
function sendRawToWindowsPrinter(name, data, label) {
  return new Promise((resolve, reject) => {
    const tmp = path.join(os.tmpdir(), `crust-print-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`);
    fs.writeFileSync(tmp, data);

    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'raw-print.ps1'), '-PrinterName', name, '-FilePath', tmp],
      { timeout: 15000, windowsHide: true },
      (error, stdout, stderr) => {
        fs.unlink(tmp, () => {});
        if (error) {
          return reject(new Error((String(stderr || stdout || '').trim()) || error.message));
        }
        console.log(`Data sent to ${label}.`);
        resolve();
      }
    );
  });
}

// One entry point for both kinds of printer.
function sendToTarget(target, data) {
  if (target.name) {
    return sendRawToWindowsPrinter(target.name, data, target.label);
  }
  return sendToPrinterAt(target.ip, target.port, data, target.label);
}

function sendToPrinter(data) {
  return sendToTarget(getCounterPrinter(), data);
}


// =====================================================
// TEST ENDPOINT
// =====================================================

app.get(
  '/',
  (req, res) => {

    res.json({

      success: true,

      message:
        'THE CRUST PIZZA Print Agent is running.',

      counterPrinter: getCounterPrinter(),

      kitchenMode: loadConfig().kitchenMode,

      kitchenPrinter: getKitchenPrinter()

    });
  }
);


// =====================================================
// PRINT RECEIPT
// =====================================================

app.post(
  '/print',
  async (req, res) => {

    try {

      const order =
        req.body?.order;


      if (!order) {

        return res.status(400).json({

          success: false,

          message:
            'No order data received.'

        });
      }


      console.log(
        'Printing order:',
        order.orderNumber
      );


      const receipt =
        buildReceipt(order);


      await sendToPrinter(
        receipt
      );


      return res.json({

        success: true,

        message:
          'Receipt printed successfully.'

      });

    } catch (error) {

      console.error(
        'PRINT ERROR:',
        error
      );


      return res.status(500).json({

        success: false,

        message:
          error.message ||
          'Could not print receipt.'

      });
    }
  }
);


// =====================================================
// PRINT KITCHEN TICKET (direct to the kitchen printer)
// =====================================================

app.post(
  '/print-kitchen',
  async (req, res) => {

    try {

      const order =
        req.body?.order;


      if (!order) {

        return res.status(400).json({

          success: false,

          message:
            'No order data received.'

        });
      }


      console.log(
        'Printing kitchen ticket for order:',
        order.orderNumber
      );


      const ticket =
        buildKitchenTicket(order);


      if (loadConfig().kitchenMode === 'off') {
        return res.json({
          success: true,
          message: 'Kitchen printing is turned off in config.json.'
        });
      }

      const kp = getKitchenPrinter();

      await sendToTarget(kp, ticket);


      return res.json({

        success: true,

        message:
          'Kitchen ticket printed successfully.'

      });

    } catch (error) {

      console.error(
        'KITCHEN PRINT ERROR:',
        error
      );


      return res.status(500).json({

        success: false,

        message:
          error.message ||
          'Could not print kitchen ticket.'

      });
    }
  }
);


// =====================================================
// SETUP HELPERS: check printers + test prints
// =====================================================

// List printers installed in Windows (names)
function listWindowsPrinters() {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-Command', '(Get-Printer).Name'],
      { timeout: 10000, windowsHide: true },
      (error, stdout) => {
        if (error) return resolve([]);
        resolve(String(stdout).split(/\r?\n/).map((x) => x.trim()).filter(Boolean));
      }
    );
  });
}

// Is a network printer reachable? (TCP connect, 2 seconds)
function checkNetworkPrinter(ip, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(2000);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
    socket.once('error', () => resolve(false));
    socket.connect(port, ip);
  });
}

async function checkTarget(target, installed) {
  if (target.name) return installed.includes(target.name);
  return checkNetworkPrinter(target.ip, target.port);
}

// Open http://127.0.0.1:3001/printers  -> names of printers installed in Windows
app.get('/printers', async (req, res) => {
  res.json({ printers: await listWindowsPrinters() });
});

// Open http://127.0.0.1:3001/check
app.get('/check', async (req, res) => {
  const cfg = loadConfig();
  const counter = getCounterPrinter();
  const kitchen = getKitchenPrinter();
  const installed = await listWindowsPrinters();
  res.json({
    kitchenMode: cfg.kitchenMode,
    installedPrinters: installed,
    counterPrinter: { ...counter, found: await checkTarget(counter, installed) },
    kitchenPrinter: {
      ...kitchen,
      found: cfg.kitchenMode === 'off' ? null : await checkTarget(kitchen, installed)
    }
  });
});

// Open http://127.0.0.1:3001/test-kitchen  or  /test-counter
function testSlip(title) {
  let out = ESC + '@';
  out += center(bold(title));
  out += line('--------------------------------');
  out += line('Test print OK');
  out += line(new Date().toLocaleString());
  out += '\n\n\n';
  out += GS + 'V' + '\x00';
  return Buffer.from(out, 'utf8');
}

app.get('/test-counter', async (req, res) => {
  try {
    const p = getCounterPrinter();
    await sendToTarget(p, testSlip('COUNTER PRINTER TEST'));
    res.json({ success: true, message: 'Test sent to ' + p.label });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/test-kitchen', async (req, res) => {
  try {
    const p = getKitchenPrinter();
    await sendToTarget(p, testSlip('KITCHEN PRINTER TEST'));
    res.json({ success: true, message: 'Test sent to ' + p.label });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});


// =====================================================
// START SERVER
// =====================================================

app.listen(
  PORT,
  '127.0.0.1',
  () => {

    console.log(
      '--------------------------------'
    );

    console.log(
      'THE CRUST PIZZA PRINT AGENT'
    );

    console.log(
      '--------------------------------'
    );

    console.log(
      `Agent: http://127.0.0.1:${PORT}`
    );

    console.log(
      `Counter Printer: ${getCounterPrinter().label}`
    );

    console.log(
      `Kitchen Printer: ${getKitchenPrinter().label}  (mode: ${loadConfig().kitchenMode})`
    );

    console.log(
      '--------------------------------'
    );

    console.log(
      'Print Agent is ready.'
    );
  }
);