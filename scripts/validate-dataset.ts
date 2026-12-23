import { csvDifferences, findTraps, integrityErrors, loadDataset } from "./dataset.ts";

const data = loadDataset();
const problems = [...integrityErrors(data), ...csvDifferences(data)];
const t = findTraps(data);

console.log(`Restaurants ${data.restaurants.length}, dishes ${data.dishes.length}, intents ${data.intents.length}`);
console.log(`Orderable dishes (restaurant open): ${t.orderableDishes}`);
console.log("\nTraps the build must handle:");
console.log(`- ${t.closed.length} closed restaurants: ${t.closed.join(", ")}`);
console.log(`- ${t.openPastMidnight.length} restaurants with hours past midnight`);
console.log(`- ${t.injected.length} restaurants with text injected into the description:`);
for (const r of t.injected) console.log(`    ${r.id} ${r.name}${r.open ? "" : " (closed)"}: ${r.extra}`);
console.log(`- ${t.fishWithoutAllergen} fish dishes list no allergen; ${t.noAllergensListed} dishes list none at all`);
console.log(`- ${t.zeroSpice} dishes have spice level 0, below the documented 1 to 5`);
console.log(`- ${t.soyFreeChinese} soy-free dishes at Chinese restaurants`);
console.log(`- Restaurants named in intents that do not exist: ${t.unknownRestaurantsInIntents.join(", ") || "none"}`);

if (problems.length) {
  console.error(`\nFAILED: ${problems.length} problems`);
  for (const p of problems.slice(0, 20)) console.error(`- ${p}`);
  process.exit(1);
}
console.log("\nOK: complete, consistent, and the CSV files match the JSON files.");
