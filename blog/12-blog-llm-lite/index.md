# Governing & Observing LiteLLM in Dynatrace

LiteLLM is an OpenAI-compatible LLM gateway that simplifies model management by providing a unified interface for over 100 providers. It offers features like load balancing, failover, budgets, and observability, making it easier to govern AI operations in an organization. This post explores how to deploy and observe LiteLLM in a Kubernetes cluster using Dynatrace.

## What is LiteLLM?

LiteLLM acts as a proxy server that allows applications to switch from OpenAI to other providers with minimal changes. It supports two forms: a Python SDK and a standalone proxy server. The proxy server is where governance features like virtual keys, budgets, and logging reside, enabling organizations to track usage and manage costs effectively.

## Core Features of LiteLLM

1. **Unified API**: LiteLLM standardizes requests and responses in the OpenAI format, eliminating the need for multiple API integrations.
2. **Routing and Load Balancing**: Distributes traffic across multiple deployments using strategies like simple-shuffle, latency-based, or cost-based routing.
3. **Failover and Resilience**: Automatically retries failed requests on backup models, ensuring uninterrupted service.
4. **Rate Limits and Budgets**: Enforces per-key, per-team, and per-user limits, with hierarchical budgeting to prevent overspending.
5. **Observability**: Provides OpenTelemetry (OTel) traces and Prometheus metrics for comprehensive monitoring.

## Load Balancing Across Models

LiteLLM allows grouping multiple deployments under a single model name, enabling load balancing. For example, a group named `qwen-ha` can include a Mac Studio deployment and an in-cluster deployment. The routing strategy can be configured to distribute traffic based on various criteria, ensuring efficient resource utilization.

## Failover and Budget Enforcement

LiteLLM supports fallback mechanisms to handle model failures. If a primary model fails, it automatically switches to a backup. Budgets are enforced through a Postgres database, tracking spend per team and model. This ensures that organizations can set limits and monitor usage effectively.

## Observability with Dynatrace

LiteLLM emits OTel traces and Prometheus metrics, which can be integrated into Dynatrace for monitoring. The dashboard provides insights into request patterns, error rates, latency, and budget consumption. Traces offer detailed information about each request, while metrics give a broader view of system health and performance.

## Deploying LiteLLM in Kubernetes

The deployment involves four key YAML files:
- `10-postgres.yaml`: Sets up Postgres for stateful data.
- `20-litellm-config.yaml`: Configures models, routing, and budgets.
- `30-litellm.yaml`: Deploys the proxy and service.
- `40-otel-gateway-scrape.yaml`: Integrates with the OTel collector.

## Key Takeaways

- **Unified Governance**: LiteLLM centralizes management of multiple AI models through a single interface.
- **Resilience and Efficiency**: Features like load balancing and failover ensure high availability and optimal resource use.
- **Comprehensive Observability**: Integrates seamlessly with Dynatrace, providing detailed insights into model performance and usage.
- **Cost Management**: Enforces budgets and tracks spend, essential for financial governance in AI operations.

By leveraging LiteLLM, organizations can streamline AI model management, ensure reliability, and maintain financial discipline, all while gaining deep visibility into their operations.
