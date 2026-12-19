import { Component, NgZone, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { CloseLineService } from './features/live-call/data-access/closeline.service';
import {
  RebuttalPayload,
  ScorecardResult,
  SessionSummary,
  Speaker,
  TurnItem,
} from './core/config/closeline.models';

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  private api = inject(CloseLineService);
  private zone = inject(NgZone);
  private wsSub: Subscription | null = null;
  private statusSub: Subscription | null = null;
  private recognition: any = null;

  readonly quickObjections = [
    'Too expensive right now, we have no budget.',
    "Just send me an email or deck and I'll look next quarter.",
    'We already have a CRM that handles our team.',
  ];

  repName = 'Haris';
  prospectLabel = 'Acme VP Sales';
  speaker = signal<Speaker>('prospect');
  inputText = '';

  sessionId = signal<string | null>(null);
  isConnected = signal(false);
  isListening = signal(false);
  isLoading = signal(false);
  isDraftingRebuttal = signal(false);
  error = signal<string | null>(null);
  interimTranscript = signal('');

  turns = signal<TurnItem[]>([]);
  rebuttal = signal<RebuttalPayload | null>(null);
  scorecard = signal<ScorecardResult | null>(null);
  history = signal<SessionSummary[]>([]);

  ngOnInit(): void {
    this.refreshHistory();
  }

  refreshHistory(): void {
    this.api.listSessions().subscribe({
      next: (rows) => this.history.set(rows),
      error: () => {},
    });
  }

  startSession(): void {
    this.error.set(null);
    this.scorecard.set(null);
    this.rebuttal.set(null);
    this.turns.set([]);
    this.interimTranscript.set('');
    this.isDraftingRebuttal.set(false);
    this.isLoading.set(true);

    this.api
      .createSession(this.repName.trim() || 'Rep', this.prospectLabel.trim() || 'Prospect')
      .subscribe({
        next: (res) => {
          this.sessionId.set(res.session_id);
          this.isLoading.set(false);
          this.attachWs(res.session_id);
          this.refreshHistory();
        },
        error: (err) => {
          this.isLoading.set(false);
          this.error.set(err?.message || 'Failed to create session');
        },
      });
  }

  private attachWs(id: string): void {
    this.wsSub?.unsubscribe();
    this.statusSub?.unsubscribe();

    const { events, connected } = this.api.connectWs(id);
    this.statusSub = connected.subscribe((ok) => this.isConnected.set(ok));
    this.wsSub = events.subscribe((msg) => {
      if (msg.event_type === 'rebuttal_pending') {
        this.isDraftingRebuttal.set(true);
      } else if (msg.event_type === 'turn_saved') {
        const item: TurnItem = {
          id: `${Date.now()}-${Math.random()}`,
          speaker: msg.speaker === 'rep' ? 'rep' : 'prospect',
          text: msg.transcript || '',
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        };
        this.turns.update((prev) => [...prev, item]);
      } else if (msg.event_type === 'rebuttal' && msg.rebuttal) {
        this.isDraftingRebuttal.set(false);
        this.rebuttal.set(msg.rebuttal);
      } else if (msg.event_type === 'error') {
        this.isDraftingRebuttal.set(false);
        this.error.set(msg.message || 'WebSocket error');
      }
    });
  }

  sendTurn(textOverride?: string, speakerOverride?: Speaker): void {
    const text = (textOverride ?? this.inputText).trim();
    const who = speakerOverride ?? this.speaker();
    if (!text || !this.isConnected()) return;

    this.api.sendTurn(who, text);
    if (!textOverride) this.inputText = '';
  }

  toggleMic(): void {
    if (this.isListening()) {
      this.recognition?.stop();
      this.isListening.set(false);
      this.interimTranscript.set('');
      return;
    }

    if (!this.isConnected()) {
      this.error.set('Start a call first so the WebSocket is live before using the mic.');
      return;
    }

    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      this.error.set('Web Speech API unavailable in this browser. Use Chrome/Edge or text input.');
      return;
    }

    this.error.set(null);
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onstart = () => {
      this.zone.run(() => this.isListening.set(true));
    };

    rec.onresult = (ev: any) => {
      this.zone.run(() => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const transcript = String(res[0]?.transcript || '').trim();
          if (!transcript) continue;

          if (res.isFinal) {
            this.interimTranscript.set('');
            this.sendTurn(transcript, this.speaker());
          } else {
            interim += (interim ? ' ' : '') + transcript;
          }
        }
        this.interimTranscript.set(interim);
      });
    };

    rec.onerror = (ev: any) => {
      this.zone.run(() => {
        this.isListening.set(false);
        this.interimTranscript.set('');
        this.error.set(`Speech recognition error: ${ev?.error || 'unknown'}`);
      });
    };

    rec.onend = () => {
      this.zone.run(() => {
        this.isListening.set(false);
        this.interimTranscript.set('');
      });
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch (e: any) {
      this.isListening.set(false);
      this.error.set(e?.message || 'Failed to start microphone recognition.');
    }
  }

  endAndGradeCall(): void {
    const id = this.sessionId();
    if (!id) return;

    this.isLoading.set(true);
    this.error.set(null);
    this.recognition?.stop();
    this.isListening.set(false);
    this.interimTranscript.set('');
    this.isDraftingRebuttal.set(false);
    this.api.disconnectWs();
    this.isConnected.set(false);

    this.api.endSession(id).subscribe({
      next: (sc) => {
        this.scorecard.set(sc);
        this.isLoading.set(false);
        this.refreshHistory();
      },
      error: (err) => {
        this.isLoading.set(false);
        this.error.set(err?.message || 'Failed to grade call');
      },
    });
  }

  openPastSession(id: string): void {
    this.error.set(null);
    this.isDraftingRebuttal.set(false);
    this.api.disconnectWs();
    this.isConnected.set(false);
    this.sessionId.set(id);

    this.api.getSession(id).subscribe({
      next: (detail) => {
        this.prospectLabel = detail.session.prospect_label;
        this.repName = detail.session.rep_name;
        this.turns.set(
          detail.turns.map((t) => ({
            id: String(t.id),
            speaker: t.speaker,
            text: t.transcript,
            timestamp: new Date(t.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          })),
        );
        const lastRebuttal =
          [...detail.turns].reverse().find((t) => t.rebuttal_json)?.rebuttal_json ?? null;
        this.rebuttal.set(lastRebuttal);
        this.scorecard.set(detail.scorecard);
      },
      error: (err) => this.error.set(err?.message || 'Could not load session'),
    });
  }

  resetToLive(): void {
    this.sessionId.set(null);
    this.scorecard.set(null);
    this.rebuttal.set(null);
    this.turns.set([]);
    this.interimTranscript.set('');
    this.isDraftingRebuttal.set(false);
  }

  ngOnDestroy(): void {
    this.recognition?.stop();
    this.wsSub?.unsubscribe();
    this.statusSub?.unsubscribe();
    this.api.disconnectWs();
  }
}
