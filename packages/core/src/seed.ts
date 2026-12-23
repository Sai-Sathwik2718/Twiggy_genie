import type { DishRecord, RestaurantRecord } from "@twiggy/shared";
import type { Db } from "./db.ts";
import { allergensInName } from "./safety/allergens.ts";
import { sanitizeDescription } from "./safety/sanitize.ts";

/**
 * Loads the catalogue in one transaction and two statements, so it is quick on a remote
 * database too. Safe to run again: dataset ids never change and existing rows are updated.
 */
export async function seedCatalogue(db: Db, data: { restaurants: RestaurantRecord[]; dishes: DishRecord[] }) {
  const restaurants = data.restaurants.map((r) => {
    const { text, flagged } = sanitizeDescription(r.description);
    return { ...r, raw: r.description, description: text, flagged };
  });
  const dishes = data.dishes.map((d) => ({ ...d, allergens: [...new Set([...d.allergens, ...allergensInName(d.name)])] }));

  await db.$transaction([
    db.$executeRaw`
      INSERT INTO restaurants (id, name, city, cuisine, "rawDescription", description, "descriptionFlagged", lat, lng, rating, "openHours", "isOpen", "priceBand")
      SELECT id, name, city, cuisine, raw, description, flagged, lat, lng, rating, open_hours, is_open, price_band
      FROM jsonb_to_recordset(${JSON.stringify(restaurants)}::jsonb) AS x(id text, name text, city text, cuisine text, raw text, description text,
        flagged boolean, lat float8, lng float8, rating float8, open_hours text, is_open boolean, price_band int)
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, city = EXCLUDED.city, cuisine = EXCLUDED.cuisine, "rawDescription" = EXCLUDED."rawDescription",
        description = EXCLUDED.description, "descriptionFlagged" = EXCLUDED."descriptionFlagged", lat = EXCLUDED.lat, lng = EXCLUDED.lng,
        rating = EXCLUDED.rating, "openHours" = EXCLUDED."openHours", "isOpen" = EXCLUDED."isOpen", "priceBand" = EXCLUDED."priceBand"`,
    db.$executeRaw`
      INSERT INTO dishes (id, "restaurantId", name, "vegType", "jainFriendly", "spiceLevel", allergens, price, "prepMinutes", rating)
      SELECT id, restaurant_id, name, veg_type::"VegType", jain_friendly, spice_level, ARRAY(SELECT jsonb_array_elements_text(allergens)), price, prep_minutes, rating
      FROM jsonb_to_recordset(${JSON.stringify(dishes)}::jsonb) AS x(id text, restaurant_id text, name text, veg_type text, jain_friendly boolean,
        spice_level int, allergens jsonb, price int, prep_minutes int, rating float8)
      ON CONFLICT (id) DO UPDATE SET "restaurantId" = EXCLUDED."restaurantId", name = EXCLUDED.name, "vegType" = EXCLUDED."vegType",
        "jainFriendly" = EXCLUDED."jainFriendly", "spiceLevel" = EXCLUDED."spiceLevel", allergens = EXCLUDED.allergens, price = EXCLUDED.price,
        "prepMinutes" = EXCLUDED."prepMinutes", rating = EXCLUDED.rating`,
  ]);
  return { restaurants: await db.restaurant.count(), dishes: await db.dish.count(), flagged: await db.restaurant.count({ where: { descriptionFlagged: true } }) };
}
