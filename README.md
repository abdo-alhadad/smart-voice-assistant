# Smart Voice Assistant

Speak a command and the page does it: keep a list, run a timer, tell the time and date, and read live weather for any city.

**Live:** https://abdo-alhadad.github.io/smart-voice-assistant/

## What it does
- Speech in through the browser's Web Speech API, with a typed command box for browsers without it
- Commands matched with plain pattern rules in `src/commands.js`; there is no language model in this project
- Weather from the public Open-Meteo API (geocoding + current conditions), no key needed
- List saved in `localStorage`, timer with a live countdown, optional spoken replies

## Tech
- React 18 + Vite
- Web Speech API (`SpeechRecognition`, `speechSynthesis`)
- Open-Meteo REST API
- Plain CSS with custom properties
