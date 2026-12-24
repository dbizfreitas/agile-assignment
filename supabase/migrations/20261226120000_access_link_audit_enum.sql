-- Issue #298. Isolado em migration própria: um valor de enum recém-criado não
-- pode ser usado na mesma transação em que foi adicionado (ver
-- 20260829120000_user_delete_audit_enum.sql).
ALTER TYPE public.role_audit_action ADD VALUE IF NOT EXISTS 'access_link';
