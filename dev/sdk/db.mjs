// DEV ONLY: a small stand-in for Telegram Serverless's `sdk/db`, backed by
// Node's built-in SQLite. It covers what this project uses: the schema DSL
// (to create tables locally) and the raw `db.run/all/get/values` + `sql` tag.
// The query builder (db.select()...) is not mocked, so the endpoints use raw SQL.

import { DatabaseSync } from 'node:sqlite';

let conn = null;

// ---------- sql tag ----------
class Sql {
  constructor(strings, values) { this.strings = strings; this.values = values; }
}
export function sql(strings, ...values) { return new Sql(strings, values); }
sql.raw = (text) => new Sql([text], []);

function normalize(v) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v !== null && typeof v === 'object' && !(v instanceof Uint8Array)) return JSON.stringify(v);
  return v;
}

function compile(q) {
  let text = '';
  const params = [];
  const walk = (s) => {
    s.strings.forEach((str, i) => {
      text += str;
      if (i < s.values.length) {
        const v = s.values[i];
        if (v instanceof Sql) walk(v);
        else if (v instanceof Col) text += `"${v.name}"`;
        else { text += '?'; params.push(normalize(v)); }
      }
    });
  };
  walk(q);
  return { text, params };
}

function prepare(q, named) {
  if (!conn) throw new Error('dev db not initialised');
  if (q instanceof Sql) {
    const { text, params } = compile(q);
    return { st: conn.prepare(text), args: params, text };
  }
  return { st: conn.prepare(q), args: named ? [named] : [], text: q };
}

export const db = {
  async run(q, named) {
    const { st, args, text } = prepare(q, named);
    if (/\breturning\b/i.test(text)) {
      const rows = st.all(...args);
      return { rowsAffected: rows.length, lastInsertRowid: 0, rows };
    }
    const r = st.run(...args);
    return { rowsAffected: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid), rows: [] };
  },
  async all(q, named) { const { st, args } = prepare(q, named); return st.all(...args).map((r) => ({ ...r })); },
  async get(q, named) { const { st, args } = prepare(q, named); const r = st.get(...args); return r ? { ...r } : null; },
  async values(q, named) { const { st, args } = prepare(q, named); return st.all(...args).map((r) => Object.values(r)); },
};
for (const m of ['select', 'insert', 'update', 'delete', '$count']) {
  db[m] = () => { throw new Error(`dev mock: db.${m}() is not mocked. Use raw sql (db.run/all/get).`); };
}

// ---------- schema DSL ----------
class Col {
  constructor(type, name) { this.type = type; this.name = name; this.mods = {}; }
  primaryKey(o) { this.mods.pk = true; this.mods.autoInc = !!(o && o.autoIncrement); return this; }
  notNull() { this.mods.notNull = true; return this; }
  unique() { this.mods.unique = true; return this; }
  default(v) { this.mods.def = v; return this; }
  constraint() { return this; }
  generatedAlwaysAs() { return this; }
  deprecated() { this.mods.deprecated = true; return this; }
  references() { throw new Error('Foreign keys are not supported on Telegram Serverless'); }
}
const colFactory = (type) => (name) => new Col(type, name);
export const text = colFactory('TEXT');
export const integer = colFactory('INTEGER');
export const real = colFactory('REAL');
export const float = real;
export const numeric = colFactory('NUMERIC');
export const blob = colFactory('BLOB');
export const boolean = colFactory('INTEGER');
export const json = colFactory('TEXT');

const indexFactory = (unique) => (name) => ({
  on: (...cols) => { const ix = { kind: 'index', name, cols, unique, where() { return ix; } }; return ix; },
});
export const index = indexFactory(false);
export const uniqueIndex = indexFactory(true);
export const primaryKey = () => ({ kind: 'other' });
export const unique = () => ({ on: () => ({ kind: 'other' }) });
export const check = () => ({ kind: 'other' });
export const foreignKey = () => { throw new Error('Foreign keys are not supported on Telegram Serverless'); };

export function table(name, cols, extras) {
  for (const [key, col] of Object.entries(cols)) if (!col.name) col.name = key;
  const t = { __table: true, name, cols, extras: extras ? extras(cols) : {} };
  t.deprecated = () => t;
  t.strict = () => t;
  t.withoutRowid = () => t;
  t.constraint = () => t;
  return t;
}

function literal(v) {
  if (v instanceof Sql) return compile(v).text;
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  return `'${String(v).replace(/'/g, "''")}'`;
}

export function initDb(schemaModule, file = ':memory:') {
  conn = new DatabaseSync(file);
  for (const t of Object.values(schemaModule)) {
    if (!t || !t.__table) continue;
    const defs = Object.values(t.cols).filter((c) => !c.mods.deprecated).map((c) => {
      let d = `"${c.name}" ${c.type}`;
      if (c.mods.pk) d += ' PRIMARY KEY' + (c.mods.autoInc ? ' AUTOINCREMENT' : '');
      if (c.mods.notNull) d += ' NOT NULL';
      if (c.mods.unique) d += ' UNIQUE';
      if (c.mods.def !== undefined) d += ` DEFAULT ${literal(c.mods.def)}`;
      return d;
    });
    conn.exec(`CREATE TABLE IF NOT EXISTS "${t.name}" (${defs.join(', ')})`);
    // Columns added to the schema later: add them to an existing dev database (like `migrate --safe`).
    const have = new Set(conn.prepare(`PRAGMA table_info("${t.name}")`).all().map((r) => r.name));
    for (const d of defs) {
      const col = d.match(/^"([^"]+)"/)[1];
      if (!have.has(col)) conn.exec(`ALTER TABLE "${t.name}" ADD COLUMN ${d}`);
    }
    for (const ix of Object.values(t.extras)) {
      if (ix.kind !== 'index') continue;
      const cols = ix.cols.map((c) => `"${c.name}"`).join(', ');
      conn.exec(`CREATE ${ix.unique ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS "${ix.name}" ON "${t.name}" (${cols})`);
    }
  }
}

// Operators are only used by the query builder, which is not mocked.
const notMocked = (n) => () => { throw new Error(`dev mock: ${n}() is not mocked; use raw sql`); };
export const eq = notMocked('eq'); export const ne = notMocked('ne');
export const gt = notMocked('gt'); export const gte = notMocked('gte');
export const lt = notMocked('lt'); export const lte = notMocked('lte');
export const and = notMocked('and'); export const or = notMocked('or');
export const asc = notMocked('asc'); export const desc = notMocked('desc');
export const inArray = notMocked('inArray');

export default { ...db, sql, table, integer, text, real, index };
