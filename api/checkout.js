// api/checkout.js - Serverless Function para Criar Preferência de Pagamento no Mercado Pago
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Método não permitido.' });
  }

  const { mp_access_token, user_email, back_url } = req.body;

  const accessToken = mp_access_token || process.env.MERCADO_PAGO_ACCESS_TOKEN;

  if (!accessToken) {
    return res.status(400).json({ error: 'Mercado Pago Access Token é obrigatório.' });
  }

  const host = req.headers.host || 'gestor360app.vercel.app';
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  const notificationUrl = `${protocol}://${host}/api/webhook`;

  try {
    // Criar preferência de pagamento de R$ 47,00 no Mercado Pago
    const preferenceBody = {
      items: [
        {
          id: 'gestor360_pro_monthly',
          title: 'Gestor 360° Inteligente - Assinatura Pro Mensal',
          description: 'Acesso completo ao sistema de gestão, CRM WhatsApp e Copiloto de IA por 30 dias',
          quantity: 1,
          currency_id: 'BRL',
          unit_price: 47.00
        }
      ],
      payer: {
        email: user_email || 'cliente@gestor360.com'
      },
      external_reference: user_email || 'cliente_gestor360',
      back_urls: {
        success: back_url || `${protocol}://${host}/?status=success`,
        failure: back_url || `${protocol}://${host}/?status=failure`,
        pending: back_url || `${protocol}://${host}/?status=pending`
      },
      auto_return: 'approved',
      notification_url: notificationUrl
    };

    const mpResponse = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(preferenceBody)
    });

    const mpData = await mpResponse.json();

    if (mpData.init_point) {
      return res.status(200).json({
        id: mpData.id,
        init_point: mpData.init_point,
        sandbox_init_point: mpData.sandbox_init_point
      });
    } else {
      return res.status(400).json({ error: 'Erro ao criar preferência no Mercado Pago', details: mpData });
    }
  } catch (error) {
    console.error('Erro na API de Checkout do Mercado Pago:', error);
    return res.status(500).json({ error: error.message });
  }
}
