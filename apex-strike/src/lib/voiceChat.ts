import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export interface VoiceStateSnapshot {
  joined: boolean;
  muted: boolean;
  deafened: boolean;
  error: string | null;
  speakingIds: string[];
  connectedPeers: string[];
}

interface VoiceSignalPayload {
  from: string;
  to: string;
  kind: 'offer' | 'answer' | 'ice' | 'hello' | 'bye' | 'speaking';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  speaking?: boolean;
}

/**
 * Real WebRTC peer-to-peer mesh voice chat signaled over Supabase Realtime Broadcast.
 * No audio ever passes through the database — only lightweight SDP/ICE signaling packets.
 */
export class SquadVoiceChat {
  private channel: RealtimeChannel | null = null;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private speakingSet = new Set<string>();
  private selfId = '';
  private roomCode = '';
  private joined = false;
  private muted = false;
  private deafened = false;
  private error: string | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private vadInterval = 0;
  private lastLocalSpeaking = false;
  private onStateChange: (state: VoiceStateSnapshot) => void;

  constructor(onStateChange: (state: VoiceStateSnapshot) => void) {
    this.onStateChange = onStateChange;
  }

  private emit(): void {
    this.onStateChange({
      joined: this.joined,
      muted: this.muted,
      deafened: this.deafened,
      error: this.error,
      speakingIds: Array.from(this.speakingSet),
      connectedPeers: Array.from(this.peers.keys()),
    });
  }

  public async join(roomCode: string, userId: string): Promise<boolean> {
    if (this.joined && this.roomCode === roomCode && this.selfId === userId) {
      return true;
    }
    this.leave();

    this.selfId = userId;
    this.roomCode = roomCode.trim().toUpperCase();
    this.error = null;

    if (!navigator.mediaDevices?.getUserMedia) {
      this.error = 'Microphone is not supported in this browser or context.';
      this.emit();
      return false;
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch {
      this.error = 'Microphone permission denied. Allow mic access to talk with your squad.';
      this.emit();
      return false;
    }

    this.muted = false;
    this.deafened = false;
    this.joined = true;

    const channel = supabase.channel(`voice:${this.roomCode}`, {
      config: { broadcast: { self: false } },
    });
    this.channel = channel;

    channel.on('broadcast', { event: 'signal' }, ({ payload }) => {
      this.handleSignal(payload as VoiceSignalPayload);
    });

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        this.sendSignal({ from: this.selfId, to: '*', kind: 'hello' });
      }
    });

    this.startLocalVad();
    this.emit();
    return true;
  }

  public toggleMute(): void {
    if (!this.localStream) return;
    this.muted = !this.muted;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = !this.muted;
    });
    if (this.muted && this.speakingSet.has(this.selfId)) {
      this.speakingSet.delete(this.selfId);
      this.sendSignal({ from: this.selfId, to: '*', kind: 'speaking', speaking: false });
    }
    this.emit();
  }

  public toggleDeafen(): void {
    this.deafened = !this.deafened;
    this.audioElements.forEach((el) => {
      el.muted = this.deafened;
    });
    this.emit();
  }

  public leave(): void {
    if (this.channel && this.joined) {
      this.sendSignal({ from: this.selfId, to: '*', kind: 'bye' });
    }

    if (this.vadInterval) {
      window.clearInterval(this.vadInterval);
      this.vadInterval = 0;
    }

    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }

    this.peers.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // ignore
      }
    });
    this.peers.clear();

    this.audioElements.forEach((el) => {
      el.pause();
      el.srcObject = null;
      el.remove();
    });
    this.audioElements.clear();

    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }

    if (this.channel) {
      supabase.removeChannel(this.channel);
      this.channel = null;
    }

    this.speakingSet.clear();
    this.lastLocalSpeaking = false;
    this.joined = false;
    this.roomCode = '';
    this.emit();
  }

  private sendSignal(payload: VoiceSignalPayload): void {
    this.channel?.send({
      type: 'broadcast',
      event: 'signal',
      payload,
    });
  }

  private startLocalVad(): void {
    if (!this.localStream) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.audioCtx = new AudioCtx();
      const source = this.audioCtx.createMediaStreamSource(this.localStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      this.vadInterval = window.setInterval(() => {
        if (!this.analyser || this.muted || !this.joined) return;
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const speaking = avg > 18;
        if (speaking !== this.lastLocalSpeaking) {
          this.lastLocalSpeaking = speaking;
          if (speaking) this.speakingSet.add(this.selfId);
          else this.speakingSet.delete(this.selfId);
          this.sendSignal({
            from: this.selfId,
            to: '*',
            kind: 'speaking',
            speaking,
          });
          this.emit();
        }
      }, 120);
    } catch {
      // VAD optional
    }
  }

  private createPeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    this.peers.set(peerId, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal({
          from: this.selfId,
          to: peerId,
          kind: 'ice',
          candidate: e.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (e) => {
      let audio = this.audioElements.get(peerId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.muted = this.deafened;
        document.body.appendChild(audio);
        this.audioElements.set(peerId, audio);
      }
      audio.srcObject = e.streams[0];
      audio.play().catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerId);
      }
    };

    return pc;
  }

  private closePeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      this.peers.delete(peerId);
    }
    const audio = this.audioElements.get(peerId);
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      audio.remove();
      this.audioElements.delete(peerId);
    }
    this.speakingSet.delete(peerId);
    this.emit();
  }

  private async handleSignal(msg: VoiceSignalPayload): Promise<void> {
    if (!this.joined || !msg || msg.from === this.selfId) return;
    if (msg.to !== '*' && msg.to !== this.selfId) return;

    if (msg.kind === 'speaking') {
      if (msg.speaking) this.speakingSet.add(msg.from);
      else this.speakingSet.delete(msg.from);
      this.emit();
      return;
    }

    if (msg.kind === 'bye') {
      this.closePeer(msg.from);
      return;
    }

    try {
      if (msg.kind === 'hello') {
        const pc = this.createPeer(msg.from);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.sendSignal({
          from: this.selfId,
          to: msg.from,
          kind: 'offer',
          sdp: offer,
        });
        this.emit();
      } else if (msg.kind === 'offer' && msg.sdp) {
        const pc = this.createPeer(msg.from);
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal({
          from: this.selfId,
          to: msg.from,
          kind: 'answer',
          sdp: answer,
        });
        this.emit();
      } else if (msg.kind === 'answer' && msg.sdp) {
        const pc = this.peers.get(msg.from);
        if (pc && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        }
      } else if (msg.kind === 'ice' && msg.candidate) {
        const pc = this.createPeer(msg.from);
        await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      }
    } catch {
      // Non-fatal signaling race
    }
  }
}
