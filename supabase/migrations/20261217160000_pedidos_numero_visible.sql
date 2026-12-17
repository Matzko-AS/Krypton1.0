CREATE SEQUENCE IF NOT EXISTS public.pedidos_numero_pedido_seq
  START WITH 11
  INCREMENT BY 1
  NO CYCLE;

ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS numero_pedido integer;

CREATE UNIQUE INDEX IF NOT EXISTS pedidos_numero_pedido_unique_idx
  ON public.pedidos (numero_pedido);

CREATE OR REPLACE FUNCTION public.asignar_numero_pedido_chatbot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW.origen = 'chatbot' AND NEW.conversacion_id IS NOT NULL THEN
    NEW.numero_pedido := nextval('public.pedidos_numero_pedido_seq'::regclass);
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS asignar_numero_pedido_chatbot ON public.pedidos;

CREATE TRIGGER asignar_numero_pedido_chatbot
  BEFORE INSERT ON public.pedidos
  FOR EACH ROW
  EXECUTE FUNCTION public.asignar_numero_pedido_chatbot();
