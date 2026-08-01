// api/webhook.js - Serverless Function para Vercel
// Recebe os Webhooks do Mercado Pago e ativa a assinatura do usuário no Supabase automaticamente!

import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  // Configurar CORS
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Apenas método POST é suportado para webhooks.' });
  }

  const { type, action, data } = req.body;
  console.log('Webhook Mercado Pago recebido:', { type, action, data });

  // Pegar variáveis de ambiente ou body
  const supabaseUrl = process.env.SUPABASE_URL || req.query.supabase_url;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || req.query.supabase_key;
  const mpAccessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN || req.query.mp_token;

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(400).json({ error: 'Supabase credentials missing in server environment.' });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // 1. Processar Notificação de Pagamento Aprovado
    if (type === 'payment' || action === 'payment.created' || action === 'payment.updated') {
      const paymentId = data ? data.id : req.body.id;

      if (!paymentId || !mpAccessToken) {
        return res.status(200).json({ received: true, status: 'Ignorado (faltam credenciais)' });
      }

      // Buscar detalhes do pagamento na API do Mercado Pago
      const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
        headers: {
          'Authorization': `Bearer ${mpAccessToken}`
        }
      });

      const paymentData = await mpResponse.json();

      if (paymentData.status === 'approved') {
        const userEmail = paymentData.payer?.email || paymentData.external_reference;

        if (userEmail) {
          // Atualizar o status da assinatura do usuário no Supabase para 'active' com 30 dias de acesso
          const expiresAt = new Date();
          expiresAt.setDate(expiresAt.getDate() + 30);

          const { data: profile, error } = await supabase
            .from('profiles')
            .update({
              subscription_status: 'active',
              subscription_expires_at: expiresAt.toISOString(),
              mercadopago_payment_id: paymentId.toString(),
              updated_at: new Date().toISOString()
            })
            .eq('email', userEmail);

          console.log(`Assinatura ativada no Supabase para ${userEmail}:`, profile, error);
        }
      }
    }

    return res.status(200).json({ received: true, status: 'success' });
  } catch (error) {
    console.error('Erro ao processar webhook do Mercado Pago:', error);
    return res.status(500).json({ error: error.message });
  }
}
