import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ScorecardResult,
  SessionDetailResponse,
  SessionSummary,
  Speaker,
  WsOutgoingEvent,
} from '../../../core/config/closeline.models';

@Injectable({ providedIn: 'root' })
export class CloseLineService {
  private http = inject(HttpClient);
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;
  private activeSessionId: string | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 5;

  createSession(
    repName: string,
    prospectLabel: string,
  ): Observable<{ session_id: string; status: string }> {
    return this.http.post<{ session_id: string; status: string }>(
      `${environment.apiBase}/sessions`,
      { rep_name: repName, prospect_label: prospectLabel },
    );
  }

  listSessions(): Observable<SessionSummary[]> {
    return this.http.get<SessionSummary[]>(`${environment.apiBase}/sessions`);
  }

  getSession(id: string): Observable<SessionDetailResponse> {
    return this.http.get<SessionDetailResponse>(`${environment.apiBase}/sessions/${id}`);
  }

  endSession(id: string): Observable<ScorecardResult> {
    return this.http.post<ScorecardResult>(`${environment.apiBase}/sessions/${id}/end`, {});
  }

  connectWs(sessionId: string): {
    events: Subject<WsOutgoingEvent>;
    connected: BehaviorSubject<boolean>;
  } {
    this.disconnectWs();
    this.intentionalClose = false;
    this.activeSessionId = sessionId;
    this.reconnectAttempts = 0;



    const events = new Subject<WsOutgoingEvent>();
    const connected = new BehaviorSubject<boolean>(false);

    const openSocket = () => {
      if (this.intentionalClose || this.activeSessionId !== sessionId) return;

      const socket = new WebSocket(`${environment.wsBase}/ws/${sessionId}`);
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectAttempts = 0;
        connected.next(true);
      };

      socket.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as WsOutgoingEvent;
          events.next(parsed);
        } catch {
          events.next({ event_type: 'error', message: 'Malformed WS message' });
        }
      };

      socket.onclose = () => {
        connected.next(false);
        this.ws = null;

        if (!this.intentionalClose && this.reconnectAttempts < this.maxReconnectAttempts) {
          const delayMs = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 10000);
          this.reconnectAttempts += 1;
          this.reconnectTimer = setTimeout(openSocket, delayMs);
        }
      };

      socket.onerror = () => {
        connected.next(false);
      };
    };

    openSocket();
    return { events, connected };
  }

  disconnectWs(): void {
    this.intentionalClose = true;
    this.activeSessionId = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close(1000, 'client_disconnect');
      this.ws = null;
    }
  }

  sendTurn(speaker: Speaker, text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ speaker, text }));
  }
}
