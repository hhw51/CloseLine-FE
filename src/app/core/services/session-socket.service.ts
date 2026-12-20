import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface WsTicketResponse {
  ticket: string;
  expires_in_secs: number;
}

export interface RebuttalPayload {
  intent: string;
  primary_rebuttal: string;
  follow_up_question: string;
  coaching_tip: string;
}

export interface WsOutgoingEvent {
  event_type: string;
  speaker?: string | null;
  transcript?: string | null;
  rebuttal?: RebuttalPayload | null;
  message?: string | null;
}

@Injectable({ providedIn: 'root' })
export class SessionSocketService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = environment.apiBase;
  private readonly wsBase = environment.wsBase;
  private socket?: WebSocket;
  private readonly events$ = new Subject<WsOutgoingEvent>();

  connect(sessionId: string): Observable<WsOutgoingEvent> {
    return this.http
      .post<WsTicketResponse>(`${this.apiBase}/sessions/${sessionId}/ws-ticket`, {})
      .pipe(
        tap(({ ticket }) => {
          this.socket?.close();
          const url = `${this.wsBase}/ws/${sessionId}?ticket=${encodeURIComponent(ticket)}`;
          this.socket = new WebSocket(url);

          this.socket.onmessage = (event) => {
            try {
              const parsed = JSON.parse(event.data) as WsOutgoingEvent;
              this.events$.next(parsed);
            } catch {
              this.events$.next({
                event_type: 'error',
                message: 'Failed to parse WebSocket event.',
              });
            }
          };

          this.socket.onerror = () => {
            this.events$.next({
              event_type: 'error',
              message: 'WebSocket connection error.',
            });
          };
        }),
        switchMap(() => this.events$.asObservable())
      );
  }

  sendTurn(speaker: 'rep' | 'prospect', text: string): void {
    const trimmed = text.trim();
    if (!trimmed || this.socket?.readyState !== WebSocket.OPEN) {
      return;
    }
    this.socket.send(JSON.stringify({ speaker, text: trimmed }));
  }

  disconnect(): void {
    this.socket?.close();
    this.socket = undefined;
  }
}
