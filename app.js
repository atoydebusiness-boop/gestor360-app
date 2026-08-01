// Estado Global da Aplicação com LocalStorage
const STORAGE_KEY_TX = 'gestor360_transactions_v1';
const STORAGE_KEY_LEADS = 'gestor360_leads_v1';
const STORAGE_KEY_API = 'gestor360_gemini_key_v1';
const STORAGE_KEY_GOAL = 'gestor360_monthly_goal_v1';
const STORAGE_KEY_BRANDING = 'gestor360_company_name_v1';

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

let chartFinancialInstance = null;
let chartLeadsInstance = null;
let deferredPrompt = null;
let searchQuery = '';

// PWA Service Worker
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

// Inicializar Aplicação
document.addEventListener('DOMContentLoaded', () => {
  loadBranding();
  renderApp();
  updateSimulator();
});

// Alternar Abas (Tabs)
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

// Renderização Geral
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

  // Atualizar Barra de Progresso da Meta
  updateGoalProgress(totalIncome);

  renderTransactionsTables(filteredTx);
  renderKanbanCRM();
  renderCharts();
  lucide.createIcons();
}

// Atualizar Barra de Meta do Mês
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

// Renderizar CRM Kanban + WhatsApp Direct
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
              <!-- Botão WhatsApp Direct -->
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

// Abrir WhatsApp Direct com Mensagem Pronta de Vendas
function openWhatsApp(phone, leadName, value) {
  if (!phone) {
    alert('Este lead não possui um número de WhatsApp cadastrado!');
    return;
  }
  const cleanPhone = phone.replace(/\D/g, '');
  const msg = encodeURIComponent(`Olá ${leadName}! Tudo bem? Gostaria de conversar com você sobre a proposta de ${formatCurrency(value)} que preparamos para o seu negócio!`);
  window.open(`https://wa.me/${cleanPhone}?text=${msg}`, '_blank');
}

function moveLeadStage(leadId) {
  const nextStageMap = { lead: 'contact', contact: 'proposal', proposal: 'won' };
  leads = leads.map(l => l.id === leadId ? { ...l, stage: nextStageMap[l.stage] || l.stage } : l);
  saveData();
  renderApp();
}

function deleteTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  saveData();
  renderApp();
}

function deleteLead(id) {
  leads = leads.filter(l => l.id !== id);
  saveData();
  renderApp();
}

function saveData() {
  localStorage.setItem(STORAGE_KEY_TX, JSON.stringify(transactions));
  localStorage.setItem(STORAGE_KEY_LEADS, JSON.stringify(leads));
}

function openModal(type) { document.getElementById(`modal-${type}`).classList.remove('hidden'); }
function closeModal(type) { document.getElementById(`modal-${type}`).classList.add('hidden'); }

// Personalização da Marca
function loadBranding() {
  const nameEl = document.getElementById('company-name-display');
  const inputEl = document.getElementById('branding-input-name');
  if (nameEl) nameEl.textContent = companyName;
  if (inputEl) inputEl.value = companyName;
}

function saveBranding() {
  const val = document.getElementById('branding-input-name').value.trim();
  if (val) {
    companyName = val;
    localStorage.setItem(STORAGE_KEY_BRANDING, companyName);
    loadBranding();
    closeModal('branding');
  }
}

// Salvar Meta
function saveGoal() {
  const val = parseFloat(document.getElementById('goal-input-value').value);
  if (val > 0) {
    monthlyGoal = val;
    localStorage.setItem(STORAGE_KEY_GOAL, monthlyGoal.toString());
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

function saveTransaction(e) {
  e.preventDefault();
  transactions.unshift({
    id: Date.now().toString(),
    desc: document.getElementById('tx-desc').value,
    type: document.getElementById('tx-type').value,
    amount: parseFloat(document.getElementById('tx-amount').value),
    category: document.getElementById('tx-category').value,
    date: document.getElementById('tx-date').value
  });
  saveData();
  closeModal('transaction');
  document.getElementById('form-transaction').reset();
  renderApp();
}

function saveLead(e) {
  e.preventDefault();
  leads.unshift({
    id: Date.now().toString(),
    name: document.getElementById('lead-name').value,
    phone: document.getElementById('lead-phone').value,
    value: parseFloat(document.getElementById('lead-value').value),
    source: document.getElementById('lead-source').value,
    stage: document.getElementById('lead-stage').value
  });
  saveData();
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

// Simulador de Metas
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

// Pesquisa Global
function handleSearch(val) {
  searchQuery = val;
  renderApp();
}

// Backup JSON
function exportDataJSON() {
  const backup = { companyName, monthlyGoal, transactions, leads };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup_gestor360_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
}

// Renderização dos Gráficos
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

// Gerar Recibo PDF Individual de Transação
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

// Executar Auditoria de IA Real (Gemini API se houver chave, ou Motor Analítico Avançado)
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
