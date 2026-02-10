const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  ScanCommand,
  UpdateCommand,
  DeleteCommand,
} = require("@aws-sdk/lib-dynamodb");
const { randomUUID } = require("crypto");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME;

const VALID_STATUSES = ["pending", "in-progress", "completed"];

const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function response(statusCode, body) {
  return {
    statusCode,
    headers,
    body: JSON.stringify(body),
  };
}

async function createTask(body) {
  if (!body || !body.title) {
    return response(400, { error: "Title is required" });
  }

  const now = new Date().toISOString();
  const task = {
    id: randomUUID(),
    title: body.title,
    description: body.description || "",
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  await docClient.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: task,
    })
  );

  return response(201, task);
}

async function getTask(id) {
  const result = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { id },
    })
  );

  if (!result.Item) {
    return response(404, { error: "Task not found" });
  }

  return response(200, result.Item);
}

async function listTasks() {
  const result = await docClient.send(
    new ScanCommand({
      TableName: TABLE_NAME,
    })
  );

  return response(200, result.Items || []);
}

async function updateTask(id, body) {
  if (!body) {
    return response(400, { error: "Request body is required" });
  }

  if (body.status && !VALID_STATUSES.includes(body.status)) {
    return response(400, {
      error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`,
    });
  }

  // Check if task exists
  const existing = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { id },
    })
  );

  if (!existing.Item) {
    return response(404, { error: "Task not found" });
  }

  const updates = {};
  const expressionParts = [];
  const expressionValues = {};
  const expressionNames = {};

  if (body.title !== undefined) {
    expressionParts.push("#title = :title");
    expressionValues[":title"] = body.title;
    expressionNames["#title"] = "title";
  }
  if (body.description !== undefined) {
    expressionParts.push("#description = :description");
    expressionValues[":description"] = body.description;
    expressionNames["#description"] = "description";
  }
  if (body.status !== undefined) {
    expressionParts.push("#status = :status");
    expressionValues[":status"] = body.status;
    expressionNames["#status"] = "status";
  }

  expressionParts.push("#updatedAt = :updatedAt");
  expressionValues[":updatedAt"] = new Date().toISOString();
  expressionNames["#updatedAt"] = "updatedAt";

  const result = await docClient.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { id },
      UpdateExpression: "SET " + expressionParts.join(", "),
      ExpressionAttributeValues: expressionValues,
      ExpressionAttributeNames: expressionNames,
      ReturnValues: "ALL_NEW",
    })
  );

  return response(200, result.Attributes);
}

async function deleteTask(id) {
  // Check if task exists
  const existing = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { id },
    })
  );

  if (!existing.Item) {
    return response(404, { error: "Task not found" });
  }

  await docClient.send(
    new DeleteCommand({
      TableName: TABLE_NAME,
      Key: { id },
    })
  );

  return response(200, { message: "Task deleted successfully" });
}

exports.handler = async (event) => {
  try {
    const routeKey = event.routeKey;
    const pathParams = event.pathParameters || {};
    let body;

    if (event.body) {
      try {
        body = JSON.parse(event.body);
      } catch {
        return response(400, { error: "Invalid JSON in request body" });
      }
    }

    switch (routeKey) {
      case "POST /tasks":
        return await createTask(body);
      case "GET /tasks":
        return await listTasks();
      case "GET /tasks/{id}":
        return await getTask(pathParams.id);
      case "PUT /tasks/{id}":
        return await updateTask(pathParams.id, body);
      case "DELETE /tasks/{id}":
        return await deleteTask(pathParams.id);
      default:
        return response(404, { error: "Route not found" });
    }
  } catch (error) {
    console.error("Unhandled error:", error);
    return response(500, { error: "Internal server error" });
  }
};
