export type ShoppingList = {
  id: string;
  name: string;
  owner_id: string;
  created_at: string;
};

export type Item = {
  id: string;
  list_id: string;
  name: string;
  quantity: string | null;
  checked: boolean;
  checked_by: string | null;
  position: number;
};

export type MealPlan = {
  id: string;
  name: string;
  owner_id: string;
  created_at: string;
};

export type Meal = {
  id: string;
  meal_plan_id: string;
  date: string; // YYYY-MM-DD
  title: string;
  description: string | null;
  recipe_url: string | null;
  image_url: string | null;
};

export type MealIngredient = {
  id: string;
  meal_id: string;
  name: string;
  quantity: string | null;
  position: number;
};

export type Member = {
  user_id: string;
  role: 'owner' | 'member';
  profiles: { display_name: string | null } | null;
};

export type ShareTarget = 'list' | 'meal_plan';

export type ItemHistory = {
  list_id: string;
  name: string;
  quantity: string | null;
  use_count: number;
  last_used: string;
};

export type Profile = {
  id: string;
  display_name: string | null;
};

export type AppNotification = {
  id: string;
  created_at: string;
  list_id: string | null;
  meal_plan_id: string | null;
  actor: { display_name: string | null } | null;
  list: { name: string } | null;
  meal_plan: { name: string } | null;
};
