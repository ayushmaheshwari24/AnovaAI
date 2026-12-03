# Security Policy

## Architecture & Security Controls

AnovaAI implements multiple layers of application security to protect user sessions, API endpoints, and external integrations:

- **Stateless Authentication:** User sessions are authenticated using JSON Web Tokens (JWT) stored inside `httpOnly`, `SameSite` cookies to mitigate Cross-Site Scripting (XSS) token theft.
- **Password Hashing:** User credentials are salted and hashed using `bcrypt` prior to persistence in MongoDB.
- **Rate Limiting:** Incoming requests and Socket.io events are throttled using a custom Token Bucket rate limiter (`src/services/tockenbucket.js`) to prevent abuse and API quota exhaustion.
- **Secret Management:** All third-party API keys (Google Gemini, Groq, Pinecone, Tavily, Resend) and OAuth credentials are isolated via environment variables and excluded from version control.
- **Input & File Handling:** Uploaded documents and images are validated and processed in memory/controlled buffers via `Multer` before multimodal inference.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `main` (Latest) | Yes |

## Reporting a Vulnerability

If you discover a security vulnerability in AnovaAI, please report it responsibly rather than opening a public issue:

1. **Email:** Send details and steps to reproduce to `ayushmaheshwari121@gmail.com`.
2. **Response Timeline:** You will receive an acknowledgment within 48 hours, followed by an assessment and patch timeline.
