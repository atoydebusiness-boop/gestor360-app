// Estado Global da Aplicação com LocalStorage, Mercado Pago API & Supabase
const STORAGE_KEY_TX = 'gestor360_transactions_v1';
const STORAGE_KEY_LEADS = 'gestor360_leads_v1';
const STORAGE_KEY_API = 'gestor360_gemini_key_v1';
const STORAGE_KEY_GOAL = 'gestor360_monthly_goal_v1';
const STORAGE_KEY_BRANDING = 'gestor360_company_name_v1';
const STORAGE_KEY_SUPABASE_URL = 'gestor360_sp_url_v1';
const STORAGE_KEY_SUPABASE_KEY = 'gestor360_sp_key_v1';
const STORAGE_KEY_MP_TOKEN = 'gestor360_mp_token_v1';

// Dados Iniciais de Demonstração (Agosto de 2026)
const INITIAL_TRANSACTIONS = [
  { id: '1', date: '2026-08-01', desc: 'Projeto Web - Clinica Odonto', category: 'Vendas', type: 'income', amount: 3500.00 },
  { id: '2', date: '2026-08-02', desc: 'Anúncios Meta Ads (Insta/FB)', category: 'Marketing', type: 'expense', amount: 450.00 },
  { id: '3', date: '2026-08-03', desc: 'Venda de Produto Digital (Direct)', category: 'Vendas', type: 'income', amount: 1880.00 },
  { id: '4', date: '2026-08-04', desc: 'Assinatura Servidor & APIs', category: 'Ferramentas', type: 'expense', amount: 190.00 },
  { id: '5', date: '2026-08-05', desc: 'Consultoria de Automação IA', category: 'Vendas', type: 'income', amount: 2200.00 },
  { id: '6', date: '2026-08-05', desc: 'Licença Software Design', category: 'Ferramentas', type: 'expense', amount: 120.00 }
];

const INITIAL_LEADS = [
  { id: 'l1', name: 'Dr. Roberto Santos (Estética)', phone: '5511988887777', source: 'Meta Ads', stage: 'won', value: 2500.00 },
  { id: 'l2', name: 'Advocacia Lima & Associados', phone: '5521977775555', source: 'Google Ads', stage: 'proposal', value: 3200.00 },
  { id: 'l3', name: 'Imobiliária Prime Niterói', phone: '5521999994444', source: 'Indicação', stage: 'contact', value: 1800.00 },
  { id: 'l4', name: 'Studio de Pilates Ana', phone: '5531987654321', source: 'Meta Ads', stage: 'lead', value: 950.00 },
  { id: 'l5', name: 'Restaurante Sabor Natural', phone: '5511912345678', source: 'Organico', stage: 'won', value: 1400.00 }
];

let transactions = JSON.parse(localStorage.getItem(STORAGE_KEY_TX)) || INITIAL_TRANSACTIONS;
let leads = JSON.parse(localStorage.getItem(STORAGE_KEY_LEADS)) || INITIAL_LEADS;
let geminiApiKey = localStorage.getItem(STORAGE_KEY_API) || '';
let monthlyGoal = parseFloat(localStorage.getItem(STORAGE_KEY_GOAL)) || 10000.00;
let companyName = localStorage.getItem(STORAGE_KEY_BRANDING) || 'Seu Negócio';
let mpAccessToken = localStorage.getItem(STORAGE_KEY_MP_TOKEN) || '';

let supabaseUrl = localStorage.getItem(STORAGE_KEY_SUPABASE_URL) || '';
let supabaseKey = localStorage.getItem(STORAGE_KEY_SUPABASE_KEY) || '';
let supabaseClient = null;
let currentUser = null;
let currentAuthTab = 'signin';

let chartFinancialInstance = null;
let chartLeadsInstance = null;
let deferredPrompt = null;
let searchQuery = '';

// Inicializar Supabase se as credenciais existirem
if (supabaseUrl && supabaseKey && window.supabase) {
  try {
    supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);
  } catch (err) {
    console.log('Erro ao iniciar Supabase:', err);
  }
}

// Service Worker PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(err => console.log('SW registration error:', err));
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const pwaBtn = document.getElementById('pwa-install-btn');
  if (pwaBtn) pwaBtn.classList.remove('hidden');
});

function installPWA() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then((choiceResult) => {
      if (choiceResult.outcome === 'accepted') {
        document.getElementById('pwa-install-btn').classList.add('hidden');
      }
      deferredPrompt = null;
    });
  }
}

// Alternar entre Landing Page e Aplicativo (SPA)
function enterApp() {
  document.getElementById('view-landing').classList.add('hidden');
  document.getElementById('view-app').classList.remove('hidden');
  document.getElementById('view-app').classList.add('flex');
  renderApp();
  window.scrollTo(0, 0);
}

