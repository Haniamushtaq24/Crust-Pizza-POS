import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { supabase } from './lib/supabaseClient'

/* =========================================================
   PRINT AGENT
   The print-agent (print-agent/server.js) runs locally on the
   counter PC and talks directly to the network thermal printers
   over ESC/POS — no browser print dialog, no picking a printer.
   ========================================================= */
const PRINT_AGENT_URL = 'http://127.0.0.1:3001'

// Staff log in with a username or mobile number. Supabase Auth needs an email,
// so we quietly turn the username into an internal email (never shown/sent).
const STAFF_LOGIN_DOMAIN = 'staff.crustpizza.app'

const toLoginEmail = (input) => {
  const value = String(input || '').trim().toLowerCase().replace(/\s+/g, '')
  if (!value) return ''
  if (value.includes('@')) return value // admin/owner: normal email
  // mobile numbers: keep digits only (03001234567, +92300... -> digits)
  const looksLikePhone = /^[+\d-]+$/.test(value)
  const local = looksLikePhone ? value.replace(/\D/g, '') : value.replace(/[^a-z0-9._-]/g, '')
  return local ? `${local}@${STAFF_LOGIN_DOMAIN}` : ''
}

const staffLoginName = (email) => {
  const value = String(email || '')
  return value.endsWith(`@${STAFF_LOGIN_DOMAIN}`) ? value.slice(0, -(STAFF_LOGIN_DOMAIN.length + 1)) : value
}

// Month key used to restart order numbers from 1 every month
const monthKeyOf = (d) => `${d.getFullYear()}-${d.getMonth() + 1}`

