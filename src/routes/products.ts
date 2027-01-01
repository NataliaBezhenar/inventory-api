import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { products } from '../db/schema.js';

const nonEmpty = z.string().trim().min(1);

const createBody = z.object({
  name: nonEmpty,
  // Stored trimmed and upper-cased so uniqueness ignores case and spaces.
  sku: nonEmpty.transform((s) => s.toUpperCase()),
  unit: nonEmpty,
});

export function productsRouter(db: Db) {
  const router = Router();

  router.post('/products', (req, res) => {
    const parsed = createBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; '),
      });
      return;
    }

    try {
      const [product] = db
        .insert(products)
        .values(parsed.data)
        .returning({
          id: products.id,
          name: products.name,
          sku: products.sku,
          unit: products.unit,
        })
        .all();
      res.status(201).json({ ...product, stock: 0 });
    } catch (err) {
      if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(409).json({ error: 'SKU already exists' });
        return;
      }
      throw err;
    }
  });

  router.get('/products', (_req, res) => {
    // No Movements exist yet (ADR 0002), so every Stock is 0.
    const rows = db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        unit: products.unit,
      })
      .from(products)
      .orderBy(products.id)
      .all();
    res.json(rows.map((p) => ({ ...p, stock: 0 })));
  });

  return router;
}