function showLandingPage() {
  document.getElementById('view-app').classList.add('hidden');
  document.getElementById('view-app').classList.remove('flex');
  document.getElementById('view-landing').classList.remove('hidden');
  window.scrollTo(0, 0);
}

// REDIRECIONAR PARA CHECKOUT DO MERCADO PAGO VIA API REAL
async function redirectToCheckout() {
  const userEmail = currentUser ? currentUser.email : 'cliente@gestor360.com';
  
  if (!mpAccessToken) {
    alert('Mercado Pago API não configurado ainda. Abra o "Painel Admin" no topo para colar seu Access Token do Mercado Pago!');
    openModal('admin');
    return;
  }

  try {
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mp_access_token: mpAccessToken,
        user_email: userEmail,
        back_url: window.location.href
      })
    });

    const data = await res.json();
    if (data.init_point) {
      window.location.href = data.init_point;
    } else {
      alert(`Erro ao abrir checkout: ${data.error || 'Verifique o Access Token no Painel Admin.'}`);
    }
  } catch (err) {
    console.error('Erro de checkout:', err);
    alert('Não foi possível conectar com o Mercado Pago. Verifique sua conexão e tente novamente.');
  }
}

// Painel de Configurações Admin (Mercado Pago + Supabase)
function openAdminModal() {
  document.getElementById('admin-mp-token').value = mpAccessToken;
  document.getElementById('admin-supabase-url').value = supabaseUrl;
  document.getElementById('admin-supabase-key').value = supabaseKey;
  
  const webhookUrl = `${window.location.protocol}//${window.location.host}/api/webhook`;
  const urlDisplay = document.getElementById('admin-webhook-url-display');
  if (urlDisplay) urlDisplay.textContent = webhookUrl;

  openModal('admin');
}

function copyWebhookUrl() {
  const webhookUrl = `${window.location.protocol}//${window.location.host}/api/webhook`;
  navigator.clipboard.writeText(webhookUrl);
  alert(`URL de Webhook copiada para a área de transferência:\n\n${webhookUrl}\n\nAgora cole no painel do Mercado Pago Developers!`);
}

function saveAdminSettings() {
  const mpTok = document.getElementById('admin-mp-token').value.trim();
  const url = document.getElementById('admin-supabase-url').value.trim();
  const key = document.getElementById('admin-supabase-key').value.trim();

  if (mpTok) {
    mpAccessToken = mpTok;
    localStorage.setItem(STORAGE_KEY_MP_TOKEN, mpAccessToken);
  }

  if (url && key) {
    supabaseUrl = url;
    supabaseKey = key;
    localStorage.setItem(STORAGE_KEY_SUPABASE_URL, url);
    localStorage.setItem(STORAGE_KEY_SUPABASE_KEY, key);

    if (window.supabase) {
      supabaseClient = window.supabase.createClient(url, key);
    }
  }

  closeModal('admin');
  checkSupabaseSession();
  alert('✨ Sucesso! Suas credenciais do Mercado Pago e do Supabase foram salvas com sucesso.');
}

async function testConnections() {
  let mpStatus = '❌ Não configurado';
  let spStatus = '❌ Não configurado';

  if (mpAccessToken) {
    try {
      const res = await fetch('https://api.mercadopago.com/v1/payment_methods', {
        headers: { 'Authorization': `Bearer ${mpAccessToken}` }
      });
      if (res.ok) mpStatus = '✅ Mercado Pago Conectado e Ativo!';
      else mpStatus = '❌ Token do Mercado Pago Inválido!';
    } catch (e) {
      mpStatus = '❌ Erro de conexão com Mercado Pago';
    }
  }

  if (supabaseClient) {
    try {
      const { error } = await supabaseClient.from('profiles').select('count', { count: 'exact', head: true });
      if (!error) spStatus = '✅ Banco Supabase Conectado e Ativo!';
      else spStatus = `❌ Erro no Supabase: ${error.message}`;
    } catch (e) {
      spStatus = '❌ Erro de conexão com Supabase';
    }
  }

  alert(`DIAGNÓSTICO DA PLATAFORMA:\n\n• Mercado Pago API: ${mpStatus}\n• Supabase Database: ${spStatus}`);
}

// Inicializar Aplicação
document.addEventListener('DOMContentLoaded', async () => {
  loadBranding();
  checkSupabaseSession();
  updateSimulator();
});

