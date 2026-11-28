export function jwtSecret():string {
  const secret=process.env.JWT_SECRET?.trim();
  if(!secret||secret==='ustadji-super-secret-jwt-key-2026')throw new Error('Configure a private JWT_SECRET before starting the backend.');
  return secret;
}
