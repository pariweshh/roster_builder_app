export interface JwtPayload {
  sub: string; // Manager ID
  email: string; // Manager email
  iat?: number; // Issued at
  exp?: number; // Expiration
}