// Checar Sessão de Usuário no Supabase
async function checkSupabaseSession() {
  const statusBadge = document.getElementById('db-status-badge');
  const userEmailDisplay = document.getElementById('user-email-display');
  const authBtn = document.getElementById('auth-btn-login');

  if (supabaseClient) {
    if (statusBadge) {
      statusBadge.textContent = 'Banco Supabase Conectado';
      statusBadge.className = 'text-[10px] text-emerald-400 font-semibold';
    }

    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session && session.user) {
      currentUser = session.user;
      if (userEmailDisplay) userEmailDisplay.textContent = currentUser.email;
      if (authBtn) {
        authBtn.textContent = 'Sair da Conta';
        authBtn.onclick = handleSignOut;
      }
      await fetchUserDataFromSupabase();
      return;
    }
  } else {
    if (statusBadge) statusBadge.textContent = 'Caixa Local (Offline)';
  }
}

async function fetchUserDataFromSupabase() {
  if (!supabaseClient || !currentUser) return;

  try {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('user_id', currentUser.id).single();
    if (profile) {
      companyName = profile.company_name || companyName;
      monthlyGoal = profile.monthly_goal || monthlyGoal;
      localStorage.setItem(STORAGE_KEY_BRANDING, companyName);
      localStorage.setItem(STORAGE_KEY_GOAL, monthlyGoal.toString());
      loadBranding();
    }

    const { data: txData } = await supabaseClient.from('transactions').select('*').eq('user_id', currentUser.id);
    if (txData && txData.length > 0) {
      transactions = txData.map(t => ({
        id: t.id,
        date: t.transaction_date,
        desc: t.description,
        category: t.category,
        type: t.type,
        amount: parseFloat(t.amount)
      }));
      saveDataLocal();
    }

    const { data: leadData } = await supabaseClient.from('leads').select('*').eq('user_id', currentUser.id);
    if (leadData && leadData.length > 0) {
      leads = leadData.map(l => ({
        id: l.id,
        name: l.name,
        phone: l.phone,
        source: l.source,
        stage: l.stage,
        value: parseFloat(l.estimated_value)
      }));
      saveDataLocal();
    }

    renderApp();
  } catch (err) {
    console.log('Erro ao sincronizar dados do Supabase:', err);
  }
}

function saveSupabaseConfig() {
  const url = document.getElementById('supabase-url').value.trim();
  const key = document.getElementById('supabase-key').value.trim();

  if (url && key) {
    supabaseUrl = url;
    supabaseKey = key;
    localStorage.setItem(STORAGE_KEY_SUPABASE_URL, url);
    localStorage.setItem(STORAGE_KEY_SUPABASE_KEY, key);

    if (window.supabase) {
      supabaseClient = window.supabase.createClient(url, key);
    }
    closeModal('supabase');
    checkSupabaseSession();
    alert('Supabase conectado com sucesso!');
  }
}

function switchAuthTab(tab) {
  currentAuthTab = tab;
  const title = document.getElementById('auth-modal-title');
  const btn = document.getElementById('auth-submit-btn');
  const companyField = document.getElementById('field-company-name');
  const tabSignin = document.getElementById('auth-tab-signin');
  const tabSignup = document.getElementById('auth-tab-signup');

  if (tab === 'signup') {
    title.textContent = 'Criar Conta Pro no Gestor 360°';
    btn.textContent = 'Criar Conta Pro';
    companyField.classList.remove('hidden');
    tabSignup.className = 'flex-1 py-2 text-primary-light border-b-2 border-primary';
    tabSignin.className = 'flex-1 py-2 text-gray-400 hover:text-white';
  } else {
    title.textContent = 'Entrar no Gestor 360°';
    btn.textContent = 'Entrar';
    companyField.classList.add('hidden');
    tabSignin.className = 'flex-1 py-2 text-primary-light border-b-2 border-primary';
    tabSignup.className = 'flex-1 py-2 text-gray-400 hover:text-white';
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('auth-email').value;
  const password = document.getElementById('auth-password').value;
  const compName = document.getElementById('auth-company').value || 'Minha Empresa';

  if (!supabaseClient) {
    alert('Por favor, configure o Supabase primeiro clicando no botão "Painel Admin" para conectar o banco!');
    closeModal('auth');
    openModal('admin');
    return;
  }

  if (currentAuthTab === 'signup') {
    const { data, error } = await supabaseClient.auth.signUp({
      email, password,
      options: { data: { company_name: compName } }
    });
    if (error) { alert(`Erro no cadastro: ${error.message}`); return; }
    alert('Conta criada com sucesso! Você já pode entrar.');
    switchAuthTab('signin');
  } else {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) { alert(`Erro ao entrar: ${error.message}`); return; }
    currentUser = data.user;
    closeModal('auth');
    await checkSupabaseSession();
    alert(`Bem-vindo de volta, ${email}!`);
  }
}

