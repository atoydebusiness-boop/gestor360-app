-- ===============================================================
-- GESTOR 360° INTELIGENTE - SCRIPT SQL DE BANCO DE DADOS (SUPABASE)
-- Cole este código no "SQL Editor" do seu painel Supabase (supabase.com)
-- ===============================================================

-- 1. Criar Tabela de Perfis de Empresas
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  company_name TEXT DEFAULT 'Minha Empresa',
  monthly_goal NUMERIC(12,2) DEFAULT 10000.00,
  subscription_status TEXT DEFAULT 'active', -- active, trial, canceled
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Criar Tabela de Transações Financeiras
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  type TEXT CHECK (type IN ('income', 'expense')) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Criar Tabela de Leads / Funil CRM
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  source TEXT DEFAULT 'Meta Ads',
  stage TEXT CHECK (stage IN ('lead', 'contact', 'proposal', 'won')) DEFAULT 'lead',
  estimated_value NUMERIC(12,2) DEFAULT 0.00,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ===============================================================
-- SEGURANÇA (ROW LEVEL SECURITY - RLS)
-- Garante que CADA USUÁRIO só veja e edite os seus próprios dados!
-- ===============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- Políticas de Acesso para Perfis
CREATE POLICY "Usuário acessa o próprio perfil" ON public.profiles
  FOR ALL USING (auth.uid() = user_id);

-- Políticas de Acesso para Transações
CREATE POLICY "Usuário gerencia suas próprias transações" ON public.transactions
  FOR ALL USING (auth.uid() = user_id);

-- Políticas de Acesso para Leads
CREATE POLICY "Usuário gerencia seus próprios leads" ON public.leads
  FOR ALL USING (auth.uid() = user_id);

-- Trigger Automático: Cria perfil assim que o usuário faz cadastro
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, company_name)
  VALUES (new.id, COALESCE(new.raw_user_meta_data->>'company_name', 'Minha Empresa'));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
