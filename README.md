# Quiniela AI Council

Multi-model football analysis assistant for Spanish Quiniela. Progressive Web App (PWA) built with Node.js and Express; uses OpenRouter to query configurable models.

## Setup
1. Copy `.env.example` to `.env` and set `OPENROUTER_API_KEY`.
2. Run `npm install` and `npm start` with Node.js 20+.
3. Deploy to a Node.js host with HTTPS and set `OPENROUTER_API_KEY` as a secret environment variable.
4. Open the deployed URL in Chrome on Android and choose Install app / Add to Home screen.

## Current scope
Enter 1–15 fixtures manually. The app asks the configured models for 1/X/2 probabilities and computes a simple mean of successful responses. It does not yet fetch fixtures, injuries, lineups, odds or live statistics. Mistral is a temporary stand-in for Muse; it is not Muse.

Never commit API keys. Model IDs may need updating based on current provider availability. Predictions are estimates, not guarantees.