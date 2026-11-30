// ═══════════════════════════════════════
//  WKF — WorldKidsFashion
//  Main Application Script
// ═══════════════════════════════════════

// ── STATE ──────────────────────────────
let cart     = JSON.parse(localStorage.getItem('wkf_cart')     || '[]');
let user     = JSON.parse(localStorage.getItem('wkf_user')     || 'null');

function saveCart()     { localStorage.setItem('wkf_cart', JSON.stringify(cart));     updateCartBadge(); }
function saveUser(u)    { user = u; localStorage.setItem('wkf_user', JSON.stringify(u)); }

// ── CART BADGE ─────────────────────────
function updateCartBadge() {
  const total = document.getElementById('cartItems')
    ? cart.reduce((sum, item) => sum + item.qty, 0)
    : JSON.parse(localStorage.getItem('wkf_inquiry') || '[]').length;
  document.querySelectorAll('#cartCount').forEach(el => el.textContent = total);
}

// ── ADD TO CART ─────────────────────────
function removeFromCart(id) {
  cart = cart.filter(i => i.id !== id);
  saveCart();
  renderCart();
}
function updateCartQty(id, delta) {
  const item = cart.find(i => i.id === id);
  if (!item) return;
  item.qty = Math.max(1, item.qty + delta);
  saveCart();
  renderCart();
}

