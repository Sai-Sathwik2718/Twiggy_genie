import { EXPECTED } from "@twiggy/shared";
import { openDb, seedCatalogue } from "@twiggy/core";
import { integrityErrors, loadDataset } from "./dataset.ts";

const data = loadDataset();
const problems = integrityErrors(data);
if (problems.length) throw new Error(`Refusing to seed a broken dataset: ${problems.join("; ")}`);

const db = openDb();
try {
  const got = await seedCatalogue(db, data);
  if (got.restaurants !== EXPECTED.restaurants || got.dishes !== EXPECTED.dishes)
    throw new Error(`Expected ${EXPECTED.restaurants} restaurants and ${EXPECTED.dishes} dishes, the database has ${got.restaurants} and ${got.dishes}`);
  console.log(`Seeded ${got.restaurants} restaurants and ${got.dishes} dishes. ${got.flagged} descriptions had injected text removed.`);
} finally {
  await db.$disconnect();
}
