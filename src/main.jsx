import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const starterPrompts = [
  "我想吃鸡肉，推荐几个菜",
  "给我推荐一顿晚餐，最好有配饮",
  "想吃意大利菜，有什么选择？",
  "帮我找一款鸡尾酒"
];

function normalizeTags(tags) {
  if (Array.isArray(tags)) return tags;
  if (typeof tags === "string") return tags.split(/[,\s]+/).filter(Boolean);
  return [];
}

function normalizeIngredients(ingredients = []) {
  if (!Array.isArray(ingredients)) return [];
  return ingredients
    .map((item) => {
      if (typeof item === "string") return { ingredient: item, measure: "" };
      return item;
    })
    .filter((item) => item?.ingredient);
}

function IngredientList({ ingredients = [], expanded = false }) {
  const normalized = normalizeIngredients(ingredients);
  const visible = normalized.slice(0, expanded ? normalized.length : 6);
  if (!visible.length) return null;

  return (
    <ul className="ingredients">
      {visible.map((item, index) => (
        <li key={`${item.ingredient}-${index}`}>
          <span>{item.ingredient}</span>
          {item.measure ? <small>{item.measure}</small> : null}
        </li>
      ))}
    </ul>
  );
}

function MealCard({ meal, onOpen }) {
  const tags = normalizeTags(meal.tags);
  const instructions = meal.instructions || "";

  return (
    <article className="result-card">
      {meal.image ? <img src={meal.image} alt={meal.name} /> : null}
      <div className="result-body">
        <div className="result-title-row">
          <h3>{meal.name}</h3>
          {meal.area ? <span className="pill">{meal.area}</span> : null}
        </div>
        <div className="meta-row">
          {meal.category ? <span>{meal.category}</span> : null}
          {tags.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}
        </div>
        <IngredientList ingredients={meal.ingredients} />
        {instructions ? (
          <p className="instructions">{`${instructions.slice(0, 180)}...`}</p>
        ) : null}
        <div className="card-actions">
          {instructions || normalizeIngredients(meal.ingredients).length > 6 ? (
            <button type="button" onClick={() => onOpen({ type: "meal", item: meal })}>
              查看详情
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function CocktailCard({ cocktail, onOpen }) {
  const instructions = cocktail.instructions || "";

  return (
    <article className="result-card drink-card">
      {cocktail.image ? <img src={cocktail.image} alt={cocktail.name} /> : null}
      <div className="result-body">
        <div className="result-title-row">
          <h3>{cocktail.name}</h3>
          {cocktail.alcoholic ? <span className="pill accent">{cocktail.alcoholic}</span> : null}
        </div>
        <div className="meta-row">
          {cocktail.category ? <span>{cocktail.category}</span> : null}
          {cocktail.glass ? <span>{cocktail.glass}</span> : null}
        </div>
        <IngredientList ingredients={cocktail.ingredients} />
        {instructions ? (
          <p className="instructions">{`${instructions.slice(0, 150)}...`}</p>
        ) : null}
        <div className="card-actions">
          {instructions || normalizeIngredients(cocktail.ingredients).length > 6 ? (
            <button type="button" onClick={() => onOpen({ type: "cocktail", item: cocktail })}>
              查看详情
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function InlineMarkdown({ text }) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function AssistantText({ text }) {
  return (
    <div className="assistant-text">
      {String(text || "")
        .split("\n")
        .map((line, index) => (
          <p key={index}>
            <InlineMarkdown text={line || " "} />
          </p>
        ))}
    </div>
  );
}

function ToolSteps({ steps = [] }) {
  if (!steps.length) return null;

  return (
    <div className="tool-steps">
      <span className="tool-label">Tool 调用链</span>
      {steps.map((step, index) => (
        <span className="tool-chip" key={`${step.tool}-${index}`}>
          {index + 1}. {step.tool}
        </span>
      ))}
    </div>
  );
}

function Results({ cards, onOpenDetail }) {
  const meals = cards?.meals || [];
  const cocktails = cards?.cocktails || [];

  if (!meals.length && !cocktails.length) return null;

  return (
    <div className="results-grid">
      {meals.map((meal) => <MealCard key={`meal-${meal.id}`} meal={meal} onOpen={onOpenDetail} />)}
      {cocktails.map((cocktail) => (
        <CocktailCard key={`drink-${cocktail.id}`} cocktail={cocktail} onOpen={onOpenDetail} />
      ))}
    </div>
  );
}

function MessageBubble({ item, onOpenDetail }) {
  const isUser = item.role === "user";

  return (
    <div className={`message ${isUser ? "user" : "assistant"}`}>
      <div className="bubble">
        {isUser ? <p>{item.content}</p> : <AssistantText text={item.content} />}
        {!isUser && item.streaming ? <span className="cursor" /> : null}
        {!isUser && item.mode === "fallback" ? (
          <div className="notice">未配置 OpenRouter API Key，当前为本地降级演示。</div>
        ) : null}
        {!isUser ? <ToolSteps steps={item.steps} /> : null}
      </div>
      {!isUser ? <Results cards={item.cards} onOpenDetail={onOpenDetail} /> : null}
    </div>
  );
}

function DetailModal({ detail, onClose }) {
  if (!detail) return null;

  const { type, item } = detail;
  const tags = normalizeTags(item.tags);
  const ingredients = normalizeIngredients(item.ingredients);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="detail-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <button className="modal-close" type="button" onClick={onClose} aria-label="关闭详情">
          ×
        </button>
        {item.image ? <img className="modal-image" src={item.image} alt={item.name} /> : null}
        <div className="modal-content">
          <div className="modal-title-row">
            <div>
              <h2>{item.name}</h2>
              <div className="meta-row">
                {item.category ? <span>{item.category}</span> : null}
                {item.area ? <span>{item.area}</span> : null}
                {item.alcoholic ? <span>{item.alcoholic}</span> : null}
                {item.glass ? <span>{item.glass}</span> : null}
                {tags.map((tag) => <span key={tag}>{tag}</span>)}
              </div>
            </div>
            <span className={`pill ${type === "cocktail" ? "accent" : ""}`}>
              {type === "cocktail" ? "Drink" : "Meal"}
            </span>
          </div>

          {ingredients.length ? (
            <div className="modal-section">
              <h3>食材</h3>
              <IngredientList ingredients={ingredients} expanded />
            </div>
          ) : null}

          {item.instructions ? (
            <div className="modal-section">
              <h3>步骤</h3>
              <p className="modal-instructions">{item.instructions}</p>
            </div>
          ) : null}

          <div className="card-actions modal-actions">
            {item.source ? (
              <a href={item.source} target="_blank" rel="noreferrer">
                打开来源
              </a>
            ) : null}
            {item.youtube ? (
              <a href={item.youtube} target="_blank" rel="noreferrer">
                观看视频
              </a>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

function App() {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: "告诉我你想吃什么、有什么食材、偏好的菜系，或者直接说“给我推荐一顿晚餐”。",
      steps: [],
      cards: { meals: [], cocktails: [] }
    }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null);
  const inputRef = useRef(null);

  const apiHistory = useMemo(
    () =>
      messages
        .filter((item) => item.role === "user" || item.role === "assistant")
        .map((item) => ({ role: item.role, content: item.content })),
    [messages]
  );

  async function sendMessage(text = input) {
    const content = text.trim();
    if (!content || loading) return;

    const userMessage = { role: "user", content };
    const assistantId = `assistant-${Date.now()}`;
    setMessages((current) => [
      ...current,
      userMessage,
      {
        id: assistantId,
        role: "assistant",
        content: "",
        steps: [],
        cards: { meals: [], cocktails: [] },
        mode: "openrouter",
        streaming: true
      }
    ]);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, history: apiHistory })
      });
      if (!response.ok) {
        throw new Error("请求失败");
      }

      await readSseStream(response, (event) => {
        if (event.type === "cards") {
          setMessages((current) =>
            current.map((item) =>
              item.id === assistantId
                ? {
                    ...item,
                    steps: event.steps || [],
                    cards: event.cards || { meals: [], cocktails: [] },
                    mode: event.mode || item.mode
                  }
                : item
            )
          );
        }

        if (event.type === "delta") {
          setMessages((current) =>
            current.map((item) =>
              item.id === assistantId ? { ...item, content: `${item.content}${event.text || ""}` } : item
            )
          );
        }

        if (event.type === "error") {
          throw new Error(event.message || "处理失败");
        }
      });

      setMessages((current) =>
        current.map((item) => (item.id === assistantId ? { ...item, streaming: false } : item))
      );
    } catch (error) {
      setMessages((current) =>
        current.map((item) =>
          item.id === assistantId
            ? {
                ...item,
                content: `抱歉，处理失败：${error.message}`,
                steps: [],
                cards: { meals: [], cocktails: [] },
                streaming: false
              }
            : item
        )
      );
    } finally {
      setLoading(false);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    sendMessage();
  }

  return (
    <main className="app-shell">
      <section className="side-panel">
        <div>
          <p className="eyebrow">AI Agent</p>
          <h1>智能食谱助手</h1>
          <p className="summary">
            基于 TheMealDB、TheCocktailDB 和 OpenRouter Tool Calling 的对话式菜谱推荐。
          </p>
        </div>
        <div className="prompt-list">
          {starterPrompts.map((prompt) => (
            <button key={prompt} type="button" onClick={() => sendMessage(prompt)}>
              {prompt}
            </button>
          ))}
        </div>
      </section>

      <section className="chat-panel">
        <div className="chat-header">
          <div>
            <h2>对话</h2>
            <p>搜索菜谱、查食材清单、搭配饮品</p>
          </div>
          <span className="status-dot">在线</span>
        </div>

        <div className="messages">
          {messages.map((item, index) => (
            <MessageBubble item={item} key={`${item.role}-${index}`} onOpenDetail={setDetail} />
          ))}
        </div>

        <form className="composer" onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="例如：我想吃素食晚餐，帮我配一杯饮品"
          />
          <button type="submit" disabled={loading || !input.trim()}>
            发送
          </button>
        </form>
      </section>
      <DetailModal detail={detail} onClose={() => setDetail(null)} />
    </main>
  );
}

async function readSseStream(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const eventText of events) {
      const dataLine = eventText
        .split("\n")
        .find((line) => line.startsWith("data:"));
      if (!dataLine) continue;

      const payload = dataLine.slice(5).trim();
      if (!payload) continue;
      onEvent(JSON.parse(payload));
    }
  }
}

createRoot(document.getElementById("root")).render(<App />);