// ── TOAST ───────────────────────────────
function showToast(msg, type = 'success') {
  let t = document.getElementById('wkf-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'wkf-toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

// ── CART PAGE ────────────────────────────
function renderCart() {
  const list = document.getElementById('cartItems');
  const summary = document.getElementById('cartSummary');
  if (!list) return;
  if (!cart.length) {
    list.innerHTML = `<div style="text-align:center;padding:80px;color:var(--mist)">
      <div style="font-size:64px;margin-bottom:16px">🛒</div>
      <h3 style="font-family:'Cormorant Garamond',serif;font-size:28px;font-weight:300;margin-bottom:8px;color:var(--ink)">Your cart is empty</h3>
      <p style="margin-bottom:24px">Start by browsing our wholesale catalog</p>
      <a href="catalog.html" class="btn-primary">Browse Products</a>
    </div>`;
    if (summary) summary.innerHTML = '';
    return;
  }
  const bgs = ['pcard-img-bg1','pcard-img-bg2','pcard-img-bg3','pcard-img-bg4'];
  list.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div class="cart-item-img ${bgs[item.id%4]}">${item.emoji}</div>
      <div>
        <div class="cart-item-brand">${item.brand}</div>
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">$${item.price.toFixed(2)} × ${item.qty} = <strong>$${(item.price*item.qty).toFixed(2)}</strong></div>
        <div class="cart-item-qty">
          <button onclick="updateCartQty(${item.id},-1)">−</button>
          <span>${item.qty}</span>
          <button onclick="updateCartQty(${item.id},1)">+</button>
        </div>
      </div>
      <button class="cart-remove" onclick="removeFromCart(${item.id})">✕</button>
    </div>`).join('');

  const sub = cart.reduce((s,i)=>s+i.price*i.qty,0);
  const ship = sub >= 300 ? 0 : 25;
  if (summary) summary.innerHTML = `
    <div class="cs-title">Order Summary</div>
    <div class="cs-row"><span>Subtotal</span><span>$${sub.toFixed(2)}</span></div>
    <div class="cs-row"><span>Shipping</span><span>${ship===0?'<span class="cs-free">FREE</span>':'$'+ship.toFixed(2)}</span></div>
    <div class="cs-row"><span>VAT (Export)</span><span>$0.00</span></div>
    <div class="cs-row cs-total"><span>Total</span><span>$${(sub+ship).toFixed(2)}</span></div>
    <button class="btn-primary cart-checkout" onclick="checkout()">Proceed to Checkout →</button>
    <a href="catalog.html" class="cart-continue">← Continue Shopping</a>`;
}

function checkout() {
  if (!user) { location.href = 'login.html'; return; }
  showToast('Redirecting to checkout…', 'success');
  setTimeout(() => showToast('Checkout coming soon. Contact us via WhatsApp!', 'success'), 1200);
}

// ── SEARCH ───────────────────────────────
function doSearch() {
  const q = document.getElementById('searchInput')?.value?.trim();
  if (q) location.href = `catalog.html?search=${encodeURIComponent(q)}`;
}

let publishedProducts = [];

async function loadHomeCatalog() {
  const preview = document.getElementById('homeCatalog');
  if (!preview) return;

  try {
    publishedProducts = await wkfCatalog.load();
  } catch {
    preview.textContent = 'Could not load the catalog. Please try again.';
    return;
  }
  const featured = publishedProducts.filter(product => product.image_url).slice(0, 4);
  preview.replaceChildren(...featured.map(product => {
    const link = document.createElement('a');
    link.className = 'pcard home-product';
    link.href = wkfCatalog.productLink(product);

    const photo = document.createElement('img');
    photo.className = 'home-product-image';
    photo.src = product.image_url;
    photo.alt = product.name;
    photo.loading = 'lazy';

    const name = document.createElement('span');
    name.className = 'home-product-name';
    name.textContent = product.name;
    link.append(photo, name);

    if (product.display_price_range) {
      const price = document.createElement('strong');
      price.className = 'home-product-price';
      price.textContent = product.display_price_range;
      link.append(price);
    }
    return link;
  }));
  if (!featured.length) preview.textContent = 'No products available right now.';
  liveSearch(document.getElementById('searchInput').value);
}

function liveSearch(query) {
  const dropdown = document.getElementById('liveResults');
  if (!dropdown) return;

  const results = query.trim().length < 2
    ? []
    : publishedProducts.filter(product => wkfCatalog.matches(product, query)).slice(0, 6);
  dropdown.replaceChildren(...results.map(product => {
    const link = document.createElement('a');
    link.className = 'sr-item';
    link.href = wkfCatalog.productLink(product);
    link.textContent = product.name;
    return link;
  }));
  dropdown.classList.toggle('open', results.length > 0);
}

document.addEventListener('click', e => {
  if (!e.target.closest('.search-pill')) {
    document.getElementById('liveResults')?.classList.remove('open');
  }
});

// ── COUNTDOWN TIMER ──────────────────────
function initTimer() {
  const el = document.getElementById('timerDisplay');
  if (!el) return;
  let saved = localStorage.getItem('wkf_timer_end');
  if (!saved || parseInt(saved) < Date.now()) {
    const end = Date.now() + 23*3600000 + 47*60000 + 12000;
    localStorage.setItem('wkf_timer_end', end);
    saved = end;
  }
  function tick() {
    const diff = parseInt(saved) - Date.now();
    if (diff <= 0) { el.textContent = '00:00:00'; return; }
    const h = Math.floor(diff/3600000);
    const m = Math.floor((diff%3600000)/60000);
    const s = Math.floor((diff%60000)/1000);
    el.textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    setTimeout(tick, 1000);
  }
  tick();
}

// ── LIVE ORDER COUNT ─────────────────────
function initLiveCount() {
  const el = document.getElementById('liveCount');
  if (!el) return;
  let count = 230 + Math.floor(Math.random() * 40);
  el.textContent = `${count} orders placed today`;
  setInterval(() => {
    if (Math.random() < 0.4) {
      count++;
      el.textContent = `${count} orders placed today`;
    }
  }, 8000);
}

// ── SCROLL HEADER ─────────────────────────
function initScroll() {
  const hdr = document.querySelector('.site-header');
  if (!hdr) return;
  window.addEventListener('scroll', () => {
    hdr.classList.toggle('scrolled', window.scrollY > 30);
  }, { passive:true });
}

// ── AUTH ──────────────────────────────────
function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail')?.value;
  const pass  = document.getElementById('loginPass')?.value;
  if (!email || !pass) { showToast('Please fill all fields', 'error'); return; }
  saveUser({ email, name: email.split('@')[0], joined: new Date().getFullYear() });
  showToast('Welcome back!', 'success');
  const redirect = new URLSearchParams(location.search).get('redirect');
  setTimeout(() => location.href = redirect || 'account.html', 700);
}

// handleRegister moved to register.html (uses Supabase)

function handleLogout() {
  localStorage.removeItem('wkf_user');
  user = null;
  showToast('You have been logged out.', 'success');
  setTimeout(() => location.href = 'index.html', 700);
}

// ── ACCOUNT PAGE ────────────────────────
function renderAccount() {
  if (!document.getElementById('accountName')) return;
  if (!user) { location.href = 'login.html'; return; }
  const el = document.getElementById('accountName');
  const em = document.getElementById('accountEmail');
  if (el) el.textContent = user.name || 'Reseller';
  if (em) em.textContent = user.email || '';
}

function showAccSection(id, link) {
  document.querySelectorAll('.acc-panel').forEach(p => p.style.display = 'none');
  document.querySelectorAll('.acc-link').forEach(l => l.classList.remove('active'));
  const panel = document.getElementById('acc-' + id);
  if (panel) panel.style.display = 'block';
  if (link) link.classList.add('active');
}

// ── NEWSLETTER ──────────────────────────
function subscribeNL(e) {
  e.preventDefault();
  showToast('✓ Subscribed! Welcome to WKF.', 'success');
  e.target.reset();
}

// ── INIT ─────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  updateCartBadge();
  initScroll();
  initTimer();
  initLiveCount();
  loadHomeCatalog();
  renderCart();
  renderAccount();

  // Key events
  document.getElementById('searchInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') doSearch();
  });
  document.getElementById('searchInput')?.addEventListener('input', e => {
    liveSearch(e.target.value);
  });

  // Auth forms
  document.getElementById('loginForm')?.addEventListener('submit', handleLogin);
  // registerForm listener removed - register.html handles its own submit
  document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);

  // Newsletter
  document.querySelector('.nl-form')?.addEventListener('submit', subscribeNL);

  // Account sections default
  const firstAccLink = document.querySelector('.acc-link');
  if (firstAccLink) firstAccLink.classList.add('active');
  const firstPanel = document.querySelector('.acc-panel');
  if (firstPanel) firstPanel.style.display = 'block';
});
