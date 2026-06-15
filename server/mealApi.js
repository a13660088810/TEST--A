const MEAL_BASE = "https://www.themealdb.com/api/json/v1/1";
const COCKTAIL_BASE = "https://www.thecocktaildb.com/api/json/v1/1";

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }
  return response.json();
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactMeal(meal) {
  return {
    id: meal.idMeal,
    name: meal.strMeal,
    category: meal.strCategory,
    area: meal.strArea,
    image: meal.strMealThumb,
    tags: cleanText(meal.strTags) ? meal.strTags.split(",").map((tag) => tag.trim()) : []
  };
}

function compactCocktail(drink) {
  return {
    id: drink.idDrink,
    name: drink.strDrink,
    category: drink.strCategory,
    alcoholic: drink.strAlcoholic,
    glass: drink.strGlass,
    image: drink.strDrinkThumb
  };
}

function ingredientsFromRecord(record, kind) {
  const prefix = kind === "cocktail" ? "strIngredient" : "strIngredient";
  const measurePrefix = kind === "cocktail" ? "strMeasure" : "strMeasure";
  const ingredients = [];

  for (let i = 1; i <= 20; i += 1) {
    const ingredient = cleanText(record[`${prefix}${i}`]);
    const measure = cleanText(record[`${measurePrefix}${i}`]);
    if (ingredient) {
      ingredients.push({ ingredient, measure });
    }
  }

  return ingredients;
}

function mealDetail(meal) {
  return {
    ...compactMeal(meal),
    youtube: meal.strYoutube,
    source: meal.strSource,
    ingredients: ingredientsFromRecord(meal, "meal"),
    instructions: cleanText(meal.strInstructions)
  };
}

function cocktailDetail(drink) {
  return {
    ...compactCocktail(drink),
    ingredients: ingredientsFromRecord(drink, "cocktail"),
    instructions: cleanText(drink.strInstructions)
  };
}

async function enrichMealCards(meals, limit) {
  const compact = meals.slice(0, limit).map(compactMeal);
  const detailed = await Promise.all(
    compact.map(async (meal) => {
      try {
        const detail = await getMealDetail({ id: meal.id });
        return detail.meal || meal;
      } catch {
        return meal;
      }
    })
  );

  return detailed;
}

async function enrichCocktailCards(cocktails, limit) {
  const compact = cocktails.slice(0, limit).map(compactCocktail);
  const detailed = await Promise.all(
    compact.map(async (cocktail) => {
      try {
        const detail = await getCocktailDetail({ id: cocktail.id });
        return detail.cocktail || cocktail;
      } catch {
        return cocktail;
      }
    })
  );

  return detailed;
}

export async function searchMeals({ query = "", ingredient = "", category = "", area = "", limit = 6 } = {}) {
  let url;

  if (ingredient) {
    url = `${MEAL_BASE}/filter.php?i=${encodeURIComponent(ingredient)}`;
  } else if (category) {
    url = `${MEAL_BASE}/filter.php?c=${encodeURIComponent(category)}`;
  } else if (area) {
    url = `${MEAL_BASE}/filter.php?a=${encodeURIComponent(area)}`;
  } else {
    url = `${MEAL_BASE}/search.php?s=${encodeURIComponent(query)}`;
  }

  const data = await fetchJson(url);
  const meals = Array.isArray(data.meals) ? await enrichMealCards(data.meals, Number(limit) || 6) : [];
  return { meals, search: { query, ingredient, category, area } };
}

export async function getMealDetail({ id }) {
  if (!id) {
    throw new Error("get_meal_detail requires an id");
  }

  const data = await fetchJson(`${MEAL_BASE}/lookup.php?i=${encodeURIComponent(id)}`);
  const meal = Array.isArray(data.meals) ? data.meals[0] : null;
  return { meal: meal ? mealDetail(meal) : null };
}

export async function searchCocktails({ query = "", ingredient = "", limit = 4 } = {}) {
  const resolvedQuery = query || (!ingredient ? "margarita" : "");
  const url = ingredient
    ? `${COCKTAIL_BASE}/filter.php?i=${encodeURIComponent(ingredient)}`
    : `${COCKTAIL_BASE}/search.php?s=${encodeURIComponent(resolvedQuery)}`;

  const data = await fetchJson(url);
  const cocktails = Array.isArray(data.drinks) ? await enrichCocktailCards(data.drinks, Number(limit) || 4) : [];
  return { cocktails, search: { query: resolvedQuery, ingredient } };
}

export async function getCocktailDetail({ id }) {
  if (!id) {
    throw new Error("get_cocktail_detail requires an id");
  }

  const data = await fetchJson(`${COCKTAIL_BASE}/lookup.php?i=${encodeURIComponent(id)}`);
  const drink = Array.isArray(data.drinks) ? data.drinks[0] : null;
  return { cocktail: drink ? cocktailDetail(drink) : null };
}

export async function randomMeal() {
  const data = await fetchJson(`${MEAL_BASE}/random.php`);
  const meal = Array.isArray(data.meals) ? data.meals[0] : null;
  return { meal: meal ? mealDetail(meal) : null };
}

export async function randomCocktail() {
  const data = await fetchJson(`${COCKTAIL_BASE}/random.php`);
  const drink = Array.isArray(data.drinks) ? data.drinks[0] : null;
  return { cocktail: drink ? cocktailDetail(drink) : null };
}
