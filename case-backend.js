(() => {
  'use strict';
  const config = window.FavorCaseConfig;
  let publicClient;
  let staffClient;
  function makeClient(staff) {
    if (!config?.url || !config?.publishableKey || !window.FavorSupabase?.createClient) throw new Error('Не удалось загрузить подключение. Обновите страницу.');
    const timedFetch = async (input, init = {}) => {
      const controller = new AbortController();
      const forward = () => controller.abort();
      if (init.signal?.aborted) controller.abort(); else init.signal?.addEventListener('abort', forward, {once:true});
      const timeout = setTimeout(() => controller.abort(), 20000);
      try { return await fetch(input, {...init, signal:controller.signal}); }
      finally { clearTimeout(timeout); init.signal?.removeEventListener('abort', forward); }
    };
    return window.FavorSupabase.createClient(config.url,config.publishableKey,{
      global: {fetch:timedFetch},
      auth: { persistSession: staff,autoRefreshToken: staff,detectSessionInUrl: false,
        ...(staff ? { storageKey: 'favor-cases-staff-v1' } : {}) }
    });
  }
  const client = (staff=false) => staff ? (staffClient ||= makeClient(true)) : (publicClient ||= makeClient(false));
  async function rpc(name,args={},staff=false,signal) {
    let request = client(staff).rpc(name,args);
    if (signal) request=request.abortSignal(signal);
    const { data,error }=await request;
    if (error) throw error;
    return data;
  }
  function errorText(error) {
    if (error?.code === '40001') return 'Другой сотрудник уже изменил это дело. Текст правки оставлен в форме. Нажмите «Обновить дело» и повторите сохранение.';
    if (error?.code === '42501') return 'Для этой учётной записи нет доступа. Обратитесь к администратору.';
    if (['PGRST202','PGRST205','42P01','42883'].includes(error?.code)) return 'База ещё не настроена. Выполните настройку Supabase по инструкции к обновлению.';
    if (['invalid_credentials','email_not_confirmed','user_banned'].includes(error?.code) || /invalid login credentials/i.test(error?.message||'')) return 'Проверьте почту и пароль. Учётная запись должна быть создана и подтверждена в Supabase.';
    if (['23505','22023','P0002'].includes(error?.code)) return error.message;
    if (error?.status===429 || error?.code==='over_request_rate_limit') return 'Слишком много попыток. Попробуйте чуть позже.';
    return 'Не удалось связаться с сервером. Проверьте подключение и повторите попытку.';
  }
  window.FavorCaseBackend=Object.freeze({ client,rpc,errorText });
})();
