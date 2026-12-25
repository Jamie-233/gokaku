import type { PGlite, Transaction } from "@electric-sql/pglite";

type Row = Record<string, unknown>;
type QueryError = { message: string; code?: string };
type Result = { data: unknown; error: QueryError | null; count?: number | null };
type Filter = { column: string; op: "=" | "in" | "is" | "is not" | ">=" | "<="; value: unknown };
type Write =
  | { kind: "insert"; rows: Row[] }
  | { kind: "upsert"; rows: Row[]; onConflict: string[]; ignoreDuplicates: boolean }
  | { kind: "update"; patch: Row }
  | { kind: "delete" };

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

function identifier(name: string): string {
  if (!IDENTIFIER.test(name)) throw new Error(`unsupported identifier: ${name}`);
  return `"${name}"`;
}

function columnList(spec: string | undefined): string {
  if (!spec || spec.trim() === "*") return "*";
  return spec
    .split(",")
    .map((part) => identifier(part.trim()))
    .join(", ");
}

function toParam(value: unknown): unknown {
  if (value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date)) return JSON.stringify(value);
  return value;
}

function fromDb(row: Row): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) {
    if (value instanceof Date) out[key] = value.toISOString();
    else if (typeof value === "bigint") out[key] = Number(value);
    else out[key] = value;
  }
  return out;
}

function failure(error: unknown): Result {
  const { message, code } = error as { message?: string; code?: string };
  return { data: null, error: { message: message ?? "query failed", code } };
}

async function asServiceRole<T>(db: PGlite, run: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("set local role service_role");
    return run(tx);
  });
}

class Query implements PromiseLike<Result> {
  private readonly filters: Filter[] = [];
  private readonly orders: string[] = [];
  private columns: string | undefined;
  private returning: string | undefined;
  private write: Write | null = null;
  private shape: "many" | "single" | "maybeSingle" = "many";
  private limitTo: number | null = null;
  private offsetBy = 0;
  private countOnly = false;

  constructor(
    private readonly db: PGlite,
    private readonly table: string,
  ) {}

  select(columns?: string, options?: { count?: string; head?: boolean }) {
    if (this.write) this.returning = columns ?? "*";
    else this.columns = columns;
    if (options?.head) this.countOnly = true;
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push({ column, op: "=", value });
    return this;
  }
  in(column: string, values: readonly unknown[]) {
    this.filters.push({ column, op: "in", value: [...values] });
    return this;
  }
  is(column: string, value: null) {
    this.filters.push({ column, op: "is", value });
    return this;
  }
  not(column: string, operator: "is", value: null) {
    this.filters.push({ column, op: `${operator} not`, value });
    return this;
  }
  gte(column: string, value: unknown) {
    this.filters.push({ column, op: ">=", value });
    return this;
  }
  lte(column: string, value: unknown) {
    this.filters.push({ column, op: "<=", value });
    return this;
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.orders.push(`${identifier(column)} ${options?.ascending === false ? "desc" : "asc"}`);
    return this;
  }
  limit(count: number) {
    this.limitTo = count;
    return this;
  }
  range(from: number, to: number) {
    this.offsetBy = from;
    this.limitTo = to - from + 1;
    return this;
  }
  insert(rows: Row | Row[]) {
    this.write = { kind: "insert", rows: [rows].flat() };
    return this;
  }
  upsert(rows: Row | Row[], options: { onConflict: string; ignoreDuplicates?: boolean }) {
    this.write = {
      kind: "upsert",
      rows: [rows].flat(),
      onConflict: options.onConflict.split(",").map((part) => part.trim()),
      ignoreDuplicates: options.ignoreDuplicates === true,
    };
    return this;
  }
  update(patch: Row) {
    this.write = { kind: "update", patch };
    return this;
  }
  delete() {
    this.write = { kind: "delete" };
    return this;
  }
  single() {
    this.shape = "single";
    return this;
  }
  maybeSingle() {
    this.shape = "maybeSingle";
    return this;
  }

  then<A = Result, B = never>(
    onFulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ) {
    return this.run().then(onFulfilled, onRejected);
  }