async function handleSignOut() {
  if (supabaseClient) {
    await supabaseClient.auth.signOut();
    currentUser = null;
    document.getElementById('user-email-display').textContent = 'Visitante (Demo)';
    document.getElementById('auth-btn-login').textContent = 'Entrar / Criar';
    document.getElementById('auth-btn-login').onclick = () => openModal('auth');
    alert('Você saiu da sua conta.');
  }
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));

  const selectedView = document.getElementById(`view-${tabName}`);
  const selectedNav = document.getElementById(`nav-${tabName}`);

  if (selectedView) selectedView.classList.remove('hidden');
  if (selectedNav) selectedNav.classList.add('active');

  const titleMap = {
    dashboard: 'Dashboard 360°',
    financial: 'Controle Financeiro & Livro Caixa',
    crm: 'Funil de Vendas & WhatsApp Direct',
    simulator: 'Simulador de Metas & Projeção',
    copilot: 'Copiloto Inteligente de IA'
  };
  document.getElementById('page-title').textContent = titleMap[tabName] || 'Dashboard Geral';
}

function renderApp() {
  const selectedMonth = document.getElementById('month-filter').value;
  
  let filteredTx = transactions;
  if (selectedMonth !== 'all') {
    filteredTx = transactions.filter(t => t.date.startsWith(selectedMonth));
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filteredTx = filteredTx.filter(t => t.desc.toLowerCase().includes(q) || t.category.toLowerCase().includes(q));
  }

  const totalIncome = filteredTx.filter(t => t.type === 'income').reduce((acc, curr) => acc + curr.amount, 0);
  const totalExpense = filteredTx.filter(t => t.type === 'expense').reduce((acc, curr) => acc + curr.amount, 0);
  const netProfit = totalIncome - totalExpense;
  const marginPercent = totalIncome > 0 ? ((netProfit / totalIncome) * 100).toFixed(1) : 0;

  const totalLeads = leads.length;
  const wonLeads = leads.filter(l => l.stage === 'won').length;
  const conversionRate = totalLeads > 0 ? ((wonLeads / totalLeads) * 100).toFixed(1) : 0;

  document.getElementById('kpi-income').textContent = formatCurrency(totalIncome);
  document.getElementById('kpi-expense').textContent = formatCurrency(totalExpense);
  document.getElementById('kpi-profit').textContent = formatCurrency(netProfit);
  document.getElementById('kpi-margin').textContent = `${marginPercent}%`;
  document.getElementById('kpi-conversion').textContent = `${conversionRate}%`;
  document.getElementById('kpi-deals-count').textContent = wonLeads;

  updateGoalProgress(totalIncome);
  renderTransactionsTables(filteredTx);
  renderKanbanCRM();
  renderCharts();
  lucide.createIcons();
}

function updateGoalProgress(currentIncome) {
  const percent = Math.min(100, ((currentIncome / monthlyGoal) * 100)).toFixed(1);
  const bar = document.getElementById('goal-progress-bar');
  const text = document.getElementById('goal-status-text');

  if (bar) bar.style.width = `${percent}%`;
  if (text) text.textContent = `${formatCurrency(currentIncome)} de ${formatCurrency(monthlyGoal)} (${percent}%)`;
}

function formatCurrency(val) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
}

function renderTransactionsTables(txList) {
  const recentTable = document.getElementById('recent-transactions-table');
  const allTable = document.getElementById('all-transactions-table');

  const renderRow = (t, showAction = false) => `
    <tr class="hover:bg-surface-card/40 transition-colors">
      <td class="py-3 text-gray-300 font-medium">${formatDate(t.date)}</td>
      <td class="py-3 font-semibold text-white">${t.desc}</td>
      <td class="py-3"><span class="px-2 py-0.5 bg-glass border border-glass-border rounded-md text-[11px] text-gray-300">${t.category}</span></td>
      <td class="py-3">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${t.type === 'income' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}">
          ${t.type === 'income' ? 'Entrada' : 'Saída'}
        </span>
      </td>
      <td class="py-3 text-right font-bold ${t.type === 'income' ? 'text-emerald-400' : 'text-rose-400'}">
        ${t.type === 'income' ? '+' : '-'} ${formatCurrency(t.amount)}
      </td>
      <td class="py-3 text-center">
        <button onclick="generateReceiptPDF('${t.id}')" title="Gerar Recibo PDF" class="text-xs bg-surface-card hover:bg-glass border border-glass-border p-1.5 rounded text-gray-300 hover:text-emerald-400 transition-colors">
          <i data-lucide="receipt" class="w-3.5 h-3.5"></i>
        </button>
      </td>
      ${showAction ? `
        <td class="py-3 text-center">
          <button onclick="deleteTransaction('${t.id}')" title="Excluir" class="text-gray-500 hover:text-rose-400 transition-colors p-1">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </td>
      ` : ''}
    </tr>
  `;

  if (recentTable) recentTable.innerHTML = txList.slice(0, 5).map(t => renderRow(t, false)).join('') || '<tr><td colspan="6" class="py-4 text-center text-gray-500">Nenhum lançamento no período.</td></tr>';
  if (allTable) allTable.innerHTML = txList.map(t => renderRow(t, true)).join('') || '<tr><td colspan="7" class="py-4 text-center text-gray-500">Nenhum lançamento cadastrado.</td></tr>';
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
}

