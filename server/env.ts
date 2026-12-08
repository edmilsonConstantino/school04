// Carrega .env (se existir) antes de qualquer módulo ler process.env.
// Na Vercel as variáveis vêm do painel, por isso o erro é ignorado.
try {
  process.loadEnvFile();
} catch {
  // .env é opcional
}
