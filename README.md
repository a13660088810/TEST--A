# 智能食谱助手

基于 TheMealDB + TheCocktailDB + OpenRouter Tool Calling 的 AI Agent 项目。用户可以通过对话描述想吃什么，Agent 会查询真实菜谱和饮品数据，并给出结构化推荐。

## 功能

- Chat 对话界面
- OpenRouter 大模型 Tool Calling
- TheMealDB 菜谱查询
- TheCocktailDB 饮品/鸡尾酒查询
- `search_meals`：按关键词、食材、分类、地区搜索菜谱
- `get_meal_detail`：查询菜谱详情、食材清单、烹饪步骤
- `search_cocktails`：查询饮品/鸡尾酒
- 菜谱卡片结构化展示
- 饮品卡片结构化展示
- 卡片详情弹窗
- 餐食搭配推荐：主菜 + 配饮
- Tool 调用链展示
- 流式输出
- OpenRouter 失败时自动降级到本地演示模式

## 环境要求

- Node.js 18+
- npm
- OpenRouter API Key，可选但建议配置

TheMealDB 和 TheCocktailDB 免费公开，无需 API Key。

## 初始化

安装依赖：

```bash
npm install
```

复制环境变量文件：

```bash
copy .env.example .env
```

编辑 `.env`：

```env
OPENROUTER_API_KEY=你的_openrouter_key
OPENROUTER_MODEL=openrouter/free
PORT=3001
```

如果不配置 `OPENROUTER_API_KEY`，项目仍可运行，会自动进入本地降级模式，直接调用免费公开 API 展示核心 UI。

## 启动开发服务

```bash
npm run dev
```

默认地址：

- 前端：http://localhost:5173
- 后端：http://localhost:3001

## 构建

```bash
npm run build
```

## 常用测试

健康检查：

```bash
curl http://localhost:3001/api/health
```

搜索菜谱：

```bash
curl "http://localhost:3001/api/meals/search?ingredient=chicken"
```

查看菜谱详情：

```bash
curl http://localhost:3001/api/meals/52796
```

搜索饮品：

```bash
curl "http://localhost:3001/api/cocktails/search?query=margarita"
```

## 示例输入

- 我想吃鸡肉，推荐几个菜
- 给我推荐一顿晚餐，最好有配饮
- 想吃意大利菜，有什么选择？
- 帮我找一款鸡尾酒
- 喜欢清爽的饮品，帮我搭配晚餐

## 注意事项

- 不要把 `.env` 提交到 GitHub。
- OpenRouter 免费模型可能有每日额度或上游限流。
- 当 OpenRouter 不可用时，后端会自动进入本地降级模式，仍可展示菜谱和饮品卡片。