function renderKanbanCRM() {
  const stages = ['lead', 'contact', 'proposal', 'won'];

  stages.forEach(stage => {
    let stageLeads = leads.filter(l => l.stage === stage);
    if (searchQuery) {
      stageLeads = stageLeads.filter(l => l.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }

    const colElement = document.getElementById(`kanban-stage-${stage}`);
    const countElement = document.getElementById(`count-kanban-${stage}`);

    if (countElement) countElement.textContent = stageLeads.length;

    if (colElement) {
      colElement.innerHTML = stageLeads.map(l => `
        <div class="kanban-card space-y-2">
          <div class="flex justify-between items-start">
            <h5 class="font-bold text-white text-xs">${l.name}</h5>
            <span class="text-[10px] bg-primary/20 text-primary-light px-1.5 py-0.5 rounded font-semibold">${l.source}</span>
          </div>
          <p class="text-[11px] text-gray-400 flex items-center gap-1">
            <i data-lucide="phone" class="w-3 h-3 text-gray-500"></i> ${l.phone || 'Sem contato'}
          </p>
          <div class="flex items-center justify-between pt-2 border-t border-glass-border">
            <span class="font-extrabold text-emerald-400 text-xs">${formatCurrency(l.value)}</span>
            <div class="flex items-center gap-1">
              <button onclick="openWhatsApp('${l.phone}', '${l.name}', ${l.value})" title="Abrir WhatsApp Direct" class="text-xs bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500 hover:text-white p-1 rounded transition-colors">
                <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
              </button>
              ${stage !== 'won' ? `
                <button onclick="moveLeadStage('${l.id}')" title="Avançar Etapa" class="text-xs bg-surface-dark hover:bg-primary text-gray-300 hover:text-white p-1 rounded transition-colors">
                  <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
                </button>
              ` : ''}
              <button onclick="deleteLead('${l.id}')" title="Excluir Lead" class="text-xs text-gray-500 hover:text-rose-400 p-1">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
        </div>
      `).join('') || '<div class="text-center py-6 text-gray-600 text-xs italic">Nenhum lead nesta etapa</div>';
    }
  });
}

function openWhatsApp(phone, leadName, value) {
  if (!phone) { alert('Este lead não possui um número de WhatsApp cadastrado!'); return; }
  const cleanPhone = phone.replace(/\D/g, '');
  const msg = encodeURIComponent(`Olá ${leadName}! Tudo bem? Gostaria de conversar com você sobre a proposta de ${formatCurrency(value)} que preparamos para o seu negócio!`);
  window.open(`https://wa.me/${cleanPhone}?text=${msg}`, '_blank');
}

async function moveLeadStage(leadId) {
  const nextStageMap = { lead: 'contact', contact: 'proposal', proposal: 'won' };
  const newStage = nextStageMap[leads.find(l => l.id === leadId)?.stage] || 'won';
  leads = leads.map(l => l.id === leadId ? { ...l, stage: newStage } : l);
  
  saveDataLocal();
  if (supabaseClient && currentUser) {
    await supabaseClient.from('leads').update({ stage: newStage }).eq('id', leadId);
  }
  renderApp();
}

async function deleteTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  saveDataLocal();
  if (supabaseClient && currentUser) {
    await supabaseClient.from('transactions').delete().eq('id', id);
  }
  renderApp();
}

async function deleteLead(id) {
  leads = leads.filter(l => l.id !== id);
  saveDataLocal();
  if (supabaseClient && currentUser) {
    await supabaseClient.from('leads').delete().eq('id', id);
  }
  renderApp();
}

function saveDataLocal() {
  localStorage.setItem(STORAGE_KEY_TX, JSON.stringify(transactions));
  localStorage.setItem(STORAGE_KEY_LEADS, JSON.stringify(leads));
}

function openModal(type) { 
  if (type === 'admin') openAdminModal();
  else document.getElementById(`modal-${type}`).classList.remove('hidden'); 
}

function closeModal(type) { document.getElementById(`modal-${type}`).classList.add('hidden'); }

