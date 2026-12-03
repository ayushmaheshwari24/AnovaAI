# AnovaAI

A full-stack multimodal conversational AI and document intelligence platform built with the MERN stack, Socket.io, LangGraph, and Pinecone.

## Features
- **Real-Time Streaming:** Low-latency token-by-token responses via Socket.io and LangGraph.
- **Dual-Layer Memory:** Session context combined with cross-session semantic memory using Pinecone (`768`-dim embeddings) and MongoDB.
- **Multimodal Analysis:** Automated summarization and Q&A for uploaded PDFs, documents, and images using Google Gemini.
- **Autonomous Tools:** Integrated web search (Tavily), weather, news, and email dispatch (Resend).
- **Auth & Security:** Stateless JWT authentication (`httpOnly` cookies) with custom Token Bucket rate limiting.

## Tech Stack
- **Frontend:** React 19, Vite, Tailwind CSS, Socket.io Client
- **Backend:** Node.js, Express 5, Socket.io, Multer
- **AI & Vector DB:** LangGraph, LangChain, Google Gemini, Groq, Pinecone
- **Database:** MongoDB (Mongoose)

## Setup

1. **Clone & Install**
   ```bash
   git clone [https://github.com/ayushmaheshwari24/AnovaAI.git](https://github.com/ayushmaheshwari24/AnovaAI.git)
   cd AnovaAI
   npm install && cd client && npm install && cd ..   