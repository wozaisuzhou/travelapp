// 用 Resend 发邮件。没设 RESEND_API_KEY 时只打印在服务器日志里（本地测试用）
const FROM = process.env.EMAIL_FROM || 'TripPigeon <support@trippigeon.com>';

export async function sendMail(to, subject, text) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.VERCEL) throw new Error('RESEND_API_KEY is not set');
    console.log(`[mail to ${to}] ${subject}\n${text}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: FROM, to, subject, text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status} ${await res.text()}`);
}
