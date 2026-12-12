# Quiniela AI Council

A mobile-friendly Progressive Web App (PWA) for multi-model analysis of Spanish Quiniela fixtures.

## Models
- OpenAI, Claude, Gemini and Grok through OpenRouter.
- Meta Muse Spark 1.3 through Meta Model API directly.

## Setup
Requires Node.js 20+.

1. Copy `.env.example` to `.env`.
2. Add `OPENROUTER_API_KEY` and `META_MODEL_API_KEY` to the environment.
3. Run `npm install` then `npm start`.
4. Deploy to a Node.js host with HTTPS and set both API keys as secret environment variables.

## Android
Open the deployed HTTPS URL in Chrome and choose Install app / Add to Home screen.

## Current scope and limitations
- Enter 1–15 fixtures manually.
- The app asks the four OpenRouter models and Meta Muse Spark for 1/X/2 probabilities, then calculates a simple average of successful responses.
- It does not yet fetch fixtures, injuries, lineups, odds or live statistics.
- The consensus is not a calibrated statistical probability or a guarantee of results.
- Model availability and pricing can change. Check the provider dashboards.
- Never put API keys in frontend files or commit a real `.env` file.