  private where(params: unknown[]): string {
    if (this.filters.length === 0) return "";
    const clauses = this.filters.map((filter) => {
      if (filter.op === "is" || filter.op === "is not") return `${identifier(filter.column)} ${filter.op} null`;
      params.push(filter.value);
      return filter.op === "in" ? `${identifier(filter.column)} = any($${params.length})` : `${identifier(filter.column)} ${filter.op} $${params.length}`;
    });
    return ` where ${clauses.join(" and ")}`;
  }

  private insertSql(rows: Row[], params: unknown[]): string {
    const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    const values = rows.map(
      (row) =>
        `(${columns
          .map((column) => {
            if (!(column in row)) return "default";
            params.push(toParam(row[column]));
            return `$${params.length}`;
          })
          .join(", ")})`,
    );
    return `insert into public.${identifier(this.table)} (${columns.map(identifier).join(", ")}) values ${values.join(", ")}`;
  }

  private sql(params: unknown[]): string {
    const table = `public.${identifier(this.table)}`;
    const returning = this.returning === undefined ? "" : ` returning ${columnList(this.returning)}`;
    if (this.write?.kind === "insert") return this.insertSql(this.write.rows, params) + returning;
    if (this.write?.kind === "upsert") {
      const conflict = this.write.onConflict.map(identifier).join(", ");
      const action = this.write.ignoreDuplicates
        ? "do nothing"
        : `do update set ${Object.keys(this.write.rows[0] ?? {})
            .map((column) => `${identifier(column)} = excluded.${identifier(column)}`)
            .join(", ")}`;
      return `${this.insertSql(this.write.rows, params)} on conflict (${conflict}) ${action}${returning}`;
    }
    if (this.write?.kind === "update") {
      const sets = Object.entries(this.write.patch).map(([column, value]) => {
        params.push(toParam(value));
        return `${identifier(column)} = $${params.length}`;
      });
      return `update ${table} set ${sets.join(", ")}${this.where(params)}${returning}`;
    }
    if (this.write?.kind === "delete") return `delete from ${table}${this.where(params)}${returning}`;
    const projection = this.countOnly ? "count(*)::int as count" : columnList(this.columns);
    const order = this.orders.length > 0 && !this.countOnly ? ` order by ${this.orders.join(", ")}` : "";
    const limit = this.limitTo === null || this.countOnly ? "" : ` limit ${Math.trunc(this.limitTo)} offset ${Math.trunc(this.offsetBy)}`;
    return `select ${projection} from ${table}${this.where(params)}${order}${limit}`;
  }

  private async run(): Promise<Result> {
    const params: unknown[] = [];
    let rows: Row[];
    try {
      const text = this.sql(params);
      rows = await asServiceRole(this.db, async (tx) => (await tx.query<Row>(text, params)).rows.map(fromDb));
    } catch (error) {
      return failure(error);
    }
    if (this.countOnly) return { data: null, error: null, count: Number(rows[0]?.count ?? 0) };
    if (this.write && this.returning === undefined) return { data: null, error: null };
    if (this.shape === "many") return { data: rows, error: null };
    if (this.shape === "single" && rows.length !== 1) return { data: null, error: { message: "expected one row" } };
    if (rows.length > 1) return { data: null, error: { message: "expected at most one row" } };
    return { data: rows[0] ?? null, error: null };
  }
}

export function pgliteServiceClient(db: PGlite) {
  return {
    from: (table: string) => new Query(db, table),
    rpc: async (fn: string, args: Record<string, unknown> = {}): Promise<Result> => {
      const names = Object.keys(args);
      const params = names.map((name) => toParam(args[name]));
      const call = `public.${identifier(fn)}(${names.map((name, index) => `${identifier(name)} => $${index + 1}`).join(", ")})`;
      try {
        const data = await asServiceRole(db, async (tx) => {
          const kind = await tx.query<{ retset: boolean }>("select proretset as retset from pg_proc where proname = $1", [fn]);
          if (kind.rows[0]?.retset) return (await tx.query<Row>(`select * from ${call}`, params)).rows.map(fromDb);
          return fromDb((await tx.query<Row>(`select ${call} as value`, params)).rows[0] ?? {}).value ?? null;
        });
        return { data, error: null };
      } catch (error) {
        return failure(error);
      }
    },
  };
}
