// Mock the AWS SDK — must be defined before require
const mockSend = jest.fn();

jest.mock("@aws-sdk/client-dynamodb", () => ({
  DynamoDBClient: jest.fn(() => ({})),
}));
jest.mock("@aws-sdk/lib-dynamodb", () => {
  return {
    DynamoDBDocumentClient: {
      from: jest.fn(() => ({ send: (...args) => mockSend(...args) })),
    },
    PutCommand: jest.fn((params) => ({ type: "Put", params })),
    GetCommand: jest.fn((params) => ({ type: "Get", params })),
    ScanCommand: jest.fn((params) => ({ type: "Scan", params })),
    UpdateCommand: jest.fn((params) => ({ type: "Update", params })),
    DeleteCommand: jest.fn((params) => ({ type: "Delete", params })),
  };
});

jest.mock("crypto", () => ({
  randomUUID: jest.fn(() => "test-uuid-1234"),
}));

const { handler } = require("../handler");

beforeEach(() => {
  jest.clearAllMocks();
  process.env.TABLE_NAME = "tasks-table";
});

describe("POST /tasks", () => {
  test("creates a task successfully", async () => {
    mockSend.mockResolvedValueOnce({});
    const event = {
      routeKey: "POST /tasks",
      body: JSON.stringify({ title: "Test task", description: "A test" }),
    };

    const result = await handler(event);
    const body = JSON.parse(result.body);

    expect(result.statusCode).toBe(201);
    expect(body.id).toBe("test-uuid-1234");
    expect(body.title).toBe("Test task");
    expect(body.description).toBe("A test");
    expect(body.status).toBe("pending");
    expect(body.createdAt).toBeDefined();
    expect(body.updatedAt).toBeDefined();
  });

  test("returns 400 when title is missing", async () => {
    const event = {
      routeKey: "POST /tasks",
      body: JSON.stringify({ description: "No title" }),
    };

    const result = await handler(event);
    expect(result.statusCode).toBe(400);
    expect(JSON.parse(result.body).error).toBe("Title is required");
  });

  test("returns 400 when body is empty", async () => {
    const event = {
      routeKey: "POST /tasks",
      body: null,
    };

    const result = await handler(event);
    expect(result.statusCode).toBe(400);
    expect(JSON.parse(result.body).error).toBe("Title is required");
  });

  test("returns 400 for invalid JSON body", async () => {
    const event = {
      routeKey: "POST /tasks",
      body: "not-json",
    };

    const result = await handler(event);
    expect(result.statusCode).toBe(400);
    expect(JSON.parse(result.body).error).toBe("Invalid JSON in request body");
  });
});

describe("GET /tasks", () => {
  test("returns list of tasks", async () => {
    const tasks = [
      { id: "1", title: "Task 1", status: "pending" },
      { id: "2", title: "Task 2", status: "completed" },
    ];
    mockSend.mockResolvedValueOnce({ Items: tasks });

    const event = { routeKey: "GET /tasks" };
    const result = await handler(event);
    const body = JSON.parse(result.body);

    expect(result.statusCode).toBe(200);
    expect(body).toHaveLength(2);
    expect(body[0].title).toBe("Task 1");
  });

  test("returns empty array when no tasks exist", async () => {
    mockSend.mockResolvedValueOnce({ Items: undefined });

    const event = { routeKey: "GET /tasks" };
    const result = await handler(event);

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body)).toEqual([]);
  });
});

describe("GET /tasks/{id}", () => {
  test("returns a task by id", async () => {
    const task = { id: "abc-123", title: "Found task", status: "pending" };
    mockSend.mockResolvedValueOnce({ Item: task });

    const event = {
      routeKey: "GET /tasks/{id}",
      pathParameters: { id: "abc-123" },
    };
    const result = await handler(event);

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body).title).toBe("Found task");
  });

  test("returns 404 when task not found", async () => {
    mockSend.mockResolvedValueOnce({ Item: undefined });

    const event = {
      routeKey: "GET /tasks/{id}",
      pathParameters: { id: "nonexistent" },
    };
    const result = await handler(event);

    expect(result.statusCode).toBe(404);
    expect(JSON.parse(result.body).error).toBe("Task not found");
  });
});

describe("PUT /tasks/{id}", () => {
  test("updates a task successfully", async () => {
    mockSend
      .mockResolvedValueOnce({ Item: { id: "abc-123", title: "Old title" } }) // Get check
      .mockResolvedValueOnce({
        Attributes: {
          id: "abc-123",
          title: "Updated title",
          status: "in-progress",
        },
      }); // Update

    const event = {
      routeKey: "PUT /tasks/{id}",
      pathParameters: { id: "abc-123" },
      body: JSON.stringify({ title: "Updated title", status: "in-progress" }),
    };
    const result = await handler(event);

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body).title).toBe("Updated title");
  });

  test("returns 404 when updating nonexistent task", async () => {
    mockSend.mockResolvedValueOnce({ Item: undefined });

    const event = {
      routeKey: "PUT /tasks/{id}",
      pathParameters: { id: "nonexistent" },
      body: JSON.stringify({ title: "Update" }),
    };
    const result = await handler(event);

    expect(result.statusCode).toBe(404);
  });

  test("returns 400 for invalid status", async () => {
    const event = {
      routeKey: "PUT /tasks/{id}",
      pathParameters: { id: "abc-123" },
      body: JSON.stringify({ status: "invalid-status" }),
    };
    const result = await handler(event);

    expect(result.statusCode).toBe(400);
    expect(JSON.parse(result.body).error).toContain("Invalid status");
  });

  test("returns 400 when body is missing", async () => {
    const event = {
      routeKey: "PUT /tasks/{id}",
      pathParameters: { id: "abc-123" },
    };
    const result = await handler(event);

    expect(result.statusCode).toBe(400);
    expect(JSON.parse(result.body).error).toBe("Request body is required");
  });
});

describe("DELETE /tasks/{id}", () => {
  test("deletes a task successfully", async () => {
    mockSend
      .mockResolvedValueOnce({ Item: { id: "abc-123", title: "To delete" } })
      .mockResolvedValueOnce({});

    const event = {
      routeKey: "DELETE /tasks/{id}",
      pathParameters: { id: "abc-123" },
    };
    const result = await handler(event);

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body).message).toBe("Task deleted successfully");
  });

  test("returns 404 when deleting nonexistent task", async () => {
    mockSend.mockResolvedValueOnce({ Item: undefined });

    const event = {
      routeKey: "DELETE /tasks/{id}",
      pathParameters: { id: "nonexistent" },
    };
    const result = await handler(event);

    expect(result.statusCode).toBe(404);
  });
});

describe("Unknown route", () => {
  test("returns 404 for unknown route", async () => {
    const event = { routeKey: "PATCH /unknown" };
    const result = await handler(event);

    expect(result.statusCode).toBe(404);
    expect(JSON.parse(result.body).error).toBe("Route not found");
  });
});

describe("Error handling", () => {
  test("returns 500 on unhandled error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB error"));

    const event = { routeKey: "GET /tasks" };
    const result = await handler(event);

    expect(result.statusCode).toBe(500);
    expect(JSON.parse(result.body).error).toBe("Internal server error");
  });
});

describe("CORS headers", () => {
  test("includes CORS headers in response", async () => {
    mockSend.mockResolvedValueOnce({ Items: [] });

    const event = { routeKey: "GET /tasks" };
    const result = await handler(event);

    expect(result.headers["Access-Control-Allow-Origin"]).toBe("*");
    expect(result.headers["Content-Type"]).toBe("application/json");
  });
});