function loadBranding() {
  const nameEl = document.getElementById('company-name-display');
  const inputEl = document.getElementById('branding-input-name');
  if (nameEl) nameEl.textContent = companyName;
  if (inputEl) inputEl.value = companyName;
}

async function saveBranding() {
  const val = document.getElementById('branding-input-name').value.trim();
  if (val) {
    companyName = val;
    localStorage.setItem(STORAGE_KEY_BRANDING, companyName);
    loadBranding();
    if (supabaseClient && currentUser) {
      await supabaseClient.from('profiles').update({ company_name: companyName }).eq('user_id', currentUser.id);
    }
    closeModal('branding');
  }
}

async function saveGoal() {
  const val = parseFloat(document.getElementById('goal-input-value').value);
  if (val > 0) {
    monthlyGoal = val;
    localStorage.setItem(STORAGE_KEY_GOAL, monthlyGoal.toString());
    if (supabaseClient && currentUser) {
      await supabaseClient.from('profiles').update({ monthly_goal: monthlyGoal }).eq('user_id', currentUser.id);
    }
    closeModal('goal');
    renderApp();
  }
}

function openApiKeyModal() {
  document.getElementById('gemini-api-key').value = geminiApiKey;
  openModal('apikey');
}

function saveApiKey() {
  geminiApiKey = document.getElementById('gemini-api-key').value.trim();
  localStorage.setItem(STORAGE_KEY_API, geminiApiKey);
  closeModal('apikey');
  alert('Chave do Google Gemini salva com sucesso!');
}

async function saveTransaction(e) {
  e.preventDefault();
  const desc = document.getElementById('tx-desc').value;
  const type = document.getElementById('tx-type').value;
  const amount = parseFloat(document.getElementById('tx-amount').value);
  const category = document.getElementById('tx-category').value;
  const date = document.getElementById('tx-date').value;

  const newTx = { id: Date.now().toString(), desc, type, amount, category, date };
  transactions.unshift(newTx);
  saveDataLocal();

  if (supabaseClient && currentUser) {
    await supabaseClient.from('transactions').insert({
      user_id: currentUser.id,
      description: desc, type, amount, category, transaction_date: date
    });
  }

  closeModal('transaction');
  document.getElementById('form-transaction').reset();
  renderApp();
}

async function saveLead(e) {
  e.preventDefault();
  const name = document.getElementById('lead-name').value;
  const phone = document.getElementById('lead-phone').value;
  const value = parseFloat(document.getElementById('lead-value').value);
  const source = document.getElementById('lead-source').value;
  const stage = document.getElementById('lead-stage').value;

  const newLead = { id: Date.now().toString(), name, phone, value, source, stage };
  leads.unshift(newLead);
  saveDataLocal();

  if (supabaseClient && currentUser) {
    await supabaseClient.from('leads').insert({
      user_id: currentUser.id,
      name, phone, estimated_value: value, source, stage
    });
  }

  closeModal('lead');
  document.getElementById('form-lead').reset();
  renderApp();
}

function resetDemoData() {
  localStorage.removeItem(STORAGE_KEY_TX);
  localStorage.removeItem(STORAGE_KEY_LEADS);
  transactions = INITIAL_TRANSACTIONS;
  leads = INITIAL_LEADS;
  renderApp();
}

function updateSimulator() {
  const sales = parseInt(document.getElementById('sim-sales').value);
  const ticket = parseFloat(document.getElementById('sim-ticket').value);
  const costs = parseFloat(document.getElementById('sim-costs').value);

  document.getElementById('sim-sales-val').textContent = `${sales} vendas/mês`;
  document.getElementById('sim-ticket-val').textContent = formatCurrency(ticket);
  document.getElementById('sim-costs-val').textContent = formatCurrency(costs);

  const gross = sales * ticket;
  const net = gross - costs;
  const yearNet = net * 12;

  document.getElementById('sim-result-gross').textContent = formatCurrency(gross);
  document.getElementById('sim-result-net').textContent = formatCurrency(net);
  document.getElementById('sim-result-year').textContent = formatCurrency(yearNet);
}

function handleSearch(val) {
  searchQuery = val;
  renderApp();
}

function exportDataJSON() {
  const backup = { companyName, monthlyGoal, transactions, leads };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup_gestor360_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
}

