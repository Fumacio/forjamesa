import type { NextFunction, Request, Response } from 'express';

/** Cuenta cuántas veces se usa algo por clave (IP, conexión…) dentro de una ventana de tiempo. */
export class RateLimit {
  private hits = new Map<string, { n: number; until: number }>();

  constructor(
    private max: number,
    private windowMs: number,
  ) {
    // Limpia las entradas vencidas para que el mapa no crezca sin fin
    setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.hits) if (v.until <= now) this.hits.delete(k);
    }, Math.max(windowMs, 60_000)).unref();
  }

  /** Suma un uso; devuelve false si ya se pasó del límite. */
  take(key: string): boolean {
    const now = Date.now();
    const h = this.hits.get(key);
    if (!h || h.until <= now) {
      this.hits.set(key, { n: 1, until: now + this.windowMs });
      return true;
    }
    return ++h.n <= this.max;
  }

  /** Middleware de Express que responde 429 al pasarse. */
  middleware(message: string) {
    return (req: Request, res: Response, next: NextFunction) => {
      if (this.take(req.ip ?? 'desconocida')) return next();
      res.setHeader('Retry-After', String(Math.ceil(this.windowMs / 1000)));
      res.status(429).json({ error: message });
    };
  }
}
