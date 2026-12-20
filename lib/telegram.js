// Verify the configured destination without publishing a test message.
export function readSettings(env) {
  const clean = value => (value || '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  return {
    token: clean(env.TELEGRAM_BOT_TOKEN).replace(/^bot(?=\d+:)/i, ''),
    chat: clean(env.TELEGRAM_CHAT_ID)
  };
}

export async function telegram(token, method, body, send, signal) {
  const response = await send('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify(body),
    signal
  });
  const result = await response.json();
  if (response.ok && result.ok === true) return {data:result.result};
  const code = result.error_code || response.status;
  if (code === 401 || code === 404) return {reason:'settings'};
  if (code === 403 || /not enough rights|no rights|not a member/i.test(result.description)) return {reason:'permissions'};
  if (code === 400 && /chat not found|chat_id|channel_invalid/i.test(result.description)) return {reason:'channel'};
  return {reason:'temporary'};
}

export function availability(settings, send) {
  const {token, chat} = settings;
  let cached, expires = 0;
  async function check() {
    if (!token || !chat) return 'settings';
    try {
      const signal = AbortSignal.timeout(4000);
      const bot = await telegram(token, 'getMe', {}, send, signal);
      if (!bot.data?.id) return bot.reason || 'settings';
      const target = await telegram(token, 'getChat', {chat_id:chat}, send, signal);
      if (!target.data?.id) return target.reason || 'channel';
      if (target.data.type !== 'channel') return 'ready';
      const member = await telegram(token, 'getChatMember', {
        chat_id:target.data.id, user_id:bot.data.id
      }, send, signal);
      if (member.reason) return member.reason;
      return member.data?.can_post_messages === true ? 'ready' : 'permissions';
    } catch {
      return 'temporary';
    }
  }
  // Share concurrent checks and avoid querying Telegram on every keystroke.
  return function status() {
    if (!cached || Date.now() >= expires) {
      expires = Date.now() + 30000;
      cached = check();
    }
    return cached;
  };
}
