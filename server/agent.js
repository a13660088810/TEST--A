import {
  getCocktailDetail,
  getMealDetail,
  randomCocktail,
  randomMeal,
  searchCocktails,
  searchMeals
} from "./mealApi.js";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const tools = [
  {
    type: "function",
    function: {
      name: "search_meals",
      description: "Search recipes by keyword, ingredient, category, or area.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Recipe name keyword, such as chicken, pasta, curry." },
          ingredient: { type: "string", description: "Ingredient filter, such as chicken, beef, tomato." },
          category: { type: "string", description: "Meal category, such as Seafood, Vegetarian, Dessert." },
          area: { type: "string", description: "Cuisine area, such as Italian, Chinese, Mexican." },
          limit: { type: "number", description: "Maximum results to return." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_meal_detail",
      description: "Get recipe detail, including ingredients and cooking instructions.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "TheMealDB meal id." }
        },
        required: ["id"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "search_cocktails",
      description: "Search drinks or cocktails by name or ingredient.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Drink name keyword, such as mojito, margarita, coffee." },
          ingredient: { type: "string", description: "Drink ingredient, such as gin, lemon, vodka." },
          limit: { type: "number", description: "Maximum results to return." }
        }
      }
    }
  }
];

const toolHandlers = {
  search_meals: searchMeals,
  get_meal_detail: getMealDetail,
  search_cocktails: searchCocktails
};

const systemPrompt = `
你是一个智能食谱助手。你必须通过工具查询真实菜谱和饮品数据，再给用户推荐。
输出中文，语气简洁实用。
当用户要菜谱、食材、菜系、晚餐、午餐、搭配建议时，优先调用 search_meals。
当用户需要具体做法、食材清单时，调用 get_meal_detail。
当用户要饮品、鸡尾酒、配饮、搭配时，调用 search_cocktails。
最终回复必须基于工具结果，说明推荐理由。不要输出原始 JSON。
`;

const finalAnswerPrompt = `
请基于上面的工具结果，用中文生成简洁推荐。
要求：
1. 不要再调用工具。
2. 不要输出 JSON。
3. 优先总结 3-5 个最合适的菜谱或饮品。
4. 如果同时有主菜和饮品，说明搭配理由。
`;

function parseToolArguments(value) {
  if (!value) return {};
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

async function callOpenRouter(messages, options = {}) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:5173",
      "X-Title": "Smart Recipe Agent"
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
      messages,
      ...(options.tools ? { tools: options.tools } : {}),
      ...(options.tool_choice ? { tool_choice: options.tool_choice } : {}),
      temperature: 0.4
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter request failed: ${response.status} ${text}`);
  }

  return response.json();
}

async function* streamOpenRouter(messages) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:5173",
      "X-Title": "Smart Recipe Agent"
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
      messages,
      temperature: 0.4,
      stream: true
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter stream failed: ${response.status} ${text}`);
  }

  const decoder = new TextDecoder();
  let buffer = "";

  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;

      const payload = trimmed.slice(5).trim();
      if (payload === "[DONE]") return;

      try {
        const json = JSON.parse(payload);
        const content = json.choices?.[0]?.delta?.content;
        if (content) yield content;
      } catch {
        // Ignore keep-alive or provider-specific stream lines.
      }
    }
  }
}

function buildMessages(history, userMessage) {
  const recentHistory = history.slice(-10).map((item) => ({
    role: item.role === "assistant" ? "assistant" : "user",
    content: item.content
  }));

  return [
    { role: "system", content: systemPrompt },
    ...recentHistory,
    { role: "user", content: userMessage }
  ];
}

function normalizeToolResult(name, result) {
  return {
    name,
    result,
    display: {
      meals: result.meals || (result.meal ? [result.meal] : []),
      cocktails: result.cocktails || (result.cocktail ? [result.cocktail] : [])
    }
  };
}

function compactItemForModel(item) {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    area: item.area,
    alcoholic: item.alcoholic,
    glass: item.glass,
    tags: item.tags,
    ingredients: (item.ingredients || []).slice(0, 8).map((entry) => entry.ingredient || entry),
    instructions: item.instructions ? `${item.instructions.slice(0, 260)}...` : undefined
  };
}

function compactToolContent(result) {
  const meals = result.meals || (result.meal ? [result.meal] : []);
  const cocktails = result.cocktails || (result.cocktail ? [result.cocktail] : []);

  return {
    meals: meals.slice(0, 5).map(compactItemForModel),
    cocktails: cocktails.slice(0, 4).map(compactItemForModel)
  };
}

function createDeterministicReply(cards) {
  const meals = cards.meals || [];
  const cocktails = cards.cocktails || [];
  const parts = [];

  if (meals.length) {
    const mealNames = meals
      .slice(0, 4)
      .map((meal) => `「${meal.name}」${meal.area ? `（${meal.area}）` : ""}`)
      .join("、");
    parts.push(`我查到了 ${meals.length} 个菜谱，优先推荐 ${mealNames}。这些结果已经整理成卡片，包含图片、主要食材和做法摘要。`);
  }

  if (cocktails.length) {
    const drinkNames = cocktails
      .slice(0, 3)
      .map((drink) => `「${drink.name}」`)
      .join("、");
    parts.push(`配饮可以考虑 ${drinkNames}，口味和做法信息也在下方卡片里。`);
  }

  return parts.join("\n\n") || "我查到了结果，已整理在下方卡片中。";
}

