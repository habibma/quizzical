const test = require("node:test");
const assert = require("node:assert/strict");
const {
  fetchCategories,
  fetchQuestions,
  normalizeSource,
} = require("../src/services/apiSourceProvider");

const createSource = (name = "opentdb") => {
  const isOpenTdb = name === "opentdb";
  return normalizeSource({
    name,
    displayName: isOpenTdb ? "Open Trivia DB" : "The Trivia API",
    baseUrl: isOpenTdb ? "https://opentdb.com" : "https://the-trivia-api.com/v2",
    endpoints: isOpenTdb
      ? [
          { name: "Categories", type: "categories", method: "GET", path: "/api_category.php" },
          { name: "Questions", type: "questions", method: "GET", path: "/api.php" },
        ]
      : [
          { name: "Categories", type: "categories", method: "GET", path: "/categories" },
          { name: "Questions", type: "questions", method: "GET", path: "/questions" },
        ],
  });
};

const withMockFetch = async (handler, callback) => {
  const originalFetch = global.fetch;
  global.fetch = handler;
  try {
    await callback();
  } finally {
    global.fetch = originalFetch;
  }
};

test("accepts only known providers and their HTTPS host paths", () => {
  assert.equal(createSource().name, "opentdb");
  assert.throws(() => normalizeSource({
    name: "other",
    displayName: "Other",
    baseUrl: "https://example.com",
    endpoints: [],
  }), /Only Open Trivia DB and The Trivia API are supported/);
  assert.throws(() => normalizeSource({
    ...createSource(),
    baseUrl: "https://example.com",
  }), /supported Open Trivia DB endpoint/);
});

test("maps Open Trivia DB categories to provider-owned external IDs", async () => {
  await withMockFetch(async (url) => {
    assert.equal(url.href, "https://opentdb.com/api_category.php");
    return {
      ok: true,
      json: async () => ({
        trivia_categories: [{ id: 9, name: "General Knowledge" }],
      }),
    };
  }, async () => {
    assert.deepEqual(await fetchCategories(createSource()), [
      { externalId: "9", name: "General Knowledge" },
    ]);
  });
});

test("maps The Trivia API category names to stable external IDs", async () => {
  await withMockFetch(async () => ({
    ok: true,
    json: async () => ({ arts_and_literature: "Arts & Literature" }),
  }), async () => {
    assert.deepEqual(await fetchCategories(createSource("trivia-api")), [
      { externalId: "arts_and_literature", name: "arts_and_literature" },
    ]);
  });
});

test("fetches questions with a category's external ID and normalizes provider text", async () => {
  await withMockFetch(async (url) => {
    assert.equal(url.searchParams.get("category"), "9");
    assert.equal(url.searchParams.get("amount"), "1");
    return {
      ok: true,
      json: async () => ({
        response_code: 0,
        results: [{
          question: "Who said &quot;hello&quot;?",
          type: "boolean",
          difficulty: "medium",
          correct_answer: "True",
          incorrect_answers: ["False"],
        }, {
          question: "Missing difficulty?",
          type: "multiple",
          correct_answer: "Yes",
          incorrect_answers: ["No"],
        }],
      }),
    };
  }, async () => {
    const questions = await fetchQuestions(
      createSource(),
      { external_id: "9" },
      { amount: 1, difficulty: "any", type: "any" }
    );
    assert.equal(questions[0].question, 'Who said "hello"?');
    assert.equal(questions[0].answer, "True");
    assert.equal(questions[0].difficulty, "medium");
    assert.deepEqual(questions[0].options, ["False", "True"]);
    assert.equal(questions[1].difficulty, "unknown");
  });
});

test("fetches The Trivia API questions using its category and difficulty parameters", async () => {
  await withMockFetch(async (url) => {
    assert.equal(url.searchParams.get("categories"), "arts_and_literature");
    assert.equal(url.searchParams.get("limit"), "1");
    assert.equal(url.searchParams.get("difficulties"), "hard");
    return {
      ok: true,
      json: async () => [{
        question: { text: "Which art form is this?" },
        type: "boolean",
        difficulty: "hard",
        correctAnswer: "True",
        incorrectAnswers: ["False"],
      }],
    };
  }, async () => {
    const questions = await fetchQuestions(
      createSource("trivia-api"),
      { external_id: "arts_and_literature" },
      { amount: 1, difficulty: "hard", type: "any" }
    );
    assert.equal(questions[0].question, "Which art form is this?");
    assert.equal(questions[0].answer, "True");
    assert.equal(questions[0].type, "boolean");
    assert.equal(questions[0].difficulty, "hard");
  });
});
