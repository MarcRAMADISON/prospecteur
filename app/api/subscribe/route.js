import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EMAILJS_ENDPOINT = 'https://api.emailjs.com/api/v1.0/email/send';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_SOURCES = new Set(['download-csv', 'download-excel']);

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Corps de requête JSON invalide.' }, { status: 400 });
  }

  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return NextResponse.json(
      { error: 'Adresse e-mail invalide. Exemple : vous@exemple.fr' },
      { status: 400 }
    );
  }

  if (body?.newsletter !== true) {
    return NextResponse.json(
      { error: 'La confirmation pour recevoir les newsletters est obligatoire.' },
      { status: 400 }
    );
  }

  const source = ALLOWED_SOURCES.has(body?.source) ? body.source : 'download';

  const serviceId = process.env.EMAILJS_SERVICE_ID;
  const templateId = process.env.EMAILJS_TEMPLATE_ID;
  const publicKey = process.env.EMAILJS_PUBLIC_KEY;
  const privateKey = process.env.EMAILJS_PRIVATE_KEY;

  if (!serviceId || !templateId || !publicKey) {
    console.warn(
      '[api/subscribe] EmailJS non configuré : envoi ignoré (mode test). Renseignez EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID et EMAILJS_PUBLIC_KEY pour activer les e-mails.'
    );
    return NextResponse.json({ ok: true, skipped: true });
  }

  const templateParams = {
    email,
    newsletter: 'oui',
    consent_at: new Date().toISOString(),
    source,
  };

  try {
    const response = await fetch(EMAILJS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: serviceId,
        template_id: templateId,
        user_id: publicKey,
        ...(privateKey ? { accessToken: privateKey } : {}),
        template_params: templateParams,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 300);
      console.error('[api/subscribe] EmailJS a refusé la requête :', response.status, detail);

      if (response.status === 429) {
        return NextResponse.json(
          { error: 'Trop de demandes en peu de temps. Réessayez dans quelques secondes.' },
          { status: 502 }
        );
      }

      return NextResponse.json(
        { error: "L'envoi de votre adresse e-mail a échoué. Réessayez dans un instant." },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[api/subscribe]', error);
    const isTimeout = error?.name === 'TimeoutError' || error?.code === 'ETIMEDOUT';
    return NextResponse.json(
      {
        error: isTimeout
          ? "Le service d'envoi d'e-mails ne répond pas. Réessayez dans un instant."
          : "Impossible de joindre le service d'envoi d'e-mails. Vérifiez votre connexion puis réessayez.",
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
