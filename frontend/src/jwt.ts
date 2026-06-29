interface GoogleJwtPayload {
  email?: string;
  name?: string;
  picture?: string;
}

export function jwtDecode(token: string): GoogleJwtPayload | null {
  try {
    const [, payload] = token.split(".");
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json) as GoogleJwtPayload;
  } catch {
    return null;
  }
}
