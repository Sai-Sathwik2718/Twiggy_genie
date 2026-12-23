export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
export const CUISINES = ["South Indian", "North Indian", "Chinese", "Street Food", "Healthy", "Seafood", "Biryani", "Desserts"] as const;
export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export const VEG_TYPES = ["veg", "egg", "nonveg"] as const;

/** Allergens the dataset labels on dishes. */
export const LABELLED_ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"] as const;

/** Facts from the official dataset README, used to prove an import is complete. */
export const EXPECTED = { restaurants: 120, dishes: 3000, dishesPerRestaurant: 25, intents: 40 } as const;
