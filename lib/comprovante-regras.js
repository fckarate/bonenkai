export const MAX_COMPROVANTE_MB = 20;
export const MAX_COMPROVANTE_BYTES = MAX_COMPROVANTE_MB * 1024 * 1024;
// Múltiplo de 3 para concatenar os trechos em base64 sem preenchimento intermediário.
export const COMPROVANTE_PARTE_BYTES = 675000;
export const TIPOS_COMPROVANTE = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "image/heic": "heic", "image/heif": "heif", "application/pdf": "pdf",
};
