-- Prevent clients from self-elevating to Pro
-- Only service_role (e.g. RevenueCat webhooks) can modify is_pro / pro_expires_at
CREATE OR REPLACE FUNCTION prevent_pro_self_update()
RETURNS TRIGGER AS $$
DECLARE
  jwt_role text;
BEGIN
  BEGIN
    jwt_role := coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '');
  EXCEPTION WHEN OTHERS THEN
    jwt_role := '';
  END;

  IF jwt_role != 'service_role' THEN
    NEW.is_pro := OLD.is_pro;
    NEW.pro_expires_at := OLD.pro_expires_at;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS protect_pro_columns ON profiles;
CREATE TRIGGER protect_pro_columns
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION prevent_pro_self_update();
