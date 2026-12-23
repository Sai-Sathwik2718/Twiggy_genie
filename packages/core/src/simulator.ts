import type { Db } from "./db.ts";
import { LIFECYCLE } from "./orders.ts";

/**
 * Moves orders along the lifecycle. The due time is stored on the order, so a restart loses
 * nothing: start() picks up every unfinished order. There is one timer per order instead of a
 * polling loop, which lets a serverless Postgres go idle.
 */
export class Simulator {
  private readonly db: Db;
  private readonly stageSeconds: number[];
  private readonly onChange: (userId: string, orderId: string) => Promise<void>;
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private stopped = false;
  constructor(db: Db, stageSeconds: number[], onChange: (userId: string, orderId: string) => Promise<void>) {
    this.db = db;
    this.stageSeconds = stageSeconds;
    this.onChange = onChange;
  }

  async start() {
    for (const o of await this.db.order.findMany({ where: { nextTransitionAt: { not: null } }, select: { id: true, nextTransitionAt: true } }))
      this.schedule(o.id, o.nextTransitionAt!);
  }
  track(orderId: string) {
    this.schedule(orderId, new Date(Date.now() + this.stageSeconds[0]! * 1000));
  }
  stop() {
    this.stopped = true;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }

  private schedule(id: string, at: Date) {
    clearTimeout(this.timers.get(id));
    if (this.stopped) return;
    this.timers.set(id, setTimeout(() => {
      this.advance(id).catch((err: Error) => {
        if (this.stopped) return;
        console.error(`simulator ${id}:`, err.message);
        this.schedule(id, new Date(Date.now() + 5000));
      });
    }, Math.max(10, at.getTime() - Date.now() + 10)));
  }

  private async advance(id: string) {
    this.timers.delete(id);
    const o = await this.db.order.findUnique({ where: { id } });
    if (!o?.nextTransitionAt) return; // cancelled or finished
    const due = o.nextTransitionAt;
    if (due.getTime() > Date.now()) return this.schedule(id, due);
    const step = LIFECYCLE.indexOf(o.status as (typeof LIFECYCLE)[number]) + 1;
    const status = LIFECYCLE[step]!;
    const next = step < LIFECYCLE.length - 1 ? new Date(due.getTime() + this.stageSeconds[step]! * 1000) : null;
    const moved = await this.db.$transaction(async (tx) => {
      // Matching on the old status means a cancel that got in first wins.
      const { count } = await tx.order.updateMany({ where: { id, status: o.status }, data: { status, nextTransitionAt: next } });
      if (count) await tx.orderEvent.create({ data: { orderId: id, status, at: due } });
      return count > 0;
    });
    if (!moved || this.stopped) return;
    if (next) this.schedule(id, next);
    await this.onChange(o.userId, id);
  }
}
