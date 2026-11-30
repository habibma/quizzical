const { randomUUID } = require("node:crypto");
const { decode } = require("html-entities");

const PROVIDERS = {
  opentdb: {
    displayName: "Open Trivia DB",
    hostname: "opentdb.com",
    basePath: "/",
    endpoints: {
      categories: "/api_category.php",
      questions: "/api.php",
    },
  },
  "trivia-api": {
    displayName: "The Trivia API",
    hostname: "the-trivia-api.com",
    basePath: "/v2",
    endpoints: {
      categories: "/categories",
      questions: "/questions",
    },
  },
};

const createError = (message, status = 400) => Object.assign(new Error(message), { status });

const normalizeBoolean = (value, fallback, label) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "boolean") {
    throw createError(`${label} must be a boolean.`);
  }
  return value;
};

const getProviderName = (name, adaptor) => {
  if (Object.hasOwn(PROVIDERS, name)) return name;
  if (Object.hasOwn(PROVIDERS, adaptor)) return adaptor;
  throw createError("Only Open Trivia DB and The Trivia API are supported.", 400);
};

const validateBaseUrl = (name, value) => {
  if (typeof value !== "string" || !value.trim()) {
    throw createError("Base URL is required.");
  }

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw createError("Enter a valid base URL.");
  }

  const provider = PROVIDERS[name];
  if (
    url.protocol !== "https:"
    || url.hostname.toLowerCase() !== provider.hostname
    || url.port
    || url.username
    || url.password
    || url.search
    || url.hash
    || url.pathname.replace(/\/+$/, "") !== provider.basePath.replace(/\/+$/, "")
  ) {
    throw createError(`The base URL must use the supported ${provider.displayName} endpoint.`);
  }

  return `${url.origin}${provider.basePath}`;
};

const inferEndpointType = (endpoint = {}) => {
  const type = String(endpoint.type || "").toLowerCase();
  if (type === "categories" || type === "questions") return type;
  const name = String(endpoint.name || "").toLowerCase();
  if (name.includes("categor")) return "categories";
  if (name.includes("question")) return "questions";
  return "";
};

const normalizeEndpoint = (name, endpoint) => {
  if (!endpoint || typeof endpoint !== "object" || Array.isArray(endpoint)) {
    throw createError("Each endpoint configuration must be an object.");
  }
  const type = inferEndpointType(endpoint);
  const provider = PROVIDERS[name];
  if (!type || endpoint.path !== provider.endpoints[type]) {
    throw createError(`The ${provider.displayName} ${type || "endpoint"} path is not supported.`);
  }
  if (String(endpoint.method || "GET").toUpperCase() !== "GET") {
    throw createError("Supported provider endpoints must use GET.");
  }

  return {
    ...endpoint,
    id: endpoint.id ?? randomUUID(),
    type,
    method: "GET",
    path: provider.endpoints[type],
    mapping: endpoint.mapping && typeof endpoint.mapping === "object" ? endpoint.mapping : {},
  };
};

const normalizeSource = (input = {}) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw createError("API source configuration must be an object.");
  }
  const name = getProviderName(input.name, input.adaptor);
  const provider = PROVIDERS[name];
  const authentication = input.authentication || "none";
  if (authentication !== "none") {
    throw createError(`${provider.displayName} does not require authentication.`);
  }

  const endpoints = Array.isArray(input.endpoints)
    ? input.endpoints.map((endpoint) => normalizeEndpoint(name, endpoint))
    : [];
  for (const type of ["categories", "questions"]) {
    if (!endpoints.some((endpoint) => endpoint.type === type)) {
      throw createError(`A ${type} endpoint is required.`);
    }
  }

  const rawName = String(input.name || "").trim();
  const displayName = String(input.displayName || input.display_name || (rawName !== name ? rawName : "")).trim();
  if (!displayName) throw createError("Display name is required.");

  return {
    name,
    displayName,
    description: String(input.description || ""),
    provider: String(input.provider || ""),
    baseUrl: validateBaseUrl(name, input.baseUrl || input.base_url),
    version: String(input.version || ""),
    authentication,
    authDetails: {},
    endpoints,
    isActive: normalizeBoolean(input.enabled ?? input.is_active, true, "Enabled status"),
    availableToTeachers: normalizeBoolean(
      input.availableToTeachers ?? input.available_to_teachers,
      true,
      "Teacher availability"
    ),
    isDefault: normalizeBoolean(input.isDefault ?? input.is_default, false, "Default status"),
  };
};