// Fire-and-forget: sends the kitchen ticket straight to the kitchen
// printer via the print-agent. Never blocks or breaks checkout —
// if the print agent isn't running or the printer is offline, we
// just warn in the console so the cashier can still complete the sale.
async function sendKitchenTicketToPrinter(order) {
  try {
    const response = await fetch(`${PRINT_AGENT_URL}/print-kitchen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order }),
    })
    const result = await response.json().catch(() => null)
    if (!response.ok || !result?.success) {
      const message = result?.message || response.statusText || 'Unknown error'
      console.warn('Kitchen ticket auto-print failed:', message)
      return { ok: false, message }
    }
    return { ok: true, message: result.message }
  } catch (error) {
    console.warn('Kitchen ticket auto-print failed (is the print agent running?):', error.message)
    return { ok: false, message: 'Print agent is not running on this computer.' }
  }
}

/* =========================================================
   CRUST PIZZA MENU
   ========================================================= */

const initialMenuItems = [

  /* ================= PIZZA ================= */

  {
    id: 'pizza-crown-crust',
    name: 'Crown Crust Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 950 },
      { name: 'Medium 11"', price: 1600 },
      { name: 'Large 13"', price: 2000 },
      { name: 'X-Large 16"', price: 2600 },
    ],
  },
  {
    id: 'pizza-stuff-crust',
    name: 'Stuff Crust Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 950 },
      { name: 'Medium 11"', price: 1600 },
      { name: 'Large 13"', price: 2000 },
      { name: 'X-Large 16"', price: 2600 },
    ],
  },
  {
    id: 'pizza-behari-kabab',
    name: 'Behari Kabab Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 950 },
      { name: 'Medium 11"', price: 1600 },
      { name: 'Large 13"', price: 2000 },
      { name: 'X-Large 16"', price: 2600 },
    ],
  },
  {
    id: 'pizza-arabic-crust',
    name: 'Arabic Crust Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 950 },
      { name: 'Medium 11"', price: 1600 },
      { name: 'Large 13"', price: 2000 },
      { name: 'X-Large 16"', price: 2600 },
    ],
  },
  {
    id: 'pizza-tikka',
    name: 'Tikka Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 700 },
      { name: 'Medium 11"', price: 1200 },
      { name: 'Large 13"', price: 1550 },
      { name: 'X-Large 16"', price: 1950 },
    ],
  },
  {
    id: 'pizza-fajita',
    name: 'Fajita Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 700 },
      { name: 'Medium 11"', price: 1200 },
      { name: 'Large 13"', price: 1550 },
      { name: 'X-Large 16"', price: 1950 },
    ],
  },
  {
    id: 'pizza-supreme',
    name: 'Supreme Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 750 },
      { name: 'Medium 11"', price: 1250 },
      { name: 'Large 13"', price: 1600 },
      { name: 'X-Large 16"', price: 2050 },
    ],
  },
  {
    id: 'pizza-tandoori',
    name: 'Tandoori Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 700 },
      { name: 'Medium 11"', price: 1200 },
      { name: 'Large 13"', price: 1550 },
      { name: 'X-Large 16"', price: 1950 },
    ],
  },
  {
    id: 'pizza-grilled',
    name: 'Grilled Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 750 },
      { name: 'Medium 11"', price: 1250 },
      { name: 'Large 13"', price: 1550 },
      { name: 'X-Large 16"', price: 2000 },
    ],
  },
  {
    id: 'pizza-hot-spicy',
    name: 'Hot & Spicy Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 750 },
      { name: 'Medium 11"', price: 1250 },
      { name: 'Large 13"', price: 1600 },
      { name: 'X-Large 16"', price: 2000 },
    ],
  },
  {
    id: 'pizza-mushroom',
    name: 'Mushroom Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 750 },
      { name: 'Medium 11"', price: 1250 },
      { name: 'Large 13"', price: 1550 },
      { name: 'X-Large 16"', price: 2000 },
    ],
  },
  {
    id: 'pizza-vegetarian',
    name: 'Vegetarian Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 700 },
      { name: 'Medium 11"', price: 1200 },
      { name: 'Large 13"', price: 1550 },
      { name: 'X-Large 16"', price: 1900 },
    ],
  },
  {
    id: 'pizza-pepperoni-hut',
    name: 'Pepperoni Hut Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 750 },
      { name: 'Medium 11"', price: 1250 },
      { name: 'Large 13"', price: 1600 },
      { name: 'X-Large 16"', price: 2000 },
    ],
  },
  {
    id: 'pizza-four-season',
    name: 'Four Season Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 780 },
      { name: 'Medium 11"', price: 1250 },
      { name: 'Large 13"', price: 1600 },
      { name: 'X-Large 16"', price: 2100 },
    ],
  },
  {
    id: 'pizza-sausages',
    name: 'Sausages Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 750 },
      { name: 'Medium 11"', price: 1300 },
      { name: 'Large 13"', price: 1600 },
      { name: 'X-Large 16"', price: 2000 },
    ],
  },
  {
    id: 'pizza-chicken-liver',
    name: 'Chicken Liver Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 750 },
      { name: 'Medium 11"', price: 1300 },
      { name: 'Large 13"', price: 1600 },
      { name: 'X-Large 16"', price: 2050 },
    ],
  },
  {
    id: 'pizza-jalapeno',
    name: 'Jalapeno Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 750 },
      { name: 'Medium 11"', price: 1250 },
      { name: 'Large 13"', price: 1600 },
      { name: 'X-Large 16"', price: 2000 },
    ],
  },
  {
    id: 'pizza-malai-boti',
    name: 'Malai Boti Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 780 },
      { name: 'Medium 11"', price: 1450 },
      { name: 'Large 13"', price: 1800 },
      { name: 'X-Large 16"', price: 2300 },
    ],
  },
  {
    id: 'pizza-cheese-gold',
    name: 'Cheese Gold Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 780 },
      { name: 'Medium 11"', price: 1350 },
      { name: 'Large 13"', price: 1600 },
      { name: 'X-Large 16"', price: 2100 },
    ],
  },
  {
    id: 'pizza-crust-special',
    name: 'Crust Special Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 780 },
      { name: 'Medium 11"', price: 1350 },
      { name: 'Large 13"', price: 1650 },
      { name: 'X-Large 16"', price: 2100 },
    ],
  },
  {
    id: 'pizza-afghani',
    name: 'Afghani Pizza',
    category: 'Pizza',
    type: 'size',
    sizes: [
      { name: 'Small 7"', price: 780 },
      { name: 'Medium 11"', price: 1350 },
      { name: 'Large 13"', price: 1700 },
      { name: 'X-Large 16"', price: 2200 },
    ],
  },

  /* ================= BURGERS ================= */

  { id: 'burger-zinger', name: 'Zinger Burger', category: 'Burgers', price: 450 },
  { id: 'burger-zinger-cheese', name: 'Zinger Cheese Burger', category: 'Burgers', price: 480 },
  { id: 'burger-chicken', name: 'Chicken Burger', category: 'Burgers', price: 380 },
  { id: 'burger-chicken-cheese', name: 'Chicken Cheese Burger', category: 'Burgers', price: 400 },
  { id: 'burger-tower', name: 'Tower Burger', category: 'Burgers', price: 540 },
  { id: 'burger-double-masti', name: 'Double Masti Burger', category: 'Burgers', price: 600 },

  /* ================= PRATHA ROLLS ================= */

  { id: 'roll-arabian', name: 'Arabian Roll Pratha', category: 'Pratha Rolls', price: 350 },
  { id: 'roll-nuggets', name: 'Nuggets Roll Pratha', category: 'Pratha Rolls', price: 320 },
  { id: 'roll-seekh-kabab', name: 'Seekh Kabab Roll Pratha', category: 'Pratha Rolls', price: 350 },
  { id: 'roll-chicken', name: 'Chicken Roll Pratha', category: 'Pratha Rolls', price: 280 },
  { id: 'roll-zinger-cheese', name: 'Zinger Cheese Roll Pratha', category: 'Pratha Rolls', price: 380 },

  /* ================= SHAWARMA ================= */

  { id: 'shawarma-chicken', name: 'Chicken Shawarma', category: 'Shawarma', price: 250 },
  { id: 'shawarma-chicken-cheese', name: 'Chicken Cheese Shawarma', category: 'Shawarma', price: 280 },
  { id: 'shawarma-zinger', name: 'Zinger Shawarma', category: 'Shawarma', price: 350 },
  { id: 'shawarma-zinger-cheese', name: 'Zinger Cheese Shawarma', category: 'Shawarma', price: 380 },
  { id: 'shawarma-seekh', name: 'Seekh Kabab Shawarma', category: 'Shawarma', price: 350 },

  /* ================= AFGHANI WRAP ================= */

  { id: 'wrap-zinger', name: 'Zinger Afghani Wrap', category: 'Afghani Wrap', price: 500 },
  { id: 'wrap-seekh', name: 'Seekh Kabab Afghani Wrap', category: 'Afghani Wrap', price: 500 },
  { id: 'wrap-nuggets', name: 'Nuggets Afghani Wrap', category: 'Afghani Wrap', price: 500 },

  /* ================= PASTA ================= */

  {
    id: 'pasta-crunchy',
    name: 'Crunchy Pasta',
    category: 'Pasta',
    type: 'size',
    sizes: [
      { name: 'Medium', price: 800 },
      { name: 'Large', price: 1000 },
    ],
  },
  {
    id: 'pasta-creamy',
    name: 'Creamy Pasta',
    category: 'Pasta',
    type: 'size',
    sizes: [
      { name: 'Medium', price: 550 },
      { name: 'Large', price: 1050 },
    ],
  },

  /* ================= CHICKEN ================= */

  { id: 'nuggets-10', name: 'Chicken Nuggets - 10 Pieces', category: 'Chicken', price: 600 },
  { id: 'wings-10', name: 'Hot Wings - 10 Pieces', category: 'Chicken', price: 600 },
  { id: 'hotshots-10', name: 'Hot Shots - 10 Pieces', category: 'Chicken', price: 600 },
  { id: 'chicken-pcs-2', name: 'Chicken PCS - 2 Pieces', category: 'Chicken', price: 500 },

  /* ================= FRIES ================= */

  {
    id: 'fries',
    name: 'French Fries',
    category: 'Fries',
    type: 'size',
    sizes: [
      { name: 'Regular', price: 250 },
      { name: 'Large', price: 350 },
    ],
  },
  {
    id: 'loaded-fries',
    name: 'Loaded Fries',
    category: 'Fries',
    type: 'size',
    sizes: [
      { name: 'Regular', price: 500 },
      { name: 'Large', price: 900 },
    ],
  },

  /* ================= BEHARI ROLL ================= */

  {
    id: 'behari-roll',
    name: 'Behari Roll',
    category: 'Behari Roll',
    type: 'size',
    sizes: [
      { name: '01', price: 500 },
      { name: '02', price: 950 },
    ],
  },

  /* ================= DEALS ================= */

  { id: 'deal-d1', name: 'D1 - Double Masti + Regular Fries + NR Drink', category: 'Deals', price: 900 },
  { id: 'deal-d2', name: 'D2 - Zinger Burger + Regular Fries + NR Drink', category: 'Deals', price: 750 },
  { id: 'deal-d3', name: 'D3 - Tower Burger + Regular Fries + NR Drink', category: 'Deals', price: 850 },
  { id: 'deal-d4', name: 'D4 - Chicken Burger + Regular Fries + NR Drink', category: 'Deals', price: 680 },
  { id: 'deal-d5', name: 'D5 - Small Pizza + Zinger Burger + 500ml Drink', category: 'Deals', price: 1200 },
  { id: 'deal-d6', name: 'D6 - Zinger Burger + Regular Fries + Chicken PC + 500ml Drink', category: 'Deals', price: 980 },
  { id: 'deal-d7', name: 'D7 - 10 Hot Wings + Regular Fries + NR Drink', category: 'Deals', price: 900 },
  { id: 'deal-d8', name: 'D8 - Medium Pizza + 3 Zinger Burgers + 1L Drink', category: 'Deals', price: 2650 },
  { id: 'deal-d9', name: 'D9 - 2 Small Pizzas + 1L Drink', category: 'Deals', price: 1550 },
  { id: 'deal-d10', name: 'D10 - Large Pizza + 2 Zinger Burgers + 1.5L Drink', category: 'Deals', price: 2600 },
  { id: 'deal-d11', name: 'D11 - Medium Pizza + Small Pizza + 1L Drink', category: 'Deals', price: 1950 },
  { id: 'deal-d12', name: 'D12 - Medium Pizza + Chicken Roll + 1L Drink', category: 'Deals', price: 1550 },
  { id: 'deal-d13', name: 'D13 - Zinger Burger + Regular Fries + 1 PC + 1.5L Drink', category: 'Deals', price: 1300 },
  { id: 'deal-d14', name: 'D14 - 5 Zinger Burgers + 1.5L Drink', category: 'Deals', price: 2500 },
  { id: 'deal-d15', name: 'D15 - X-Large Pizza + 1.5L Drink', category: 'Deals', price: 2100 },
]

const initialCategories = [
  'Pizza',
  'Burgers',
  'Pratha Rolls',
  'Shawarma',
  'Afghani Wrap',
  'Pasta',
  'Chicken',
  'Fries',
  'Behari Roll',
  'Deals',
]

/* =========================================================
   APP
   ========================================================= */

function App() {

  /* ================= MENU ================= */

  const [menuItems, setMenuItems] = useState(initialMenuItems)
  const [categories, setCategories] = useState(initialCategories)

  /* ================= INVENTORY ================= */
  const [inventory, setInventory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('crustPizzaInventory') || '{}')
    } catch {
      return {}
    }
  })

  /* ================= EXPENSES ================= */
  const [expenses, setExpenses] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('crustPizzaExpenses') || '[]')
    } catch {
      return []
    }
  })

  /* ================= AUTH ================= */
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminLoggedIn, setAdminLoggedIn] = useState(false)
  const [authLoading, setAuthLoading] = useState(true)

  // Who is logged in and what are they allowed to do?
  // admin / manager = everything. Any other role (cashier etc.) = POS only.
  const [sessionEmail, setSessionEmail] = useState('')
  const [userRole, setUserRole] = useState(null)
  const [roleError, setRoleError] = useState('')
  const canManage = userRole === 'admin' || userRole === 'manager'

  /* ================= POS ================= */

  const [selectedCategory, setSelectedCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [orderType, setOrderType] = useState('Takeaway')
  const [cart, setCart] = useState([])
  const [discount, setDiscount] = useState(0)

  const [showCheckout, setShowCheckout] = useState(false)
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [orderNotes, setOrderNotes] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [customerHistory, setCustomerHistory] = useState(() => { try { return JSON.parse(localStorage.getItem('crustPizzaCustomerHistory') || '{}') } catch { return {} } })
  const [completedOrder, setCompletedOrder] = useState(null)

  // Guards against double taps / double clicks creating the same order twice.
  const [isSaving, setIsSaving] = useState(false)
  const savingRef = useRef(false)
  const kitchenPrintingRef = useRef(false)

  /* ================= ORDER HISTORY ================= */
  const [orderHistory, setOrderHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('crustPizzaOrderHistory') || '[]')
    } catch {
      return []
    }
  })
  const [orderMonth, setOrderMonth] = useState(() => localStorage.getItem('crustPizzaOrderMonth') || monthKeyOf(new Date()))
  const [nextOrderNumber, setNextOrderNumber] = useState(() => {
    // New month (or first run) -> start again from 1
    if (localStorage.getItem('crustPizzaOrderMonth') !== monthKeyOf(new Date())) return 1
    const saved = Number(localStorage.getItem('crustPizzaNextOrderNumber') || '1')
    return Number.isFinite(saved) && saved > 0 ? saved : 1
  })
  const [showOrderHistory, setShowOrderHistory] = useState(false)

  /* ================= DAY OPEN / CLOSE ================= */
  const [dayState, setDayState] = useState(() => {
    try { return JSON.parse(localStorage.getItem('crustPizzaDayState') || 'null') || { isOpen: false } } catch { return { isOpen: false } }
  })
  const [dayHistory, setDayHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('crustPizzaDayHistory') || '[]') } catch { return [] }
  })
  const [openingCash, setOpeningCash] = useState('')
  const [countedCash, setCountedCash] = useState('')
  const [showCloseDay, setShowCloseDay] = useState(false)
  const [showDayHistory, setShowDayHistory] = useState(false)

  useEffect(() => {
    localStorage.setItem('crustPizzaDayState', JSON.stringify(dayState))
  }, [dayState])

  useEffect(() => {
    localStorage.setItem('crustPizzaDayHistory', JSON.stringify(dayHistory))
  }, [dayHistory])

  const fmtRs = (n) => `Rs. ${Number(n || 0).toLocaleString()}`
  const fmtDayTime = (iso) => iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''

  const openDay = () => {
    const now = new Date()
    setDayState({
      isOpen: true,
      openedAt: now.toISOString(),
      dayKey: now.toISOString().slice(0, 10),
      openingCash: Number(openingCash || 0),
      startOrderNumber: nextOrderNumber,
    })
    setOpeningCash('')
  }

  const getDaySummary = () => {
    const start = Number(dayState.startOrderNumber || 0)
    const openedMs = dayState.openedAt ? new Date(dayState.openedAt).getTime() : 0
    const orders = orderHistory.filter((o) =>
      o.createdAt ? new Date(o.createdAt).getTime() >= openedMs : Number(o.orderNumber) >= start
    )
    const byPayment = {}
    orders.forEach((o) => {
      const method = o.paymentMethod === 'Other' ? 'Online' : (o.paymentMethod || 'Cash')
      byPayment[method] = (byPayment[method] || 0) + Number(o.total || 0)
    })
    const sales = orders.reduce((t, o) => t + Number(o.total || 0), 0)
    const discounts = orders.reduce((t, o) => t + Number(o.discount || 0), 0)
    const itemsSold = orders.reduce((t, o) => t + (o.items || []).reduce((q, i) => q + Number(i.quantity || 0), 0), 0)
    const dayExpenses = expenses
      .filter((e) => e.dateKey && e.dateKey >= (dayState.dayKey || ''))
      .reduce((t, e) => t + Number(e.amount || 0), 0)
    const cashSales = byPayment.Cash || 0
    const expectedCash = Number(dayState.openingCash || 0) + cashSales
    return { orders, byPayment, sales, discounts, itemsSold, dayExpenses, cashSales, expectedCash }
  }

  const closeDay = () => {
    if (cart.length > 0 && !window.confirm('There are items in the current order. Close the day anyway?')) return
    const s = getDaySummary()
    const counted = countedCash === '' ? null : Number(countedCash)
    const record = {
      id: Date.now(),
      dayKey: dayState.dayKey,
      openedAt: dayState.openedAt,
      closedAt: new Date().toISOString(),
      openingCash: Number(dayState.openingCash || 0),
      orders: s.orders.length,
      itemsSold: s.itemsSold,
      sales: s.sales,
      discounts: s.discounts,
      byPayment: s.byPayment,
      cashSales: s.cashSales,
      expenses: s.dayExpenses,
      expectedCash: s.expectedCash,
      countedCash: counted,
      difference: counted === null ? null : counted - s.expectedCash,
    }
    setDayHistory((current) => [record, ...current])
    setDayState({ isOpen: false })
    setShowCloseDay(false)
    setCountedCash('')
    setCart([])
    setDiscount(0)
  }

  const [paymentMethod, setPaymentMethod] = useState('Cash')
  const [amountReceived, setAmountReceived] = useState('')
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [dbLoading, setDbLoading] = useState(true)
  const [dbError, setDbError] = useState('')

  useEffect(() => {
    localStorage.setItem('crustPizzaOrderHistory', JSON.stringify(orderHistory))
  }, [orderHistory])

  useEffect(() => {
    localStorage.setItem('crustPizzaNextOrderNumber', String(nextOrderNumber))
  }, [nextOrderNumber])

  useEffect(() => {
    localStorage.setItem('crustPizzaOrderMonth', orderMonth)
  }, [orderMonth])

  useEffect(() => {
    if (!adminLoggedIn) {
      setDbLoading(false)
      return
    }

    const loadDatabase = async () => {
      setDbLoading(true)
      setDbError('')
      try {
        const [{ data: dbCategories, error: catError }, { data: dbItems, error: itemError }, { data: dbOrders, error: orderError }, { data: dbCustomers, error: customerError }, { data: dbInventory, error: inventoryError }, { data: dbExpenses, error: expenseError }] = await Promise.all([
          supabase.from('categories').select('id,name').order('id'),
          supabase.from('menu_items').select('id,external_id,name,category_id,icon,description,prices,active').eq('active', true).order('id'),
          supabase.from('orders').select('id,order_number,order_type,customer_phone,customer_name,delivery_address,order_notes,subtotal,discount,total,payment_method,amount_received,change_amount,created_at').order('created_at', { ascending: false }),
          supabase.from('customers').select('phone,name,address'),
          supabase.from('inventory').select('id,menu_item_id,track_stock,quantity,menu_items(external_id)'),
          supabase.from('expenses').select('id,expense_name,amount,note,expense_date,created_at').order('expense_date', { ascending: false })
        ])

        const firstError = catError || itemError || orderError || customerError || inventoryError || expenseError
        if (firstError) throw firstError

        const categoryRows = dbCategories || []
        const categoryMap = Object.fromEntries(categoryRows.map((c) => [c.id, c.name]))
        const loadedItems = (dbItems || []).map((row) => {
          const prices = row.prices && typeof row.prices === 'object' ? row.prices : {}
          const keys = Object.keys(prices)
          const isSize = keys.length > 1 || (keys.length === 1 && keys[0] !== 'Regular')
          return {
            id: row.external_id || String(row.id),
            dbId: row.id,
            name: row.name,
            category: categoryMap[row.category_id] || 'Uncategorized',
            type: isSize ? 'size' : 'single',
            ...(isSize ? { sizes: keys.map((key) => ({ name: key, price: Number(prices[key]) })) } : { price: Number(prices[keys[0]] || 0) }),
          }
        })
        if (loadedItems.length) setMenuItems(loadedItems)
        if (categoryRows.length) setCategories(categoryRows.map((c) => c.name))

        const dbCustomerMap = Object.fromEntries((dbCustomers || []).map((c) => [c.phone, { name: c.name || '', address: c.address || '' }]))
        setCustomerHistory((current) => ({ ...current, ...dbCustomerMap }))

        const loadedInventory = {}
        ;(dbInventory || []).forEach((row) => {
          const externalId = row.menu_items?.external_id
          if (externalId) loadedInventory[externalId] = { trackStock: Boolean(row.track_stock), stock: Number(row.quantity || 0), dbId: row.id, menuDbId: row.menu_item_id }
        })
        if (Object.keys(loadedInventory).length) setInventory((current) => ({ ...current, ...loadedInventory }))

        const loadedExpenses = (dbExpenses || []).map((e) => ({
          id: String(e.id), title: e.expense_name, category: 'General', amount: Number(e.amount || 0), note: e.note || '', date: e.expense_date ? new Date(`${e.expense_date}T12:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '', dateKey: e.expense_date
        }))
        if (loadedExpenses.length) setExpenses(loadedExpenses)

        const { data: dbStaff, error: staffError } = await supabase.from('staff_profiles').select('id,full_name,email,phone,role,active,created_at').order('created_at', { ascending: false })
        if (staffError) console.error('Staff profiles load failed:', staffError)
        else setStaffMembers(dbStaff || [])

        const itemLookup = Object.fromEntries((dbItems || []).map((i) => [i.id, i.external_id]))
        const orderIds = (dbOrders || []).map((o) => o.id)
        let dbOrderItems = []
        if (orderIds.length) {
          const { data, error } = await supabase.from('order_items').select('order_id,item_name,quantity,size,unit_price,total_price').in('order_id', orderIds)
          if (error) throw error
          dbOrderItems = data || []
        }
        const groupedItems = dbOrderItems.reduce((acc, item) => {
          ;(acc[item.order_id] ||= []).push({ cartId: `${item.order_id}-${item.item_name}-${item.size || ''}`, productId: '', name: item.item_name, price: Number(item.unit_price || 0), quantity: Number(item.quantity || 0), ...(item.size ? { size: item.size } : {}) })
          return acc
        }, {})
        const loadedOrders = (dbOrders || []).map((o) => {
          const d = new Date(o.created_at)
          return {
            dbId: o.id, createdAt: o.created_at, orderNumber: o.order_number, orderType: o.order_type, customerPhone: o.customer_phone || '', customerName: o.customer_name || '', deliveryAddress: o.delivery_address || '', orderNotes: o.order_notes || '', date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), dateKey: d.toISOString().slice(0,10), time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }), items: groupedItems[o.id] || [], subtotal: Number(o.subtotal || 0), discount: Number(o.discount || 0), total: Number(o.total || 0), paymentMethod: o.payment_method === 'Other' ? 'Online' : (o.payment_method || 'Cash'), amountReceived: Number(o.amount_received || 0), change: Number(o.change_amount || 0)
          }
        })
        if (loadedOrders.length) setOrderHistory(loadedOrders)
        // Order numbers restart from 1 every month: next = highest number of THIS month + 1
        const thisMonth = monthKeyOf(new Date())
        const maxThisMonth = loadedOrders.reduce(
          (max, o) => (o.createdAt && monthKeyOf(new Date(o.createdAt)) === thisMonth ? Math.max(max, Number(o.orderNumber) || 0) : max),
          0
        )
        setOrderMonth(thisMonth)
        setNextOrderNumber(maxThisMonth + 1)
      } catch (error) {
        console.error('Supabase load failed:', error)
        setDbError(error.message || 'Could not load data from Supabase.')
      } finally {
        setDbLoading(false)
      }
    }
    loadDatabase()
  }, [adminLoggedIn])

  /* ================= SUPABASE AUTH ================= */

  useEffect(() => {
    if (!sessionEmail) {
      setUserRole(null)
      return
    }

    let cancelled = false

    const loadRole = async () => {
      const { data, error } = await supabase
        .from('staff_profiles')
        .select('role,active')
        .ilike('email', sessionEmail)
        .maybeSingle()

      if (cancelled) return

      if (error) {
        console.error('Role check failed:', error)
        setRoleError(error.message || 'Role check failed')
        setUserRole('cashier') // fail safe: restricted
        return
      }

      setRoleError('')

      if (!data) {
        // A staff-style login (username/mobile) with no profile = removed staff.
        if (sessionEmail.toLowerCase().endsWith(`@${STAFF_LOGIN_DOMAIN}`)) {
          alert('This staff account no longer exists.')
          await supabase.auth.signOut()
          setUserRole(null)
          return
        }
        // Owner account (real email) without a staff profile = full access
        setUserRole('admin')
        return
      }

      if (data.active === false) {
        alert('This staff account is disabled.')
        await supabase.auth.signOut()
        setUserRole(null)
        return
      }

      setUserRole(String(data.role || 'cashier').toLowerCase())
    }

    loadRole()

    return () => { cancelled = true }
  }, [sessionEmail])

  useEffect(() => {
    let mounted = true

    const loadSession = async () => {
      const { data: { session }, error } = await supabase.auth.getSession()
      if (!mounted) return

      if (error) {
        console.error('Supabase session check failed:', error)
      }

      setAdminLoggedIn(Boolean(session?.user))
      setSessionEmail(session?.user?.email || '')
      setAuthLoading(false)
    }

    loadSession()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return
      setAdminLoggedIn(Boolean(session?.user))
      setSessionEmail(session?.user?.email || '')
      setAuthLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  /* ================= ADMIN ================= */

  const [adminSection, setAdminSection] = useState('menu')
  const [staffMembers, setStaffMembers] = useState([])
  const [staffName, setStaffName] = useState('')
  const [staffEmail, setStaffEmail] = useState('')
  const [staffPhone, setStaffPhone] = useState('')
  const [staffRole, setStaffRole] = useState('cashier')
  const [expenseTitle, setExpenseTitle] = useState('')
  const [expenseCategory, setExpenseCategory] = useState('General')
  const [expenseAmount, setExpenseAmount] = useState('')
  const [expenseNote, setExpenseNote] = useState('')

  /* ================= LOGIN ================= */

  const [loginUsername, setLoginUsername] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')

  /* ================= ADD ITEM ================= */

  const [newItemName, setNewItemName] = useState('')
  const [newItemCategory, setNewItemCategory] = useState('Pizza')
  const [newItemType, setNewItemType] = useState('single')
  const [newItemPrice, setNewItemPrice] = useState('')

  const [newItemSizes, setNewItemSizes] = useState([
    { name: '', price: '' },
  ])

  /* ================= EDIT ================= */

  const [editingItem, setEditingItem] = useState(null)

  /* =========================================================
     PHASE 2 — BUSINESS MANAGEMENT
     ========================================================= */

  const getInventoryInfo = (productId) => ({
    trackStock: Boolean(inventory[productId]?.trackStock),
    stock: Math.max(0, Number(inventory[productId]?.stock || 0)),
  })

  const updateInventory = async (productId, field, value) => {
    const next = {
      ...inventory[productId],
      trackStock: field === 'trackStock' ? Boolean(value) : Boolean(inventory[productId]?.trackStock),
      stock: field === 'stock' ? Math.max(0, Number(value || 0)) : Math.max(0, Number(inventory[productId]?.stock || 0)),
    }
    setInventory((current) => ({ ...current, [productId]: next }))
    try {
      const { data: itemRow, error: itemError } = await supabase.from('menu_items').select('id').eq('external_id', productId).single()
      if (itemError) throw itemError
      const { data: existing, error: existingError } = await supabase.from('inventory').select('id').eq('menu_item_id', itemRow.id).maybeSingle()
      if (existingError) throw existingError
      const payload = { menu_item_id: itemRow.id, track_stock: next.trackStock, quantity: next.stock, updated_at: new Date().toISOString() }
      if (existing?.id) await supabase.from('inventory').update(payload).eq('id', existing.id)
      else await supabase.from('inventory').insert(payload)
    } catch (error) { alert(`Inventory save failed: ${error.message}`) }
  }

  const addExpense = async () => {
    const amount = Number(expenseAmount || 0)
    if (!expenseTitle.trim() || amount <= 0) {
      alert('Please enter an expense title and a valid amount.')
      return
    }

    const now = new Date()
    const expense = {
      id: `expense-${Date.now()}`,
      title: expenseTitle.trim(),
      category: expenseCategory,
      amount,
      note: expenseNote.trim(),
      date: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      dateKey: now.toISOString().slice(0, 10),
    }

    try {
      const { data, error } = await supabase.from('expenses').insert({ expense_name: expense.title, amount: expense.amount, note: expense.note, expense_date: expense.dateKey }).select('id').single()
      if (error) throw error
      expense.id = String(data.id)
      setExpenses((current) => [expense, ...current])
    } catch (error) {
      alert(`Expense save failed: ${error.message}`)
      return
    }
    setExpenseTitle('')
    setExpenseAmount('')
    setExpenseNote('')
  }

  const addStaffMember = async () => {
    const name = staffName.trim()
    const email = toLoginEmail(staffEmail)
    if (!name || !email) {
      alert('Please enter staff name and a username or mobile number.')
      return
    }
    try {
      const { data, error } = await supabase.from('staff_profiles').insert({ full_name: name, email, phone: staffPhone.trim(), role: staffRole, active: true }).select('id,full_name,email,phone,role,active,created_at').single()
      if (error) throw error
      setStaffMembers((current) => [data, ...current])
      setStaffName('')
      setStaffEmail('')
      setStaffPhone('')
      setStaffRole('cashier')
      alert(
        `Staff added.\n\nNow create their login in Supabase:\nAuthentication -> Users -> Add user\nEmail: ${email}\nPassword: (choose one)\nTick "Auto Confirm User".\n\nThey will log in with: ${staffLoginName(email)}`
      )
    } catch (error) {
      alert(`Staff save failed: ${error.message}`)
    }
  }

  const deleteStaffMember = async (staff) => {
    if (sessionEmail && String(staff.email || '').toLowerCase() === sessionEmail.toLowerCase()) {
      alert('You cannot delete the account you are logged in with.')
      return
    }
    if (!window.confirm(
      `Delete ${staff.full_name}?\n\nIMPORTANT: also delete their login in Supabase (Authentication -> Users), otherwise a real-email account could still log in.\n\nTip: "Disable" is safer if you are unsure.`
    )) return
    try {
      const { error } = await supabase.from('staff_profiles').delete().eq('id', staff.id)
      if (error) throw error
      setStaffMembers((current) => current.filter((item) => item.id !== staff.id))
    } catch (error) {
      alert(`Staff delete failed: ${error.message}`)
    }
  }

  const toggleStaffStatus = async (staff) => {
    try {
      const { data, error } = await supabase.from('staff_profiles').update({ active: !staff.active }).eq('id', staff.id).select('id,full_name,email,phone,role,active,created_at').single()
      if (error) throw error
      setStaffMembers((current) => current.map((item) => item.id === staff.id ? data : item))
    } catch (error) {
      alert(`Staff update failed: ${error.message}`)
    }
  }

  const deleteExpense = async (id) => {
    if (!window.confirm('Delete this expense?')) return
    try {
      const { error } = await supabase.from('expenses').delete().eq('id', id)
      if (error) throw error
      setExpenses((current) => current.filter((expense) => expense.id !== id))
    } catch (error) { alert(`Expense delete failed: ${error.message}`) }
  }

  const parseOrderDate = (order) => {
    if (order.dateKey) return new Date(`${order.dateKey}T12:00:00`)
    const parsed = new Date(`${order.date} ${order.time || ''}`)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }

  const todayKey = new Date().toISOString().slice(0, 10)
  const monthKey = todayKey.slice(0, 7)

  const businessReport = useMemo(() => {
    const todayOrders = orderHistory.filter((order) => {
      const parsed = parseOrderDate(order)
      return parsed && parsed.toISOString().slice(0, 10) === todayKey
    })
    const monthOrders = orderHistory.filter((order) => {
      const parsed = parseOrderDate(order)
      return parsed && parsed.toISOString().slice(0, 7) === monthKey
    })

    const sales = (orders) => orders.reduce((sum, order) => sum + Number(order.total || 0), 0)
    const discounts = (orders) => orders.reduce((sum, order) => sum + Number(order.discount || 0), 0)
    const payments = (orders) => orders.reduce((result, order) => {
      const method = order.paymentMethod === 'Other' ? 'Online' : (order.paymentMethod || 'Online')
      result[method] = (result[method] || 0) + Number(order.total || 0)
      return result
    }, {})
    const bestSellers = (orders) => {
      const map = {}
      orders.forEach((order) => {
        ;(order.items || []).forEach((item) => {
          map[item.name] = (map[item.name] || 0) + Number(item.quantity || 0)
        })
      })
      return Object.entries(map)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
    }

    const todayExpenses = expenses.filter((expense) => expense.dateKey === todayKey)
    const monthExpenses = expenses.filter((expense) => expense.dateKey?.slice(0, 7) === monthKey)

    return {
      todayOrders,
      monthOrders,
      todaySales: sales(todayOrders),
      monthSales: sales(monthOrders),
      todayDiscounts: discounts(todayOrders),
      monthDiscounts: discounts(monthOrders),
      todayPayments: payments(todayOrders),
      monthPayments: payments(monthOrders),
      todayBestSellers: bestSellers(todayOrders),
      monthBestSellers: bestSellers(monthOrders),
      todayExpenses: todayExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0),
      monthExpenses: monthExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    }
  }, [orderHistory, expenses, todayKey, monthKey])

  const allTimeSales = orderHistory.reduce((sum, order) => sum + Number(order.total || 0), 0)
  const allTimeExpenses = expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0)

  /* =========================================================
     FILTER PRODUCTS
     ========================================================= */

  const filteredProducts = useMemo(() => {

    return menuItems.filter((product) => {

      const matchesCategory =
        selectedCategory === 'All' ||
        product.category === selectedCategory

      const matchesSearch =
        product.name
          .toLowerCase()
          .includes(search.toLowerCase())

      return matchesCategory && matchesSearch

    })

  }, [menuItems, selectedCategory, search])

  /* =========================================================
     ICON
     ========================================================= */

  const getIcon = (category) => {

    const icons = {
      Pizza: '🍕',
      Burgers: '🍔',
      'Pratha Rolls': '🌯',
      Shawarma: '🥙',
      'Afghani Wrap': '🌯',
      Pasta: '🍝',
      Chicken: '🍗',
      Fries: '🍟',
      'Behari Roll': '🌯',
      Deals: '🎁',
    }

    return icons[category] || '🍽️'
  }

  /* =========================================================
     ADD TO CART
     ========================================================= */

  const addToCart = (product, selectedSize = null) => {

    const stockInfo = getInventoryInfo(product.id)
    if (stockInfo.trackStock && stockInfo.stock <= 0) {
      alert(`${product.name} is out of stock.`)
      return
    }

    const cartId = selectedSize
      ? `${product.id}-${selectedSize.name}`
      : product.id

    const price = selectedSize
      ? Number(selectedSize.price)
      : Number(product.price)

    const name = selectedSize
      ? `${product.name} (${selectedSize.name})`
      : product.name

    setCart((currentCart) => {

      const existing = currentCart.find(
        (item) => item.cartId === cartId
      )

      if (existing) {
        if (stockInfo.trackStock && existing.quantity >= stockInfo.stock) {
          alert(`Only ${stockInfo.stock} unit(s) of ${product.name} available.`)
          return currentCart
        }

        return currentCart.map((item) =>
          item.cartId === cartId
            ? {
                ...item,
                quantity: item.quantity + 1,
              }
            : item
        )

      }

      return [
        ...currentCart,
        {
          cartId,
          productId: product.id,
          name,
          price,
          quantity: 1,
        },
      ]

    })

    setSelectedProduct(null)
  }

  const handleProductClick = (product) => {

    if (product.type === 'size') {
      setSelectedProduct(product)
    } else {
      addToCart(product)
    }

  }

  /* =========================================================
     QUANTITY
     ========================================================= */

  const increaseQuantity = (cartId) => {

    setCart((currentCart) =>
      currentCart.map((item) =>
        item.cartId === cartId
          ? {
              ...item,
              quantity: item.quantity + 1,
            }
          : item
      )
    )

  }

  const decreaseQuantity = (cartId) => {

    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.cartId === cartId
            ? {
                ...item,
                quantity: item.quantity - 1,
              }
            : item
        )
        .filter((item) => item.quantity > 0)
    )

  }

  /* =========================================================
     BILL
     ========================================================= */

  const subtotal = cart.reduce(
    (total, item) =>
      total + item.price * item.quantity,
    0
  )

  const total = Math.max(
    subtotal - Number(discount || 0),
    0
  )

  const change =
    Number(amountReceived || 0) - total

  /* =========================================================
     CHECKOUT
     ========================================================= */

  const openCheckout = () => {

    if (!dayState.isOpen) {
      alert('Please open the day first.')
      return
    }

    if (cart.length === 0) {
      alert('Please add an item to the order first.')
      return
    }

    setAmountReceived('')
    setShowCheckout(true)

  }

  const completeOrder = async () => {
    // Already saving an order? Ignore extra taps/clicks.
    if (savingRef.current) return

    if (paymentMethod === 'Cash' && Number(amountReceived || 0) < total) {
      alert('Amount received is less than the total.')
      return
    }

    savingRef.current = true
    setIsSaving(true)

    const now = new Date()
    const monthKeyNow = monthKeyOf(now)
    // First order of a new month is always number 1
    const numberToUse = orderMonth === monthKeyNow ? nextOrderNumber : 1
    const order = {
      orderNumber: numberToUse,
      createdAt: now.toISOString(),
      customerPhone,
      customerName,
      deliveryAddress,
      orderNotes,
      orderType,
      date: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      dateKey: now.toISOString().slice(0, 10),
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      items: cart.map((item) => ({ ...item })),
      subtotal,
      discount: Number(discount || 0),
      total,
      paymentMethod,
      amountReceived: paymentMethod === 'Cash' ? Number(amountReceived || 0) : total,
      change: paymentMethod === 'Cash'
        ? Math.max(Number(amountReceived || 0) - total, 0)
        : 0,
    }

    try {
      const externalIds = [...new Set(cart.map((item) => item.productId))]

      // Customer save + menu lookup run at the SAME time (saves one network round-trip)
      const customerPromise = customerPhone.trim()
        ? supabase.from('customers').upsert({ phone: customerPhone.trim(), name: customerName.trim(), address: deliveryAddress.trim(), updated_at: new Date().toISOString() }, { onConflict: 'phone' }).select('id').single()
        : Promise.resolve({ data: null, error: null })
      const menuPromise = externalIds.length
        ? supabase.from('menu_items').select('id,external_id').in('external_id', externalIds)
        : Promise.resolve({ data: [], error: null })
      const [customerResult, menuResult] = await Promise.all([customerPromise, menuPromise])
      if (customerResult.error) throw customerResult.error
      if (menuResult.error) throw menuResult.error
      const customerId = customerResult.data?.id || null
      const dbItemRows = {}
      ;(menuResult.data || []).forEach((r) => { dbItemRows[r.external_id] = r.id })
      const { data: savedOrder, error: orderError } = await supabase.from('orders').insert({ order_number: order.orderNumber, order_type: order.orderType, customer_id: customerId, customer_phone: order.customerPhone, customer_name: order.customerName, delivery_address: order.deliveryAddress, order_notes: order.orderNotes, subtotal: order.subtotal, discount: order.discount, total: order.total, payment_method: order.paymentMethod, amount_received: order.amountReceived, change_amount: order.change }).select('id,created_at').single()
      if (orderError) throw orderError
      const orderItemRows = cart.map((item) => {
        const sizeMatch = item.name.match(/^(.*) \((.*)\)$/)
        return { order_id: savedOrder.id, menu_item_id: dbItemRows[item.productId] || null, item_name: sizeMatch ? sizeMatch[1] : item.name, quantity: item.quantity, size: sizeMatch ? sizeMatch[2] : null, unit_price: item.price, total_price: item.price * item.quantity }
      })
      if (orderItemRows.length) {
        const { error } = await supabase.from('order_items').insert(orderItemRows)
        if (error) throw error
      }
      setCompletedOrder({ ...order, dbId: savedOrder.id })
      setOrderHistory((currentHistory) => [{ ...order, dbId: savedOrder.id }, ...currentHistory])

      // Order confirmed: automatically send the kitchen ticket straight
      // to the kitchen printer (separate from the customer receipt,
      // which is still printed manually via the "PRINT RECEIPT" button).
      sendKitchenTicketToPrinter({ ...order, dbId: savedOrder.id })
      const updatedInventory = { ...inventory }
      const stockByMenuId = {}
      for (const item of cart) {
        const info = updatedInventory[item.productId]
        if (info?.trackStock) {
          const newStock = Math.max(0, Number(info.stock || 0) - Number(item.quantity || 0))
          updatedInventory[item.productId] = { ...info, stock: newStock }
          const menuId = dbItemRows[item.productId]
          if (menuId) stockByMenuId[menuId] = newStock
        }
      }
      setInventory(updatedInventory)

      // Stock is saved in the background so the cashier does not have to wait for it
      Promise.all(
        Object.entries(stockByMenuId).map(([menuId, quantity]) =>
          supabase.from('inventory').upsert(
            { menu_item_id: menuId, track_stock: true, quantity, updated_at: new Date().toISOString() },
            { onConflict: 'menu_item_id' }
          )
        )
      ).catch((error) => console.error('Stock update failed:', error))
      if (customerPhone.trim()) {
        const updatedCustomers = { ...customerHistory, [customerPhone.trim()]: { name: customerName.trim(), address: deliveryAddress.trim() } }
        setCustomerHistory(updatedCustomers)
        localStorage.setItem('crustPizzaCustomerHistory', JSON.stringify(updatedCustomers))
      }
      setOrderMonth(monthKeyNow)
      setNextOrderNumber(numberToUse + 1)
      setCart([])
      setDiscount(0)
      setAmountReceived('')
      setOrderNotes('')
      setCustomerPhone('')
      setCustomerName('')
      setDeliveryAddress('')
      setShowCheckout(false)
    } catch (error) {
      console.error('Order save failed:', error)
      alert(`Could not save order: ${error.message}`)
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  const printReceipt = () => {
    document.body.classList.remove('print-kitchen')
    window.print()
  }

  // Browser print (uses the Windows default printer). Only used as a
  // fallback when the print agent / kitchen printer is not reachable.
  const printKitchenViaBrowser = () => {
    document.body.classList.add('print-kitchen')

    const cleanup = () => {
      document.body.classList.remove('print-kitchen')
      window.removeEventListener('afterprint', cleanup)
    }

    window.addEventListener('afterprint', cleanup)

    setTimeout(() => {
      window.print()
      cleanup()
    }, 150)
  }

  // PRINT KITCHEN button: send the ticket to the KITCHEN printer through
  // the print agent (same path as the automatic ticket).
  const printKitchenTicket = async () => {
    if (!completedOrder) return
    if (kitchenPrintingRef.current) return

    kitchenPrintingRef.current = true
    let result
    try {
      result = await sendKitchenTicketToPrinter(completedOrder)
    } finally {
      // short pause so a quick double tap can't print two tickets
      setTimeout(() => { kitchenPrintingRef.current = false }, 1500)
    }

    if (result.ok) return

    const useBrowser = window.confirm(
      `Kitchen printer par print nahi hua.\n\n${result.message}\n\nBrowser se (default printer par) print karein?`
    )

    if (useBrowser) printKitchenViaBrowser()
  }

  const startNewOrder = () => {
    setCompletedOrder(null)
    setCart([])
    setDiscount(0)
    setAmountReceived('')
    setPaymentMethod('Cash')
  }

  const clearOrderHistory = () => {
    if (orderHistory.length === 0) return
    if (window.confirm('Are you sure you want to clear all order history?')) {
      setOrderHistory([])
    }
  }

  const reprintHistoryOrder = (order) => {
    setCompletedOrder(order)
    setShowOrderHistory(false)
  }


  /* =========================================================
     ADMIN LOGIN
     ========================================================= */

  const openAdmin = () => {

    if (adminLoggedIn && !canManage) return

    setIsAdmin(true)

    if (!adminLoggedIn) {
      setLoginUsername('')
      setLoginPassword('')
      setLoginError('')
    }

  }

  const handleAdminLogin = async () => {

    setLoginError('')

    const email = toLoginEmail(loginUsername)

    if (!email || !loginPassword) {
      setLoginError('Please enter your email / username / mobile number and password.')
      return
    }

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: loginPassword,
      })

      if (error) throw error

      setAdminLoggedIn(true)
      setLoginError('')
      setLoginPassword('')
      setAdminSection('menu')
    } catch (error) {
      console.error('Admin login failed:', error)
      setLoginError('Incorrect username/email or password.')
    }
  }

  const logoutAdmin = async () => {

    const { error } = await supabase.auth.signOut()

    if (error) {
      console.error('Admin logout failed:', error)
    }

    setAdminLoggedIn(false)
    setIsAdmin(false)
    setLoginUsername('')
    setLoginPassword('')
    setLoginError('')
  }

  /* =========================================================
     DELETE ITEM
     ========================================================= */

  const deleteItem = async (id) => {

    const item = menuItems.find(
      (product) => product.id === id
    )

    if (!item) return

    const confirmed = window.confirm(
      `Are you sure you want to delete "${item.name}"?`
    )

    if (!confirmed) return

    try {
      const { error } = await supabase.from('menu_items').update({ active: false, updated_at: new Date().toISOString() }).eq('external_id', id)
      if (error) throw error
      setMenuItems((currentItems) => currentItems.filter((product) => product.id !== id))
    } catch (error) { alert(`Delete failed: ${error.message}`) }

  }

  /* =========================================================
     EDIT ITEM
     ========================================================= */

  const startEditItem = (item) => {

    setEditingItem({
      ...item,
      sizes: item.sizes
        ? item.sizes.map((size) => ({
            name: size.name,
            price: size.price,
          }))
        : undefined,
    })

  }

  const saveEditedItem = async () => {
    if (!editingItem.name.trim()) return alert('Please enter item name.')
    if (!editingItem.category) return alert('Please select category.')
    if (editingItem.type === 'size') {
      if (!editingItem.sizes?.length) return alert('Please add at least one size.')
      if (editingItem.sizes.some((size) => !size.name.trim() || Number(size.price) <= 0)) return alert('Please enter valid size names and prices.')
    } else if (Number(editingItem.price) <= 0) return alert('Please enter a valid price.')
    const prices = editingItem.type === 'size'
      ? Object.fromEntries(editingItem.sizes.map((size) => [size.name.trim(), Number(size.price)]))
      : { Regular: Number(editingItem.price) }
    try {
      const { data: cat, error: catError } = await supabase.from('categories').select('id').eq('name', editingItem.category).single()
      if (catError) throw catError
      const { error } = await supabase.from('menu_items').update({ name: editingItem.name.trim(), category_id: cat.id, prices, updated_at: new Date().toISOString() }).eq('external_id', editingItem.id)
      if (error) throw error
      const updated = { ...editingItem, name: editingItem.name.trim(), category: editingItem.category, prices, ...(editingItem.type === 'size' ? { sizes: editingItem.sizes.map((s) => ({ name: s.name.trim(), price: Number(s.price) })) } : { price: Number(editingItem.price), type: 'single' }) }
      setMenuItems((currentItems) => currentItems.map((item) => item.id === editingItem.id ? updated : item))
      setEditingItem(null)
      alert('Item updated successfully.')
    } catch (error) { alert(`Update failed: ${error.message}`) }
  }

  /* =========================================================
     ADD NEW SIZE
     ========================================================= */

  const addNewSizeField = () => {

    setNewItemSizes((current) => [
      ...current,
      {
        name: '',
        price: '',
      },
    ])

  }

  const removeNewSizeField = (index) => {

    setNewItemSizes((current) =>
      current.filter(
        (_, sizeIndex) => sizeIndex !== index
      )
    )

  }

  const updateNewSize = (index, field, value) => {

    setNewItemSizes((current) =>
      current.map((size, sizeIndex) =>
        sizeIndex === index
          ? {
              ...size,
              [field]: value,
            }
          : size
      )
    )

  }

  /* =========================================================
     ADD NEW ITEM
     ========================================================= */

  const addNewItem = async () => {
    if (!newItemName.trim()) return alert('Please enter item name.')
    if (!newItemCategory) return alert('Please select category.')
    if (newItemType === 'single') {
      if (!newItemPrice || Number(newItemPrice) <= 0) return alert('Please enter a valid price.')
    } else {
      if (!newItemSizes.length || newItemSizes.some((size) => !size.name.trim() || Number(size.price) <= 0)) return alert('Please enter a name and valid price for every size.')
    }
    const externalId = `item-${crypto.randomUUID()}`
    const prices = newItemType === 'single' ? { Regular: Number(newItemPrice) } : Object.fromEntries(newItemSizes.map((size) => [size.name.trim(), Number(size.price)]))
    try {
      const { data: cat, error: catError } = await supabase.from('categories').select('id').eq('name', newItemCategory).single()
      if (catError) throw catError
      const { error } = await supabase.from('menu_items').insert({ external_id: externalId, name: newItemName.trim(), category_id: cat.id, icon: getIcon(newItemCategory), prices, active: true })
      if (error) throw error
      const newItem = newItemType === 'single'
        ? { id: externalId, name: newItemName.trim(), category: newItemCategory, type: 'single', price: Number(newItemPrice) }
        : { id: externalId, name: newItemName.trim(), category: newItemCategory, type: 'size', sizes: newItemSizes.map((s) => ({ name: s.name.trim(), price: Number(s.price) })) }
      setMenuItems((currentItems) => [...currentItems, newItem])
      setNewItemName(''); setNewItemPrice(''); setNewItemType('single'); setNewItemSizes([{ name: '', price: '' }])
      alert('Item added successfully.')
    } catch (error) { alert(`Item add failed: ${error.message}`) }
  }

  /* =========================================================
     CATEGORY
     ========================================================= */

  const addCategory = async () => {
    const categoryName = window.prompt('Enter the new category name:')
    if (!categoryName) return
    const cleanName = categoryName.trim()
    if (!cleanName) return
    if (categories.some((category) => category.toLowerCase() === cleanName.toLowerCase())) return alert('This category already exists.')
    try {
      const { error } = await supabase.from('categories').insert({ name: cleanName })
      if (error) throw error
      setCategories((currentCategories) => [...currentCategories, cleanName])
      setNewItemCategory(cleanName)
      alert('Category added successfully.')
    } catch (error) { alert(`Category add failed: ${error.message}`) }
  }

  const deleteCategory = async (category) => {
    const itemsInCategory = menuItems.filter((item) => item.category === category)
    if (itemsInCategory.length > 0) return alert(`Cannot delete "${category}" because it still contains ${itemsInCategory.length} item(s).`)
    if (!window.confirm(`Delete category "${category}"?`)) return
    try {
      const { error } = await supabase.from('categories').delete().eq('name', category)
      if (error) throw error
      setCategories((currentCategories) => currentCategories.filter((item) => item !== category))
      if (newItemCategory === category) setNewItemCategory(categories.find((c) => c !== category) || '')
    } catch (error) { alert(`Category delete failed: ${error.message}`) }
  }

  /* =========================================================
     ADMIN LOGIN SCREEN
     ========================================================= */

  if (authLoading) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <div className="login-logo">
            CRUST <span>PIZZA</span>
          </div>
          <h1>Checking Login...</h1>
          <p>Please wait...</p>
        </div>
      </div>
    )
  }

  if (!adminLoggedIn) {

    return (

      <div className="admin-login-page">

        <div className="admin-login-card">

          <div className="login-logo">
            CRUST <span>PIZZA</span>
          </div>

          <h1>Restaurant Login</h1>

          <p>
            Sign in to access the restaurant POS
          </p>

          <label>
            Email, Username or Mobile Number
          </label>

          <input
            type="text"
            value={loginUsername}
            onChange={(e) =>
              setLoginUsername(e.target.value)
            }
            placeholder="Email / username / mobile number"
            autoComplete="username"
          />

          <label>
            Password
          </label>

          <input
            type="password"
            value={loginPassword}
            onChange={(e) =>
              setLoginPassword(e.target.value)
            }
            placeholder="Enter password"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleAdminLogin()
              }
            }}
          />

          {loginError && (

            <div className="login-error">
              {loginError}
            </div>

          )}

          <button
            className="login-button"
            onClick={handleAdminLogin}
            disabled={!loginUsername.trim() || !loginPassword}
          >
            LOGIN
          </button>

        </div>

      </div>

    )

  }

  /* =========================================================
     ADMIN PANEL
     ========================================================= */

  if (isAdmin && adminLoggedIn && canManage) {

    return (

      <div className="admin-panel">

        <div className="admin-header">

          <div>

            <div className="admin-brand">
              CRUST <span>PIZZA</span>
            </div>

            <h1>
              Admin Dashboard
            </h1>

            <p>
              Manage your restaurant menu
            </p>

          </div>

          <div className="admin-header-actions">

            <button
              className="admin-back-button"
              onClick={() => setIsAdmin(false)}
            >
              ← POS
            </button>

            <button
              className="logout-button"
              onClick={logoutAdmin}
            >
              Logout
            </button>

          </div>

        </div>


        {/* ================= ADMIN NAV ================= */}

        <div className="admin-navigation">

          <button
            className={
              adminSection === 'menu'
                ? 'admin-nav active'
                : 'admin-nav'
            }
            onClick={() =>
              setAdminSection('menu')
            }
          >
            🍕 Menu
          </button>

          <button
            className={
              adminSection === 'add'
                ? 'admin-nav active'
                : 'admin-nav'
            }
            onClick={() =>
              setAdminSection('add')
            }
          >
            ➕ Add Item
          </button>

          <button
            className={adminSection === 'dashboard' ? 'admin-nav active' : 'admin-nav'}
            onClick={() => setAdminSection('dashboard')}
          >
            📊 Dashboard
          </button>

          <button
            className={adminSection === 'inventory' ? 'admin-nav active' : 'admin-nav'}
            onClick={() => setAdminSection('inventory')}
          >
            📦 Inventory
          </button>

          <button
            className={adminSection === 'expenses' ? 'admin-nav active' : 'admin-nav'}
            onClick={() => setAdminSection('expenses')}
          >
            💸 Expenses
          </button>

          <button
            className={adminSection === 'reports' ? 'admin-nav active' : 'admin-nav'}
            onClick={() => setAdminSection('reports')}
          >
            📈 Reports
          </button>

          <button
            className={adminSection === 'staff' ? 'admin-nav active' : 'admin-nav'}
            onClick={() => setAdminSection('staff')}
          >
            👥 Staff
          </button>

          <button
            className={
              adminSection === 'categories'
                ? 'admin-nav active'
                : 'admin-nav'
            }
            onClick={() =>
              setAdminSection('categories')
            }
          >
            📂 Categories
          </button>

        </div>


        {/* ================= BUSINESS DASHBOARD ================= */}

        {adminSection === 'dashboard' && (
          <div className="admin-content">
            <div className="admin-section-title">
              <div>
                <h2>Business Dashboard</h2>
                <p>Quick view of today's and this month's restaurant performance.</p>
              </div>
            </div>

            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:'14px'}}>
              {[
                ['Today Sales', `Rs. ${businessReport.todaySales.toLocaleString()}`, '🧾'],
                ['Today Orders', businessReport.todayOrders.length, '🍽️'],
                ['Today Expenses', `Rs. ${businessReport.todayExpenses.toLocaleString()}`, '💸'],
                ['Today Net', `Rs. ${(businessReport.todaySales-businessReport.todayExpenses).toLocaleString()}`, '💰'],
                ['Month Sales', `Rs. ${businessReport.monthSales.toLocaleString()}`, '📅'],
                ['Month Orders', businessReport.monthOrders.length, '📦'],
                ['Month Expenses', `Rs. ${businessReport.monthExpenses.toLocaleString()}`, '💳'],
                ['Month Net', `Rs. ${(businessReport.monthSales-businessReport.monthExpenses).toLocaleString()}`, '📈'],
              ].map(([label,value,icon]) => (
                <div key={label} style={{background:'#fff',border:'1px solid #e8e8e8',borderRadius:'16px',padding:'18px',boxShadow:'0 8px 24px rgba(0,0,0,0.05)'}}>
                  <div style={{fontSize:'24px'}}>{icon}</div>
                  <div style={{fontSize:'12px',fontWeight:'800',color:'#777',marginTop:'8px'}}>{label.toUpperCase()}</div>
                  <div style={{fontSize:'24px',fontWeight:'900',marginTop:'5px'}}>{value}</div>
                </div>
              ))}
            </div>

            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:'16px',marginTop:'20px'}}>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'16px',padding:'18px'}}>
                <h3 style={{marginTop:0}}>Today's Payments</h3>
                {Object.keys(businessReport.todayPayments).length === 0 ? <p style={{color:'#777'}}>No sales today.</p> : Object.entries(businessReport.todayPayments).map(([method,value]) => <div key={method} style={{display:'flex',justifyContent:'space-between',padding:'9px 0',borderBottom:'1px solid #eee'}}><span>{method}</span><strong>Rs. {value.toLocaleString()}</strong></div>)}
              </div>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'16px',padding:'18px'}}>
                <h3 style={{marginTop:0}}>Top Items This Month</h3>
                {businessReport.monthBestSellers.length === 0 ? <p style={{color:'#777'}}>No sales yet.</p> : businessReport.monthBestSellers.slice(0,5).map(([name,qty],index) => <div key={name} style={{display:'flex',justifyContent:'space-between',padding:'9px 0',borderBottom:'1px solid #eee'}}><span>{index+1}. {name}</span><strong>{qty} sold</strong></div>)}
              </div>
            </div>
          </div>
        )}

        {/* ================= INVENTORY ================= */}

        {adminSection === 'inventory' && (
          <div className="admin-content">
            <div className="admin-section-title">
              <div>
                <h2>Inventory / Stock</h2>
                <p>Turn stock tracking on for items you want the POS to count automatically.</p>
              </div>
              <strong>{menuItems.length} Menu Items</strong>
            </div>

            <div style={{background:'#fff4f4',border:'1px solid #ffd4d4',borderRadius:'14px',padding:'14px 16px',marginBottom:'16px'}}>
              <strong>How it works:</strong> when stock tracking is ON, the POS prevents selling beyond available stock and deducts the sold quantity after an order is completed.
            </div>

            <div style={{display:'grid',gap:'10px'}}>
              {menuItems.map((item) => {
                const info = getInventoryInfo(item.id)
                return (
                  <div key={item.id} style={{display:'grid',gridTemplateColumns:'1fr 150px 130px',alignItems:'center',gap:'14px',background:'#fff',border:'1px solid #eee',borderRadius:'14px',padding:'14px 16px'}}>
                    <div>
                      <strong>{item.name}</strong>
                      <div style={{fontSize:'12px',color:'#777',marginTop:'3px'}}>{item.category}</div>
                    </div>
                    <label style={{display:'flex',alignItems:'center',gap:'8px',fontSize:'13px',fontWeight:'700'}}>
                      <input type="checkbox" checked={info.trackStock} onChange={(e)=>updateInventory(item.id,'trackStock',e.target.checked)} /> Track stock
                    </label>
                    <input type="number" min="0" value={info.stock} disabled={!info.trackStock} onChange={(e)=>updateInventory(item.id,'stock',e.target.value)} placeholder="Stock" style={{padding:'10px',border:'1px solid #ddd',borderRadius:'9px',fontWeight:'700',opacity:info.trackStock?1:0.5}} />
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ================= EXPENSES ================= */}

        {adminSection === 'expenses' && (
          <div className="admin-content">
            <div className="admin-section-title">
              <div>
                <h2>Expenses</h2>
                <p>Record restaurant expenses such as supplies, utilities, rent or other costs.</p>
              </div>
              <strong>All: Rs. {allTimeExpenses.toLocaleString()}</strong>
            </div>

            <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'16px',padding:'18px',marginBottom:'18px'}}>
              <h3 style={{marginTop:0}}>Add Expense</h3>
              <div style={{display:'grid',gridTemplateColumns:'1.5fr 1fr 1fr',gap:'12px'}}>
                <input value={expenseTitle} onChange={(e)=>setExpenseTitle(e.target.value)} placeholder="Expense title e.g. Flour purchase" />
                <select value={expenseCategory} onChange={(e)=>setExpenseCategory(e.target.value)}>
                  {['General','Ingredients','Utilities','Rent','Salaries','Maintenance','Marketing','Other'].map(c=><option key={c}>{c}</option>)}
                </select>
                <input type="number" min="1" value={expenseAmount} onChange={(e)=>setExpenseAmount(e.target.value)} placeholder="Amount (Rs.)" />
              </div>
              <textarea value={expenseNote} onChange={(e)=>setExpenseNote(e.target.value)} placeholder="Optional note" rows="2" style={{width:'100%',marginTop:'12px',boxSizing:'border-box'}} />
              <button type="button" className="save-button" onClick={addExpense} style={{marginTop:'12px'}}>➕ ADD EXPENSE</button>
            </div>

            {expenses.length === 0 ? <div style={{padding:'30px',textAlign:'center',color:'#777'}}>No expenses recorded yet.</div> : (
              <div style={{display:'grid',gap:'10px'}}>
                {expenses.map((expense)=>(
                  <div key={expense.id} style={{display:'flex',justifyContent:'space-between',gap:'15px',alignItems:'center',background:'#fff',border:'1px solid #eee',borderRadius:'14px',padding:'14px 16px'}}>
                    <div><strong>{expense.title}</strong><div style={{fontSize:'12px',color:'#777',marginTop:'4px'}}>{expense.category} • {expense.date}{expense.note ? ` • ${expense.note}` : ''}</div></div>
                    <div style={{display:'flex',alignItems:'center',gap:'12px'}}><strong style={{fontSize:'18px'}}>Rs. {Number(expense.amount).toLocaleString()}</strong><button type="button" className="delete-button" onClick={()=>deleteExpense(expense.id)}>🗑️</button></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= REPORTS ================= */}

        {adminSection === 'reports' && (
          <div className="admin-content">
            <div className="admin-section-title">
              <div>
                <h2>Sales & Payment Reports</h2>
                <p>Detailed performance based on the orders saved in this POS.</p>
              </div>
            </div>

            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:'14px'}}>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'15px',padding:'16px'}}><span>Today Sales</span><h2 style={{margin:'7px 0'}}>Rs. {businessReport.todaySales.toLocaleString()}</h2><small>{businessReport.todayOrders.length} orders</small></div>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'15px',padding:'16px'}}><span>Today Discounts</span><h2 style={{margin:'7px 0'}}>Rs. {businessReport.todayDiscounts.toLocaleString()}</h2></div>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'15px',padding:'16px'}}><span>Month Sales</span><h2 style={{margin:'7px 0'}}>Rs. {businessReport.monthSales.toLocaleString()}</h2><small>{businessReport.monthOrders.length} orders</small></div>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'15px',padding:'16px'}}><span>All-Time Sales</span><h2 style={{margin:'7px 0'}}>Rs. {allTimeSales.toLocaleString()}</h2><small>{orderHistory.length} orders</small></div>
            </div>

            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:'16px',marginTop:'18px'}}>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'16px',padding:'18px'}}>
                <h3 style={{marginTop:0}}>Today's Payment Breakdown</h3>
                {Object.entries(businessReport.todayPayments).length === 0 ? <p style={{color:'#777'}}>No payments today.</p> : Object.entries(businessReport.todayPayments).map(([method,value])=><div key={method} style={{display:'flex',justifyContent:'space-between',padding:'10px 0',borderBottom:'1px solid #eee'}}><span>{method}</span><strong>Rs. {value.toLocaleString()}</strong></div>)}
              </div>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'16px',padding:'18px'}}>
                <h3 style={{marginTop:0}}>This Month Payment Breakdown</h3>
                {Object.entries(businessReport.monthPayments).length === 0 ? <p style={{color:'#777'}}>No payments this month.</p> : Object.entries(businessReport.monthPayments).map(([method,value])=><div key={method} style={{display:'flex',justifyContent:'space-between',padding:'10px 0',borderBottom:'1px solid #eee'}}><span>{method}</span><strong>Rs. {value.toLocaleString()}</strong></div>)}
              </div>
              <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'16px',padding:'18px'}}>
                <h3 style={{marginTop:0}}>Best Sellers This Month</h3>
                {businessReport.monthBestSellers.length === 0 ? <p style={{color:'#777'}}>No sales yet.</p> : businessReport.monthBestSellers.map(([name,qty],i)=><div key={name} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid #eee'}}><span>{i+1}. {name}</span><strong>{qty}</strong></div>)}
              </div>
            </div>

            <div style={{marginTop:'18px',background:'#fff',border:'1px solid #eee',borderRadius:'16px',padding:'18px'}}>
              <h3 style={{marginTop:0}}>Expense Summary</h3>
              <div style={{display:'flex',justifyContent:'space-between',padding:'10px 0'}}><span>Today</span><strong>Rs. {businessReport.todayExpenses.toLocaleString()}</strong></div>
              <div style={{display:'flex',justifyContent:'space-between',padding:'10px 0'}}><span>This Month</span><strong>Rs. {businessReport.monthExpenses.toLocaleString()}</strong></div>
              <div style={{display:'flex',justifyContent:'space-between',padding:'10px 0',borderTop:'1px solid #eee'}}><span>All Time</span><strong>Rs. {allTimeExpenses.toLocaleString()}</strong></div>
            </div>
          </div>
        )}

        {/* ================= MENU ================= */}

        {adminSection === 'menu' && (

          <div className="admin-content">

            <div className="admin-section-title">

              <div>

                <h2>
                  Menu Management
                </h2>

                <p>
                  Edit, update or delete anything from your menu.
                </p>

              </div>

              <strong>
                {menuItems.length} Items
              </strong>

            </div>


            <div className="admin-menu-list">

              {menuItems.map((item) => (

                <div
                  className="admin-menu-item"
                  key={item.id}
                >

                  <div className="admin-item-info">

                    <div className="admin-item-icon">
                      {getIcon(item.category)}
                    </div>

                    <div>

                      <h3>
                        {item.name}
                      </h3>

                      <p>
                        {item.category}
                      </p>

                      {item.type === 'size' ? (

                        <div className="admin-size-list">

                          {item.sizes.map(
                            (size) => (

                              <span
                                key={size.name}
                              >
                                {size.name}: Rs.{' '}
                                {Number(
                                  size.price
                                ).toLocaleString()}
                              </span>

                            )
                          )}

                        </div>

                      ) : (

                        <strong>
                          Rs.{' '}
                          {Number(
                            item.price
                          ).toLocaleString()}
                        </strong>

                      )}

                    </div>

                  </div>


                  <div className="admin-item-actions">

                    <button
                      className="edit-button"
                      onClick={() =>
                        startEditItem(item)
                      }
                    >
                      ✏️ Edit
                    </button>

                    <button
                      className="delete-button"
                      onClick={() =>
                        deleteItem(item.id)
                      }
                    >
                      🗑️ Delete
                    </button>

                  </div>

                </div>

              ))}

            </div>

          </div>

        )}


        {/* ================= ADD ITEM ================= */}

        {adminSection === 'add' && (

          <div className="admin-content">

            <div className="admin-section-title">

              <div>

                <h2>
                  Add New Menu Item
                </h2>

                <p>
                  Create a normal product or a product with multiple sizes.
                </p>

              </div>

            </div>


            <div className="admin-form">

              <label>
                Item Name
              </label>

              <input
                type="text"
                value={newItemName}
                onChange={(e) =>
                  setNewItemName(e.target.value)
                }
                placeholder="Example: BBQ Burger"
              />


              <label>
                Category
              </label>

              <div className="category-input-row">

                <select
                  value={newItemCategory}
                  onChange={(e) =>
                    setNewItemCategory(
                      e.target.value
                    )
                  }
                >

                  {categories.map(
                    (category) => (

                      <option
                        key={category}
                        value={category}
                      >
                        {category}
                      </option>

                    )
                  )}

                </select>

                <button
                  type="button"
                  className="small-add-button"
                  onClick={addCategory}
                >
                  + Category
                </button>

              </div>


              <label>
                Product Type
              </label>

              <div className="product-type-buttons">

                <button
                  type="button"
                  className={
                    newItemType === 'single'
                      ? 'type-button active'
                      : 'type-button'
                  }
                  onClick={() =>
                    setNewItemType('single')
                  }
                >
                  💰 Single Price
                </button>

                <button
                  type="button"
                  className={
                    newItemType === 'size'
                      ? 'type-button active'
                      : 'type-button'
                  }
                  onClick={() =>
                    setNewItemType('size')
                  }
                >
                  📏 Multiple Sizes
                </button>

              </div>


              {/* SINGLE PRICE */}

              {newItemType === 'single' && (

                <>

                  <label>
                    Price
                  </label>

                  <input
                    type="number"
                    min="1"
                    value={newItemPrice}
                    onChange={(e) =>
                      setNewItemPrice(
                        e.target.value
                      )
                    }
                    placeholder="Example: 500"
                  />

                </>

              )}


              {/* MULTIPLE SIZES */}

              {newItemType === 'size' && (

                <div className="new-sizes-section">

                  <div className="sizes-title-row">

                    <div>

                      <h3>
                        Sizes & Prices
                      </h3>

                      <p>
                        Add as many sizes as you need.
                      </p>

                    </div>

                    <button
                      type="button"
                      className="small-add-button"
                      onClick={
                        addNewSizeField
                      }
                    >
                      + Add Size
                    </button>

                  </div>


                  {newItemSizes.map(
                    (size, index) => (

                      <div
                        className="new-size-row"
                        key={index}
                      >

                        <input
                          type="text"
                          value={size.name}
                          onChange={(e) =>
                            updateNewSize(
                              index,
                              'name',
                              e.target.value
                            )
                          }
                          placeholder="Size name e.g. Large 13"
                        />

                        <input
                          type="number"
                          min="1"
                          value={size.price}
                          onChange={(e) =>
                            updateNewSize(
                              index,
                              'price',
                              e.target.value
                            )
                          }
                          placeholder="Price"
                        />

                        {newItemSizes.length >
                          1 && (

                          <button
                            type="button"
                            className="remove-size-button"
                            onClick={() =>
                              removeNewSizeField(
                                index
                              )
                            }
                          >
                            ×
                          </button>

                        )}

                      </div>

                    )
                  )}

                </div>

              )}


              <button
                type="button"
                className="save-button large-save-button"
                onClick={addNewItem}
              >
                ➕ ADD ITEM TO MENU
              </button>

            </div>

          </div>

        )}


        {/* ================= STAFF ================= */}

        {adminSection === 'staff' && (
          <div className="admin-content">
            <div className="admin-section-title">
              <div>
                <h2>Staff Management</h2>
                <p>Staff log in with a username or mobile number (no email needed). After adding, create their login once in Supabase → Authentication → Users using the email shown after you press ADD STAFF.</p>
              </div>
              <strong>{staffMembers.length} Staff</strong>
            </div>

            <div style={{background:'#fff',border:'1px solid #eee',borderRadius:'16px',padding:'18px',marginBottom:'18px'}}>
              <h3 style={{marginTop:0}}>Add Staff Member</h3>
              <div style={{display:'grid',gridTemplateColumns:'1.3fr 1.5fr 1fr 1fr',gap:'12px'}}>
                <input value={staffName} onChange={(e)=>setStaffName(e.target.value)} placeholder="Full name" />
                <input value={staffEmail} onChange={(e)=>setStaffEmail(e.target.value)} placeholder="Login username or mobile no." />
                <input value={staffPhone} onChange={(e)=>setStaffPhone(e.target.value)} placeholder="Phone" />
                <select value={staffRole} onChange={(e)=>setStaffRole(e.target.value)}>
                  <option value="admin">Admin</option>
                  <option value="manager">Manager</option>
                  <option value="cashier">Cashier</option>
                </select>
              </div>
              <button type="button" className="save-button" onClick={addStaffMember} style={{marginTop:'12px'}}>➕ ADD STAFF</button>
            </div>

            <div style={{display:'grid',gap:'10px'}}>
              {staffMembers.length === 0 ? <div style={{padding:'30px',textAlign:'center',color:'#777',background:'#fff',border:'1px solid #eee',borderRadius:'16px'}}>No staff profiles added yet.</div> : staffMembers.map((staff) => (
                <div key={staff.id} style={{display:'flex',justifyContent:'space-between',gap:'15px',alignItems:'center',background:'#fff',border:'1px solid #eee',borderRadius:'14px',padding:'14px 16px'}}>
                  <div>
                    <strong>{staff.full_name}</strong>
                    <div style={{fontSize:'12px',color:'#777',marginTop:'4px'}}>Login: {staffLoginName(staff.email)}{staff.phone ? ` • ${staff.phone}` : ''}</div>
                  </div>
                  <div style={{display:'flex',alignItems:'center',gap:'12px'}}>
                    <span style={{fontWeight:'800',textTransform:'capitalize'}}>{staff.role}</span>
                    <span style={{fontSize:'12px',fontWeight:'700'}}>{staff.active ? 'Active' : 'Inactive'}</span>
                    <button type="button" className="delete-button" onClick={()=>toggleStaffStatus(staff)}>{staff.active ? 'Disable' : 'Enable'}</button>
                    <button type="button" className="delete-button" onClick={()=>deleteStaffMember(staff)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}


        {/* ================= CATEGORIES ================= */}

        {adminSection === 'categories' && (

          <div className="admin-content">

            <div className="admin-section-title">

              <div>

                <h2>
                  Categories
                </h2>

                <p>
                  Add and manage your menu categories.
                </p>

              </div>

              <button
                className="save-button"
                onClick={addCategory}
              >
                ➕ Add Category
              </button>

            </div>


            <div className="category-admin-list">

              {categories.map(
                (category) => (

                  <div
                    className="category-admin-item"
                    key={category}
                  >

                    <div>

                      <strong>
                        {category}
                      </strong>

                      <span>
                        {
                          menuItems.filter(
                            (item) =>
                              item.category ===
                              category
                          ).length
                        }{' '}
                        items
                      </span>

                    </div>

                    <button
                      className="delete-button"
                      onClick={() =>
                        deleteCategory(
                          category
                        )
                      }
                    >
                      🗑️ Delete
                    </button>

                  </div>

                )
              )}

            </div>

          </div>

        )}


        {/* ================= EDIT MODAL ================= */}

        {editingItem && (

          <div className="checkout-overlay">

            <div className="admin-edit-modal">

              <div className="checkout-header">

                <div>

                  <h2>
                    Edit Item
                  </h2>

                  <p>
                    Update menu information
                  </p>

                </div>

                <button
                  className="close-button"
                  onClick={() =>
                    setEditingItem(null)
                  }
                >
                  ×
                </button>

              </div>


              <label>
                Item Name
              </label>

              <input
                type="text"
                value={editingItem.name}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    name: e.target.value,
                  })
                }
              />


              <label>
                Category
              </label>

              <select
                value={editingItem.category}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    category: e.target.value,
                  })
                }
              >

                {categories.map(
                  (category) => (

                    <option
                      key={category}
                      value={category}
                    >
                      {category}
                    </option>

                  )
                )}

              </select>


              {editingItem.type === 'size' ? (

                <div className="edit-sizes">

                  <div className="sizes-title-row">

                    <div>

                      <h3>
                        Size Prices
                      </h3>

                    </div>

                    <button
                      type="button"
                      className="small-add-button"
                      onClick={() =>
                        setEditingItem({
                          ...editingItem,
                          sizes: [
                            ...editingItem.sizes,
                            {
                              name: '',
                              price: 0,
                            },
                          ],
                        })
                      }
                    >
                      + Add Size
                    </button>

                  </div>


                  {editingItem.sizes.map(
                    (size, index) => (

                      <div
                        className="edit-size-row"
                        key={index}
                      >

                        <input
                          type="text"
                          value={size.name}
                          onChange={(e) => {

                            const sizes =
                              [...editingItem.sizes]

                            sizes[index] = {
                              ...sizes[index],
                              name: e.target.value,
                            }

                            setEditingItem({
                              ...editingItem,
                              sizes,
                            })

                          }}
                          placeholder="Size"
                        />

                        <input
                          type="number"
                          min="0"
                          value={size.price}
                          onChange={(e) => {

                            const sizes =
                              [...editingItem.sizes]

                            sizes[index] = {
                              ...sizes[index],
                              price: Number(
                                e.target.value
                              ),
                            }

                            setEditingItem({
                              ...editingItem,
                              sizes,
                            })

                          }}
                          placeholder="Price"
                        />

                        {editingItem.sizes.length >
                          1 && (

                          <button
                            type="button"
                            className="remove-size-button"
                            onClick={() => {

                              const sizes =
                                editingItem.sizes.filter(
                                  (_, i) =>
                                    i !== index
                                )

                              setEditingItem({
                                ...editingItem,
                                sizes,
                              })

                            }}
                          >
                            ×
                          </button>

                        )}

                      </div>

                    )
                  )}

                </div>

              ) : (

                <>

                  <label>
                    Price
                  </label>

                  <input
                    type="number"
                    min="0"
                    value={editingItem.price}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        price: Number(
                          e.target.value
                        ),
                      })
                    }
                  />

                </>

              )}


              <button
                className="save-button"
                onClick={saveEditedItem}
              >
                💾 SAVE CHANGES
              </button>

            </div>

          </div>

        )}

      </div>

    )

  }

  /* =========================================================
     NORMAL POS
     ========================================================= */

  return (
    <>

    {dbError && <div style={{ background:'#fff3cd', color:'#664d03', padding:'8px 14px', textAlign:'center', fontWeight:700 }}>Database warning: {dbError}</div>}
    {dbLoading && <div style={{ background:'#111', color:'#fff', padding:'8px 14px', textAlign:'center', fontWeight:700 }}>Connecting to database…</div>}

    <div className="pos-container">

      {/* ================= HEADER ================= */}

      <header className="topbar">

        <div className="brand">

          <h1>
            CRUST <span>PIZZA</span>
          </h1>

          <small>
            Restaurant POS
          </small>

        </div>


        <div className="order-type">

          {[
            'Dine-In',
            'Takeaway',
            'Delivery'
          ].map((type) => (

            <button
              key={type}
              className={
                orderType === type
                  ? 'active'
                  : ''
              }
              onClick={() =>
                setOrderType(type)
              }
            >
              {type}
            </button>

          ))}

        </div>


        <div className="cashier">

          <span>
            Cashier
          </span>

          <strong>
            Basit
          </strong>

          <span
            style={{
              background: dayState.isOpen ? '#14532d' : '#7f1d1d',
              color: '#fff',
              borderRadius: '10px',
              padding: '8px 12px',
              fontWeight: '800',
              fontSize: '12px',
              whiteSpace: 'nowrap'
            }}
          >
            {dayState.isOpen ? `🟢 OPEN ${new Date(dayState.openedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}` : '🔴 CLOSED'}
          </span>

          {dayState.isOpen && canManage && (
            <button
              type="button"
              onClick={() => { setCountedCash(''); setShowCloseDay(true) }}
              style={{
                border: 'none',
                background: '#b5121b',
                color: '#fff',
                borderRadius: '10px',
                padding: '10px 14px',
                fontWeight: '800',
                cursor: 'pointer',
                marginRight: '8px',
                whiteSpace: 'nowrap'
              }}
            >
              🔒 Close Day
            </button>
          )}

          {canManage && (
          <button
            type="button"
            onClick={() => setShowOrderHistory(true)}
            style={{
              border: '1px solid rgba(255,255,255,0.18)',
              background: '#202020',
              color: '#fff',
              borderRadius: '10px',
              padding: '10px 14px',
              fontWeight: '700',
              cursor: 'pointer',
              marginRight: '8px',
              whiteSpace: 'nowrap'
            }}
          >
            🧾 Orders ({orderHistory.length})
          </button>
          )}

          {canManage && (
          <button
            className="admin-button"
            onClick={openAdmin}
          >
            ⚙️ Admin
          </button>
          )}

          {sessionEmail && (
            <span
              title={roleError ? `Role check failed: ${roleError}` : sessionEmail}
              style={{
                color: roleError ? '#fca5a5' : '#cbd5e1',
                fontSize: '11px',
                fontWeight: '700',
                maxWidth: '170px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {roleError ? '⚠ role check failed' : `${staffLoginName(sessionEmail)} (${userRole || '...'})`}
            </span>
          )}

          <button
            type="button"
            onClick={logoutAdmin}
            style={{
              border: '1px solid rgba(255,255,255,0.35)',
              background: 'transparent',
              color: '#fff',
              borderRadius: '10px',
              padding: '10px 14px',
              fontWeight: '800',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            ⎋ Logout
          </button>

        </div>

      </header>


      {/* ================= MAIN ================= */}

      <main className="main-content">

        <section className="products-section">

          <div className="section-heading">

            <div>

              <h2>
                Menu
              </h2>

              <span>
                {filteredProducts.length} items
              </span>

            </div>

            <input
              className="menu-search"
              type="text"
              placeholder="Search menu..."
              value={search}
              onChange={(e) =>
                setSearch(e.target.value)
              }
            />

          </div>


          <div className="categories">

            <button
              className={
                selectedCategory === 'All'
                  ? 'category active'
                  : 'category'
              }
              onClick={() =>
                setSelectedCategory('All')
              }
            >
              All
            </button>

            {categories.map(
              (category) => (

                <button
                  key={category}
                  className={
                    selectedCategory ===
                    category
                      ? 'category active'
                      : 'category'
                  }
                  onClick={() =>
                    setSelectedCategory(
                      category
                    )
                  }
                >
                  {category}
                </button>

              )
            )}

          </div>


          <div className="products-grid">

            {filteredProducts.map(
              (product) => (

                <button
                  className="product-card"
                  key={product.id}
                  disabled={getInventoryInfo(product.id).trackStock && getInventoryInfo(product.id).stock <= 0}
                  onClick={() =>
                    handleProductClick(
                      product
                    )
                  }
                >

                  <div className="product-icon">
                    {getIcon(
                      product.category
                    )}
                  </div>

                  <h3>
                    {product.name}
                  </h3>


                  {product.type === 'size' ? (

                    <p className="from-price">

                      From Rs.{' '}

                      {Math.min(
                        ...product.sizes.map(
                          (size) =>
                            Number(
                              size.price
                            )
                        )
                      ).toLocaleString()}

                    </p>

                  ) : (

                    <p>
                      Rs.{' '}
                      {Number(
                        product.price
                      ).toLocaleString()}
                    </p>

                  )}


                  <span>
                    {getInventoryInfo(product.id).trackStock
                      ? (getInventoryInfo(product.id).stock > 0 ? `${getInventoryInfo(product.id).stock} in stock` : 'OUT OF STOCK')
                      : (product.type === 'size' ? 'Select Size' : '+ Add')}

                  </span>

                </button>

              )
            )}

          </div>

        </section>


        {/* ================= CART ================= */}

        <aside className="cart-section">

          <div className="cart-heading">

            <div>

              <h2>
                Current Order
              </h2>

              <span>
                {orderType}
              </span>

            </div>

            <button
              className="clear-button"
              onClick={() =>
                setCart([])
              }
            >
              Clear
            </button>

          </div>


          <div className="cart-items">

            {cart.length === 0 ? (

              <div className="empty-cart">

                <div>
                  🛒
                </div>

                <h3>
                  No items yet
                </h3>

                <p>
                  Select products from the menu.
                </p>

              </div>

            ) : (

              cart.map((item) => (

                <div
                  className="cart-item"
                  key={item.cartId}
                >

                  <div className="item-info">

                    <h3>
                      {item.name}
                    </h3>

                    <p>
                      Rs.{' '}
                      {item.price.toLocaleString()}
                    </p>

                  </div>


                  <div className="quantity-controls">

                    <button
                      onClick={() =>
                        decreaseQuantity(
                          item.cartId
                        )
                      }
                    >
                      −
                    </button>

                    <strong>
                      {item.quantity}
                    </strong>

                    <button
                      onClick={() =>
                        increaseQuantity(
                          item.cartId
                        )
                      }
                    >
                      +
                    </button>

                  </div>


                  <strong className="item-total">
                    Rs.{' '}
                    {(
                      item.price *
                      item.quantity
                    ).toLocaleString()}
                  </strong>

                </div>

              ))

            )}

          </div>


          <div className="bill-summary">

            <div className="bill-row">

              <span>
                Subtotal
              </span>

              <strong>
                Rs.{' '}
                {subtotal.toLocaleString()}
              </strong>

            </div>


            <div className="discount-row">

              <span>
                Discount
              </span>

              <input
                type="number"
                min="0"
                value={discount}
                onChange={(e) =>
                  setDiscount(
                    Number(e.target.value)
                  )
                }
              />

            </div>


            <div className="bill-row total-row">

              <span>
                Total
              </span>

              <strong>
                Rs.{' '}
                {total.toLocaleString()}
              </strong>

            </div>


            <button
              className="checkout-button"
              onClick={openCheckout}
            >
              CHECKOUT
            </button>

          </div>

        </aside>

      </main>


      {/* ================= SIZE MODAL ================= */}

      {selectedProduct && (

        <div className="checkout-overlay">

          <div className="size-modal">

            <div className="checkout-header">

              <div>

                <h2>
                  {selectedProduct.name}
                </h2>

                <p>
                  Select size
                </p>

              </div>

              <button
                className="close-button"
                onClick={() =>
                  setSelectedProduct(null)
                }
              >
                ×
              </button>

            </div>


            <div className="size-options">

              {selectedProduct.sizes.map(
                (size) => (

                  <button
                    key={size.name}
                    className="size-option"
                    onClick={() =>
                      addToCart(
                        selectedProduct,
                        size
                      )
                    }
                  >

                    <strong>
                      {size.name}
                    </strong>

                    <span>
                      Rs.{' '}
                      {Number(
                        size.price
                      ).toLocaleString()}
                    </span>

                  </button>

                )
              )}

            </div>

          </div>

        </div>

      )}


      {/* ================= CHECKOUT ================= */}

      {showCheckout && (

        <div className="checkout-overlay">

          <div className="checkout-modal">

            <div className="checkout-header">

              <div>

                <h2>
                  Checkout
                </h2>

                <p>
                  {orderType} Order
                </p>

              </div>

              <button
                className="close-button"
                onClick={() =>
                  setShowCheckout(false)
                }
              >
                ×
              </button>

            </div>


            <div className="checkout-details">

              <div className="checkout-row">

                <span>
                  Subtotal
                </span>

                <strong>
                  Rs.{' '}
                  {subtotal.toLocaleString()}
                </strong>

              </div>


              <div className="checkout-row">

                <span>
                  Discount
                </span>

                <strong>
                  Rs.{' '}
                  {Number(
                    discount
                  ).toLocaleString()}
                </strong>

              </div>


              <div className="checkout-total">

                <span>
                  Total
                </span>

                <strong>
                  Rs.{' '}
                  {total.toLocaleString()}
                </strong>

              </div>

            </div>


            <h3>Customer Details</h3>
            <div className="customer-details">
              <input placeholder="Phone number" value={customerPhone} onChange={async (e) => { const phone = e.target.value; setCustomerPhone(phone); const saved = customerHistory[phone.trim()]; if (saved) { setCustomerName(saved.name || ''); setDeliveryAddress(saved.address || '') } else if (phone.trim().length >= 7) { const { data } = await supabase.from('customers').select('name,address').eq('phone', phone.trim()).maybeSingle(); if (data) { setCustomerName(data.name || ''); setDeliveryAddress(data.address || ''); setCustomerHistory((current) => ({ ...current, [phone.trim()]: { name: data.name || '', address: data.address || '' } })) } } }} />
              <input placeholder="Customer name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              <input placeholder="Delivery address" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
            </div>

            <h3>Order Notes</h3>
            <textarea
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="e.g. No onions, extra cheese, less spicy..."
              rows="3"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                resize: 'vertical',
                padding: '12px',
                border: '1px solid #ddd',
                borderRadius: '10px',
                fontFamily: 'inherit',
                fontSize: '14px',
                marginBottom: '14px'
              }}
            />

            <h3>
              Payment Method
            </h3>


            <div className="payment-methods">

              {[
                'Cash',
                'Card',
                'Online'
              ].map((method) => (

                <button
                  key={method}
                  className={
                    paymentMethod === method
                      ? 'payment-method active'
                      : 'payment-method'
                  }
                  onClick={() =>
                    setPaymentMethod(
                      method
                    )
                  }
                >
                  {method}
                </button>

              ))}

            </div>


            {paymentMethod === 'Cash' && (

              <div className="cash-section">

                <label>
                  Amount Received
                </label>

                <input
                  type="number"
                  min="0"
                  value={amountReceived}
                  onChange={(e) =>
                    setAmountReceived(
                      e.target.value
                    )
                  }
                  placeholder="Enter amount"
                />


                <div className="change-row">

                  <span>
                    Change
                  </span>

                  <strong>
                    Rs.{' '}
                    {Math.max(
                      change,
                      0
                    ).toLocaleString()}
                  </strong>

                </div>

              </div>

            )}


            <button
              className="complete-button"
              onClick={completeOrder}
              disabled={isSaving}
              style={isSaving ? { opacity: 0.6, cursor: 'wait' } : undefined}
            >
              {isSaving ? 'SAVING...' : 'COMPLETE ORDER'}
            </button>

          </div>

        </div>

      )}


      {/* ================= DAY CLOSED / OPEN DAY SCREEN ================= */}

      {!dayState.isOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9000, background: 'rgba(0,0,0,0.88)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ width: 'min(420px, 100%)', background: '#fff', color: '#161616', borderRadius: '18px', padding: '28px', textAlign: 'center', boxShadow: '0 25px 80px rgba(0,0,0,0.45)' }}>
            <div style={{ fontSize: '44px' }}>🔒</div>
            <h2 style={{ margin: '8px 0 4px' }}>Day is Closed</h2>
            <p style={{ color: '#777', marginBottom: '18px' }}>Open the day to start taking orders.</p>
            <label style={{ display: 'block', textAlign: 'left', fontWeight: '700', marginBottom: '6px' }}>Opening Cash in Drawer (Rs.)</label>
            <input
              type="number"
              min="0"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              placeholder="e.g. 5000 (can be 0)"
              style={{ width: '100%', boxSizing: 'border-box', padding: '12px', border: '1px solid #ddd', borderRadius: '10px', fontSize: '16px', fontWeight: '700', marginBottom: '14px' }}
            />
            <button
              type="button"
              onClick={openDay}
              disabled={dbLoading}
              style={{ width: '100%', border: 'none', background: '#14532d', color: '#fff', borderRadius: '12px', padding: '15px', fontWeight: '900', fontSize: '16px', cursor: 'pointer', opacity: dbLoading ? 0.5 : 1 }}
            >
              ☀️ OPEN DAY
            </button>
            {canManage && (
            <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
              <button type="button" onClick={() => setShowDayHistory(true)} style={{ flex: 1, border: '1px solid #ddd', background: '#fff', borderRadius: '10px', padding: '10px', fontWeight: '700', cursor: 'pointer' }}>📅 Past Days</button>
              <button type="button" onClick={openAdmin} style={{ flex: 1, border: '1px solid #ddd', background: '#fff', borderRadius: '10px', padding: '10px', fontWeight: '700', cursor: 'pointer' }}>⚙️ Admin</button>
            </div>
            )}
          </div>
        </div>
      )}

      {/* ================= CLOSE DAY ================= */}

      {showCloseDay && dayState.isOpen && (() => {
        const sum = getDaySummary()
        const counted = countedCash === '' ? null : Number(countedCash)
        const diff = counted === null ? null : counted - sum.expectedCash
        const row = { display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid #eee' }
        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 9997, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
            <div style={{ width: 'min(520px, 100%)', maxHeight: '92vh', overflowY: 'auto', background: '#fff', color: '#161616', borderRadius: '18px', padding: '24px', boxShadow: '0 25px 80px rgba(0,0,0,0.45)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div>
                  <h2 style={{ margin: 0 }}>🔒 Close Day</h2>
                  <p style={{ margin: '4px 0 0', color: '#777', fontSize: '13px' }}>Opened {fmtDayTime(dayState.openedAt)}</p>
                </div>
                <button type="button" onClick={() => setShowCloseDay(false)} style={{ border: 'none', background: '#f1f1f1', borderRadius: '10px', width: '40px', height: '40px', fontSize: '22px', cursor: 'pointer' }}>×</button>
              </div>

              <div style={row}><span>Total Orders</span><strong>{sum.orders.length}</strong></div>
              <div style={row}><span>Items Sold</span><strong>{sum.itemsSold}</strong></div>
              <div style={row}><span>Discounts Given</span><strong>{fmtRs(sum.discounts)}</strong></div>
              <div style={{ ...row, fontSize: '18px' }}><span><strong>Total Sales</strong></span><strong>{fmtRs(sum.sales)}</strong></div>

              <h3 style={{ margin: '16px 0 4px' }}>Payments</h3>
              {Object.keys(sum.byPayment).length === 0
                ? <p style={{ color: '#777' }}>No sales this session.</p>
                : Object.entries(sum.byPayment).map(([m, v]) => <div key={m} style={row}><span>{m}</span><strong>{fmtRs(v)}</strong></div>)}

              <div style={{ ...row, marginTop: '8px' }}><span>Expenses recorded</span><strong>{fmtRs(sum.dayExpenses)}</strong></div>
              <div style={row}><span>Net (Sales − Expenses)</span><strong>{fmtRs(sum.sales - sum.dayExpenses)}</strong></div>

              <h3 style={{ margin: '16px 0 4px' }}>Cash Drawer</h3>
              <div style={row}><span>Opening Cash</span><strong>{fmtRs(dayState.openingCash)}</strong></div>
              <div style={row}><span>+ Cash Sales</span><strong>{fmtRs(sum.cashSales)}</strong></div>
              <div style={row}><span><strong>Expected in Drawer</strong></span><strong>{fmtRs(sum.expectedCash)}</strong></div>

              <label style={{ display: 'block', fontWeight: '700', margin: '14px 0 6px' }}>Actual Cash Counted (Rs.)</label>
              <input
                type="number"
                min="0"
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                placeholder="Count the drawer and enter amount"
                style={{ width: '100%', boxSizing: 'border-box', padding: '12px', border: '1px solid #ddd', borderRadius: '10px', fontSize: '16px', fontWeight: '700' }}
              />
              {diff !== null && (
                <div style={{ marginTop: '10px', padding: '10px 12px', borderRadius: '10px', fontWeight: '800', background: diff === 0 ? '#dcfce7' : '#fee2e2', color: diff === 0 ? '#14532d' : '#7f1d1d' }}>
                  {diff === 0 ? '✅ Cash matches' : diff > 0 ? `Extra cash: ${fmtRs(diff)}` : `Short by: ${fmtRs(Math.abs(diff))}`}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
                <button type="button" onClick={() => setShowCloseDay(false)} style={{ flex: 1, border: '1px solid #ddd', background: '#fff', borderRadius: '10px', padding: '13px', fontWeight: '800', cursor: 'pointer' }}>CANCEL</button>
                <button type="button" onClick={closeDay} style={{ flex: 2, border: 'none', background: '#b5121b', color: '#fff', borderRadius: '10px', padding: '13px', fontWeight: '900', cursor: 'pointer' }}>🔒 CLOSE DAY</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ================= PAST DAYS ================= */}

      {showDayHistory && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9998, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ width: 'min(640px, 100%)', maxHeight: '90vh', overflowY: 'auto', background: '#fff', color: '#161616', borderRadius: '18px', padding: '24px', boxShadow: '0 25px 80px rgba(0,0,0,0.45)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ margin: 0 }}>📅 Past Days</h2>
              <button type="button" onClick={() => setShowDayHistory(false)} style={{ border: 'none', background: '#f1f1f1', borderRadius: '10px', width: '40px', height: '40px', fontSize: '22px', cursor: 'pointer' }}>×</button>
            </div>
            {dayHistory.length === 0 ? (
              <p style={{ color: '#777', textAlign: 'center', padding: '30px 0' }}>No closed days yet.</p>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {dayHistory.map((d) => (
                  <div key={d.id} style={{ border: '1px solid #e5e5e5', borderRadius: '14px', padding: '14px 16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                      <strong>{fmtDayTime(d.openedAt)} → {fmtDayTime(d.closedAt)}</strong>
                      <strong>{fmtRs(d.sales)}</strong>
                    </div>
                    <div style={{ fontSize: '13px', color: '#555', marginTop: '6px', lineHeight: 1.7 }}>
                      {d.orders} orders • {d.itemsSold} items • Discounts {fmtRs(d.discounts)} • Expenses {fmtRs(d.expenses)}<br />
                      {Object.entries(d.byPayment || {}).map(([m, v]) => `${m}: ${fmtRs(v)}`).join(' • ')}<br />
                      Opening {fmtRs(d.openingCash)} • Expected {fmtRs(d.expectedCash)}
                      {d.countedCash !== null && d.countedCash !== undefined && ` • Counted ${fmtRs(d.countedCash)} (${d.difference === 0 ? 'matched' : d.difference > 0 ? `+${fmtRs(d.difference)}` : `-${fmtRs(Math.abs(d.difference))}`})`}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= ORDER HISTORY ================= */}

      {showOrderHistory && (
        <div
          className="history-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            background: 'rgba(0,0,0,0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              width: 'min(900px, 100%)',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: '#fff',
              color: '#161616',
              borderRadius: '18px',
              padding: '24px',
              boxShadow: '0 25px 80px rgba(0,0,0,0.45)'
            }}
          >
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'16px',marginBottom:'20px'}}>
              <div>
                <h2 style={{margin:0}}>🧾 Order History</h2>
                <p style={{margin:'6px 0 0',color:'#777'}}>
                  Completed orders saved on this computer
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOrderHistory(false)}
                style={{
                  border:'none',
                  background:'#f1f1f1',
                  borderRadius:'10px',
                  width:'40px',
                  height:'40px',
                  fontSize:'22px',
                  cursor:'pointer'
                }}
              >
                ×
              </button>
            </div>

            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'12px',marginBottom:'20px'}}>
              <div style={{background:'#f7f7f7',padding:'15px',borderRadius:'12px'}}>
                <div style={{fontSize:'13px',color:'#777'}}>Total Orders</div>
                <strong style={{fontSize:'24px'}}>{orderHistory.length}</strong>
              </div>
              <div style={{background:'#f7f7f7',padding:'15px',borderRadius:'12px'}}>
                <div style={{fontSize:'13px',color:'#777'}}>Total Sales</div>
                <strong style={{fontSize:'24px'}}>
                  Rs. {orderHistory.reduce((sum, order) => sum + Number(order.total || 0), 0).toLocaleString()}
                </strong>
              </div>
            </div>

            {orderHistory.length === 0 ? (
              <div style={{textAlign:'center',padding:'50px 20px',color:'#777'}}>
                <div style={{fontSize:'44px'}}>🧾</div>
                <h3 style={{color:'#222'}}>No orders yet</h3>
                <p>Complete an order and it will appear here.</p>
              </div>
            ) : (
              <div style={{display:'grid',gap:'12px'}}>
                {orderHistory.map((order) => (
                  <div
                    key={order.orderNumber}
                    style={{
                      border:'1px solid #e5e5e5',
                      borderRadius:'14px',
                      padding:'16px',
                      background:'#fff'
                    }}
                  >
                    <div style={{display:'flex',justifyContent:'space-between',gap:'12px',alignItems:'flex-start',flexWrap:'wrap'}}>
                      <div>
                        <strong style={{fontSize:'17px'}}>{order.orderNumber}</strong>
                        <div style={{fontSize:'13px',color:'#777',marginTop:'4px'}}>
                          {order.date} • {order.time} • {order.orderType}
                        </div>
                      </div>
                      <strong style={{fontSize:'19px'}}>Rs. {Number(order.total).toLocaleString()}</strong>
                    </div>

                    <div style={{marginTop:'10px',fontSize:'13px',color:'#555'}}>
                      {order.items.map((item) => (
                        <span
                          key={item.cartId}
                          style={{
                            display:'inline-block',
                            background:'#f3f3f3',
                            padding:'6px 9px',
                            borderRadius:'8px',
                            margin:'3px 5px 3px 0'
                          }}
                        >
                          {item.name} × {item.quantity}
                        </span>
                      ))}
                    </div>

                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:'12px',gap:'10px'}}>
                      <span style={{fontSize:'13px',color:'#777'}}>
                        Payment: <strong>{order.paymentMethod === 'Other' ? 'Online' : order.paymentMethod}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => reprintHistoryOrder(order)}
                        style={{
                          border:'none',
                          background:'#d71920',
                          color:'#fff',
                          borderRadius:'9px',
                          padding:'9px 13px',
                          fontWeight:'700',
                          cursor:'pointer'
                        }}
                      >
                        VIEW / REPRINT
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{display:'flex',justifyContent:'space-between',marginTop:'20px',gap:'10px'}}>
              <button
                type="button"
                onClick={clearOrderHistory}
                style={{
                  border:'1px solid #ddd',
                  background:'#fff',
                  color:'#b00020',
                  borderRadius:'10px',
                  padding:'10px 14px',
                  fontWeight:'700',
                  cursor:'pointer'
                }}
              >
                CLEAR HISTORY
              </button>
              <button
                type="button"
                onClick={() => setShowOrderHistory(false)}
                style={{
                  border:'none',
                  background:'#202020',
                  color:'#fff',
                  borderRadius:'10px',
                  padding:'10px 18px',
                  fontWeight:'700',
                  cursor:'pointer'
                }}
              >
                DONE
              </button>
            </div>
          </div>
        </div>
      )}


      {/* ================= COMPLETED RECEIPT ================= */}

      {completedOrder && (
        <div className="receipt-overlay no-print-bg">
          <div className="receipt-modal">
            <div className="receipt-actions no-print">
              <button className="receipt-print-button" onClick={printReceipt}>
                🖨️ PRINT RECEIPT
              </button>
              <button
                type="button"
                onClick={printKitchenTicket}
                style={{
                  border:'none',
                  background:'#202020',
                  color:'#fff',
                  borderRadius:'10px',
                  padding:'12px 16px',
                  fontWeight:'800',
                  cursor:'pointer'
                }}
              >
                👨‍🍳 PRINT KITCHEN
              </button>
              <button className="receipt-new-order-button" onClick={startNewOrder}>
                + NEW ORDER
              </button>
            </div>

            <div className="thermal-receipt">
              <div className="receipt-brand">
                <h1>THE CRUST PIZZA</h1>
                <p>Restaurant POS</p>
              </div>

              <div className="receipt-divider">--------------------------------</div>

              <div className="receipt-meta">
                <div><span>Order #</span><strong>{completedOrder.orderNumber}</strong></div>
                <div><span>Order Type</span><strong>{completedOrder.orderType}</strong></div>
                <div><span>Date</span><strong>{completedOrder.date}</strong></div>
                <div><span>Time</span><strong>{completedOrder.time}</strong></div>
              </div>

              {(completedOrder.customerName || completedOrder.customerPhone || completedOrder.deliveryAddress) && (
                <>
                  <div className="receipt-divider">--------------------------------</div>

                  <div className="receipt-delivery">
                    <div className="receipt-delivery-title">
                      {String(completedOrder.orderType || '').toLowerCase() === 'delivery' ? 'DELIVERY DETAILS' : 'CUSTOMER'}
                    </div>
                    {completedOrder.customerName && (
                      <div><span>Name</span><strong>{completedOrder.customerName}</strong></div>
                    )}
                    {completedOrder.customerPhone && (
                      <div><span>Phone</span><strong>{completedOrder.customerPhone}</strong></div>
                    )}
                    {completedOrder.deliveryAddress && (
                      <div><span>Address</span><strong>{completedOrder.deliveryAddress}</strong></div>
                    )}
                  </div>
                </>
              )}

              <div className="receipt-divider">--------------------------------</div>

              <div className="receipt-items">
                <div className="receipt-item receipt-item-heading">
                  <span>ITEM</span><span>QTY</span><span>AMOUNT</span>
                </div>

                {completedOrder.items.map((item) => (
                  <div className="receipt-item" key={item.cartId}>
                    <span>{item.name}</span>
                    <span>{item.quantity}</span>
                    <span>Rs. {(item.price * item.quantity).toLocaleString()}</span>
                  </div>
                ))}
              </div>

              <div className="receipt-divider">--------------------------------</div>

              <div className="receipt-totals">
                <div>
                  <span>Subtotal</span>
                  <strong>Rs. {completedOrder.subtotal.toLocaleString()}</strong>
                </div>
                <div>
                  <span>Discount</span>
                  <strong>Rs. {completedOrder.discount.toLocaleString()}</strong>
                </div>
                <div className="receipt-grand-total">
                  <span>TOTAL</span>
                  <strong>Rs. {completedOrder.total.toLocaleString()}</strong>
                </div>
              </div>

              <div className="receipt-divider">--------------------------------</div>

              <div className="receipt-payment">
                <div>
                  <span>Payment</span>
                  <strong>{completedOrder.paymentMethod === 'Other' ? 'Online' : completedOrder.paymentMethod}</strong>
                </div>

                {completedOrder.paymentMethod === 'Cash' && (
                  <>
                    <div>
                      <span>Received</span>
                      <strong>Rs. {completedOrder.amountReceived.toLocaleString()}</strong>
                    </div>
                    <div>
                      <span>Change</span>
                      <strong>Rs. {completedOrder.change.toLocaleString()}</strong>
                    </div>
                  </>
                )}
              </div>

              <div className="receipt-thanks">
                <strong>Thank you for visiting</strong>
                <strong>THE CRUST PIZZA!</strong>
              </div>
            </div>

            <div
              className="kitchen-ticket"
              style={{
                width:'80mm',
                maxWidth:'80mm',
                margin:'18px auto 0',
                padding:'4mm',
                background:'#fff',
                color:'#000',
                fontFamily:'Arial, sans-serif',
                boxSizing:'border-box'
              }}
            >
              <div style={{textAlign:'center',borderBottom:'2px solid #000',paddingBottom:'8px',marginBottom:'10px'}}>
                <h1 style={{margin:0,fontSize:'22px',fontWeight:'900'}}>THE CRUST PIZZA</h1>
                <div style={{fontSize:'15px',fontWeight:'900',marginTop:'4px'}}>KITCHEN ORDER TICKET</div>
              </div>

              <div style={{fontSize:'13px',lineHeight:1.6,borderBottom:'1px dashed #000',paddingBottom:'8px',marginBottom:'10px'}}>
                <div><strong>Order #:</strong> {completedOrder.orderNumber}</div>
                <div><strong>Type:</strong> {completedOrder.orderType}</div>
                <div><strong>Date:</strong> {completedOrder.date}</div>
                <div><strong>Time:</strong> {completedOrder.time}</div>
                {completedOrder.orderNotes && (
                  <div style={{marginTop:'8px',paddingTop:'8px',borderTop:'1px dashed #000'}}>
                    <strong>NOTES:</strong><br />
                    <span style={{fontSize:'15px',fontWeight:'800',whiteSpace:'pre-wrap'}}>{completedOrder.orderNotes}</span>
                  </div>
                )}
              </div>

              <div style={{fontSize:'15px'}}>
                {completedOrder.items.map((item) => (
                  <div key={`kitchen-${item.cartId}`} style={{display:'grid',gridTemplateColumns:'42px 1fr',gap:'8px',padding:'9px 0',borderBottom:'1px dashed #aaa'}}>
                    <strong style={{fontSize:'18px'}}>×{item.quantity}</strong>
                    <strong style={{fontSize:'16px',lineHeight:1.35}}>{item.name}</strong>
                  </div>
                ))}
              </div>

              <div style={{textAlign:'center',fontSize:'13px',fontWeight:'800',marginTop:'12px'}}>PREPARE ORDER</div>
            </div>
          </div>
        </div>
      )}

    </div>
    </>

  )

}

export default App

