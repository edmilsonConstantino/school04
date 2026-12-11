import { HttpError, ok, register, str } from '../http';

register('POST', '/api/chat-ia', async ({ body, res }) => {
  const message = str(body.message).trim();
  if (!message) {
    throw new HttpError(422, 'Mensagem é obrigatória', 'message');
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return ok(res, {
      reply:
        `Great effort! You wrote: "${message}". Keep practicing your English — configure DEEPSEEK_API_KEY on the server to enable full AI conversation.`,
    });
  }

  const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        {
          role: 'system',
          content:
            'You are an English learning assistant. Help students practice English with conversation, grammar corrections, and vocabulary suggestions. Always respond in a friendly and encouraging way.',
        },
        {
          role: 'user',
          content: message,
        },
      ],
      max_tokens: 500,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    throw new HttpError(502, 'Erro ao contactar o serviço de IA');
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const reply =
    data?.choices?.[0]?.message?.content ||
    'Desculpe, não consegui processar sua mensagem. Tente novamente.';

  ok(res, { reply });
});
