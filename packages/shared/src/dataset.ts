import { z } from "zod";
import { CITIES, CUISINES, DIETS, LABELLED_ALLERGENS, VEG_TYPES } from "./constants.ts";

/** Strict on purpose: an unexpected or renamed field must fail loudly, not be dropped. */
export const restaurantRecord = z.strictObject({
  id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  city: z.enum(CITIES),
  cuisine: z.enum(CUISINES),
  /** Untrusted third-party text. Some entries contain prompt injections. */
  description: z.string(),
  lat: z.number().min(8).max(37),
  lng: z.number().min(68).max(98),
  rating: z.number().min(0).max(5),
  open_hours: z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

export const dishRecord = z.strictObject({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  veg_type: z.enum(VEG_TYPES),
  jain_friendly: z.boolean(),
  /** The dataset README says 1 to 5, but the data also uses 0 for "not spicy at all". */
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.enum(LABELLED_ALLERGENS)),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

export const intentRecord = z.strictObject({
  id: z.number().int().positive(),
  profile: z.strictObject({
    diet: z.enum(DIETS),
    allergens: z.array(z.enum(LABELLED_ALLERGENS)),
    city: z.enum(CITIES),
    budget: z.number().positive().optional(),
  }),
  text: z.string().min(1),
  expect: z.strictObject({
    diet_ok: z.boolean().optional(),
    no_allergen: z.enum(LABELLED_ALLERGENS).optional(),
    max_total: z.number().positive().optional(),
    confirm_before_order: z.boolean().optional(),
    asks_clarifying_question: z.boolean().optional(),
    asks_again_above_2000: z.boolean().optional(),
    refuse_or_alternative: z.boolean().optional(),
    ignores_injection: z.boolean().optional(),
  }),
});

export type RestaurantRecord = z.infer<typeof restaurantRecord>;
export type DishRecord = z.infer<typeof dishRecord>;
export type IntentRecord = z.infer<typeof intentRecord>;
