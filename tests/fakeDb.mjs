// A tiny stand-in for the database, enough to run the access rules in tests.

const INDEXES = {
  users: { by_email: ["email"] },
  workspace: { by_user: ["user"] },
  conversations: { by_owner: ["owner", "updatedAt"] },
  usage: { by_owner_day: ["owner", "day"] },
};

export function fakeCtx(identity = null) {
  const rows = new Map();
  let counter = 0;
  const tableOf = (id) => String(id).split(":")[0];

  const db = {
    async insert(table, doc) {
      counter += 1;
      const id = `${table}:${counter}`;
      rows.set(id, { ...doc, _id: id, _creationTime: counter });
      return id;
    },
    async get(id) {
      const row = rows.get(id);
      return row ? { ...row } : null;
    },
    async patch(id, fields) {
      if (!rows.has(id)) throw new Error("no such row");
      rows.set(id, { ...rows.get(id), ...fields });
    },
    async delete(id) {
      rows.delete(id);
    },
    query(table) {
      let list = [...rows.values()].filter((row) => tableOf(row._id) === table);
      let sortBy = ["_creationTime"];
      let direction = 1;
      const sorted = () =>
        [...list].sort((a, b) => {
          for (const field of sortBy) {
            if (a[field] < b[field]) return -direction;
            if (a[field] > b[field]) return direction;
          }
          return 0;
        });
      const builder = {
        withIndex(name, range) {
          const fields = INDEXES[table]?.[name];
          if (!fields) throw new Error(`no index ${name} on ${table}`);
          const used = [];
          const q = {
            eq(field, value) {
              if (field !== fields[used.length]) throw new Error(`index ${name}: ${field} is out of order`);
              used.push(field);
              list = list.filter((row) => row[field] === value);
              return q;
            },
          };
          range?.(q);
          sortBy = [...fields, "_creationTime"];
          return builder;
        },
        order(way) {
          direction = way === "desc" ? -1 : 1;
          return builder;
        },
        async collect() {
          return sorted().map((row) => ({ ...row }));
        },
        async *[Symbol.asyncIterator]() {
          for (const row of sorted()) yield { ...row };
        },
        async first() {
          return sorted().map((row) => ({ ...row }))[0] ?? null;
        },
        async take(count) {
          return sorted().slice(0, count).map((row) => ({ ...row }));
        },
      };
      return builder;
    },
  };

  const ctx = { db, auth: { getUserIdentity: async () => ctx.identity }, identity, rows };
  return ctx;
}

export const BROWSER = "https://coidai.vercel.app";
export const SERVER = "https://coidai.vercel.app/server";

/** The same database, seen by someone else. */
export function as(ctx, email, issuer = BROWSER) {
  return { ...ctx, auth: { getUserIdentity: async () => (email ? { subject: email, issuer } : null) } };
}
