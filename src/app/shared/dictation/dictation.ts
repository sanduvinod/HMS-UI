import { HmsIcon } from '../ui/icon';
import { ChangeDetectionStrategy, Component, Output, EventEmitter, OnDestroy } from '@angular/core';
import { askThen } from '../confirm';

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: {
    resultIndex?: number;
    results: {
      length: number;
      [index: number]: {
        isFinal?: boolean;
        [index: number]: {
          transcript: string;
        };
      };
    };
  }) => void) | null;
  onerror: ((e: {
    error: string;
  }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

@Component({
  selector: 'app-dictation',
  imports: [HmsIcon],
  templateUrl: './dictation.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Dictation implements OnDestroy {
  @Output()
  applied = new EventEmitter<string>();
  listening = false;
  text = '';
  error = '';
  consent = false;
  private recognition: Recognition | null = null;
  private session = 0;
  private factory() {
    const w = window as unknown as {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    return w.SpeechRecognition || w.webkitSpeechRecognition;
  }
  start() {
    if (this.listening) {
      return;
    }
    this.error = '';
    const Factory = this.factory();
    if (!Factory) {
      this.error = 'Voice entry is unavailable in this browser. Please type instead.';
      return;
    }
    if (!this.consent) {
      askThen('Voice entry may send audio to your browser’s online speech provider. Use fictional patient details only. Continue?', () => {
        this.consent = true;
        this.begin(Factory);
      });
      return;
    }
    this.begin(Factory);
  }
  private begin(Factory: new () => Recognition) {
    this.text = '';
    const r = new Factory(), session = ++this.session;
    this.recognition = r;
    r.lang = 'en-IN';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = e => {
      if (session !== this.session) {
        return;
      }
      this.text = Array.from({ length: e.results.length }, (_, i) => e.results[i].isFinal === false ? '' : e.results[i][0].transcript.trim()).filter(Boolean).join(' ');
    };
    r.onerror = e => {
      if (session !== this.session) {
        return;
      }
      this.error = e.error === 'not-allowed' ? 'Microphone permission denied. Please type instead.' : 'Recognition stopped (' + e.error + '). Review or retry.';
    };
    r.onend = () => {
      if (session !== this.session) {
        return;
      }
      this.listening = false;
      if (this.text.trim()) {
        this.applied.emit(this.text.trim());
      }
    };
    try {
      this.listening = true;
      r.start();
    } catch {
      this.listening = false;
      this.error = 'Could not start microphone. Please type instead.';
    }
  }
  stop() {
    this.recognition?.stop();
  }
  ngOnDestroy() {
    this.session++;
    this.recognition?.abort();
  }
}
