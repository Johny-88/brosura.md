do $migration$
declare definition text; patched text;
begin
 definition:=pg_get_functiondef('private.business_billing_api(text,uuid,jsonb)'::regprocedure);
 patched:=replace(definition,'select id,delta_bani,balance_after_bani,kind,reason,created_at from private.sms_credit_ledger where business_id=p_business_id order by id desc limit 50','select l.id,l.delta_bani,l.balance_after_bani,l.kind,l.reason,l.created_at from private.sms_credit_ledger l where l.business_id=p_business_id order by l.id desc limit 50');
 if patched=definition then raise exception 'Expected billing ledger query not found';end if;
 execute patched;
end $migration$;