import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { countWord, fetchWeather, parseCommand } from './commands.js';

const LIST_KEY = 'smart-voice.list';
const EXAMPLES = [
  'add milk to my list',
  'what is the weather in Cairo',
  'set a timer for 2 minutes',
  'read my list',
];

function loadList() {
  try {
    return JSON.parse(localStorage.getItem(LIST_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function clock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [log, setLog] = useState([
    { id: 1, who: 'assistant', text: 'Say something, or type a command. Try "add milk to my list".' },
  ]);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [draft, setDraft] = useState('');
  const [items, setItems] = useState(loadList);
  const [timer, setTimer] = useState(null);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [busy, setBusy] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');

  const recognition = useRef(null);
  const logRef = useRef(null);
  const nextId = useRef(2);

  const say = useCallback((text, meta) => {
    setLog((current) => [...current, { id: nextId.current++, who: 'assistant', text, meta }]);
    if (speakReplies && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.02;
      window.speechSynthesis.speak(utterance);
    }
  }, [speakReplies]);

  const hear = useCallback((text) => {
    setLog((current) => [...current, { id: nextId.current++, who: 'you', text }]);
  }, []);

  useEffect(() => {
    localStorage.setItem(LIST_KEY, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceNote('This browser has no speech recognition. Typing works everywhere.');
      return undefined;
    }
    const instance = new SpeechRecognition();
    instance.lang = 'en-US';
    instance.interimResults = true;
    instance.continuous = false;

    instance.onresult = (event) => {
      let finalText = '';
      let partial = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else partial += result[0].transcript;
      }
      setInterim(partial);
      if (finalText) {
        setInterim('');
        hear(finalText.trim());
        runCommand(finalText.trim());
      }
    };
    instance.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceNote('Microphone access was blocked. Typing works everywhere.');
      }
    };
    instance.onend = () => setListening(false);

    recognition.current = instance;
    return () => instance.abort();
  }, [hear]);

  useEffect(() => {
    if (!timer) return undefined;
    const tick = setInterval(() => {
      setTimer((current) => {
        if (!current) return current;
        const left = Math.round((current.endsAt - Date.now()) / 1000);
        if (left <= 0) {
          clearInterval(tick);
          say('Time is up.');
          return null;
        }
        return { ...current, left };
      });
    }, 500);
    return () => clearInterval(tick);
  }, [timer, say]);

  async function runCommand(raw) {
    const command = parseCommand(raw);
    setBusy(command.intent === 'weather');

    switch (command.intent) {
      case 'add': {
        const name = command.item.replace(/^(a|an|the)\s+/i, '');
        setItems((current) => [...current, name]);
        say(`Added ${name}. That is ${countWord(items.length + 1)} on the list.`);
        break;
      }
      case 'remove': {
        const match = items.find((item) => item.toLowerCase().includes(command.item.toLowerCase()));
        if (!match) {
          say(`I could not find ${command.item} on the list.`);
          break;
        }
        setItems((current) => current.filter((item) => item !== match));
        say(`Removed ${match}.`);
        break;
      }
      case 'clearList':
        setItems([]);
        say('The list is empty again.');
        break;
      case 'readList':
        say(items.length ? `On the list: ${items.join(', ')}.` : 'The list is empty.');
        break;
      case 'countList':
        say(items.length ? `There ${items.length === 1 ? 'is' : 'are'} ${countWord(items.length)} on the list.` : 'Nothing on the list yet.');
        break;
      case 'timer': {
        setTimer({ endsAt: Date.now() + command.seconds * 1000, left: command.seconds, total: command.seconds });
        say(`Timer set for ${command.seconds >= 60 ? `${command.seconds / 60} minutes` : `${command.seconds} seconds`}.`);
        break;
      }
      case 'time':
        say(`It is ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
        break;
      case 'date':
        say(`Today is ${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}.`);
        break;
      case 'weather': {
        if (!command.city) {
          say('Which city should I check?');
          break;
        }
        try {
          const weather = await fetchWeather(command.city);
          say(
            `${weather.place}: ${weather.summary}, ${weather.temperature}°C, feels like ${weather.feels}°C. ` +
              `Wind ${weather.wind} km/h, humidity ${weather.humidity}%.`,
            'Open-Meteo',
          );
        } catch (error) {
          say(error.message);
        }
        break;
      }
      case 'help':
        say('I can keep a list, run a timer, tell the time and date, and read the weather from Open-Meteo. Try one of the examples.');
        break;
      default:
        say('I did not catch a command in that. Say "help" to hear what works.');
    }
    setBusy(false);
  }

  function submitDraft(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    hear(text);
    runCommand(text);
  }

  function toggleListening() {
    const instance = recognition.current;
    if (!instance) {
      setVoiceNote('This browser has no speech recognition. Typing works everywhere.');
      return;
    }
    if (listening) {
      instance.stop();
      setListening(false);
      return;
    }
    try {
      instance.start();
      setListening(true);
      setVoiceNote('');
    } catch {
      setListening(false);
    }
  }

  const timerPercent = timer ? Math.max(0, Math.round((timer.left / timer.total) * 100)) : 0;
  const hasVoice = useMemo(() => Boolean(recognition.current), [listening]);

  return (
    <div className="app">
      <header className="header">
        <div className="shell header__inner">
          <a className="logo" href="#top">
            <span className="logo__mark" aria-hidden="true" />
            Smart Voice
          </a>
          <nav className="header__nav">
            <span className="is-active">Assistant</span>
            <span>Commands</span>
            <span>About</span>
          </nav>
          <label className="toggle">
            <input type="checkbox" checked={speakReplies} onChange={(event) => setSpeakReplies(event.target.checked)} />
            <span>Speak replies</span>
          </label>
        </div>
      </header>

      <main className="shell layout" id="top">
        <section className="mic">
          <span className="eyebrow">Speech in, actions out</span>
          <h1>Talk to it. It does the small things.</h1>
          <p className="mic__text">
            Recognition runs in your browser, commands are matched with plain pattern rules, and the weather
            comes live from Open-Meteo. No model, no key, no account.
          </p>

          <button
            type="button"
            className={`orb ${listening ? 'is-live' : ''}`}
            onClick={toggleListening}
            aria-label={listening ? 'Stop listening' : 'Start listening'}
          >
            <span className="orb__ring" aria-hidden="true" />
            <span className="orb__core" aria-hidden="true" />
            <span className="orb__label">{listening ? 'Listening…' : 'Tap to speak'}</span>
          </button>
          <p className="mic__interim">{interim || (voiceNote || 'Type a command below if the mic is not handy.')}</p>

          <div className="examples">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                className="chip"
                onClick={() => {
                  hear(example);
                  runCommand(example);
                }}
              >
                {example}
              </button>
            ))}
          </div>
        </section>

        <section className="console">
          <div className="console__log" ref={logRef}>
            {log.map((entry) => (
              <div key={entry.id} className={`msg msg--${entry.who}`}>
                <span className="msg__who">{entry.who === 'you' ? 'You' : 'Assistant'}</span>
                <p>{entry.text}</p>
                {entry.meta ? <span className="msg__meta">{entry.meta}</span> : null}
              </div>
            ))}
            {busy ? <div className="msg msg--assistant"><p className="typing">Checking…</p></div> : null}
          </div>

          <form className="composer" onSubmit={submitDraft}>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder='Try "add coffee to my list"'
              aria-label="Type a command"
            />
            <button type="submit">Send</button>
          </form>

          <div className="panels">
            <div className="panel">
              <div className="panel__head">
                <h2>List</h2>
                <span>{items.length}</span>
              </div>
              {items.length === 0 ? (
                <p className="panel__empty">Nothing yet.</p>
              ) : (
                <ul className="list">
                  {items.map((item) => (
                    <li key={item}>
                      <span>{item}</span>
                      <button type="button" onClick={() => setItems((current) => current.filter((entry) => entry !== item))} aria-label={`Remove ${item}`}>×</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="panel">
              <div className="panel__head">
                <h2>Timer</h2>
                <span>{timer ? clock(timer.left) : '—'}</span>
              </div>
              {timer ? (
                <>
                  <div className="bar"><span style={{ width: `${timerPercent}%` }} /></div>
                  <button type="button" className="ghost" onClick={() => setTimer(null)}>Cancel</button>
                </>
              ) : (
                <p className="panel__empty">Say "set a timer for 5 minutes".</p>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="shell footer__inner">
          <span>
            Smart Voice Assistant — speech recognition from the browser's Web Speech API, weather from
            Open-Meteo. {hasVoice ? '' : 'Mic support depends on the browser.'}
          </span>
          <a href="https://github.com/abdo-alhadad/smart-voice-assistant">Source on GitHub</a>
        </div>
      </footer>
    </div>
  );
}