const normalizeConnectionTest = (input = {}, endpointInput = {}) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw createError("Connection test configuration must be an object.");
  }
  if (!endpointInput || typeof endpointInput !== "object" || Array.isArray(endpointInput)) {
    throw createError("An endpoint is required to test the connection.");
  }
  const name = getProviderName(input.name, input.adaptor);
  const provider = PROVIDERS[name];
  const baseUrl = validateBaseUrl(name, input.baseUrl || input.base_url);
  const endpoint = normalizeEndpoint(name, endpointInput);
  return {
    name,
    baseUrl,
    endpoint,
    provider,
  };
};

const endpointFor = (source, type) => source.endpoints.find((endpoint) => endpoint.type === type);

const buildUrl = (baseUrl, endpointPath, params = {}) => {
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}/${endpointPath.replace(/^\/+/, "")}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "" && value !== "any") {
      url.searchParams.set(key, String(value));
    }
  });
  return url;
};

const requestJson = async (url) => {
  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw createError("Unable to reach the configured API provider.", 502);
  }

  if (!response.ok) {
    throw createError(`The API provider returned HTTP ${response.status}.`, 502);
  }

  try {
    return await response.json();
  } catch {
    throw createError("The API provider returned an invalid JSON response.", 502);
  }
};

const fetchCategories = async (source) => {
  const endpoint = endpointFor(source, "categories");
  const data = await requestJson(buildUrl(source.baseUrl, endpoint.path));
  let categories;

  if (source.name === "opentdb") {
    if (!Array.isArray(data.trivia_categories)) {
      throw createError("Open Trivia DB returned an invalid categories response.", 502);
    }
    categories = data.trivia_categories.map((category) => ({
      externalId: String(category.id),
      name: String(category.name),
    }));
  } else {
    if (!data || Array.isArray(data) || typeof data !== "object") {
      throw createError("The Trivia API returned an invalid categories response.", 502);
    }
    categories = Object.keys(data).map((category) => ({
      externalId: category,
      name: category,
    }));
  }

  return categories.filter((category) => category.externalId && category.name);
};

const decodeText = (value) => decode(String(value ?? ""));

const normalizeDifficulty = (value) => {
  const difficulty = String(value || "").toLowerCase();
  return ["easy", "medium", "hard"].includes(difficulty) ? difficulty : "unknown";
};

const normalizeQuestion = (question, sourceName) => {
  if (sourceName === "opentdb") {
    return {
      id: randomUUID(),
      question: decodeText(question.question),
      type: question.type === "boolean" ? "boolean" : "multiple",
      difficulty: normalizeDifficulty(question.difficulty),
      answer: decodeText(question.correct_answer),
      options: [
        ...(question.incorrect_answers || []),
        question.correct_answer,
      ].map(decodeText),
    };
  }

  const answer = question.correctAnswer;
  return {
    id: randomUUID(),
    question: decodeText(question.question?.text),
    type: ["boolean", "true_false", "true-false"].includes(String(question.type || "").toLowerCase())
      ? "boolean"
      : "multiple",
    difficulty: normalizeDifficulty(question.difficulty),
    answer: decodeText(answer),
    options: [
      ...(question.incorrectAnswers || []),
      answer,
    ].map(decodeText),
  };
};

const fetchQuestions = async (source, category, filters = {}) => {
  const endpoint = endpointFor(source, "questions");
  const amount = Number(filters.amount) || 10;
  const externalCategory = category.external_id;
  const params = source.name === "opentdb"
    ? {
        amount,
        category: externalCategory,
        difficulty: filters.difficulty,
        type: filters.type,
      }
    : {
        limit: amount,
        categories: externalCategory,
        difficulties: filters.difficulty,
      };

  const data = await requestJson(buildUrl(source.baseUrl, endpoint.path, params));
  if (source.name === "opentdb") {
    if (data.response_code !== 0 || !Array.isArray(data.results)) {
      throw createError(`Open Trivia DB could not provide questions (response code ${data.response_code ?? "unknown"}).`, 502);
    }
    return data.results.map((question) => normalizeQuestion(question, source.name));
  }

  if (!Array.isArray(data)) {
    throw createError("The Trivia API returned an invalid questions response.", 502);
  }
  return data.map((question) => normalizeQuestion(question, source.name));
};

const testEndpoint = async (connection) => {
  const params = connection.name === "opentdb" && connection.endpoint.type === "questions"
    ? { amount: 1 }
    : connection.name === "trivia-api" && connection.endpoint.type === "questions"
      ? { limit: 1 }
      : {};
  await requestJson(buildUrl(connection.baseUrl, connection.endpoint.path, params));
};

module.exports = {
  fetchCategories,
  fetchQuestions,
  normalizeConnectionTest,
  normalizeSource,
  testEndpoint,
};