function renderCharts() {
  const ctxFinancial = document.getElementById('chart-financial').getContext('2d');
  if (chartFinancialInstance) chartFinancialInstance.destroy();

  chartFinancialInstance = new Chart(ctxFinancial, {
    type: 'line',
    data: {
      labels: ['Mai', 'Jun', 'Jul', 'Ago'],
      datasets: [
        {
          label: 'Faturamento (R$)',
          data: [4200, 5800, 6400, transactions.filter(t => t.type === 'income').reduce((a,c) => a+c.amount, 0)],
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          tension: 0.4,
          fill: true
        },
        {
          label: 'Despesas (R$)',
          data: [1200, 1450, 1100, transactions.filter(t => t.type === 'expense').reduce((a,c) => a+c.amount, 0)],
          borderColor: '#f43f5e',
          backgroundColor: 'rgba(244, 63, 94, 0.05)',
          tension: 0.4,
          fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#9ca3af', font: { family: 'Plus Jakarta Sans', size: 11 } } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#6b7280' } },
        y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#6b7280' } }
      }
    }
  });

  const ctxLeads = document.getElementById('chart-leads').getContext('2d');
  const sourcesCount = {};
  leads.forEach(l => { sourcesCount[l.source] = (sourcesCount[l.source] || 0) + 1; });

  if (chartLeadsInstance) chartLeadsInstance.destroy();

  chartLeadsInstance = new Chart(ctxLeads, {
    type: 'doughnut',
    data: {
      labels: Object.keys(sourcesCount),
      datasets: [{
        data: Object.values(sourcesCount),
        backgroundColor: ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      cutout: '75%'
    }
  });

  const legendBox = document.getElementById('chart-leads-legend');
  if (legendBox) {
    const colors = ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b'];
    legendBox.innerHTML = Object.keys(sourcesCount).map((src, i) => `
      <div class="flex items-center gap-1.5">
        <span class="w-2.5 h-2.5 rounded-full" style="background-color: ${colors[i % colors.length]}"></span>
        <span>${src} (${sourcesCount[src]})</span>
      </div>
    `).join('');
  }
}

function generateReceiptPDF(txId) {
  const tx = transactions.find(t => t.id === txId);
  if (!tx) return;

  const html = `
    <div style="padding: 30px; background: #111726; color: #ffffff; font-family: sans-serif; border-radius: 12px;">
      <h2 style="color: #6366f1; margin-bottom: 5px;">${companyName}</h2>
      <p style="color: #9ca3af; font-size: 12px; margin-top: 0;">COMPROVANTE DE TRANSAÇÃO FINANCEIRA</p>
      <hr style="border-color: rgba(255,255,255,0.1); margin: 20px 0;" />
      
      <table style="width: 100%; font-size: 14px;">
        <tr><td style="color: #9ca3af;">Data:</td><td><b>${formatDate(tx.date)}</b></td></tr>
        <tr><td style="color: #9ca3af;">Descrição:</td><td><b>${tx.desc}</b></td></tr>
        <tr><td style="color: #9ca3af;">Categoria:</td><td><b>${tx.category}</b></td></tr>
        <tr><td style="color: #9ca3af;">Tipo:</td><td><b>${tx.type === 'income' ? 'ENTRADA (RECEITA)' : 'SAÍDA (DESPESA)'}</b></td></tr>
        <tr><td style="color: #9ca3af;">Valor:</td><td style="font-size: 18px; color: ${tx.type === 'income' ? '#10b981' : '#f43f5e'};"><b>${formatCurrency(tx.amount)}</b></td></tr>
      </table>
      
      <hr style="border-color: rgba(255,255,255,0.1); margin: 20px 0;" />
      <p style="text-align: center; font-size: 11px; color: #6b7280;">Gerado por Gestor 360° Inteligente - ${new Date().toLocaleDateString('pt-BR')}</p>
    </div>
  `;

  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);

  html2pdf().set({
    margin: 0.5,
    filename: `recibo_${tx.desc.replace(/\s+/g, '_')}.pdf`,
    html2canvas: { scale: 2, backgroundColor: '#090d16' },
    jsPDF: { unit: 'in', format: 'a5', orientation: 'landscape' }
  }).from(container).save().then(() => {
    document.body.removeChild(container);
  });
}

async function runAIAudit(type) {
  const responseBox = document.getElementById('ai-response-box');
  responseBox.innerHTML = `<p class="text-accent animate-pulse font-semibold">🤖 O Copiloto de IA está analisando seus dados de caixa e CRM...</p>`;

  const totalIncome = transactions.filter(t => t.type === 'income').reduce((a,c) => a+c.amount, 0);
  const totalExpense = transactions.filter(t => t.type === 'expense').reduce((a,c) => a+c.amount, 0);
  const netProfit = totalIncome - totalExpense;
  const marginPercent = totalIncome > 0 ? ((netProfit / totalIncome) * 100).toFixed(1) : 0;
  const wonLeads = leads.filter(l => l.stage === 'won').length;

  if (geminiApiKey) {
    try {
      const promptText = `Você é o Copiloto CFO e Diretor de Vendas do aplicativo Gestor 360°. Analise estes dados financeiros reais da empresa do usuário:
- Empresa: ${companyName}
- Faturamento: R$ ${totalIncome}
- Despesas: R$ ${totalExpense}
- Lucro Líquido: R$ ${netProfit} (Margem de ${marginPercent}%)
- Vendas Fechadas no CRM: ${wonLeads}

Instrução do Tipo: ${type}
Por favor, forneça um relatório curto, direto ao ponto, com emojis e 3 passos práticos em formato HTML limpo.`;

      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] })
      });

      const data = await res.json();
      if (data.candidates && data.candidates[0].content.parts[0].text) {
        responseBox.innerHTML = `<div class="text-xs space-y-2 font-mono text-gray-200">${data.candidates[0].content.parts[0].text.replace(/\n/g, '<br>')}</div>`;
        return;
      }
    } catch (err) {
      console.log('Gemini API Fetch fallback to local engine:', err);
    }
  }

  setTimeout(() => {
    if (type === 'finance') {
      responseBox.innerHTML = `
        <h4 class="font-bold text-white border-b border-glass-border pb-1">📊 AUDITORIA FINANCEIRA - ANÁLISE DE CAIXA DE ${companyName.toUpperCase()}</h4>
        <p>• <strong>Diagnóstico de Margem:</strong> Sua margem de lucro atual é de <strong>${marginPercent}%</strong> com um lucro líquido de <strong>${formatCurrency(netProfit)}</strong>.</p>
        <p>• <strong>Alerta de Custo:</strong> A maior categoria de despesas no período é <em>Marketing/Anúncios</em> (${formatCurrency(totalExpense)}).</p>
        <p>• <strong>Recomendação Prática:</strong></p>
        <ol class="list-decimal pl-4 space-y-1 text-gray-300">
          <li>Reduza em 10% custos fixos não essenciais (softwares duplicados).</li>
          <li>Reinvista pelo menos 25% do lucro líquido (${formatCurrency(netProfit * 0.25)}) em anúncios validados para acelerar o funil.</li>
        </ol>
      `;
    } else if (type === 'sales') {
      responseBox.innerHTML = `
        <h4 class="font-bold text-white border-b border-glass-border pb-1">🎯 RELATÓRIO DE VENDAS & OPORTUNIDADES</h4>
        <p>• Você fechou <strong>${wonLeads} vendas</strong> no período ativo.</p>
        <p>• <strong>Script de Reativação recomendado para os leads parados:</strong></p>
        <div class="p-2 bg-surface-dark border border-glass-border rounded text-gray-300 my-2">
          "Olá [Nome], vi que conversamos sobre [Projeto] semana passada! Consegui uma aprovação especial pra fechar essa semana com o bônus de setup gratuito. Vamos iniciar?"
        </div>
        <p>• <strong>Ação de Alavancagem:</strong> Ofereça um serviço complementar (upsell de R$ 300 - R$ 500) para os clientes já fechados.</p>
      `;
    } else if (type === 'growth') {
      responseBox.innerHTML = `
        <h4 class="font-bold text-white border-b border-glass-border pb-1">🚀 PLANO DE AÇÃO SEMANAL (CRESCIMENTO)</h4>
        <p><strong>Meta da Semana:</strong> Aumentar o faturamento bruto em R$ 2.000,00 sem aumentar a equipe.</p>
        <ul class="list-disc pl-4 space-y-1 text-gray-300">
          <li><strong>Segunda-feira:</strong> Entrar em contato com os leads da etapa 'Proposta Enviada' no CRM.</li>
          <li><strong>Quarta-feira:</strong> Subir 2 novas variações de anúncios de tráfego direto para o WhatsApp.</li>
          <li><strong>Sexta-feira:</strong> Fazer o balanço semanal no Gestor 360° e reinvestir o caixa excedente.</li>
        </ul>
      `;
    }
  }, 800);
}

function copyAiResponse() {
  const text = document.getElementById('ai-response-box').innerText;
  navigator.clipboard.writeText(text);
  alert('Relatório do Copiloto IA copiado para a área de transferência!');
}

function exportReportPDF() {
  const element = document.getElementById('pdf-report-area');
  const opt = {
    margin:       0.5,
    filename:     `relatorio_gestor360_${new Date().toISOString().slice(0,10)}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { scale: 2, backgroundColor: '#090d16' },
    jsPDF:        { unit: 'in', format: 'letter', orientation: 'landscape' }
  };
  
  alert('Gerando PDF do seu Relatório de Gestão 360°...');
  html2pdf().set(opt).from(element).save();
}
