import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { desc, eq, sql } from 'drizzle-orm';
import { movements, products, users } from '../db/schema.js';

const nonEmpty = z.string().trim().min(1);

const createBody = z.object({
  name: nonEmpty,
  // Stored trimmed and upper-cased so uniqueness ignores case and spaces.
  sku: nonEmpty.transform((s) => s.toUpperCase()),
  unit: nonEmpty,
});

const movementBody = z.object({
  quantity: z.number().int().positive(),
  note: z.string().trim().min(1).nullish(),
});

// strict(): SKU and Unit never change, so unknown keys are rejected.
const pageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const renameBody = z.strictObject({ name: nonEmpty });

const stockSql = sql<number>`coalesce(sum(case ${movements.type} when 'receipt' then ${movements.quantity} else -${movements.quantity} end), 0)`;

function validationError(error: z.ZodError) {
  return {
    error: error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; '),
  };
}

export function productsRouter(db: Db) {
  const router = Router();

  const stockOf = (productId: number) =>
    db
      .select({ stock: stockSql })
      .from(movements)
      .where(eq(movements.productId, productId))
      .get()?.stock ?? 0;

  router.post('/products', (req, res) => {
    const parsed = createBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(validationError(parsed.error));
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
    const rows = db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        unit: products.unit,
        stock: stockSql,
      })
      .from(products)
      .leftJoin(movements, eq(movements.productId, products.id))
      .groupBy(products.id)
      .orderBy(products.id)
      .all();
    res.json(rows);
  });

  router.patch('/products/:id', (req, res) => {
    const parsed = renameBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(validationError(parsed.error));
      return;
    }
    const id = Number(req.params.id);
    const [product] = Number.isInteger(id)
      ? db
          .update(products)
          .set({ name: parsed.data.name })
          .where(eq(products.id, id))
          .returning({
            id: products.id,
            name: products.name,
            sku: products.sku,
            unit: products.unit,
          })
          .all()
      : [];
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json({ ...product, stock: stockOf(product.id) });
  });

  // Receipts and Write-offs share validation, lookup and response shape.
  // A Write-off checks Stock and inserts in one immediate transaction, so it
  // takes the write lock before reading and Stock can never go negative.
  const recordMovement =
    (type: 'receipt' | 'write_off'): RequestHandler =>
    (req, res) => {
      const parsed = movementBody.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(validationError(parsed.error));
        return;
      }
      const id = Number(req.params.id);
      const { quantity, note } = parsed.data;

      const result = db.transaction(
        (tx) => {
          const exists =
            Number.isInteger(id) &&
            tx
              .select({ id: products.id })
              .from(products)
              .where(eq(products.id, id))
              .get();
          if (!exists) return { status: 404 as const };
          if (type === 'write_off') {
            const available =
              tx
                .select({ stock: stockSql })
                .from(movements)
                .where(eq(movements.productId, id))
                .get()?.stock ?? 0;
            if (quantity > available) {
              return { status: 409 as const, available };
            }
          }
          const [movement] = tx
            .insert(movements)
            .values({
              productId: id,
              type,
              quantity,
              note: note ?? null,
              userId: req.user!.id,
            })
            .returning({
              id: movements.id,
              type: movements.type,
              quantity: movements.quantity,
              note: movements.note,
              createdAt: movements.createdAt,
            })
            .all();
          return { status: 201 as const, movement };
        },
        { behavior: 'immediate' },
      );

      if (result.status === 404) {
        res.status(404).json({ error: 'Product not found' });
      } else if (result.status === 409) {
        res.status(409).json({
          error: `Insufficient Stock: ${result.available} available`,
        });
      } else {
        res.status(201).json({ ...result.movement, employee: req.user!.email });
      }
    };

  router.get('/products/:id/movements', (req, res) => {
    const parsed = pageQuery.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json(validationError(parsed.error));
      return;
    }
    const id = Number(req.params.id);
    const exists =
      Number.isInteger(id) &&
      db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.id, id))
        .get();
    if (!exists) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const rows = db
      .select({
        id: movements.id,
        type: movements.type,
        quantity: movements.quantity,
        note: movements.note,
        createdAt: movements.createdAt,
        employee: users.email,
      })
      .from(movements)
      .innerJoin(users, eq(users.id, movements.userId))
      .where(eq(movements.productId, id))
      .orderBy(desc(movements.id))
      .limit(parsed.data.limit)
      .offset(parsed.data.offset)
      .all();
    res.json(rows);
  });

  router.post('/products/:id/receipts', recordMovement('receipt'));
  router.post('/products/:id/write-offs', recordMovement('write_off'));

  return router;
}
