export function adminOk(req) {
  const senha = process.env.ADMIN_PASSWORD;
  if (!senha) return false;
  const url = new URL(req.url);
  const chave = req.headers.get("x-admin-key") || url.searchParams.get("key");
  return chave === senha;
}
