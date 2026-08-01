-- ==============================================================================
-- GESTOR 360° INTELIGENTE - ESTRUTURA DO BANCO DE DADOS SUPABASE (PRODUÇÃO)
-- ==============================================================================
-- Instruções: 
-- 1. Abra seu painel no Supabase (https://supabase.com)
-- 2. Vá no menu "SQL Editor"
-- 3. Cole todo o conteúdo deste arquivo e clique em "RUN"
-- ==============================================================================

-- 1. EXTENSÃO UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. TABELA DE PERFIS DE USUÁRIOS & ASSINATURAS (PROFILES)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    company_name TEXT DEFAULT 'Minha Empresa',
    monthly_goal NUMERIC(12,2) DEFAULT 10000.00,
    subscription_status TEXT DEFAULT 'trial', -- 'trial', 'active', 'expired', 'cancelled'
    subscription_expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '7 days'),
    mercadopago_customer_id TEXT,
    mercadopago_payment_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. TABELA DE TRANSAÇÕES FINANCEIRAS (TRANSACTIONS)
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    amount NUMERIC(12,2) NOT NULL,
    category TEXT DEFAULT 'Vendas',
    transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. TABELA DE LEADS DO FUNIL DE VENDAS & WHATSAPP (LEADS)
CREATE TABLE IF NOT EXISTS public.leads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT,
    source TEXT DEFAULT 'Meta Ads',
    stage TEXT DEFAULT 'lead' CHECK (stage IN ('lead', 'contact', 'proposal', 'won')),
    estimated_value NUMERIC(12,2) DEFAULT 0.00,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 5. ATIVAR ROW LEVEL SECURITY (RLS) - SEGURANÇA TOTAL POR USUÁRIO
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- POLÍTICAS PARA PROFILES
CREATE POLICY "Usuário lê seu próprio perfil" ON public.profiles
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Usuário atualiza seu próprio perfil" ON public.profiles
    FOR UPDATE USING (auth.uid() = user_id);

-- POLÍTICAS PARA TRANSACTIONS
CREATE POLICY "Usuário gerencia suas próprias transações" ON public.transactions
    FOR ALL USING (auth.uid() = user_id);

-- POLÍTICAS PARA LEADS
CREATE POLICY "Usuário gerencia seus próprios leads" ON public.leads
    FOR ALL USING (auth.uid() = user_id);

-- ==============================================================================
-- 6. TRIGGER AUTOMÁTICO PARA CRIAR PERFIL AO REGISTRAR NO SUPABASE AUTH
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (user_id, email, company_name)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'company_name', 'Minha Empresa')
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- GATILHO QUE RODA ASSIM QUE O USUÁRIO CRIA CONTA
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
