# Serverless Task API

REST API for task management built with AWS Lambda, API Gateway, and DynamoDB, deployed via GitHub Actions and Terraform.

## Architecture

```
Client → API Gateway (HTTP API) → Lambda → DynamoDB
                                     ↓
                               CloudWatch Logs
```

## Prerequisites

- AWS account with free tier access
- Node.js 20.x
- Terraform >= 1.0
- GitHub repository with secrets configured

## Quick Start

```bash
# Install dependencies and run tests
cd app
npm install
npm test

# Deploy (handled by GitHub Actions on push to main)
# Or manually:
cd terraform
terraform init
terraform plan
terraform apply
```

## API Endpoints

| Method | Path           | Description      | Status Codes |
|--------|----------------|------------------|--------------|
| POST   | /tasks         | Create a task    | 201, 400     |
| GET    | /tasks         | List all tasks   | 200          |
| GET    | /tasks/{id}    | Get a task       | 200, 404     |
| PUT    | /tasks/{id}    | Update a task    | 200, 400, 404|
| DELETE | /tasks/{id}    | Delete a task    | 200, 404     |

### Task Schema

```json
{
  "id": "uuid",
  "title": "string (required)",
  "description": "string",
  "status": "pending | in-progress | completed",
  "createdAt": "ISO 8601",
  "updatedAt": "ISO 8601"
}
```

## Usage Examples

```bash
API_URL="https://<api-id>.execute-api.us-east-1.amazonaws.com"

# Create a task
curl -X POST "${API_URL}/tasks" \
  -H "Content-Type: application/json" \
  -d '{"title":"Deploy app","description":"Deploy to production"}'

# List all tasks
curl "${API_URL}/tasks"

# Get a task
curl "${API_URL}/tasks/<task-id>"

# Update a task
curl -X PUT "${API_URL}/tasks/<task-id>" \
  -H "Content-Type: application/json" \
  -d '{"status":"completed"}'

# Delete a task
curl -X DELETE "${API_URL}/tasks/<task-id>"
```

## CI/CD Pipeline

The GitHub Actions workflow runs on push and PRs to `main`:

1. **Test** — Install dependencies, run unit tests
2. **Build** — Install production deps, create Lambda zip, upload artifact
3. **Deploy** — Download artifact, configure AWS, Terraform init/plan/apply (main branch only)

### Required GitHub Secrets

| Secret                | Description           |
|-----------------------|-----------------------|
| `AWS_ACCESS_KEY_ID`     | AWS IAM access key    |
| `AWS_SECRET_ACCESS_KEY` | AWS IAM secret key    |

## Integration Tests

After deploying, run the integration test script:

```bash
./scripts/test-api.sh https://<api-id>.execute-api.us-east-1.amazonaws.com
```

This runs 7 tests covering the full CRUD cycle and input validation.

## Terraform Variables

| Variable        | Default               | Description                    |
|-----------------|-----------------------|--------------------------------|
| aws_region      | us-east-1             | AWS region                     |
| project_name    | serverless-task-api   | Resource naming prefix         |
| lambda_runtime  | nodejs20.x            | Lambda runtime                 |
| lambda_memory   | 128                   | Lambda memory (MB)             |
| lambda_timeout  | 10                    | Lambda timeout (seconds)       |
| environment     | dev                   | Deployment environment         |

## Teardown

```bash
cd terraform
terraform destroy
```

## Cost

All resources used are within the AWS free tier:
- Lambda: 1M free requests/month
- API Gateway: 1M HTTP API calls/month
- DynamoDB: 25 GB storage, 25 RCU/WCU
- CloudWatch: 5 GB log ingestion