export async function runAgent({ message, history = [] }) {
  const messages = buildMessages(history, message);
  const first = await callOpenRouter(messages, { tools, tool_choice: "auto" });
  const assistantMessage = first.choices?.[0]?.message;
  const toolCalls = assistantMessage?.tool_calls || [];
  const steps = [];

  if (!toolCalls.length) {
    return {
      reply: assistantMessage?.content || "我需要更多信息才能推荐。",
      steps,
      cards: { meals: [], cocktails: [] },
      mode: "openrouter"
    };
  }

  messages.push(assistantMessage);

  for (const toolCall of toolCalls) {
    const name = toolCall.function?.name;
    const args = parseToolArguments(toolCall.function?.arguments);
    const handler = toolHandlers[name];

    if (!handler) {
      continue;
    }

    const result = await handler(args);
    const normalized = normalizeToolResult(name, result);
    steps.push({ tool: name, args, result: normalized.result });
    messages.push({
      role: "tool",
      tool_call_id: toolCall.id,
      name,
      content: JSON.stringify(compactToolContent(result))
    });
  }

  const cards = mergeCards(steps);
  messages.push({ role: "user", content: finalAnswerPrompt });

  let reply = createDeterministicReply(cards);
  try {
    const final = await callOpenRouter(messages);
    reply = final.choices?.[0]?.message?.content || reply;
  } catch (error) {
    console.warn(`Final summary failed, using deterministic reply: ${error.message}`);
  }

  return { reply, steps, cards, mode: "openrouter" };
}

export async function runAgentStream({ message, history = [], onEvent }) {
  const emit = (type, payload = {}) => onEvent?.({ type, ...payload });
  const messages = buildMessages(history, message);
  const first = await callOpenRouter(messages, { tools, tool_choice: "auto" });
  const assistantMessage = first.choices?.[0]?.message;
  const toolCalls = assistantMessage?.tool_calls || [];
  const steps = [];

  if (!toolCalls.length) {
    emit("meta", { mode: "openrouter" });
    emit("delta", { text: assistantMessage?.content || "我需要更多信息才能推荐。" });
    emit("done");
    return;
  }

  messages.push(assistantMessage);

  for (const toolCall of toolCalls) {
    const name = toolCall.function?.name;
    const args = parseToolArguments(toolCall.function?.arguments);
    const handler = toolHandlers[name];

    if (!handler) continue;

    emit("tool_start", { tool: name, args });
    const result = await handler(args);
    const normalized = normalizeToolResult(name, result);
    steps.push({ tool: name, args, result: normalized.result });
    messages.push({
      role: "tool",
      tool_call_id: toolCall.id,
      name,
      content: JSON.stringify(compactToolContent(result))
    });
  }

  const cards = mergeCards(steps);
  emit("cards", { steps, cards, mode: "openrouter" });
  messages.push({ role: "user", content: finalAnswerPrompt });

  let streamed = "";
  const deterministicReply = createDeterministicReply(cards);

  try {
    for await (const token of streamOpenRouter(messages)) {
      streamed += token;
      emit("delta", { text: token });
    }
  } catch (error) {
    console.warn(`Streaming summary failed, using deterministic reply: ${error.message}`);
  }

  if (!streamed.trim()) {
    emit("delta", { text: deterministicReply });
  }

  emit("done");
}

function mergeCards(steps) {
  return steps.reduce(
    (acc, step) => {
      const display = normalizeToolResult(step.tool, step.result).display;
      acc.meals.push(...display.meals);
      acc.cocktails.push(...display.cocktails);
      return acc;
    },
    { meals: [], cocktails: [] }
  );
}

function extractKeyword(text) {
  const lower = text.toLowerCase();
  const known = [
    "chicken",
    "beef",
    "pork",
    "fish",
    "salmon",
    "pasta",
    "rice",
    "egg",
    "potato",
    "tomato",
    "vegetarian",
    "seafood",
    "italian",
    "chinese",
    "mexican",
    "indian",
    "japanese"
  ];
  return known.find((word) => lower.includes(word)) || "chicken";
}

export async function runFallbackAgent({ message }) {
  const lower = message.toLowerCase();
  const steps = [];

  if (lower.includes("dinner") || lower.includes("晚餐") || lower.includes("搭配") || lower.includes("推荐一顿")) {
    const meal = await randomMeal();
    const cocktail = await randomCocktail();
    steps.push({ tool: "random_meal", args: {}, result: meal });
    steps.push({ tool: "random_cocktail", args: {}, result: cocktail });
    return {
      reply: "当前没有配置 OpenRouter API Key，已用本地降级模式给你组合一顿晚餐。下面是一份主菜和配饮搭配，可以先用来演示完整页面效果。",
      steps,
      cards: mergeCards(steps),
      mode: "fallback"
    };
  }

  if (lower.includes("drink") || lower.includes("cocktail") || lower.includes("配饮") || lower.includes("饮品")) {
    const cocktails = await searchCocktails({ query: "mojito", limit: 4 });
    steps.push({ tool: "search_cocktails", args: { query: "mojito", limit: 4 }, result: cocktails });
    return {
      reply: "当前没有配置 OpenRouter API Key，已用本地降级模式帮你搜索饮品。推荐优先选择口感清爽、酸甜平衡的饮品，适合搭配晚餐。",
      steps,
      cards: mergeCards(steps),
      mode: "fallback"
    };
  }

  const keyword = extractKeyword(message);
  const result = await searchMeals({ query: keyword, ingredient: keyword, limit: 6 });
  steps.push({ tool: "search_meals", args: { query: keyword, ingredient: keyword, limit: 6 }, result });

  return {
    reply: `当前没有配置 OpenRouter API Key，已用本地降级模式按「${keyword}」搜索菜谱。配置 Key 后，Agent 会由大模型自主决定调用哪个工具并生成更自然的推荐理由。`,
    steps,
    cards: mergeCards(steps),
    mode: "fallback"
  };
}
