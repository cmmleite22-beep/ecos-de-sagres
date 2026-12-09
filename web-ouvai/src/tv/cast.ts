// Ligação ao Google Cast (Web Receiver SDK, carregado pela página a partir do endereço oficial da Google).
// Aqui só se declaram os poucos tipos que usamos. Fora de um Chromecast o SDK não arranca e a TV
// fica no ecrã de espera: nunca se finge uma sessão Cast.
import { parseCastMessage, type AttachMessage } from '../shared/model';

interface CustomMessageEvent { senderId: string; data: unknown }
interface ReceiverContext {
  addCustomMessageListener(ns: string, cb: (e: CustomMessageEvent) => void): void;
  sendCustomMessage(ns: string, senderId: string | undefined, data: unknown): void;
  start(options: unknown): void;
}
interface CastFramework {
  CastReceiverContext: { getInstance(): ReceiverContext };
  CastReceiverOptions: new () => Record<string, unknown>;
  system: { MessageType: { JSON: string } };
}
declare global {
  interface Window { cast?: { framework?: CastFramework } }
}

export interface CastLink {
  /** Responde a quem enviou a mensagem (ou a todos os telemóveis ligados, sem senderId). */
  reply(senderId: string | undefined, data: object): void;
}

/** O recetor está mesmo a correr num aparelho Cast? (Chromecast, Google TV, TV com Chromecast integrado) */
export function isCastDevice(): boolean {
  return /CrKey/.test(navigator.userAgent) && !!(window.cast && window.cast.framework);
}

export function startCast(namespace: string, onAttach: (m: AttachMessage, senderId: string) => void): CastLink | null {
  if (!isCastDevice()) return null;
  const fw = window.cast!.framework!;
  const ctx = fw.CastReceiverContext.getInstance();
  ctx.addCustomMessageListener(namespace, (e) => {
    const m = parseCastMessage(e.data);
    if (m) onAttach(m, e.senderId);
  });
  const options = new fw.CastReceiverOptions();
  // é um jogo, não um vídeo: sem isto o Chromecast fecha a app ao fim de uns minutos «sem reproduzir nada»
  options.disableIdleTimeout = true;
  options.customNamespaces = { [namespace]: fw.system.MessageType.JSON };
  ctx.start(options);
  return {
    reply(senderId, data) {
      try { ctx.sendCustomMessage(namespace, senderId, data); } catch { /* o telemóvel já se desligou */ }
    },
  };
}
