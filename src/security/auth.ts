import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { HttpError } from "../http/errors";

export interface AuthUser {
  sub: string;
  scopes: string[];
}

export type TokenVerifier = (token: string) => Promise<AuthUser>;

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

/**
 * Builds an OAuth 2.0 / OIDC access-token verifier.
 * Checks signature (against the provider's JWKS), issuer, audience and expiry.
 */
export function createTokenVerifier(opts: {
  issuer: string;
  audience: string;
  key: JWTVerifyGetKey | CryptoKey | Uint8Array;
}): TokenVerifier {
  return async (token) => {
    const { payload } = await jwtVerify(token, opts.key as JWTVerifyGetKey, {
      issuer: opts.issuer,
      audience: opts.audience,
      algorithms: ["RS256"],
    });
    return toUser(payload);
  };
}

export function createRemoteVerifier(issuer: string, audience: string, jwksUri: string): TokenVerifier {
  return createTokenVerifier({ issuer, audience, key: createRemoteJWKSet(new URL(jwksUri)) });
}

function toUser(payload: JWTPayload): AuthUser {
  if (!payload.sub) throw new Error("Token has no subject");
  const raw = (payload.scp ?? payload.scope ?? "") as string;
  const roles = Array.isArray(payload.roles) ? (payload.roles as string[]) : [];
  return { sub: payload.sub, scopes: [...raw.split(" ").filter(Boolean), ...roles] };
}

/** Express middleware: requires a valid Bearer token and (optionally) a scope. */
export function requireAuth(verify: TokenVerifier, requiredScope?: string) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return next(new HttpError(401, "Missing bearer token"));
    try {
      const user = await verify(header.slice(7));
      if (requiredScope && !user.scopes.includes(requiredScope)) {
        return next(new HttpError(403, `Missing scope: ${requiredScope}`));
      }
      req.user = user;
      return next();
    } catch {
      return next(new HttpError(401, "Invalid or expired token"));
    }
  };
}
